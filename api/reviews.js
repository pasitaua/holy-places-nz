// GET  /api/reviews  -> approved reviews (public)
// POST /api/reviews  -> submit a new review; it is saved as pending until the owner approves it
import { randomUUID } from "node:crypto";
import { configured, listReviews, saveReview, put, displayName, clean } from "./_lib.js";

export default async function handler(req, res) {
  if (!configured()) return res.status(503).json({ error: "Reviews are not set up yet." });

  if (req.method === "GET") {
    const approved = await listReviews("approved");
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json(approved.map(r => ({
      name: r.name, country: r.country, product: r.product, rating: r.rating,
      comment: r.comment, photo: r.photo || null, date: String(r.createdAt || "").slice(0, 7)
    })));
  }

  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  const b = req.body || {};
  if (b.website) return res.status(201).json({ ok: true }); // spam trap: real people never fill this hidden field

  const name = clean(b.name, 60), country = clean(b.country, 60), product = clean(b.product, 60), comment = clean(b.comment, 1000);
  const rating = Number(b.rating);
  const problems = [];
  if (!name) problems.push("name");
  if (!country) problems.push("country");
  if (!/^[a-z0-9-]{1,60}$/.test(product)) problems.push("piece");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) problems.push("rating");
  if (comment.length < 10) problems.push("comment");
  if (b.consent !== true) problems.push("permission");
  if (problems.length) return res.status(400).json({ error: "Please check your " + problems.join(", ") + "." });

  const id = new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID().slice(0, 8);
  let photo = null;
  if (b.photo) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo));
    if (!m) return res.status(400).json({ error: "Your photo must be a JPEG, PNG or WebP image." });
    const buf = Buffer.from(m[2], "base64");
    if (buf.length > 3_500_000) return res.status(400).json({ error: "Your photo is too large." });
    const saved = await put(`reviews/photos/${id}.${m[1] === "jpeg" ? "jpg" : m[1]}`, buf, {
      access: "public", contentType: `image/${m[1]}`, addRandomSuffix: true
    });
    photo = saved.url;
  }

  await saveReview("pending", {
    id, name: displayName(name), fullName: name, country, product, rating, comment, photo,
    createdAt: new Date().toISOString()
  });
  return res.status(201).json({ ok: true });
}
