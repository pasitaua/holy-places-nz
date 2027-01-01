// Reserve stock when a customer sends an order.
// POST /api/order { items: [{ id, qty }], name, phone, email, street, suburb, city, postcode, country,
//                   notes, marketing, ship, pay, total, amount, website }
// -> 200 { ref, stock }   or   409 { error, short: [{ id, name, available }], stock }
// The order (with the customer's details) and the customer record are stored encrypted.
import { randomInt } from "node:crypto";
import { configured, changeStock, getStock, saveOrder, displayName, clean, customerId, upsertCustomer, normCode, setCodeUsed } from "./_lib.js";

class Short extends Error { constructor(short) { super("short"); this.short = short; } }

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!configured()) return res.status(503).json({ error: "Stock storage is not set up yet." });

  const b = req.body || {};
  if (b.website) return res.status(200).json({ ref: "HP-00000" }); // bots fill the hidden field
  const name = clean(b.name, 80);
  if (name.split(" ").filter(Boolean).length < 2) return res.status(400).json({ error: "Please enter your full name." });
  const email = clean(b.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Please check your email address." });
  const contact = {
    name, email, phone: clean(b.phone, 40),
    street: clean(b.street, 120), suburb: clean(b.suburb, 80), city: clean(b.city, 80),
    postcode: clean(b.postcode, 20), country: clean(b.country, 60)
  };
  const marketing = b.marketing === true;
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 20) return res.status(400).json({ error: "Your cart is empty." });

  const want = new Map();
  for (const it of b.items) {
    const id = String(it && it.id || "");
    const qty = Number(it && it.qty);
    if (!/^[a-z0-9-]{1,60}$/.test(id) || !Number.isInteger(qty) || qty < 1 || qty > 50) return res.status(400).json({ error: "Something in your cart is not valid. Please refresh the page." });
    want.set(id, (want.get(id) || 0) + qty);
  }

  const ref = "HP-" + randomInt(10000, 100000);
  // Welcome code (10% off a first order): claim it now so it can only be used once
  const code = b.code ? normCode(b.code) : "";
  if (code && !(await setCodeUsed(code, true, ref))) {
    return res.status(409).json({ error: "That welcome code has already been used or isn't valid.", codeError: true });
  }
  const releaseCode = () => code ? setCodeUsed(code, false).catch(console.error) : null;
  let reserved;
  try {
    reserved = await changeStock((counts, products) => {
      const short = [];
      const lines = [];
      for (const [id, qty] of want) {
        const p = products.find(x => x.id === id);
        if (!p) { short.push({ id, name: "A piece no longer sold", available: 0 }); continue; }
        lines.push({ id, name: p.name, qty });
        if (counts[id] == null) continue; // no stock limit on this piece
        if (counts[id] < qty) short.push({ id, name: p.name, available: Math.max(0, counts[id]) });
      }
      if (short.length) throw new Short(short);
      for (const l of lines) if (counts[l.id] != null) counts[l.id] -= l.qty;
      return lines;
    });
  } catch (e) {
    await releaseCode();
    if (e instanceof Short) {
      return res.status(409).json({ error: "Some pieces have just sold out.", short: e.short, stock: await getStock().catch(() => null) });
    }
    console.error(e);
    return res.status(500).json({ error: "Could not reserve your pieces." });
  }

  const amount = Number(b.amount);
  const order = {
    ref, name: displayName(name), items: reserved.result,
    ship: clean(b.ship, 60), pay: clean(b.pay, 30), total: clean(b.total, 40),
    code: code || undefined, discount: code && Number.isFinite(Number(b.discount)) ? Math.round(Number(b.discount) * 100) / 100 : undefined,
    gift: /^[a-z0-9-]{1,60}$/.test(String(b.gift || "")) && want.has(String(b.gift)) ? String(b.gift) : undefined, // free pack included in items (January special)
    amount: Number.isFinite(amount) && amount >= 0 && amount < 100000 ? Math.round(amount * 100) / 100 : null,
    customer: { ...contact, notes: clean(b.notes, 600), marketing },
    customerId: customerId(email),
    createdAt: new Date().toISOString()
  };
  try {
    await saveOrder("pending", order);
  } catch (e) {
    console.error(e);
    // Put the pieces back so stock is never lost
    await changeStock(c => { for (const l of order.items) if (c[l.id] != null) c[l.id] += l.qty; }).catch(console.error);
    await releaseCode();
    return res.status(500).json({ error: "Could not save your order." });
  }
  // Customer database (for sales history and, with permission, emails about new pieces and specials)
  try {
    await upsertCustomer(order.customerId, c => {
      for (const [k, v] of Object.entries(contact)) if (v) c[k] = v; // keep the last known address if this order was a pick-up
      if (marketing && !c.marketing) { c.marketing = true; c.marketingAt = order.createdAt; }
      if (c.marketing == null) c.marketing = false;
      if (code) c.welcomeCodeUsed = ref;
      c.orders = (c.orders || []).filter(o => o.ref !== ref);
      c.orders.push({ ref, date: order.createdAt, items: order.items.map(l => ({ id: l.id, name: l.name, qty: l.qty })), amount: order.amount, ship: order.ship, status: "pending" });
    });
  } catch (e) { console.error("customer save failed", e); } // never block the order over this
  return res.status(200).json({ ref, stock: reserved.counts });
}
