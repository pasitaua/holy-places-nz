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
      name: r.name, country: r.country, rating: r.rating, comment: r.comment,
      products: r.products || (r.product ? [r.product] : []),
      photos: r.photos || (r.photo ? [r.photo] : []),
      date: String(r.createdAt || "").slice(0, 7)
    })));
  }

  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });

  const b = req.body || {};
  if (b.website) return res.status(201).json({ ok: true }); // spam trap: real people never fill this hidden field

  const name = clean(b.name, 60), country = clean(b.country, 60), comment = clean(b.comment, 1000);
  const products = [...new Set((Array.isArray(b.products) ? b.products : [b.product]).map(p => clean(p, 60)))].filter(p => /^[a-z0-9-]{1,60}$/.test(p)).slice(0, 10);
  const photoInputs = (Array.isArray(b.photos) ? b.photos : (b.photo ? [b.photo] : [])).slice(0, 3);
  const rating = Number(b.rating);
  const problems = [];
  if (!name) problems.push("name");
  if (!country) problems.push("country");
  if (!products.length) problems.push("pieces");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) problems.push("rating");
  if (comment.length < 10) problems.push("comment");
  if (b.consent !== true) problems.push("permission");
  if (problems.length) return res.status(400).json({ error: "Please check your " + problems.join(", ") + "." });

  const id = new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID().slice(0, 8);
  const photos = [];
  for (const [k, data] of photoInputs.entries()) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(data));
    if (!m) return res.status(400).json({ error: "Your photos must be JPEG, PNG or WebP images." });
    const buf = Buffer.from(m[2], "base64");
    if (buf.length > 2_000_000) return res.status(400).json({ error: "One of your photos is too large." });
    const saved = await put(`reviews/photos/${id}-${k + 1}.${m[1] === "jpeg" ? "jpg" : m[1]}`, buf, {
      access: "public", contentType: `image/${m[1]}`, addRandomSuffix: true
    });
    photos.push(saved.url);
  }

  await saveReview("pending", {
    id, name: displayName(name), fullName: name, country, products, rating, comment, photos,
    createdAt: new Date().toISOString()
  });
  return res.status(201).json({ ok: true });
}
