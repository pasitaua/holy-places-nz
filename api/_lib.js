// Shared helpers for the reviews, stock and orders APIs. Files starting with "_" are not public endpoints.
import { put, list, del, get, BlobPreconditionFailedError } from "@vercel/blob";
import { readFileSync } from "node:fs";
import { join } from "node:path";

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

// ---------- Stock and orders ----------

// Products come from products.js (the same file the website uses).
export function loadProducts() {
  const src = readFileSync(join(process.cwd(), "products.js"), "utf8");
  return new Function(src + "\n;return PRODUCTS;")();
}

// stock/stock.json = { counts: { id: number }, seeds: { id: number } }
// "seeds" remembers the stock number products.js had last time. If products.js is edited
// to a new number, that new number wins; otherwise orders and admin changes are kept.
const STOCK_PATH = "stock/stock.json";

async function readStockFile() {
  const g = await get(STOCK_PATH, { access: "public", useCache: false });
  if (!g || g.statusCode !== 200) return { data: { counts: {}, seeds: {} }, etag: null };
  const text = await new Response(g.stream).text();
  return { data: JSON.parse(text), etag: g.blob.etag };
}

function sync(data, products) {
  const counts = { ...(data.counts || {}) }, seeds = { ...(data.seeds || {}) };
  let changed = false;
  for (const p of products) {
    if (p.stock == null) continue;
    if (seeds[p.id] !== p.stock || counts[p.id] == null) { counts[p.id] = p.stock; seeds[p.id] = p.stock; changed = true; }
  }
  return { counts, seeds, changed };
}

export async function getStock() {
  const products = loadProducts();
  const { data } = await readStockFile();
  return sync(data, products).counts;
}

// Safely change stock: fn(counts, products) edits counts in place (or throws).
// Retries if two people change stock at the same moment.
export async function changeStock(fn) {
  const products = loadProducts();
  for (let i = 0; i < 6; i++) {
    const { data, etag } = await readStockFile();
    const s = sync(data, products);
    const result = await fn(s.counts, products);
    try {
      await put(STOCK_PATH, JSON.stringify({ counts: s.counts, seeds: s.seeds, updatedAt: new Date().toISOString() }), {
        access: "public", contentType: "application/json", addRandomSuffix: false, cacheControlMaxAge: 60,
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false })
      });
      return { counts: s.counts, result };
    } catch (e) {
      const clash = e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(String(e && e.message));
      if (!clash) throw e;
      await new Promise(r => setTimeout(r, 120 + Math.random() * 300));
    }
  }
  throw new Error("Stock is busy, please try again.");
}

export async function listOrders(status) {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix: `orders/${status}/`, cursor, limit: 1000 });
    for (const b of page.blobs) {
      try {
        const g = await get(b.url, { access: "public", useCache: false });
        if (g && g.statusCode === 200) out.push({ ...JSON.parse(await new Response(g.stream).text()), _url: b.url, status });
      } catch { /* skip unreadable file */ }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export function saveOrder(status, order) {
  return put(`orders/${status}/${order.ref}.json`, JSON.stringify(order), {
    access: "public", contentType: "application/json", addRandomSuffix: true
  });
}
