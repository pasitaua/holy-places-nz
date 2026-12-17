// Owner-only review moderation. Needs the ADMIN_PASSWORD environment variable in Vercel.
// GET  /api/admin?status=pending|approved   (header x-admin-password)
// POST /api/admin { action: "approve" | "delete", url }
import { createHash, timingSafeEqual } from "node:crypto";
import { configured, listReviews, saveReview, del } from "./_lib.js";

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
