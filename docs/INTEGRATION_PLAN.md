# Integration plan: 3D viewer + virtual try-on in one site

**Goal.** Combine this project (the 3D viewer / AR studio) with the separately
built virtual try-on into one product, in the style of
[Fibbl](https://fibbl.com/): a brand adds its products once, and each product
page on the brand's shop shows **View in 3D**, **View in AR** and **Try on**
from the same 3D asset.

This document covers what Fibbl does, where the two codebases stand, the target
architecture, the decisions to make with the try-on developer, and the steps in
order.

---

## 1. What Fibbl does (the reference)

From fibbl.com:

| Area | Fibbl |
|---|---|
| Experiences | 3D viewer, AR, virtual try-on |
| Content | Packshots, AI images built on the 3D model, product video / dynamic ads |
| B2B | "DigitalSamples": digital colourways and shareable 3D links for buyers |
| Categories | Footwear and bags first; also headwear, gloves, accessories |
| Integration | The brand **adds one script** to its shop; products that have 3D content then show the experiences automatically. Works with Shopify, WooCommerce, Magento, BigCommerce and others. |
| Assets | Fibbl scans physical products, builds the 3D assets, and manages and distributes them from one platform. **One asset feeds every channel.** |

The key ideas to copy: **one product, one asset, many experiences**, and
**one embed script** for the brand's shop.

---

## 2. Where we are

| | 3D viewer (this repo) | Virtual try-on (other developer) |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite, `model-viewer` | *to confirm* |
| 3D / tracking | `model-viewer` (three.js), WebXR, Scene Viewer, Quick Look | *to confirm* (e.g. MediaPipe, 8th Wall, Banuba, DeepAR, custom three.js) |
| Backend | Express publish API; S3 for published files; DynamoDB for settings | *to confirm* |
| Accounts | **Browser-only mock** (localStorage) — must be replaced | *to confirm* |
| Asset format | GLB in, GLB per variant out (+ AR copies, USDZ export) | *to confirm* (try-on usually needs a specially aligned / rigged model) |
| Public output | Shareable product page `/:username/:project`, iframe embed `?embed=true`, QR to AR | *to confirm* |

The 3D viewer side is functionally complete for publishing and viewing. Its main
gap for a combined product is a **real backend** for accounts, brands, products
and projects (today only published files live in the cloud).

---

## 3. Target architecture

```
                         ┌──────────────────────────────────────────┐
  Brand team ───────────►│  Studio (one web app, one sign-in)        │
                         │  • Products & SKUs  • 3D editor (this repo)│
                         │  • Try-on setup     • Analytics            │
                         └───────────────┬──────────────────────────┘
                                         │  REST / GraphQL API (one backend)
                         ┌───────────────▼──────────────────────────┐
                         │  Platform API (Node)                       │
                         │  auth · brands · products · assets ·       │
                         │  publishing · embed config · analytics     │
                         ├───────────────┬──────────────────────────┤
                         │  Database      │  Storage + CDN            │
                         │  (Postgres or  │  S3 + CloudFront (HTTPS)  │
                         │   DynamoDB)    │  GLB, AR copies, USDZ,    │
                         │                │  try-on assets, images    │
                         └───────────────┴──────────────┬───────────┘
                                                         │
  Shopper on the brand's shop ◄── embed.js (one script) ─┘
     product page shows: [ View in 3D ] [ View in AR ] [ Try on ]
     • 3D / AR  → this repo's viewer (published page, iframe or web component)
     • Try on   → the try-on module, same product record, its own asset
```

### Core data model (shared by both teams)

```
Brand ──< Product (SKU, name, category, dimensions)
             ├──< Variant (colourway, swatch, price link)
             └──< Asset
                   • type: viewer-glb | ar-glb | usdz | tryon | image
                   • per variant, URL on the CDN, file hash, status
             └── ExperienceConfig
                   • viewer settings  (today's project.json from this repo)
                   • try-on settings  (from the try-on module)
                   • enabled: { viewer, ar, tryon }
```

Today's `project.json` becomes the **viewer settings** of a product. The try-on
module stores its own settings next to it. Both read the same product,
variants and source 3D file.

### One embed script

```html
<script src="https://cdn.supermajor.app/embed.js" data-brand="BRAND_KEY" async></script>
<div data-supermajor-product="SKU-123"></div>
```

`embed.js` looks up the SKU, then shows only the buttons that product has
content for. **View in 3D** and **View in AR** open this repo's viewer (iframe of
the published page with `?embed=true`, already supported). **Try on** opens the
try-on module. Later: Shopify / WooCommerce apps that insert the script
automatically.

---

## 4. Questions to settle with the try-on developer first

1. **Stack:** framework and build tool? (Same React + Vite + TypeScript makes a
   single app easiest.)
2. **Tracking:** which library (foot, face, hand, body)? Does it need a licence
   key, a camera, HTTPS?
3. **Assets:** what does try-on need from a 3D file — scale, orientation,
   origin, separate parts, rigging, a lower-poly version? Can it be generated
   from the same GLB the viewer uses?
4. **Backend:** does try-on have its own server, database, accounts, storage?
5. **Categories:** which product types does try-on support (shoes, glasses,
   watches, bags)?
6. **Hosting and domains:** where does it run today?

The answers decide between the two integration options below.

---

## 5. Integration options

| | **A. One app (recommended if both are React)** | **B. Separate apps behind one shell** |
|---|---|---|
| How | Move try-on into this repo as a module (`src/tryon/`) with its own routes; share sign-in, product data, storage | Keep two deployments; a shared header and the embed script link between them; shared sign-in via a common auth provider |
| Pros | One login, one deploy, shared components and asset pipeline | Fastest to start; teams stay independent |
| Cons | Needs both codebases on the same stack; a merge effort up front | Two deploys, duplicated UI, cross-domain auth to manage |

Either way, the **backend, data model, storage and embed script are shared**.

---

## 6. Step-by-step plan

### Phase 0 — Security and housekeeping (before anything else)
1. **Rotate the AWS access key** used so far: it has been in a frontend `VITE_`
   variable (bundled into public JavaScript) and in shared text files.
2. Remove the browser-side AWS keys; publish only through the server API.
3. Put the site behind **HTTPS** (CloudFront in front of S3, or the Node service
   on a host with TLS) — needed for camera access (try-on) and WebXR AR.
4. Both codebases in GitHub, with protected `main`, pull requests and CI
   (`npm run build`, tests).

### Phase 1 — Shared backend and accounts
1. Choose the auth provider (e.g. Amazon Cognito, Auth0, or own JWT auth) and
   replace this repo's browser-only accounts (`src/services/db`,
   `src/services/api`) with real API calls. The page and role structure already
   exists (Super Admin / Admin / User), so mostly the data source changes.
2. Build the **Platform API**: brands, users, products, variants, assets,
   experience configs, publishing. Start from the existing `server/` (Express,
   S3 client, publish endpoints).
3. Database for products and projects (Postgres via RDS, or DynamoDB to match
   what's already used).
4. Move the editor's project list from the browser to the API (today it's
   `localStorage` + IndexedDB, with autosave).

### Phase 2 — One product, one asset pipeline
1. Product page in the studio: create a product, add variants, upload the
   source 3D file once.
2. Asset pipeline (server side): from the source GLB, produce the viewer GLB per
   variant (already done in the browser at publish), the AR copy and USDZ
   (already supported), and the **try-on asset** (whatever step 4.3 decides).
3. Store all assets under one product folder on S3 / CloudFront.

### Phase 3 — Bring in try-on
1. Integrate the try-on module (option A or B above) so it reads the product
   and its try-on asset from the Platform API.
2. Add a **Try on** tab or toggle in the studio next to the 3D editor, for
   per-product try-on settings.
3. Add **Try on** to the public product page next to **View in your room**.

### Phase 4 — Embed script and shop integrations
1. `embed.js`: brand key + SKU → buttons → viewer / AR / try-on in an overlay or
   iframe. Respect allowed domains (the viewer already has a domain allowlist).
2. Shopify app (then WooCommerce, Magento, BigCommerce): installs the script,
   maps shop products to SKUs.
3. Analytics: views, AR opens, try-on sessions, time spent (the viewer already
   records published-link visits locally; move this to the API).

### Phase 5 — Content features (later, as Fibbl)
- Packshots and turntable videos from the 3D model (the editor already makes
  screenshots and turntable videos).
- Shareable B2B sample links and digital colourways (variants already exist).
- AI product images from the 3D model.

---

## 7. Suggested order of work for the two developers

| Week | 3D viewer developer | Try-on developer |
|---|---|---|
| 1 | Phase 0 (keys, HTTPS, CI); write the API contract for products/assets | Answer section 4; document try-on asset needs |
| 2–3 | Phase 1: auth + Platform API + database; move projects off the browser | Adapt try-on to read products/assets from the API contract |
| 4 | Phase 2: asset pipeline (viewer, AR, USDZ) | Try-on asset generation step |
| 5 | Studio product pages; viewer reads from the API | Try-on module inside the studio / public page |
| 6 | `embed.js` with View in 3D / AR / Try on; staging on HTTPS | Joint testing on real phones (Android + iPhone) |
| 7+ | Shopify app, analytics | Category expansion, performance |

Timings are rough and depend on the answers in section 4.

---

## 8. What is already reusable from this repo

- Publishing pipeline: baked GLB per variant, AR-sized copies, content hashing,
  S3 folder layout, `project.json` format (`src/services/publishService.ts`).
- Public product page with AR on every platform, QR hand-off, iframe embed and
  domain allowlist (`src/pages/common/PublishedModelPage.tsx`).
- 3D editor: materials, variants, hotspots, environments, export to GLB / glTF /
  USDZ / OBJ / STL.
- AR capability detection and Scene Viewer / Quick Look hand-off
  (`src/services/ar/`).
- Role-based app shell and dashboards (Super Admin / Admin / User).
