// Email sign-up pop-up.
// POST /api/subscribe { name, email, website } -> 200 { ok, code } (code: 10% off a first order; null for existing buyers)
// GET  /api/subscribe?code=WELCOME-XXXXX       -> 200 { valid }
// Sign-ups go into the encrypted customer database with email consent, so they show in admin -> Customers.
import { configured, clean, customerId, upsertCustomer, newCode, createCode, readCode } from "./_lib.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!configured()) return res.status(503).json({ error: "Sign-up is not set up yet." });

  if (req.method === "GET") {
    const c = await readCode(req.query.code);
    return res.status(200).json({ valid: !!(c && !c.used) });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  const b = req.body || {};
  if (b.website) return res.status(200).json({ ok: true, code: null }); // bots fill the hidden field
  const name = clean(b.name, 40).split(" ")[0];
  const email = clean(b.email, 120).toLowerCase();
  if (!name) return res.status(400).json({ error: "Please enter your first name." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Please check your email address." });

  const id = customerId(email), fresh = newCode(), now = new Date().toISOString();
  let c;
  try {
    c = await upsertCustomer(id, c => {
      if (!c.email) c.email = email;
      if (!c.name) c.name = name;
      if (!c.marketing) { c.marketing = true; c.marketingAt = now; }
      if (!c.signedUpAt) { c.signedUpAt = now; c.source = c.source || "Website pop-up"; }
      const bought = (c.orders || []).some(o => o.status !== "cancelled");
      if (!c.welcomeCode && !bought) c.welcomeCode = fresh;
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "We couldn't sign you up just now. Please try again." });
  }
  if (!c.welcomeCode) return res.status(200).json({ ok: true, code: null, existing: true });
  if (c.welcomeCode === fresh) {
    try { await createCode(fresh, id); } catch (e) { console.error(e); return res.status(500).json({ error: "We couldn't sign you up just now. Please try again." }); }
    return res.status(200).json({ ok: true, code: fresh });
  }
  const cur = await readCode(c.welcomeCode);
  return res.status(200).json({ ok: true, code: cur && !cur.used ? c.welcomeCode : null, used: !!(cur && cur.used) });
}
