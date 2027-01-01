// Owner-only admin. Needs the ADMIN_PASSWORD environment variable in Vercel. Header: x-admin-password
// Reviews: GET ?status=pending|approved        POST { action: "approve" | "delete", url }
// Orders:  GET ?orders=pending|paid            POST { action: "order-paid" | "order-cancel" | "order-remove", url }
// Stock:   GET ?stock=1                        POST { action: "stock-set", id, count }
// Customers: GET ?customers=1                  POST { action: "customer-marketing", id, value } | { action: "customer-delete", id }
import { createHash, timingSafeEqual } from "node:crypto";
import { configured, listReviews, saveReview, del, listOrders, saveOrder, getStock, changeStock, loadProducts, listCustomers, upsertCustomer, deleteCustomer, setCodeUsed } from "./_lib.js";

const passwordOk = given => {
  const want = process.env.ADMIN_PASSWORD;
  if (!want || !given) return false;
  const a = createHash("sha256").update(String(given)).digest();
  const b = createHash("sha256").update(want).digest();
  return timingSafeEqual(a, b);
};

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!configured()) return res.status(503).json({ error: "Review storage is not set up yet." });
  if (!process.env.ADMIN_PASSWORD) return res.status(503).json({ error: "The admin password has not been set in Vercel yet." });
  if (!passwordOk(req.headers["x-admin-password"])) {
    await new Promise(r => setTimeout(r, 800));
    return res.status(401).json({ error: "Wrong password." });
  }

  if (req.method === "GET" && req.query.stock) {
    const counts = await getStock();
    return res.status(200).json(loadProducts().map(p => ({ id: p.id, name: p.name, image: p.images && p.images[0] && p.images[0].src, count: counts[p.id] ?? null })));
  }
  if (req.method === "GET" && req.query.customers) {
    const list = await listCustomers();
    const last = c => (c.orders || []).reduce((m, o) => o.date > m ? o.date : m, c.signedUpAt || ""); // newest order or sign-up first
    return res.status(200).json(list.sort((a, b) => last(b).localeCompare(last(a))));
  }
  if (req.method === "POST" && String((req.body || {}).action || "").startsWith("customer-")) {
    const { action, id, value } = req.body;
    if (!/^[a-f0-9]{32}$/.test(String(id || ""))) return res.status(400).json({ error: "Customer not found." });
    if (action === "customer-marketing") {
      await upsertCustomer(id, c => { if (!c.email) throw new Error("Customer not found."); c.marketing = value === true; c.marketingAt = new Date().toISOString(); });
      return res.status(200).json({ ok: true });
    }
    if (action === "customer-delete") {
      // Remove the customer record and strip their details from any saved orders
      await deleteCustomer(id);
      for (const st of ["pending", "paid"]) for (const o of await listOrders(st)) {
        if (o.customerId !== id) continue;
        const { _url, status, customer, customerId, ...rest } = o;
        await saveOrder(st, { ...rest, name: "Deleted customer" }); await del(_url);
      }
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "Unknown action." });
  }
  if (req.method === "GET" && req.query.orders) {
    return res.status(200).json(await listOrders(req.query.orders === "paid" ? "paid" : "pending"));
  }

  if (req.method === "POST" && String((req.body || {}).action || "").startsWith("stock-")) {
    const { id, count } = req.body;
    const n = Number(count);
    if (!Number.isInteger(n) || n < 0 || n > 9999) return res.status(400).json({ error: "Stock must be a whole number from 0 up." });
    const { counts } = await changeStock((c, products) => {
      if (!products.some(p => p.id === id)) throw Object.assign(new Error("That piece was not found."), { code: 404 });
      c[id] = n;
    }).catch(e => { if (e.code === 404) return { missing: true }; throw e; });
    if (!counts) return res.status(404).json({ error: "That piece was not found." });
    return res.status(200).json({ ok: true, count: counts[id] });
  }

  if (req.method === "POST" && String((req.body || {}).action || "").startsWith("order-")) {
    const { action, url } = req.body;
    const all = [...await listOrders("pending"), ...await listOrders("paid")];
    const order = all.find(o => o._url === url);
    if (!order) return res.status(404).json({ error: "That order was not found. Refresh and try again." });
    const { _url, status, ...data } = order;
    const mark = st => data.customerId ? upsertCustomer(data.customerId, c => { const o = (c.orders || []).find(x => x.ref === data.ref); if (o) o.status = st; }).catch(console.error) : null;
    if (action === "order-paid" && status === "pending") {
      await saveOrder("paid", { ...data, paidAt: new Date().toISOString() });
      await del(_url);
      await mark("paid");
      return res.status(200).json({ ok: true });
    }
    if (action === "order-cancel") {
      await changeStock(c => { for (const l of data.items || []) if (c[l.id] != null) c[l.id] += l.qty; });
      await del(_url);
      if (data.code) await setCodeUsed(data.code, false).catch(console.error); // a cancelled order gives the welcome code back
      await mark("cancelled");
      return res.status(200).json({ ok: true });
    }
    if (action === "order-remove" && status === "paid") {
      await del(_url);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "Unknown action." });
  }

  if (req.method === "GET") {
    const status = req.query.status === "approved" ? "approved" : "pending";
    return res.status(200).json(await listReviews(status));
  }

  if (req.method === "POST") {
    const { action, url } = req.body || {};
    const all = [...await listReviews("pending"), ...await listReviews("approved")];
    const review = all.find(r => r._url === url);
    if (!review) return res.status(404).json({ error: "That review was not found. Refresh and try again." });

    if (action === "approve") {
      const { _url, fullName, ...publicFields } = review; // full surname is never published
      await saveReview("approved", { ...publicFields, approvedAt: new Date().toISOString() });
      await del(_url);
      return res.status(200).json({ ok: true });
    }
    if (action === "delete") {
      await del(review._url);
      for (const u of (review.photos || (review.photo ? [review.photo] : []))) await del(u).catch(() => {});
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: "Unknown action." });
  }

  return res.status(405).json({ error: "Method not allowed." });
}
