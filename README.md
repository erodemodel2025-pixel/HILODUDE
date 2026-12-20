# SpeakUp Interview Academy

English speaking practice and formal mock-interview academy built for **Cloudflare Pages + Pages Functions + D1 (SQLite)**.

---

## A) Install Node.js

You need **Node.js 20.19.0 or newer** (Node **22 LTS** is recommended — pinned in `.node-version` and `.nvmrc`).

- **Windows:** Run `.\setup.ps1` (it installs Node.js LTS automatically with `winget`) **or** download the LTS installer from https://nodejs.org/en/download.
- **macOS:** Run `bash setup.sh` (uses Homebrew or `nvm` automatically) **or** install via `brew install node`.
- **Linux:** Run `bash setup.sh` (uses `nvm` to install Node 22 automatically).

Verify installation in a terminal:
```bash
node -v
npm -v
```

---

## B) Quick Start (One-Command Deploy)

This installs Node.js (if missing), logs in to Cloudflare, creates the `hilodude` D1 database, fills in `wrangler.toml`, initializes tables, builds, creates the **Pages** project, prompts for secrets, redeploys, and prints a PASS/FAIL health summary.

**Windows (PowerShell):**
```powershell
.\setup.ps1
```

**macOS / Linux:**
```bash
chmod +x setup.sh
bash setup.sh
```

If Node.js is already installed, you can run directly:
```bash
npm install
npm run setup
```

---

## C) Deploy from the Cloudflare Dashboard with Git

Use **Cloudflare Pages** (do **NOT** create a Workers project).

1. Open **Cloudflare Dashboard → Workers & Pages → Create**.
2. Click **"Looking to deploy Pages? Get started"** (at the bottom of the screen) → **Connect to Git**.
3. Pick your repository and branch (`main`).
4. Enter these **exact** build settings:

| Setting | Value |
| --- | --- |
| **Framework preset** | `Vite` |
| **Build command** | `npm run build` *(check spelling carefully — NOT `nmp run build`)* |
| **Build output directory** | `dist` |
| **Deploy command** | *(leave EMPTY)* |

5. Under **Environment variables**, add:
   - `NODE_VERSION` = `22`
6. Click **Save and Deploy**.

> `package-lock.json` is included so Cloudflare installs packages with `npm` automatically instead of Bun.

---

## D) Bindings (D1 Database)

1. Go to **Cloudflare Dashboard → Workers & Pages → `speakup` → Settings → Bindings**.
2. Click **Add → D1 database**.
3. Set **Variable name** to `DB` (exact uppercase).
4. Choose database **`speakup-db`**.

> Note: If `wrangler.toml` already defines `[[d1_databases]]` with your real `database_id`, the dashboard will show the binding as managed by `wrangler.toml`.

Create or initialize the database manually anytime with:
```bash
npm run db:init:remote
```
For local D1 testing:
```bash
npm run db:init:local
```

> **Good news:** Even if you skip running `schema.sql`, `/functions/api/[[path]].ts` includes `ensureSchema(env.DB)` which auto-creates all tables on the first API request. You can also split-paste `migrations/0001_core.sql`, `migrations/0002_content.sql`, and `migrations/0003_indexes.sql`.

---

## E) Secrets

Never commit secrets to Git or put them in `wrangler.toml`. Add all three in **Settings → Environment variables → Add secret** (or via CLI):

```bash
npx wrangler pages secret put GEMINI_API_KEY --project-name=speakup
npx wrangler pages secret put AUTH_SECRET --project-name=speakup
npx wrangler pages secret put ADMIN_PASSCODE --project-name=speakup
```

Generate a strong random `AUTH_SECRET`:
```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

---

## F) Retry Deployment

After adding the `DB` binding and all three secrets:
1. Open **Cloudflare Dashboard → Workers & Pages → `speakup` → Deployments**.
2. Click the **`...`** menu on the latest deployment → **Retry deployment**.
3. Visit `https://speakup.pages.dev/api/health` and confirm every field is `true`.

You can run the preflight checker locally before pushing:
```bash
npm run check:deploy
```

---

## G) Testing Checklist

- [ ] Open `https://<your-site>.pages.dev/api/health` → `ok: true`, `dbBound: true`, `dbReachable: true`, all 3 secrets `true`, 13 tables listed.
- [ ] **Login persistence:** Create a new name + 4-digit PIN → complete Onboarding → log out → log back in with the same name in different letter case + same PIN → all data restored.
- [ ] **Camera & microphone on HTTPS:** Start an interview in Chrome and allow camera/mic permissions (served with `Permissions-Policy: camera=(self), microphone=(self)` from `public/_headers`).
- [ ] **Report generation:** Finish an interview and verify scores, tips, and model answers save and appear under Progress.
- [ ] **Admin login:** Click **Teacher / Admin** on the login page, sign in with your `ADMIN_PASSCODE`, and verify Overview loads.

---

## H) Troubleshooting

| Error / Symptom | Fix |
| --- | --- |
| **`No SQL statements detected.`** in D1 console | Use the CLI (`npm run db:init:remote`) or simply open the site — `ensureSchema` auto-creates all tables automatically. You can also paste the smaller files in `migrations/`. |
| **`nmp not found`** (or command not found) | Fix the typo in your Cloudflare Build command: type **`npm run build`** (with `p` before `m`). |
| **`wrangler deploy` asks for `[assets]`** | Wrong project type. This app uses **Cloudflare Pages** (not Workers). Deploy with `npm run deploy` (`wrangler pages deploy dist --project-name=speakup`) or create a Pages project via *"Looking to deploy Pages? Get started"*. |
| **`Blocked postinstalls`** during build | Harmless warning from Bun. `package-lock.json` is included so npm is used; no postinstall scripts are required. |
| **`Can't reach the server` / Setup Incomplete screen** | Check `/api/health`. Usually the D1 binding named `DB` is missing or you didn't click **Retry deployment** after adding bindings/secrets. |
| **Voice / AI coach or report failing** | Check `/api/health` — confirm `GEMINI_API_KEY` is set in Pages secrets and retry deployment. |

---

## Available Scripts

- `npm run dev` — Run local preview server (`tsx server.ts`)
- `npm run build` — Build frontend into `dist/` (`vite build`)
- `npm run preview` — Preview built `dist/` locally
- `npm run typecheck` — Run TypeScript check (`tsc --noEmit`)
- `npm run check:deploy` — Run Cloudflare Pages preflight checks
- `npm run db:init:remote` — Apply `schema.sql` to remote D1 database
- `npm run db:init:local` — Apply `schema.sql` to local D1 database
- `npm run deploy` — Build and deploy to Cloudflare Pages (`speakup`)
- `npm run setup` — Run interactive one-command setup wizard
