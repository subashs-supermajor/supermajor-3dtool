# Super Major 3D Tool — Complete Project Flow

> **Stack:** React 18 + TypeScript + Vite · React Router v7 · AWS S3 + DynamoDB · Google model-viewer · Three.js · WebXR AR

---

## 1. App Bootstrap (`main.tsx` → `App.tsx`)

```
Browser loads index.html
  └─ Loads model-viewer from Google CDN (script tag)
  └─ ReactDOM.createRoot()
       └─ BrowserRouter
            └─ AuthProvider   (reads user/session from localStorage)
                 └─ StoreProvider  (loads projects/models from localStorage + DynamoDB)
                      └─ App      (route tree)
```

- **model-viewer fallback:** If the CDN fails, the bundled `@google/model-viewer` package is lazy-imported after 20 seconds as a silent fallback.
- **Chunk reload guard:** On Vite `preloadError` (old build open after a redeploy), the app auto-reloads to the new version.

---

## 2. State & Storage Layers

| Layer | What it stores | Location |
|---|---|---|
| **AuthContext** | Logged-in user, session token, role, permissions | `localStorage` (`super_major_auth_user`, `super_major_auth_session`) |
| **DatabaseService (`db`)** | All users, roles, audit logs, settings, invitations | `localStorage` (`super_major_db_*` keys) |
| **StoreProvider** | Projects, models, scene configs, variants, hotspots, team members | `localStorage` + IndexedDB Blobs |
| **ModelStorage** | GLB binary blobs for 3D models | IndexedDB (`modelStorage`) |
| **AWS S3** | Published project JSONs, GLB files, AR page | S3 Bucket (remote cloud) |
| **AWS DynamoDB** | Published project metadata / tracking | DynamoDB table |

---

## 3. Authentication Flow

```
/login  (PublicRoute — redirects away if already logged in)
  │
  ├─ Email + Password → authApi.login()
  │     ├─ Checks DatabaseService for user
  │     ├─ Verifies bcrypt password hash
  │     ├─ Checks account status (ACTIVE / SUSPENDED / LOCKED)
  │     ├─ Records audit log (LOGIN_SUCCESS / LOGIN_FAILED)
  │     └─ If MFA enabled → redirect to /mfa-verify
  │           └─ verifyMfa() → TOTP code checked → session created
  │
  ├─ Google SSO → loginWithGoogle() → profile matched to existing user
  │
  └─ On success → setAuthSession(user, session) → localStorage
        └─ Redirect based on role:
              SUPER_ADMIN  → /super-admin/dashboard
              ADMIN        → /admin/dashboard
              USER         → /projects?mode=editor&new=true  (3D Studio)
```

### Registration (`/create-account`)
```
Step 1: Email + password (passwordPolicy validation)
Step 2: Profile (name, job title, country)
Step 3: Email verification (/verify-email → OTP)
→ Account created in DatabaseService
→ Audit log: REGISTER + EMAIL_VERIFIED
→ Auto-login → redirect to studio
```

### Password Reset
```
/forgot-password → sends reset token (stored in db)
/reset-password  → verifies token → updates passwordHash
→ Audit log: PASSWORD_RESET_SUCCESS
```

---

## 4. Route Guard System

```
PublicRoute    — only unauthenticated users; redirects logged-in users away
ProtectedRoute — must be authenticated; redirects to /login otherwise
RoleRoute      — must match allowedRoles[]; redirects to /403 if not
PermissionRoute— must have specific permission (category + action)
```

**MFA enforcement:** Any `ProtectedRoute` or `RoleRoute` checks `mfaSetupRequired()`. If an admin hasn't set up MFA and the system requires it, they're redirected to `/profile#mfa` before entering the app.

---

## 5. Role-based Landing Pages

```
SUPER_ADMIN  ─→  /super-admin/dashboard   (SuperAdminDashboard)
                  ├─ /super-admin/users    (SuperAdminUsersPage)
                  ├─ /super-admin/admins   (SuperAdminAdminsPage)
                  ├─ /super-admin/roles    (SuperAdminRolesPage)
                  ├─ /super-admin/settings (SuperAdminSettingsPage)  ← AWS, system config
                  └─ /super-admin/audit-logs (SuperAdminAuditLogsPage)

ADMIN        ─→  /admin/dashboard          (AdminDashboard)
                  ├─ /admin/users          (AdminUsersPage — permission-gated)
                  ├─ /admin/projects       (AdminProjectsPage — permission-gated)
                  └─ /admin/audit-logs     (SuperAdminAuditLogsPage reused)

USER         ─→  /projects  (StudioWorkspacePage — the 3D editor, main product)
```

All three roles share:
- `/profile` — account security, MFA setup, active sessions
- `/settings` — workspace/org settings (permission-gated)

---

## 6. 3D Studio Workspace (`StudioWorkspacePage`)

This is the **core product page** — a fullscreen split layout:

```
StudioWorkspacePage (/projects or /studio)
  │
  ├─── AppSidebar (left rail + sidebar)
  │      ├─ Rail: workspace switcher, team member avatars, help menu
  │      └─ Sidebar: navigation links
  │            ├─ Home view       (HomeView.tsx)
  │            ├─ All Models      (AllModelsView.tsx)
  │            ├─ Projects        (ProjectDetailView.tsx)
  │            ├─ Archived        (ArchivedView.tsx)
  │            ├─ Recycle Bin     (RecycleBinView.tsx)
  │            ├─ Team            (TeamView.tsx)
  │            └─ Upload          (UploadView.tsx)
  │
  ├─── Header / EditorHeader (top bar)
  │      ├─ Project/model name
  │      ├─ Save button (autosave or manual)
  │      ├─ Preview toggle
  │      ├─ Share / Publish button
  │      └─ Variant switcher
  │
  ├─── LeftPanel (model outline, hotspot list, animation clips)
  │
  ├─── Stage (centre — the 3D model-viewer canvas)
  │      ├─ model-viewer element (WebGL renderer)
  │      ├─ Grid / ground / axis gizmo overlays
  │      ├─ Hotspot placement & editing
  │      ├─ Pan / rotate / zoom controls
  │      └─ Preview mode overlay
  │
  └─── Right Inspector Panel (context-sensitive tabs)
         ├─ Scene      (background, lighting, shadows, exposure)
         ├─ Materials  (PBR: colour, metalness, roughness, textures)
         ├─ Variants   (colour/finish swaps, per-variant camera, hotspots)
         ├─ Hotspots   (place/edit annotation pins)
         ├─ Lights     (IBL environment, shadow settings)
         ├─ View       (camera orbit, FOV, saved views)
         ├─ AR         (dimensions, placement, fit-check settings)
         ├─ Animation  (timeline editor, clip management)
         ├─ Share      (publish, embed code, domain whitelist)
         ├─ Inspect    (mesh stats, triangle count, file size)
         ├─ Screenshot (capture still image)
         ├─ Video      (export MP4 turntable)
         └─ Version History (diff snapshots, restore)
```

### Model Import Flow
```
User drops / picks a GLB/GLTF/OBJ/FBX file
  → UploadView or drag-onto-Stage
  → File size check (uploadLimit.ts)
  → Format check → UnsupportedFormatModal if not supported
  → Saved as Blob in IndexedDB (modelStorage)
  → ModelItem created in StoreProvider (state)
  → model-viewer loads blob:// URL
  → Autosave triggers (debounced 2s)
```

### Autosave Flow
```
Any config change (scene, materials, variants, hotspots, camera)
  → Store.updateModel() called
  → useAutosaveEnabled() checked
  → debounced 2s → saveJSONRecord(modelId, config) → localStorage/IndexedDB
```

---

## 7. Publishing Flow

```
User clicks Publish (ShareInspector)
  │
  ├─ publishProject() in store → publishService.publishProject()
  │
  ├─ 1. Bake scene config into GLB file (glbBaker.ts)
  │      └─ Applies material overrides, PBR settings directly into binary
  │
  ├─ 2. Compute SHA-256 of each model file
  │      └─ Only upload if not already on S3 (content-addressable)
  │
  ├─ 3. Upload GLB binary to S3
  │      └─ Path: tries secure backend first (POST /api/publish)
  │           └─ Fallback: direct browser → S3 (if AWS keys configured)
  │
  ├─ 4. Upload project.json to S3
  │      └─ Contains ALL models + full SceneConfigs + variant settings
  │
  ├─ 5. Write metadata to DynamoDB
  │
  └─ 6. Update project.publicUrl + publishStatus in store
         └─ Share URL built: /{username}/{projectSlug} or /e/{projectId}
```

---

## 8. Published Viewer Flow (`PublishedModelPage`)

```
Public user visits /{username}/{projectSlug}/{modelSlug}
  or /e/:modelId  or /v/:modelId  (no auth required)
  │
  ├─ fetchPublishedProject(pubId)
  │    ├─ Try backend: GET /api/published/{id}
  │    ├─ Try S3 direct: GET {s3PublicBase}/{id}/project.json
  │    └─ Try local offline seed (IndexedDB cache)
  │
  ├─ Render model-viewer with resolved GLB URL
  │    ├─ Apply scene config (lighting, background, shadows, exposure)
  │    ├─ Apply PBR material overrides
  │    ├─ Apply variant settings
  │    └─ Render hotspot annotations
  │
  ├─ Floating variant pill bar (colour/finish switching)
  │
  ├─ AR Launch flow:
  │    ├─ getARCapability() — detect platform (iOS / Android / Desktop)
  │    ├─ iOS → model-viewer Quick Look AR (native .usdz support)
  │    ├─ Android with WebXR → buildArPageUrl() → opens public/ar.html on HTTPS
  │    └─ Android without WebXR → openSceneViewer() → Google Scene Viewer intent
  │
  └─ Track visit: publishedUrlVisitsApi.recordVisit() → DynamoDB (if logged in)
```

---

## 9. Mobile AR Page (`public/ar.html`)

```
Served at: https://{s3-bucket}.s3.{region}.amazonaws.com/ar.html
Deployed via: npm run s3:ar-page

?file=   GLB model URL
?t=      Product title
?d=      Dimensions (22.6 × 49.4 × 38.2 cm)
?w=1     Wall placement
?back=   Back URL (returns to PublishedModelPage)

Flow:
  model-viewer loads the GLB
  → "Tap anywhere to see it in your room."
  → User taps → activateAR() → WebXR session starts
  → Fit-check AR: phone finds floor, ARCore depth measures space
  → Model only appears where it fits (floor models)
  → Wall models use model-viewer standard AR
  → Back button → location.replace(back) → returns to product page
```

---

## 10. Admin & Super Admin Flows

### Super Admin
```
/super-admin/settings  — AWS credentials, S3 bucket, DynamoDB, CloudFront
/super-admin/users     — All users across all orgs; edit/suspend/delete
/super-admin/admins    — Manage workspace admins
/super-admin/roles     — Create/edit roles + granular permissions
/super-admin/audit-logs — Full audit trail (all events, all users)
/super-admin/workspace-settings — System-level settings (auth policy, security)
```

### Admin
```
/admin/users    — Users within their workspace only (scoped by org)
/admin/projects — Projects within workspace
/admin/audit-logs — Audit logs scoped to workspace users
```

---

## 11. Key Infrastructure

```
Backend (server/index.js — Node.js + Express)
  POST /api/publish         → receives GLB + project.json → uploads to S3
  GET  /api/published/:id   → fetches project.json from S3
  POST /api/auth/*          → auth endpoints
  GET  /api/settings        → workspace settings

AWS Services Used
  S3           → stores GLB binaries, project.json, ar.html, thumbnails
  DynamoDB     → stores published model metadata + URL visit tracking
  CloudFront   → optional CDN in front of S3

Frontend Dev
  npm run dev      → Vite dev server (port 3000) + proxy /api → localhost:4000
  npm run dev:all  → concurrently starts both backend + frontend
  npm run build    → tsc + vite build → dist/
```

---

## 12. Complete User Journey (End-to-End)

```
1.  User registers  → /create-account → email verified → /projects
2.  Studio opens    → StudioWorkspacePage → Home view
3.  New Project     → NewProjectModal → project created in state
4.  Upload model    → drag GLB → saved to IndexedDB → shown in editor
5.  Configure       → adjust scene, materials, variants, hotspots
6.  Preview         → Preview mode (toggle in header) → see published look
7.  Publish         → ShareInspector → GLB + config uploaded to S3
8.  Share           → public URL copied → /{username}/{projectSlug}
9.  Client visits   → PublishedModelPage → 3D viewer renders
10. Mobile user     → scans QR → ar.html on HTTPS → WebXR AR in room
11. Admin monitors  → /admin/audit-logs → tracks all user activity
```

