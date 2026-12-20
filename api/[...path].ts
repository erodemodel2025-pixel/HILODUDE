// Vercel Serverless Catch-All Function: /api/[...path].ts
// Uses @libsql/client (Turso) + shared Web-standard API handler (zero Cloudflare-only code).
// Stays within Vercel free Hobby plan 10s execution limit.

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleApiRequest } from '../server/apiHandler';
import { getLibsqlDb } from '../server/libsqlAdapter';
import type { ApiEnv } from '../server/dbTypes';

export const config = {
  maxDuration: 10,
};

function buildWebRequest(req: VercelRequest): Request {
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = (Array.isArray(protoHeader) ? protoHeader[0] : protoHeader) || 'https';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
  const host = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader) || 'hilodude.vercel.app';
  const url = `${proto}://${host}${req.url || '/api'}`;

  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const item of v) headers.append(k, item);
    } else {
      headers.set(k, v);
    }
  }

  const method = req.method || 'GET';
  let body: string | undefined;
  if (method !== 'GET' && method !== 'HEAD' && req.body !== undefined && req.body !== null) {
    body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  }

  return new Request(url, { method, headers, body });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const dbUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const dbToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

  const isLocalFile = dbUrl.startsWith('file:');
  const canConnectDb = Boolean(dbUrl && (isLocalFile || dbToken));

  const env: ApiEnv = {
    DB: canConnectDb ? getLibsqlDb(dbUrl, dbToken) : undefined,
    TURSO_DATABASE_URL: dbUrl || undefined,
    TURSO_AUTH_TOKEN: dbToken || undefined,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    AUTH_SECRET: process.env.AUTH_SECRET,
    ADMIN_PASSCODE: process.env.ADMIN_PASSCODE,
    TEXT_MODEL: process.env.TEXT_MODEL,
    FAST_MODEL: process.env.FAST_MODEL,
  };

  const ipHeader = req.headers['x-forwarded-for'] || req.socket?.remoteAddress;
  const ip = (Array.isArray(ipHeader) ? ipHeader[0] : ipHeader)?.split(',')[0]?.trim();

  const webReq = buildWebRequest(req);
  const webRes = await handleApiRequest(webReq, env, { platform: 'vercel', ip });

  res.status(webRes.status);
  // Forward Set-Cookie headers properly as an array (never collapse multiple cookies)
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
}
