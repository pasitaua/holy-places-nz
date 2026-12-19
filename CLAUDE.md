# Holy Places NZ – notes for updates

Live site: https://www.holyplaces.co.nz (also https://holy-places-nz.vercel.app; Vercel deploys every push to `main`; no build step).

The same catalogue also exists as a Claude page: https://claude.ai/artifact/1tPxfggJwUF3TRGcP85YAi
(a single-file version with the product list inline). The owner also gets a standalone
`holy-places-nz.html` with photos embedded. Keep all three in step when prices or products change (the Claude page and HTML file show the products.js stock numbers, not live ones).

- Prices, Christmas specials and product details: `products.js`
- Stock is live (website only): `/api/stock` keeps the real numbers in Vercel Blob (`stock/stock.json`). When a customer taps Send order, `/api/order` reserves the pieces (stock drops at once, no overselling) and gives an order number (HP-12345) that goes into the WhatsApp/email message. The owner taps Paid or Cancel order (puts stock back) under Orders in `/admin.html`, and can set numbers under Stock. The `stock` value in products.js is the starting number: changing it there resets the live number to it; otherwise orders and admin changes are kept. Orders and the customer database (`customers/<id>.json`, one per email) are stored encrypted (AES-256-GCM, key from `DATA_KEY` or the Blob token; rotating the token makes old data unreadable, so download the CSV first). Admin shows full contact details on orders and has a Customers tab (stats, CSV export, email-list toggle, delete). Marketing emails only to customers who ticked the checkout opt-in (NZ Unsolicited Electronic Messages Act); send through an email service with unsubscribe, e.g. import the "email list" CSV into Mailchimp or MailerLite. If storage is unreachable the order still sends, just without reserving.
- Design, cart and checkout: `index.html`
- Christmas specials end automatically after 25 Dec 2026 NZ time (`SALE_ENDS` in `index.html`).
- January special (`PROMO` in index.html): 26 Dec 2026 – 31 Jan 2027 NZ time, the 5 Pack Key Tags are $10 with each temple (one per temple). Starts and ends automatically. Temples are $129 normal price from 26 Dec.
- Shipping is charged per piece: NZ Post price + $3 packaging + $1 printing. North Island $16.90, South Island $29 (26x25x25 cm box), key tags $9.60 (XS bag, via `shipRates` in products.js), but free when the order also has a temple or figure (`freeWithBox`).
- Checkout suggests the key tags (`ADDON` in index.html) as a card under the cart lines, hidden if already in the cart or sold out. Overseas is quoted. Cash is pick-up only.
- Reviews (website): customers tick one or more pieces they bought, add a rating, comment and up to 3 photos on `#review` -> `/api/reviews` saves them as pending in Vercel Blob -> the owner approves or deletes them at `/admin.html` (password = `ADMIN_PASSWORD` env var in Vercel) -> approved reviews load from `/api/reviews`. Surnames are never published. If Blob is not connected the form falls back to WhatsApp.
- Reviews (Claude page / HTML file): no backend there, so the form sends to WhatsApp; approved ones can also be added by hand to `REVIEWS` in products.js. Never add made-up reviews.
