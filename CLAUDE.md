# Holy Places NZ – notes for updates

Live site: https://www.holyplaces.co.nz (also https://holy-places-nz.vercel.app; Vercel deploys every push to `main`; no build step).

The same catalogue also exists as a Claude page: https://claude.ai/artifact/1tPxfggJwUF3TRGcP85YAi
(a single-file version with the product list inline). The owner also gets a standalone
`holy-places-nz.html` with photos embedded. Keep all three in step when prices, stock or products change.

- Prices, Christmas specials, stock and product details: `products.js`
- Design, cart and checkout: `index.html`
- Christmas specials end automatically after 25 Dec 2026 NZ time (`SALE_ENDS` in `index.html`).
- Shipping is charged per piece; cash is pick-up only.
