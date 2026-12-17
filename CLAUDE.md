# Holy Places NZ – notes for updates

Live site: https://www.holyplaces.co.nz (also https://holy-places-nz.vercel.app; Vercel deploys every push to `main`; no build step).

The same catalogue also exists as a Claude page: https://claude.ai/artifact/1tPxfggJwUF3TRGcP85YAi
(a single-file version with the product list inline). The owner also gets a standalone
`holy-places-nz.html` with photos embedded. Keep all three in step when prices, stock or products change.

- Prices, Christmas specials, stock and product details: `products.js`
- Design, cart and checkout: `index.html`
- Christmas specials end automatically after 25 Dec 2026 NZ time (`SALE_ENDS` in `index.html`).
- Shipping is charged per piece: NZ Post price + $3 packaging + $1 printing. North Island $16.90, South Island $29 (26x25x25 cm box), key tags $9.60 (XS bag, via `shipRates` in products.js). Overseas is quoted. Cash is pick-up only.
- Reviews (website): customers tick one or more pieces they bought, add a rating, comment and up to 3 photos on `#review` -> `/api/reviews` saves them as pending in Vercel Blob -> the owner approves or deletes them at `/admin.html` (password = `ADMIN_PASSWORD` env var in Vercel) -> approved reviews load from `/api/reviews`. Surnames are never published. If Blob is not connected the form falls back to WhatsApp.
- Reviews (Claude page / HTML file): no backend there, so the form sends to WhatsApp; approved ones can also be added by hand to `REVIEWS` in products.js. Never add made-up reviews.
