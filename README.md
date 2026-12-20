# HILODUDE

**Say hi to your next interview.** English speaking practice, formal mock interviews, grammar coaching, and quizzes for students.

Both **Vercel + Turso (libSQL)** and **Cloudflare Pages + D1** are supported through one shared backend handler (`server/apiHandler.ts`) so features never diverge.

---

## Deploy on Vercel (`hilodude.vercel.app`)

The free Vercel Hobby plan works out of the box with a free **Turso (libSQL)** database.

1. **Create a free Turso database** at https://turso.tech and copy:
   - **`TURSO_DATABASE_URL`** (starts with `libsql://...`)
   - **`TURSO_AUTH_TOKEN`**
2. **Add the 5 Environment Variables** in **Vercel Dashboard → Project (`hilodude`) → Settings → Environment Variables** (enable Production + Preview):

| Variable | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | Your Turso database URL (`libsql://...`) |
| `TURSO_AUTH_TOKEN` | Your Turso read/write auth token |
| `GEMINI_API_KEY` | Your Gemini API key from Google AI Studio |
| `AUTH_SECRET` | Random 32+ char string (`node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`) |
| `ADMIN_PASSCODE` | Password for the Teacher / Admin console |

3. **Redeploy** from **Vercel Dashboard → Deployments → `...` → Redeploy** so the new environment variables take effect.
4. Open **`https://hilodude.vercel.app/api/health`** and confirm `ok: true`, `dbConfigured: true`, `dbReachable: true`, and all 5 secrets `true`. Tables are auto-created on the first request via `ensureSchema()`.

`vercel.json` is already configured with `framework: "vite"`, `buildCommand: "npm run build"`, `outputDirectory: "dist"`, and an SPA rewrite that excludes `/api/*`.

---

## Deploy on Cloudflare Pages (`hilodude-app`)

### A) Install Node.js
You need **Node.js 20.19.0 or newer** (Node **22 LTS** recommended — pinned in `.node-version` and `.nvmrc`).
- **Windows:** Run `.\setup.ps1` (installs Node.js LTS via `winget` automatically) or download from https://nodejs.org/en/download.
- **macOS / Linux:** Run `bash setup.sh` (uses Homebrew or `nvm` automatically).

### B) Quick Start (One-Command Deploy)
```powershell
# Windows
.\setup.ps1
```
```bash
# macOS / Linux
chmod +x setup.sh
bash setup.sh
```
Or if Node.js is already installed:
```bash
npm install
npm run setup
```

### C) Dashboard Settings (Git)
1. **Cloudflare Dashboard → Workers & Pages → Create → "Looking to deploy Pages? Get started"**.
2. Exact build settings:
   - Framework preset: **`Vite`**
   - Build command: **`npm run build`** *(NOT `nmp run build`)*
   - Build output directory: **`dist`**
   - Deploy command: *(leave EMPTY)*
   - Env var: `NODE_VERSION` = `22`

### D) D1 Database Binding & Secrets
1. Binding name **`DB`** pointing to **`hilodude`** (configured in `wrangler.toml`).
2. Secrets (never commit keys):
```bash
npx wrangler pages secret put GEMINI_API_KEY --project-name=hilodude-app
npx wrangler pages secret put AUTH_SECRET --project-name=hilodude-app
npx wrangler pages secret put ADMIN_PASSCODE --project-name=hilodude-app
```
3. Run schema manually anytime (`ensureSchema` also creates tables automatically):
```bash
npm run db:init:remote
```

---

## Local Development
The local preview server runs on port 3000 using a file-based libSQL database (`file:./data/dev.db`) and the exact same shared API handler:
```bash
npm install
npm run dev
```

## Available Scripts
- `npm run dev` — Start local dev server (`tsx server.ts`)
- `npm run build` — Build frontend into `dist/` (`vite build`)
- `npm run preview` — Preview built `dist/` locally
- `npm run typecheck` — Run TypeScript check (`tsc --noEmit`)
- `npm run check:deploy` — Run deployment preflight checks
- `npm run db:init:remote` — Apply `schema.sql` to remote D1 database (`hilodude`)
- `npm run db:init:local` — Apply `schema.sql` to local D1 database (`hilodude`)
- `npm run deploy` — Build and deploy to Cloudflare Pages (`hilodude-app`)
- `npm run setup` — Run interactive Cloudflare Pages setup wizard

## Troubleshooting

| Error / Symptom | Fix |
| --- | --- |
| **`/api/*` returns `404` on Vercel** | Confirm `vercel.json` and `api/[...path].ts` are pushed and redeploy. |
| **`Server setup incomplete` screen** | Check `/api/health` to see which environment variable or DB binding is missing, add it, and redeploy. |
| **`No SQL statements detected.`** in D1 console | Use `npm run db:init:remote` or simply open the site (`ensureSchema` creates all tables automatically). |
| **`nmp not found`** | Fix the typo: **`npm run build`**. |
| **`wrangler deploy` asks for `[assets]`** | Wrong project type. Use **Cloudflare Pages** (`npm run deploy`). |
| **`Blocked postinstalls`** | Harmless Bun warning. `package-lock.json` is included and `bun.lock` is removed. |
| **Voice / AI coach failing** | Confirm `GEMINI_API_KEY` is set in environment variables and redeploy. |
