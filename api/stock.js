// Live stock numbers for the website: GET /api/stock -> { "product-id": number, ... }
import { configured, getStock } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  if (!configured()) return res.status(503).json({ error: "Stock storage is not set up yet." });
  try {
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=5");
    return res.status(200).json(await getStock());
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Could not load stock." });
  }
}
