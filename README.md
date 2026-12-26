<div align="center">

<img src="preview.svg" alt="PriceMemory preview: basket inflation, a shrinkflation alert, and a unit-price chart" width="760">

# PriceMemory

**Remember what things used to cost.**

![PWA](https://img.shields.io/badge/PWA-installable-0b1020?style=flat-square)
![Offline](https://img.shields.io/badge/offline-after_first_load-067647?style=flat-square)
![EN / فارسی](https://img.shields.io/badge/EN_%2F_%D9%81%D8%A7%D8%B1%D8%B3%DB%8C-bilingual-b45309?style=flat-square)
![MIT](https://img.shields.io/badge/license-MIT-475467?style=flat-square)

[Live app](https://cwrk43.github.io/pricememory/) · [All tools & guides](https://cwrk43.github.io/) · [فارسی](README.fa.md)

</div>

PriceMemory is a personal price memory that lives on your phone. Every time you
buy something, note the price and the package size. Over time, PriceMemory
shows you the honest unit price, warns you when a package quietly shrinks
while the price stays the same, and tells you how much *your* basket of
groceries has inflated — not the official statistic, yours.

There are no store APIs, no accounts, and no feeds. Every price is one you
entered yourself, and every byte stays on your device.

## Features

- **Bilingual English / Persian (فارسی)** — switch with the **EN / فارسی**
  selector in the header. Persian is fully right-to-left with Persian digits
  and calendar dates. The first visit follows your browser language
  (`fa` → Persian, otherwise English); your choice is remembered in its own
  storage key and never changes your purchases, basket, or currency.
- **Record purchases** — product, optional brand and store, price, quantity
  amount + unit (`g`, `kg`, `ml`, `L`, `pcs`), and date. Currency symbol/code
  is selectable and remembered.
- **Honest unit prices** — every purchase is normalized to a standard unit
  price (per kg, per L, or per piece, plus per 100 g / 100 ml), so a 450 g bag
  and a 1 kg bag can finally be compared fairly.
- **Change vs. previous purchase** — each product shows its latest price,
  unit price, and the percentage *unit-price* change (▲ / ▼) against the
  previous purchase (so a smaller pack at the same price correctly shows as
  an increase), with a full purchase history you can expand and prune entry
  by entry.
- **Shrinkflation alerts** — when the same product + brand comes in a smaller
  package than the previous purchase while the price stays the same or rises,
  PriceMemory flags it clearly: old size → new size, and what that did to the
  unit price.
- **Personal basket inflation** — a fixed basket of one standard unit
  (1 kg / 1 L / 1 pc) of each product, priced at its earliest vs. latest unit
  price. Tick “In basket” to choose your own basket, or let it use every
  product you have bought at least twice automatically. A per-product
  breakdown shows who is driving the increase.
- **Unit-price charts** — a small inline chart of a product's unit price over
  time, once it has at least two purchases in the same quantity type.
- **Search, filter, sort** — find products by name, brand, or store; sort by
  most recent, biggest increase, biggest decrease, or name.
- **Export / import JSON** — back up or move your data as a plain JSON file,
  including your basket selection and currency. Imports merge into existing
  data and de-duplicate by entry id, so re-importing your own backup does
  not double your purchases.
- **Demo data** — one tap loads clearly labelled fictional sample purchases
  (including two shrinkflation cases) so you can explore before entering
  your own. Delete them like any other entry, or clear all data.
- **Installable PWA, offline-capable** — install it to your home screen;
  after the first load it works fully offline. Vanilla HTML/CSS/JS, zero
  dependencies, zero external requests (no CDNs, no web fonts).

## Privacy

PriceMemory is on-device only:

- Your purchases, settings, basket selection, and language choice are stored
  in your browser's `localStorage` on your own device.
- The only network requests are loading (and checking for updates to) the
  app's own files from wherever you opened it. Your price data is never sent
  anywhere — there is no account, no analytics, and no tracking.
- Export is a file you save yourself; import reads a file you choose.
- Clearing your browser's site data deletes your PriceMemory data, and
  browsers can also evict site storage under storage pressure (installing the
  app makes eviction much less likely). Export a backup if it matters to you.
- One honest caveat of browser storage: `localStorage` is scoped to an
  *origin*, not a path. If you host PriceMemory on a shared origin such as
  `yourname.github.io/pricememory/`, other pages you publish on that same
  origin could technically read the same storage. Nothing is sent to them,
  but do not publish code you do not trust on the same origin.

## Install

PriceMemory is a Progressive Web App. Open it in a modern browser, then:

- **Android / Chrome:** tap **Install app** when offered, or use the browser
  menu → *Add to Home Screen* / *Install app*.
- **iPhone / Safari:** tap Share → *Add to Home Screen*.
- **Desktop / Chrome or Edge:** use the install icon in the address bar, or
  the in-app **Install app** button when it appears.

After the first load, the app shell is cached and PriceMemory works offline.
When you are online it checks for a newer version of its own files, so
updates arrive on the next load without touching your data.

## Run locally

No build step and no dependencies — it is plain HTML, CSS, and JavaScript.

```sh
git clone <this-repo>
cd pricememory
python3 -m http.server 8000
# open http://localhost:8000
```

Any static file server works. (Opening `index.html` directly as a file also
runs the app, but service workers — and therefore offline/install support —
require `http://` or `https://`, so use a server to test those.)

## Tests

The pure logic (unit-price normalization, shrinkflation detection, basket
inflation, grouping, sorting, import sanitizing) is covered by Node's built-in
test runner — no packages to install:

```sh
node --test tests/logic.test.js tests/i18n.test.js
node --check app.js
node --check sw.js
```

## How it works

| File | Purpose |
| --- | --- |
| `index.html` | App shell and accessible, mobile-first UI |
| `styles.css` | All styling (system fonts, no external assets) |
| `app.js` | Pure price logic + browser UI; logic is exported for Node tests |
| `manifest.webmanifest` | PWA manifest (standalone, relative scope/start URL) |
| `sw.js` | Network-first service worker with cache fallback for offline use |
| `icon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | App icons (SVG + PNG for install prompts and iOS) |
| `preview.svg` | README illustration |
| `tests/logic.test.js` | Node tests for the pure logic |
| `tests/i18n.test.js` | Translation-coverage and English/Persian UI tests |
| `README.fa.md` | Persian README |

Deployment to GitHub Pages is wired up in `.github/workflows/pages.yml`: it
runs the tests, stages only the app shell files, and deploys them with
`actions/upload-pages-artifact` + `actions/deploy-pages`. Enable Pages with
“GitHub Actions” as the source in the repository settings. All asset paths
are relative, so the app works unchanged under a project subpath such as
`/pricememory/`.

## Roadmap

- Barcode-free quick entry: duplicate a previous purchase in one tap
- Price-per-100 g sorting across different products in the same category
- Optional categories (food, household, …) with per-category basket inflation
- A “best price seen” badge per product, with store and date
- CSV export alongside JSON

Ideas and bug reports are welcome via issues.

## License

[MIT](LICENSE) © CWRK43
