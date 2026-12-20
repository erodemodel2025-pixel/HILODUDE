import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { handleApiRequest } from './server/apiHandler.ts';
import { getLibsqlDb } from './server/libsqlAdapter.ts';
import type { ApiEnv } from './server/dbTypes.ts';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Ensure local data directory exists for file-based libSQL dev DB
const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const TURSO_DATABASE_URL = process.env.TURSO_DATABASE_URL || 'file:./data/dev.db';
const TURSO_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN || '';
const AUTH_SECRET = process.env.AUTH_SECRET || 'local-dev-hilodude-hmac-secret-change-in-prod';
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || 'Prithiv1705';

const db = getLibsqlDb(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN);

const serverEnv: ApiEnv = {
  DB: db,
  TURSO_DATABASE_URL,
  TURSO_AUTH_TOKEN: TURSO_AUTH_TOKEN || 'local-file-mode',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  AUTH_SECRET,
  ADMIN_PASSCODE,
  TEXT_MODEL: process.env.TEXT_MODEL || 'gemini-helium',
  FAST_MODEL: process.env.FAST_MODEL || 'gemini-3.5-flash-lite',
};

function expressToWebRequest(req: Request): globalThis.Request {
  const proto = String(req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http'));
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`);
  const url = `${proto}://${host}${req.originalUrl}`;

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else {
      headers.set(k, v);
    }
  }

  const method = req.method;
  const body =
    method !== 'GET' && method !== 'HEAD' && req.body !== undefined && req.body !== null
      ? typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body)
      : undefined;

  return new Request(url, { method, headers, body });
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Forward all /api/* requests through the exact same shared handler as Vercel & Cloudflare
  app.all('/api/*', async (req: Request, res: Response) => {
    try {
      const webReq = expressToWebRequest(req);
      const webRes = await handleApiRequest(webReq, serverEnv, {
        platform: 'local',
        ip: req.ip,
      });

      res.status(webRes.status);
      const getSetCookie = (webRes.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
      const setCookies = typeof getSetCookie === 'function' ? getSetCookie.call(webRes.headers) : [];
      webRes.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') return;
        res.setHeader(key, value);
      });
      if (setCookies.length > 0) {
        res.setHeader('Set-Cookie', setCookies);
      } else {
        const single = webRes.headers.get('set-cookie');
        if (single) res.setHeader('Set-Cookie', single);
      }

      const text = await webRes.text();
      res.send(text);
    } catch (err) {
      console.error('[HILODUDE Local Server Error]', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: "Can't reach the server, retrying..." });
    }
  });

  const server = http.createServer(app);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`HILODUDE running on http://localhost:${PORT} (DB: ${TURSO_DATABASE_URL})`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
