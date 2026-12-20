// Cloudflare Pages Function: /functions/api/[[path]].ts
// Thin wrapper forwarding to the shared Web-standard handler so Cloudflare and Vercel never diverge.

import { handleApiRequest } from '../../server/apiHandler';
import type { ApiEnv } from '../../server/dbTypes';

export async function onRequest(context: {
  request: Request;
  env: ApiEnv;
  params: { path?: string[] };
}): Promise<Response> {
  return handleApiRequest(context.request, context.env, {
    platform: 'cloudflare',
    ip: context.request.headers.get('CF-Connecting-IP') || undefined,
  });
}
