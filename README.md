# ShopSimple AI

ShopSimple AI is a solo hackathon prototype for first-time and infrequent online shoppers in Malaysia. It helps people find a product, understand the total price, and complete an order without learning a complex set of marketplace menus.

## Run locally

Use Node.js 22.13 or newer. This project was verified on Node.js 26.

```sh
npm ci
npm run dev
```

Open [ShopSimple AI](http://localhost:4173). For the production build, run `npm run build` followed by `npm start`.

The app creates a private demo profile automatically. It includes a sample Kuala Lumpur address and confirmed, shipped and delivered orders. The server stores that profile, cart, orders and events in `.shop-data/store.sqlite`. A separate browser profile or private window gets its own demo data. Use sample address details when demonstrating checkout.

## Try the demo

1. Use **Headphones under RM100** or enter *I need wireless headphones for studying below RM100*. The match page shows three products with relevant prices, benefits and trade-offs.
2. Select **Compare** on two items. Open the comparison tray to see battery life, connection type and other differences.
3. Open **StudySound H20**. Its charcoal SKU costs **RM89.00**, with an estimated **RM84.00** after standard Peninsular Malaysia delivery and two eligible discounts. The replacement cable is available as a separate RM2.90 variation.
4. Add a variation to the cart. Review items, choose delivery, choose a demo payment method, and confirm.
5. Enter *Where is my parcel?* to open the most recent active order. Edit a profile or try a simulated cancellation or return from **My orders**.
6. For conventional shopping, open **Browse**, choose a category and buy through the same cart and checkout. For Bahasa Melayu, try *Saya nak beli kasut bawah RM80*.

## Architecture

- **Storefront** — React, TypeScript, Vite, Lucide and responsive CSS. The frontend renders catalogue, search, comparison, cart, checkout, confirmation, orders, account and help routes.
- **Data and sessions** — A Node HTTP API and SQLite store seed 43 fictional products across three categories. SQLite stores structured catalogue records, SKU stock, voucher rules, demo user profiles, cart lines, orders, status events, simulated payments and analytics. An HTTP-only cookie scopes private reads and writes to the current demo session.
- **Intent-to-action** — Common English and Bahasa Melayu requests work locally. An optional server-side model classifies intent and extracts constraints. The server validates its structured output and allows only the registered application actions. The catalogue filters by stock, budget and required attributes before ranking. Review highlights, trade-offs and comparisons use seeded records.
- **TruePrice and checkout** — The server calculates integer-sen totals, SKU pricing, regional shipping, minimum spends, caps and compatible voucher combinations. Checkout revalidates the cart and quoted price in a transaction, creates one order per submission key and updates availability within the demo account.
- **Analytics** — The Account page exports session event data as JSON. It includes shopping, checkout, tracking and back-navigation events. Task measurements include elapsed time and interaction counts. Raw shopping queries and profile fields are excluded from analytics.

## Environment

All settings are optional. Copy `.env.example` to `.env` to configure them.

| Variable | Purpose |
| --- | --- |
| `AI_API_KEY` | Server-only credential for the optional intent model |
| `AI_MODEL` | Model name configured by the provider |
| `AI_ENDPOINT` | OpenAI-compatible chat completions endpoint |
| `PORT` | Defaults to 4173 |
| `HOST` | Defaults to 127.0.0.1 |
| `SHOP_DB` | SQLite file path or `:memory:` for disposable data |

The default runs locally without credentials. A configured provider receives the search text for intent parsing. Failed, invalid or timed-out responses fall back to the local parser. Keep the credential in a server environment variable.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Run the rendered browser checks with the app running at port 4173.

```sh
npm run test:browser
```

On macOS, the browser script uses installed Google Chrome. On other systems install Playwright Chromium with `npx playwright install chromium`, or set `CHROME_PATH` to a compatible browser executable. Use `TEST_URL` to test a different local URL or `TEST_SCREENSHOTS` to write screenshots to a directory. The test completes simulated orders in fresh browser contexts.

## Demo scope and next steps

- The local SQLite build keeps installation and demonstration self-contained. Live identity login, hosting and a shared production database are future integrations. Deploy the current build to a Node host with persistent disk when data needs to survive restarts.
- Checkout, payment, delivery, inventory, returns and cancellations are simulated. Product data, sellers, reviews, ratings and images are illustrative. Some similar listings share representative product photos.
- The interface is in English. Local intent parsing supports common English and Bahasa Melayu shopping requests. Unfamiliar phrasing may require using the catalogue filters or configuring a model.
- The hosted AI adapter has fallback tests. Live-provider behaviour needs testing with a configured account.
- Use the event log for future usability studies. This prototype makes no claims about measured improvements.

## Image assets

The built-in image generation tool produced [the hero photo](public/hero.jpg) and the [product category photos](public/products/). The hero prompt requested a photorealistic graphite wireless headset on a lavender display plinth with a cream earbud case and canvas bag. The product prompt requested a 4×3 contact sheet with neutral studio lighting and one unbranded product per cell, covering headphones, shoes, lamps, bags, laptops, earbuds, chairs, bottles, mugs, speakers, shirts and baskets.

The headphone comparison photos use a 3×2 studio contact sheet with five distinct over-ear designs and one separate 3.5 mm replacement cable.
