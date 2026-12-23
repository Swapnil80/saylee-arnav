# Wedding Photo-Sharing Album (React + Netlify Functions + Google Cloud)

A mobile-first, zero-friction wedding photo-sharing web app ready to deploy on **Netlify**, backed by **Google Cloud Storage (GCS)** and **Google Cloud Firestore** via **Netlify Functions**.

Guests open your link (or scan the printed table-card QR code), enter their name once, and immediately browse, upload full-resolution photos, swipe through memories, and download single photos or multi-photo ZIP archives — with strict server-side ownership enforcement for deletions.

---

## Features

- **Zero-Friction Guest Identity:** First-visit name prompt storing `uploaderName` and a persistent UUID v4 `uploaderDeviceId` in `localStorage`. Guests can update their display name later without losing ownership of earlier uploads.
- **Fast Mobile Uploads & Original Preservation:** Generates a lightweight client-side WebP thumbnail (~560px) using `browser-image-compression` (with canvas fallback) for smooth gallery scrolling while uploading the untouched original file directly to GCS via v4 signed PUT URLs.
- **Shared Gallery & My Uploads:** Responsive `2–3` column grid on mobile and `4–5` column grid on desktop, bottom-left uploader pill badges (tap to filter by guest), event tags (`Haldi`, `Sangeet`, `Ceremony`, `Reception`, `Candid`), and `Newest First` / `Oldest First` sorting.
- **Fullscreen Lightbox:** Swipe **left for previous**, **right for next**, keyboard navigation (`ArrowLeft`, `ArrowRight`, `Escape`), full-res Download button, metadata bar, and conditional Delete button shown only to the photo's owner.
- **Multi-Select Mode:** Long-press (~500ms with haptic feedback) or tap **Select** to batch-download as a `.zip` (`JSZip` + `file-saver`) or delete your own selected photos.
- **Strict Server-Side Ownership Enforcement:** Every delete request to `/.netlify/functions/photo-delete` verifies `uploaderDeviceId` against Firestore and returns `403 Forbidden` if a caller tries to delete another guest's photo.
- **Live Sync Banner & Pull-to-Refresh:** Polls every 25s while active and displays a pill (*"3 new photos added — Tap to refresh"*).
- **Duplicate Prevention:** Fingerprints `name + size + lastModified` per device to flag accidentally re-selected photos (with an option to upload anyway).
- **Printable Table-Card QR Studio (`/qr`):** Generates a high-resolution 5×7" downloadable PNG and print-ready table card (*"Scan to share your photos with us!"*).
- **Host Admin Mode (`/admin`):** Protected server-side by `ADMIN_PIN` (timing-safe comparison). View storage/event stats, download **all** wedding photos as one ZIP, and moderate uploads.
- **PWA-Ready:** Installable manifest, safe-area inset support for notched iPhones, and app-shell service worker caching (never caches API or GCS URLs).

---

## Folder Structure

```text
wedding_images/
├── cors.json                          # GCS CORS rules for direct browser PUT/GET uploads & ZIPs
├── index.html                         # Viewport-fit, fonts (Cormorant Garamond + DM Sans), PWA meta
├── netlify.toml                       # Build, Functions, /api/* redirects, SPA fallback, headers
├── .env.example                       # Environment variable template
├── package.json
├── public/
│   ├── icon.svg                       # Wedding monogram app icon
│   ├── manifest.webmanifest           # PWA manifest
│   └── sw.js                          # App-shell service worker
├── netlify/functions/
│   ├── admin-verify.ts                # POST /api/admin-verify (PIN check + album stats)
│   ├── download-url.ts                # GET  /api/download-url?id=... (signed attachment URL)
│   ├── health.ts                      # GET  /api/health (config status, no secrets leaked)
│   ├── photo-delete.ts                # DELETE /api/photo-delete (strict ownership / admin check)
│   ├── photos.ts                      # GET/POST /api/photos (list w/ signed URLs & save metadata)
│   ├── upload-url.ts                  # POST /api/upload-url (v4 signed PUT URLs for GCS)
│   └── shared/
│       ├── gcp.ts                     # Singleton Storage/Firestore clients & v4 URL signing
│       ├── security.ts                # Validation, sanitization, timing-safe PIN & auth checks
│       └── types.ts                   # Shared backend types
└── src/
    ├── App.tsx                        # Main app shell, routing, gallery state, polling, actions
    ├── main.tsx                       # Entry point & service worker registration
    ├── index.css                      # Theme base styles, safe-area utilities, @media print rules
    ├── types.ts                       # Frontend types
    ├── lib/
    │   ├── api.ts                     # Typed API client + XHR upload w/ progress & retries
    │   ├── branding.ts                # Reads VITE_COUPLE_NAMES / VITE_WEDDING_DATE
    │   ├── download.ts                # Single download & concurrent JSZip bundler
    │   ├── format.ts                  # Timestamps & file sizes
    │   ├── identity.ts                # localStorage name, UUID v4 deviceId, duplicate fingerprints
    │   └── image.ts                   # Client-side WebP thumbnail generator
    ├── components/
    │   ├── BottomNav.tsx              # Mobile bottom navigation + elevated camera FAB
    │   ├── ConfirmModal.tsx           # Editorial confirmation dialog
    │   ├── EditNameModal.tsx          # Guest profile modal (edit name, QR/Admin links)
    │   ├── FilterBar.tsx              # Event pills, guest filter, sort toggle
    │   ├── Header.tsx                 # Desktop top nav & mobile compact header
    │   ├── Lightbox.tsx               # Fullscreen viewer w/ touch swipe & keyboard nav
    │   ├── PhotoCard.tsx              # Skeleton, uploader pill, long-press selection
    │   ├── SelectionBar.tsx           # Sticky multi-select ZIP download & delete bar
    │   ├── ToastStack.tsx             # Floating toast notifications
    │   ├── UploadSheet.tsx            # Multi-select/camera sheet, tags, duplicate alerts, progress
    │   └── WelcomeScreen.tsx          # First-visit name prompt
    └── pages/
        ├── AdminPage.tsx              # /admin PIN-protected dashboard
        └── QrPage.tsx                 # /qr printable wedding table-card generator
```

---

## Step-by-Step Google Cloud Console Setup

### 1. Create a Google Cloud Project
1. Open [console.cloud.google.com](https://console.cloud.google.com/).
2. Create a new project (e.g., `my-wedding-album`) and note the **Project ID**.
3. Ensure billing is linked (GCS and Firestore both have generous free tiers for a typical wedding).

### 2. Enable Required APIs
In **APIs & Services → Library**, enable:
- **Cloud Storage API** (`storage.googleapis.com`)
- **Cloud Firestore API** (`firestore.googleapis.com`)

### 3. Enable Firestore Database
1. Go to **Firestore → Databases → Create Database**.
2. Choose **Native Mode**.
3. Pick a region close to your wedding venue/guests (e.g., `asia-south1`, `us-central1`, or `europe-west1`).
4. Leave the database ID as `(default)` (or set `FIRESTORE_DATABASE_ID` if you choose a custom name).
   > **No composite indexes needed!** This app queries `photos` ordered by `uploadedAt` and handles optional filters cleanly so fresh deployments work immediately.

### 4. Create a Private GCS Bucket
1. Go to **Cloud Storage → Buckets → Create**.
2. Choose a globally unique bucket name (e.g., `aanya-kabir-wedding-photos`).
3. **Location:** Same region as Firestore.
4. **Storage class:** Standard.
5. **Access control:** **Uniform** + keep **Prevent public access** **ON** (recommended — the backend serves secure v4 signed GET URLs).

### 5. Configure Bucket CORS (Required for Direct Uploads & ZIP Downloads)
Edit `cors.json` in this repo and replace `https://YOUR-SITE.netlify.app` with your real Netlify domain (keep `localhost` entries if testing locally):

```json
[
  {
    "origin": [
      "https://your-wedding.netlify.app",
      "http://localhost:8888",
      "http://localhost:5173"
    ],
    "method": ["GET", "PUT", "HEAD", "OPTIONS"],
    "responseHeader": [
      "Content-Type",
      "Content-Length",
      "Content-Disposition",
      "ETag",
      "x-goog-resumable",
      "x-goog-meta-uploader-device-id",
      "x-goog-meta-uploader-name"
    ],
    "maxAgeSeconds": 3600
  }
]
```

Apply it with `gcloud` CLI (or Google Cloud Shell in the Console):

```bash
gcloud storage buckets update gs://YOUR_BUCKET_NAME --cors-file=cors.json
```

Verify it applied:

```bash
gcloud storage buckets describe gs://YOUR_BUCKET_NAME --format="default(cors_config)"
```

> **Tip:** If you later add a custom domain (e.g., `https://photos.aanyaandkabir.com`), add it to `origin` in `cors.json` and re-run the update command.

### 6. Create a Service Account (Minimal IAM Roles)
1. Go to **IAM & Admin → Service Accounts → Create Service Account**.
2. Name it `wedding-photos-backend`.
3. Grant **only** these minimal roles:
   - **Storage Object Admin** (`roles/storage.objectAdmin`) — ideally scoped via **IAM Condition** to `resource.name.startsWith("projects/_/buckets/YOUR_BUCKET_NAME")`
   - **Cloud Datastore User** (`roles/datastore.user`) — read/write access to Firestore documents
   - **Service Account Token Creator** (`roles/iam.serviceAccountTokenCreator`) — only needed if signing fails without local key; private-key JSON signing works directly without it, and keeping it off is even tighter.
4. Click the created service account → **Keys → Add Key → Create new key → JSON**.
5. Download the JSON file (never commit it to Git — `.gitignore` blocks `*service-account*.json`).
6. Extract these 3 values from the JSON:
   - `project_id` → `GCP_PROJECT_ID`
   - `client_email` → `GCP_CLIENT_EMAIL`
   - `private_key` → `GCP_PRIVATE_KEY`

---

## Local Development

```bash
npm install
cp .env.example .env
# Fill in your GCP credentials in .env

# Option A: Full stack (Vite + Netlify Functions)
npx netlify-cli dev

# Option B: Frontend UI only (preview Welcome, QR Studio, Admin PIN UI)
npm run dev
```

Verify health endpoint once running:
`http://localhost:8888/api/health`

Run unit checks & build:

```bash
npm run test:functions
npm run build
```

---

## Deploying to Netlify

### Option 1: Git Integration (Recommended)
1. Push this repository to GitHub/GitLab/Bitbucket (confirm `.env` and any JSON key files are ignored).
2. In Netlify, choose **Add new site → Import an existing project**.
3. Build settings are auto-detected from `netlify.toml`:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions`
4. Open **Site configuration → Environment variables** and add:
   - `GCP_PROJECT_ID`
   - `GCP_CLIENT_EMAIL`
   - `GCP_PRIVATE_KEY` — paste the exact `private_key` string from the JSON file (with literal `\n` characters). Our backend automatically converts `\n` to real newlines and strips accidental outer quotes.
   - `GCS_BUCKET_NAME`
   - `ADMIN_PIN` — choose a numeric/alphanumeric PIN to unlock `/admin`
   - *(Optional)* `VITE_COUPLE_NAMES` (e.g., `"Aanya & Kabir"`)
   - *(Optional)* `VITE_WEDDING_DATE` (e.g., `"December 2026"`)
   - *(Optional)* `VITE_WEDDING_SUBTITLE`
   - *(Optional)* `FIRESTORE_DATABASE_ID` (defaults to `(default)`)
   - *(Optional)* `GCS_SIGNED_URL_TTL_SECONDS` (defaults to `7200` = 2 hours)
5. Trigger a **Deploy** (note: `VITE_*` variables require a rebuild to take effect).
6. Update your GCS bucket's `cors.json` with your assigned `https://your-site.netlify.app` URL and apply it.
7. Visit `https://your-site.netlify.app/api/health` to confirm `"gcpConfigured": true`.

### Option 2: Netlify CLI
```bash
npm run build
npx netlify-cli deploy --prod
```

---

## Generating Your Printable Table-Card QR Code

Once your live Netlify URL (or custom domain) is active:
1. Open `https://your-site.netlify.app/qr` directly (or tap your name chip in the header → **Table QR Card**).
2. Confirm the **Live Album URL** matches the exact public address you want guests to visit.
3. Customize the **Card Headline** and **Guest Note** if desired.
4. Click **Download Printable PNG (5×7")** to save a crisp **1500×2100 px** print-ready wedding card, or click **Print Table Card** to print directly.
5. Do a quick test scan with both an iPhone and Android camera before sending to print!

---

## Security Notes

- Google Cloud credentials **never** reach the browser bundle — all signing, Firestore writes, and deletions run strictly inside Netlify Functions.
- `photo-delete` verifies `uploaderDeviceId` against Firestore for every requested photo ID and rejects unauthorized requests with `403 Forbidden`.
- `ADMIN_PIN` is verified strictly server-side using SHA-256 + `crypto.timingSafeEqual`.
- Direct GCS signed upload URLs bind the exact `Content-Type` and expire in 15 minutes; `POST /api/photos` verifies the object exists in GCS and reads the true file size from GCS metadata before recording it in Firestore.

