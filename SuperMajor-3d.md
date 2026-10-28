# SuperMajor-3d

A web studio for turning a product's 3D file into an interactive product page:
brands upload a `.glb`, set up how it looks (lighting, materials, colour
variants, hotspots), publish it, and share a link or QR code. Shoppers then turn
the product in 3D on any device and place it in their room with AR.

This repository is the **3D viewer** half of the Super Major platform. A virtual
try-on is being built separately; the plan for combining the two into one site
(in the style of [Fibbl](https://fibbl.com/)) is in
[Part 2 — Integration plan](#part-2--integration-plan-3d-viewer--virtual-try-on) below.

---

## Contents

1. [What it does](#what-it-does)
2. [Tech stack](#tech-stack)
3. [Project structure](#project-structure)
4. [Frontend](#frontend)
5. [Backend](#backend)
6. [End-to-end flow](#end-to-end-flow)
7. [Storage layout (S3)](#storage-layout-s3)
8. [Running locally](#running-locally)
9. [Deploying](#deploying)
10. [Configuration](#configuration)
11. [Testing](#testing)
12. [Known limitations](#known-limitations)
13. [Part 2 — Integration plan](#part-2--integration-plan-3d-viewer--virtual-try-on)

---

## What it does

| For | What they get |
|---|---|
| **Brands (editors)** | A 3D studio: import a model, set the scene, materials, colour variants, hotspots and animation, check AR readiness, keep version history, export files, and publish. |
| **Shoppers (public)** | A product page with the 3D model, colour swatches, real dimensions and a **View in your room** button that opens AR on Android and iPhone. A QR code takes desktop visitors to their phone. |
| **Admins** | User, role, project and audit-log management (Super Admin and Admin dashboards). |

---

## Tech stack

| Layer | Technology |
|---|---|
| UI | React 18, TypeScript, React Router 7, Vite 5 |
| 3D | [`@google/model-viewer`](https://modelviewer.dev/) 4 (three.js under the hood) |
| AR | WebXR (Android Chrome over HTTPS), Google Scene Viewer (Android), Apple AR Quick Look (iPhone/iPad) |
| 3D processing | `@gltf-transform/*` + `meshoptimizer` (AR-sized copies), three.js exporters (GLB / glTF / USDZ / OBJ / STL) |
| Backend | Node.js + Express (`server/`) |
| Cloud | AWS S3 (published files), DynamoDB (workspace settings) |
| Icons | `lucide-react` |

---

## Project structure

```
.
├── index.html                 Vite entry (loads model-viewer from a CDN, bundled copy as fallback)
├── vite.config.ts             Dev server, /api proxy, "mobile" mode with HTTPS for phone testing
├── public/                    Static files (sample models, auth background)
├── server/                    Express backend (publish API, settings API, serves dist/ in production)
│   ├── index.js               Routes
│   ├── s3.js, dynamo.js       AWS clients
│   ├── env.js                 Loads server/.env and ./.env
│   └── scripts/               One-off maintenance scripts (S3 CORS, owner backfill)
├── src/
│   ├── App.tsx                All routes
│   ├── main.tsx               Boot, model-viewer loading, stale-deploy reload
│   ├── pages/
│   │   ├── studio/            The editor / workspace (StudioWorkspacePage)
│   │   ├── common/            Published product page, AR product experience, profile, settings
│   │   ├── auth/              Sign in, sign up, verify email, MFA, password reset
│   │   ├── admin/, superAdmin/, user/
│   ├── components/
│   │   ├── editor/            Editor UI: header, main menu, 3D stage, left panel, right-panel inspectors
│   │   ├── ar/                AR placement, room-fit check, measurement overlays
│   │   ├── common/, layout/, shell/, auth/, modals/, preview/, views/, icons/
│   ├── services/
│   │   ├── publishService.ts  Publishing (local-first, then S3), reading published projects
│   │   ├── modelExport.ts     Export to GLB / glTF / USDZ / OBJ / STL
│   │   ├── ar/                AR capability detection, Scene Viewer hand-off, AR copies, fit check
│   │   ├── api/, db/          Users, roles, sessions, audit (currently a browser-side store — see limitations)
│   │   ├── aws/               S3 / DynamoDB helpers and settings
│   │   └── animation/         Turntable and video export
│   ├── state/store.tsx        App state: projects, models, archive, environments, defaults
│   ├── utils/                 Materials, variants, snapshots, scene defaults, hotspots, etc.
│   ├── styles/                global.css, published-product.css, auth.css, ar-experience.css
│   └── types/
└── docs/
    └── INTEGRATION_PLAN.md    Plan for merging with the virtual try-on (also Part 2 of this file)
```

---

## Frontend

### Routes

| Path | Page | Access |
|---|---|---|
| `/login`, `/signup`, `/create-account`, `/verify-email`, `/forgot-password`, `/reset-password`, `/mfa-verify` | Authentication | Public |
| `/projects`, `/studio` | Workspace and editor (`?mode=editor&projectId=…&modelId=…`) | Signed in |
| `/:username/:projectSlug` | **Published product page** (the shareable link) | Public |
| `/v/:id`, `/e/:id`, `/published/:id`, `/experience/:id` | Older / embed forms of the published page (`?embed=true` for iframes) | Public |
| `/try/:productId`, `/try/p/:pubId` | AR product experience: furniture placement and appliance fit check | Public |
| `/super-admin/*`, `/admin/*` | Dashboards, users, roles, projects, audit logs, settings | Role-based |
| `/profile`, `/settings` | Account and workspace settings | Signed in |

After sign-in, Super Admins land on `/super-admin/dashboard`, Admins on
`/admin/dashboard`, and everyone else in the editor on a new project.

### The editor (`src/pages/studio`, `src/components/editor`)

- **Import** a `.glb` / `.gltf` (drag and drop or the main menu). New models
  start with the default look: the *Studio* photographed HDR environment, a soft
  contact shadow and a white studio backdrop.
- **3D stage**: orbit / pan / zoom, fading grid, an orientation gizmo
  (X / Y / Z, click to look along an axis, drag to orbit) with vertex / triangle /
  mesh counts, *Fit view*, screenshots, turntable video recording, dimensions.
- **Right panel inspectors**: Scene (library of 57 environments — 49 photographed HDRIs and 8 lighting presets — background,
  ground, shadow, exposure), Lights, Views, **Variants** (each with its own
  scene, materials, hidden parts, camera and an automatic white-background preview
  image), **Materials** (PBR colour, roughness, metalness, textures), **Hotspots**
  (labels, text, images, buttons), Animation, AR settings, Version history, Share.
- **Main menu**: Back to Workspace, Version History, Edit (undo, redo, rename,
  duplicate, archive/unarchive), **Export** (GLB, glTF, USDZ, OBJ, STL with texture
  size, quality, selection-only, UV-map and hidden-object options), Import,
  Settings (scene, toolbar, autosave, category), Help (shortcuts).
- **Autosave** (on by default) records automatic versions; edits are always kept
  in the browser. With autosave on, leaving the editor saves without asking.

### The published product page (`src/pages/common/PublishedModelPage.tsx`)

- Product layout: title, dimensions, 3D model on a white studio backdrop, colour
  swatches, **View in your room**. Desktop puts the model left and details right.
- Shows exactly what was published: environment, background, materials, hidden
  parts, hotspots, variants (each with its own settings) and the model's own
  animation. Untouched old defaults are shown with the current default look.
- The model always turns around its own centre (no pan, no tap-to-recentre).
- **AR**:
  - Android without WebXR (always the case on `http://`): opens **Google Scene
    Viewer** directly, using a lighter AR copy for heavy models. If the AR viewer
    doesn't open or closes straight away, the page offers alternatives (Google
    Play Services for AR route, update link, copy link).
  - Android Chrome over HTTPS with WebXR: AR inside the page.
  - iPhone / iPad: **AR Quick Look**.
  - Desktop: a QR code that opens the page on a phone straight in AR.
- Signed-in owners get a desktop-only arrow back to the project in the editor.

### Other

- `ProductExperiencePage` (`/try/...`): furniture placement and appliance
  "will it fit" check with measurements (WebXR hit-test).
- Large page chunks reload automatically when a new deploy replaced them
  (`utils/chunkReload.ts`).

---

## Backend

`server/index.js` — Express. It holds the AWS credentials so the browser does
not have to, and in production it also serves the built frontend from `dist/`
(one deployment, same origin, no CORS).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Readiness: `{ configured }` |
| GET / POST | `/api/workspace-settings` | Workspace settings (DynamoDB, file fallback in `server/data/`) |
| POST | `/api/publish/:projectId/asset` | Upload one file (multipart `file` + `hash`); skipped when unchanged |
| POST | `/api/publish/:projectId` | Write the project's `project.json` and update the index |
| GET | `/api/published/:id` | Return a published `project.json` (by project id, model id or `username/slug`) |
| `*` | everything else | `dist/index.html` (single-page app) |

**Static hosting without the server.** The app also runs from a plain S3 static
website. Publishing then uploads straight from the browser to the S3 bucket, and
the published page reads `project.json` directly from S3 (it skips `/api` on
static hosting).

Maintenance scripts (dry run by default, `--apply` to write):

```bash
npm run s3:cors                 # apply the bucket CORS rules
npm run s3:backfill-owners      # record which user folder each owner uses
```

---

## End-to-end flow

```
 Brand (editor)                         Cloud                         Shopper
 ──────────────                         ─────                         ───────
 1. Sign in  ──► editor, new project
 2. Import .glb ──► stored in the browser (IndexedDB); default look applied
 3. Edit scene / materials / variants / hotspots   (autosaved in the browser)
 4. Publish ─┬─► saved locally at once (link works immediately on this device)
             └─► uploaded in the background:
                  • default.glb + one GLB per variant, materials baked in
                  • AR-sized copies for heavy models (Scene Viewer limits)
                  • preview / material / hotspot images
                  • project.json (every setting) ─────────► S3 bucket
                  • projects/index.json (slug → folder)
 5. Share link  /:username/:projectSlug   or QR code  ──────────────►  6. Opens the link
                                                                     7. Page reads project.json,
                                                                        shows the 3D model as published
                                                                     8. "View in your room" → AR
                                                                        (Scene Viewer / WebXR / Quick Look)
```

Publishing again ("Update") overwrites the same folder, so the link never changes.

---

## Storage layout (S3)

```
projects/index.json                          { "<slug | projectId | modelId>": { pubKey, … }, "__owners__": { email → username } }
{username}/{projectSlug}/
  project.json                               the complete published project (all settings, asset URLs)
  models/{modelSlug}/default.glb             base model, materials baked in
  models/{modelSlug}/default.ar.glb          AR-sized copy (only when the full file is too heavy for Scene Viewer)
  models/{modelSlug}/variants/{id}.glb       one baked file per variant (+ {id}.ar.glb when needed)
  images/{modelSlug}/{variants|materials|hotspots}/…   preview, texture and hotspot images
```

Files are uploaded with `Cache-Control: public, max-age=0, must-revalidate` and a
SHA-256 so unchanged files are skipped on re-publish.

---

## Running locally

Requirements: Node.js 18+.

```bash
npm install
cp .env.example .env                    # frontend settings (no secrets)
cp server/.env.example server/.env      # server settings: real AWS keys go here only
npm run dev:all                         # Vite on :3000 + API on :4000 (Vite proxies /api)
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run dev` | Frontend only |
| `npm run dev:mobile` | Frontend over HTTPS on your LAN, for testing AR on a phone |
| `npm run server` | Backend only |
| `npm run build` | Type-check and build to `dist/` |
| `npm start` | Serve `dist/` and the API from one Node process |
| `npm run test:ar` | Unit tests (AR fit check, browser support) |

---

## Deploying

**Option A — one Node service (recommended).** Build command
`npm ci && npm run build`, start command `npm start`, and set the server
environment variables below. Put it behind HTTPS (required for WebXR AR and for
camera access).

**Option B — static S3 website.** Upload `dist/` to the website bucket:
upload `assets/` first, then `index.html` with `Cache-Control: no-cache`, and keep
old `assets/` files for a while so open tabs don't break. Note that S3 website
endpoints are HTTP only; add CloudFront for HTTPS.

---

## Configuration

**Frontend (`.env`, bundled into the browser — never put secrets here):**
`VITE_PUBLISH_API_URL`, `VITE_S3_PUBLIC_BASE_URL`, `VITE_AWS_REGION`,
`VITE_AWS_S3_BUCKET`, `VITE_AWS_DYNAMODB_*`, `VITE_AWS_CLOUDFRONT_DOMAIN`,
`VITE_AWS_MAX_UPLOAD_MB`, `VITE_GOOGLE_CLIENT_ID`. See [.env.example](.env.example).

**Server (`server/.env`):** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`AWS_REGION`, `S3_BUCKET`, `S3_PUBLIC_BASE_URL`, `DYNAMODB_SETTINGS_TABLE`,
`PORT`. See [server/.env.example](server/.env.example).

The S3 bucket needs public read on published files and a CORS rule allowing the
site's origin (`npm run s3:cors`).

---

## Testing

- `npm run test:ar` — unit tests (Node's built-in test runner).
- `npm run build` — TypeScript type-check plus production build.
- Feature checks during development were done with Playwright scripts against a
  local build (desktop and emulated Android / iPhone).

---

## Known limitations

These matter for the integration and for production:

1. **Accounts and projects live in the browser.** Sign-in, users, roles,
   sessions, audit logs and the project list are stored in `localStorage` /
   IndexedDB (`src/services/db`, `src/services/api`). They are not shared between
   devices or people. Only published projects (S3) and workspace settings
   (DynamoDB) are server-side. A real backend for accounts and projects is the
   first step of the integration plan.
2. **AWS keys in the browser.** The direct browser→S3 publish path reads
   `VITE_AWS_*` keys, which end up in the public JavaScript. Use the server publish
   API in production and **rotate any key that was ever in a `VITE_` variable**.
3. **HTTP hosting.** The S3 website endpoint is HTTP only, so in-page WebXR AR is
   unavailable there (Android falls back to Scene Viewer). Serve over HTTPS.
4. **Google Scene Viewer limits.** Files over ~10 MB or ~100k triangles get a
   lighter AR copy automatically; very large models may still fail on low-end
   phones.

---

## Part 2 — Integration plan: 3D viewer + virtual try-on

**Goal.** Combine this project (the 3D viewer / AR studio) with the separately
built virtual try-on into one product, in the style of
[Fibbl](https://fibbl.com/): a brand adds its products once, and each product
page on the brand's shop shows **View in 3D**, **View in AR** and **Try on**
from the same 3D asset.

This document covers what Fibbl does, where the two codebases stand, the target
architecture, the decisions to make with the try-on developer, and the steps in
order.

---

### 1. What Fibbl does (the reference)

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

### 2. Where we are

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

### 3. Target architecture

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

#### Core data model (shared by both teams)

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

#### One embed script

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

### 4. Questions to settle with the try-on developer first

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

### 5. Integration options

| | **A. One app (recommended if both are React)** | **B. Separate apps behind one shell** |
|---|---|---|
| How | Move try-on into this repo as a module (`src/tryon/`) with its own routes; share sign-in, product data, storage | Keep two deployments; a shared header and the embed script link between them; shared sign-in via a common auth provider |
| Pros | One login, one deploy, shared components and asset pipeline | Fastest to start; teams stay independent |
| Cons | Needs both codebases on the same stack; a merge effort up front | Two deploys, duplicated UI, cross-domain auth to manage |

Either way, the **backend, data model, storage and embed script are shared**.

---

### 6. Step-by-step plan

#### Phase 0 — Security and housekeeping (before anything else)
1. **Rotate the AWS access key** used so far: it has been in a frontend `VITE_`
   variable (bundled into public JavaScript) and in shared text files.
2. Remove the browser-side AWS keys; publish only through the server API.
3. Put the site behind **HTTPS** (CloudFront in front of S3, or the Node service
   on a host with TLS) — needed for camera access (try-on) and WebXR AR.
4. Both codebases in GitHub, with protected `main`, pull requests and CI
   (`npm run build`, tests).

#### Phase 1 — Shared backend and accounts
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

#### Phase 2 — One product, one asset pipeline
1. Product page in the studio: create a product, add variants, upload the
   source 3D file once.
2. Asset pipeline (server side): from the source GLB, produce the viewer GLB per
   variant (already done in the browser at publish), the AR copy and USDZ
   (already supported), and the **try-on asset** (whatever step 4.3 decides).
3. Store all assets under one product folder on S3 / CloudFront.

#### Phase 3 — Bring in try-on
1. Integrate the try-on module (option A or B above) so it reads the product
   and its try-on asset from the Platform API.
2. Add a **Try on** tab or toggle in the studio next to the 3D editor, for
   per-product try-on settings.
3. Add **Try on** to the public product page next to **View in your room**.

#### Phase 4 — Embed script and shop integrations
1. `embed.js`: brand key + SKU → buttons → viewer / AR / try-on in an overlay or
   iframe. Respect allowed domains (the viewer already has a domain allowlist).
2. Shopify app (then WooCommerce, Magento, BigCommerce): installs the script,
   maps shop products to SKUs.
3. Analytics: views, AR opens, try-on sessions, time spent (the viewer already
   records published-link visits locally; move this to the API).

#### Phase 5 — Content features (later, as Fibbl)
- Packshots and turntable videos from the 3D model (the editor already makes
  screenshots and turntable videos).
- Shareable B2B sample links and digital colourways (variants already exist).
- AI product images from the 3D model.

---

### 7. Suggested order of work for the two developers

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

### 8. What is already reusable from this repo

- Publishing pipeline: baked GLB per variant, AR-sized copies, content hashing,
  S3 folder layout, `project.json` format (`src/services/publishService.ts`).
- Public product page with AR on every platform, QR hand-off, iframe embed and
  domain allowlist (`src/pages/common/PublishedModelPage.tsx`).
- 3D editor: materials, variants, hotspots, environments, export to GLB / glTF /
  USDZ / OBJ / STL.
- AR capability detection and Scene Viewer / Quick Look hand-off
  (`src/services/ar/`).
- Role-based app shell and dashboards (Super Admin / Admin / User).
