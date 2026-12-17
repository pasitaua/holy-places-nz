// Shared helpers for the reviews API. Files starting with "_" are not public endpoints.
import { put, list, del } from "@vercel/blob";

export { put, del };
export const configured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

// Reviews are stored as small JSON files: reviews/pending/… and reviews/approved/…
export async function listReviews(status) {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix: `reviews/${status}/`, cursor, limit: 1000 });
    for (const b of page.blobs) {
      try {
        const r = await fetch(b.url, { cache: "no-store" });
        if (r.ok) out.push({ ...(await r.json()), _url: b.url });
      } catch { /* skip unreadable file */ }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export function saveReview(status, review) {
  return put(`reviews/${status}/${review.id}.json`, JSON.stringify(review), {
    access: "public", contentType: "application/json", addRandomSuffix: true
  });
}

// "Mere Smith" -> "Mere S."
export function displayName(full) {
  const parts = full.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

export const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
