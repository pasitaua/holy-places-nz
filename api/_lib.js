// Shared helpers for the reviews, stock and orders APIs. Files starting with "_" are not public endpoints.
import { put, list, del, get, BlobPreconditionFailedError } from "@vercel/blob";
import { readFileSync } from "node:fs";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, hkdfSync } from "node:crypto";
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
        const r = await readBlobText(b.url);
        if (r) out.push({ ...unseal(r.text), _url: b.url, status });
      } catch { /* skip unreadable file */ }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export function saveOrder(status, order) {
  return put(`orders/${status}/${order.ref}.json`, seal(order), {
    access: "public", contentType: "application/json", addRandomSuffix: true
  });
}

// ---------- Customer data (encrypted) ----------
// The Blob store is public-by-link, so anything personal is stored encrypted (AES-256-GCM).
// The key comes from DATA_KEY if set, otherwise from the Blob token. Changing either makes old
// customer data unreadable, so download the customer CSV from /admin.html before rotating them.
const dataKey = () => Buffer.from(hkdfSync("sha256", process.env.DATA_KEY || process.env.BLOB_READ_WRITE_TOKEN, "holy-places-nz", "customer-data-v1", 32));
export function seal(obj) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", dataKey(), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return JSON.stringify({ v: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), ct: ct.toString("base64") });
}
export function unseal(text) {
  const o = JSON.parse(text);
  if (!o || o.v !== 1 || !o.ct) return o; // older plain records
  const d = createDecipheriv("aes-256-gcm", dataKey(), Buffer.from(o.iv, "base64"));
  d.setAuthTag(Buffer.from(o.tag, "base64"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(o.ct, "base64")), d.final()]).toString("utf8"));
}
async function readBlobText(urlOrPath) {
  const g = await get(urlOrPath, { access: "public", useCache: false });
  if (!g || g.statusCode !== 200) return null;
  return { text: await new Response(g.stream).text(), etag: g.blob.etag };
}
export const customerId = email => createHmac("sha256", dataKey()).update(String(email).trim().toLowerCase()).digest("hex").slice(0, 32);

// Customers: customers/<id>.json, one per email address. fn(customer) edits it in place.
export async function upsertCustomer(id, fn) {
  const path = `customers/${id}.json`;
  for (let i = 0; i < 6; i++) {
    const cur = await readBlobText(path);
    const c = cur ? unseal(cur.text) : { id, orders: [], createdAt: new Date().toISOString() };
    fn(c);
    c.updatedAt = new Date().toISOString();
    try {
      await put(path, seal(c), { access: "public", contentType: "application/json", addRandomSuffix: false, cacheControlMaxAge: 60,
        ...(cur ? { ifMatch: cur.etag } : { allowOverwrite: false }) });
      return c;
    } catch (e) {
      const clash = e instanceof BlobPreconditionFailedError || /already exists|precondition/i.test(String(e && e.message));
      if (!clash) throw e;
      await new Promise(r => setTimeout(r, 120 + Math.random() * 300));
    }
  }
  throw new Error("Customer record is busy, please try again.");
}
export async function listCustomers() {
  const out = [];
  let cursor;
  do {
    const page = await list({ prefix: "customers/", cursor, limit: 1000 });
    for (const b of page.blobs) {
      try { const r = await readBlobText(b.url); if (r) out.push(unseal(r.text)); } catch { /* skip unreadable */ }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}
export const deleteCustomer = id => del(`customers/${id}.json`);

// ---------- Welcome codes (10% off a first order, from the email sign-up pop-up) ----------
// codes/<CODE>.json { customerId, createdAt, used, usedRef }. No personal details in here.
const codePath = code => `codes/${code}.json`;
export const normCode = c => String(c || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24);
export function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I
  return "WELCOME-" + Array.from(randomBytes(5), b => abc[b % abc.length]).join("");
}
export async function readCode(code) {
  code = normCode(code); if (!/^WELCOME-[A-Z0-9]{5}$/.test(code)) return null;
  const r = await readBlobText(codePath(code)).catch(() => null);
  return r ? { ...JSON.parse(r.text), code, etag: r.etag } : null;
}
export const createCode = (code, customerId) => put(codePath(code), JSON.stringify({ customerId, createdAt: new Date().toISOString(), used: false }),
  { access: "public", contentType: "application/json", addRandomSuffix: false, allowOverwrite: false, cacheControlMaxAge: 60 });
// Mark a code used (or unused again). Returns false if it was already in that state or someone else changed it first.
export async function setCodeUsed(code, used, ref) {
  const c = await readCode(code);
  if (!c || c.used === used) return false;
  const { etag, code: _, ...data } = c;
  try {
    await put(codePath(c.code), JSON.stringify({ ...data, used, usedRef: used ? ref : undefined, usedAt: used ? new Date().toISOString() : undefined }),
      { access: "public", contentType: "application/json", addRandomSuffix: false, ifMatch: etag, cacheControlMaxAge: 60 });
    return true;
  } catch (e) { return false; }
}
