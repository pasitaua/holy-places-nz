// Reserve stock when a customer sends an order.
// POST /api/order { items: [{ id, qty }], name, ship, pay, total, website }
// -> 200 { ref, stock }   or   409 { error, short: [{ id, name, available }], stock }
// Only the order number, first name + initial, pieces and total are stored here.
// Phone, email and address go to the owner on WhatsApp / email only.
import { randomInt } from "node:crypto";
import { configured, changeStock, getStock, saveOrder, displayName, clean } from "./_lib.js";

class Short extends Error { constructor(short) { super("short"); this.short = short; } }

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  if (!configured()) return res.status(503).json({ error: "Stock storage is not set up yet." });

  const b = req.body || {};
  if (b.website) return res.status(200).json({ ref: "HP-00000" }); // bots fill the hidden field
  const name = clean(b.name, 80);
  if (name.split(" ").filter(Boolean).length < 2) return res.status(400).json({ error: "Please enter your full name." });
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 20) return res.status(400).json({ error: "Your cart is empty." });

  const want = new Map();
  for (const it of b.items) {
    const id = String(it && it.id || "");
    const qty = Number(it && it.qty);
    if (!/^[a-z0-9-]{1,60}$/.test(id) || !Number.isInteger(qty) || qty < 1 || qty > 50) return res.status(400).json({ error: "Something in your cart is not valid. Please refresh the page." });
    want.set(id, (want.get(id) || 0) + qty);
  }

  const ref = "HP-" + randomInt(10000, 100000);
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
    if (e instanceof Short) {
      return res.status(409).json({ error: "Some pieces have just sold out.", short: e.short, stock: await getStock().catch(() => null) });
    }
    console.error(e);
    return res.status(500).json({ error: "Could not reserve your pieces." });
  }

  const order = {
    ref, name: displayName(name), items: reserved.result,
    ship: clean(b.ship, 60), pay: clean(b.pay, 30), total: clean(b.total, 40),
    createdAt: new Date().toISOString()
  };
  try {
    await saveOrder("pending", order);
  } catch (e) {
    console.error(e);
    // Put the pieces back so stock is never lost
    await changeStock(c => { for (const l of order.items) if (c[l.id] != null) c[l.id] += l.qty; }).catch(console.error);
    return res.status(500).json({ error: "Could not save your order." });
  }
  return res.status(200).json({ ref, stock: reserved.counts });
}
