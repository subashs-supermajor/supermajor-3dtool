# Super Major 3D Tool

A web studio for turning a product's 3D file into an interactive product page:
brands upload a `.glb`, set up how it looks (lighting, materials, colour
variants, hotspots), publish it, and share a link or QR code. Shoppers then turn
the product in 3D on any device and place it in their room with AR.

This repository is the **3D viewer** half of the Super Major platform. A virtual
try-on is being built separately; the plan for combining the two into one site
(in the style of [Fibbl](https://fibbl.com/)) is in
[docs/INTEGRATION_PLAN.md](docs/INTEGRATION_PLAN.md).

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
| Backend | Node.js + Express (`backend/`) |
| Cloud | AWS S3 (published files), DynamoDB (workspace settings) |
| Icons | `lucide-react` |

---

## Project structure

```
.
├── package.json               npm workspaces root: runs frontend + backend together
├── frontend/                  React + Vite app (everything the browser runs)
│   ├── package.json           Frontend dependencies and scripts
│   ├── index.html             Vite entry (loads model-viewer from a CDN, bundled copy as fallback)
│   ├── vite.config.ts         Dev server, /api proxy, "mobile" mode with HTTPS for phone testing
│   ├── tsconfig.json
│   ├── .env / .env.example    Frontend settings (VITE_*, bundled into the browser)
│   ├── public/                Static files (sample models, auth background, ar.html)
│   └── src/
│       ├── App.tsx            All routes
│       ├── main.tsx           Boot, model-viewer loading, stale-deploy reload
│       ├── pages/
│       │   ├── studio/        The editor / workspace (StudioWorkspacePage)
│       │   ├── common/        Published product page, AR product experience, profile, settings
│       │   ├── auth/          Sign in, sign up, verify email, MFA, password reset
│       │   ├── admin/, superAdmin/, user/
│       ├── components/
│       │   ├── editor/        Editor UI: header, main menu, 3D stage, left panel, right-panel inspectors
│       │   ├── ar/            AR placement, room-fit check, measurement overlays
│       │   ├── common/, layout/, shell/, auth/, modals/, preview/, views/, icons/
│       ├── services/
│       │   ├── publishService.ts  Publishing (local-first, then S3), reading published projects
│       │   ├── modelExport.ts     Export to GLB / glTF / USDZ / OBJ / STL
│       │   ├── ar/            AR capability detection, Scene Viewer hand-off, AR copies, fit check
│       │   ├── api/, db/      Users, roles, sessions, audit (currently a browser-side store — see limitations)
│       │   ├── aws/           S3 / DynamoDB helpers and settings
│       │   └── animation/     Turntable and video export
│       ├── state/store.tsx    App state: projects, models, archive, environments, defaults
│       ├── utils/             Materials, variants, snapshots, scene defaults, hotspots, etc.
│       ├── styles/            global.css, published-product.css, auth.css, ar-experience.css
│       └── types/
├── backend/                   Express API (publish API, settings API, serves frontend/dist in production)
│   ├── package.json           Backend dependencies and scripts
│   ├── index.js               Routes
│   ├── s3.js, dynamo.js       AWS clients
│   ├── env.js                 Loads backend/.env, then frontend/.env as fallback
│   ├── data/                  Local file fallback for workspace settings
│   └── scripts/               One-off maintenance scripts (S3 CORS, owner backfill, AR page upload)
└── docs/                      Integration plan, project flow, presentation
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

### The editor (`frontend/src/pages/studio`, `frontend/src/components/editor`)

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

### The published product page (`frontend/src/pages/common/PublishedModelPage.tsx`)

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

`backend/index.js` — Express. It holds the AWS credentials so the browser does
not have to, and in production it also serves the built frontend from `frontend/dist/`
(one deployment, same origin, no CORS).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Readiness: `{ configured }` |
| GET / POST | `/api/workspace-settings` | Workspace settings (DynamoDB, file fallback in `backend/data/`) |
| POST | `/api/publish/:projectId/asset` | Upload one file (multipart `file` + `hash`); skipped when unchanged |
| POST | `/api/publish/:projectId` | Write the project's `project.json` and update the index |
| GET | `/api/published/:id` | Return a published `project.json` (by project id, model id or `username/slug`) |
| `*` | everything else | `frontend/dist/index.html` (single-page app) |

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
cp frontend/.env.example frontend/.env  # frontend settings (no secrets)
cp backend/.env.example backend/.env    # backend settings: real AWS keys go here only
npm run dev:all                         # Vite on :3000 + API on :4000 (Vite proxies /api)
```

Other scripts:

| Command | What it does |
|---|---|
| `npm run dev` | Frontend + backend together |
| `npm run dev:web` | Frontend only |
| `npm run dev:mobile` | Frontend over HTTPS on your LAN, for testing AR on a phone |
| `npm run server` | Backend only |
| `npm run build` | Type-check and build to `frontend/dist/` |
| `npm start` | Serve `frontend/dist/` and the API from one Node process |
| `npm run test:ar` | Unit tests (AR fit check, browser support) |

---

## Deploying

**Option A — one Node service (recommended).** Build command
`npm ci && npm run build`, start command `npm start`, and set the server
environment variables below. Put it behind HTTPS (required for WebXR AR and for
camera access).

**Option B — static S3 website.** Upload `frontend/dist/` to the website bucket:
upload `assets/` first, then `index.html` with `Cache-Control: no-cache`, and keep
old `assets/` files for a while so open tabs don't break. Note that S3 website
endpoints are HTTP only; add CloudFront for HTTPS.

---

## Configuration

**Frontend (`frontend/.env`, bundled into the browser — never put secrets here):**
`VITE_PUBLISH_API_URL`, `VITE_S3_PUBLIC_BASE_URL`, `VITE_AWS_REGION`,
`VITE_AWS_S3_BUCKET`, `VITE_AWS_DYNAMODB_*`, `VITE_AWS_CLOUDFRONT_DOMAIN`,
`VITE_AWS_MAX_UPLOAD_MB`, `VITE_GOOGLE_CLIENT_ID`. See [frontend/.env.example](frontend/.env.example).

**Backend (`backend/.env`):** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
`AWS_REGION`, `S3_BUCKET`, `S3_PUBLIC_BASE_URL`, `DYNAMODB_SETTINGS_TABLE`,
`PORT`. See [backend/.env.example](backend/.env.example).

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
   IndexedDB (`frontend/src/services/db`, `frontend/src/services/api`). They are not shared between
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
