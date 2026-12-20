import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, KeyRound, RefreshCw, XCircle } from 'lucide-react';
import type { HealthResponse } from '@/src/services/DataService';
import { HilodudeLogo } from '@/src/components/Brand/HilodudeLogo';

interface Props {
  health: HealthResponse;
  onRetry: () => Promise<boolean>;
}

export function ServerSetupScreen({ health, onRetry }: Props) {
  const [checking, setChecking] = useState(false);

  const isVercel = health.platform === 'vercel' || Boolean(health.apiMissing);

  const items = isVercel
    ? [
        ...(health.apiMissing
          ? [
              {
                label: 'API routes (/api/*) not found',
                ok: false,
                fix: 'Redeploy on Vercel with vercel.json present so /api/[...path].ts is built as a serverless function and not rewritten to index.html.',
                icon: Database,
              },
            ]
          : []),
        {
          label: 'Env var: TURSO_DATABASE_URL',
          ok: Boolean(health.secrets?.TURSO_DATABASE_URL),
          fix: 'Vercel Dashboard → Project Settings → Environment Variables → Add TURSO_DATABASE_URL (from your free Turso DB).',
          icon: Database,
        },
        {
          label: 'Env var: TURSO_AUTH_TOKEN',
          ok: Boolean(health.secrets?.TURSO_AUTH_TOKEN),
          fix: 'Vercel Dashboard → Project Settings → Environment Variables → Add TURSO_AUTH_TOKEN (from your free Turso DB).',
          icon: KeyRound,
        },
        {
          label: 'Database reachable',
          ok: health.dbReachable,
          fix: 'Verify TURSO_DATABASE_URL & TURSO_AUTH_TOKEN are valid and redeploy. Tables auto-create on the first request.',
          icon: Database,
        },
        {
          label: 'Env var: GEMINI_API_KEY',
          ok: Boolean(health.secrets?.GEMINI_API_KEY),
          fix: 'Vercel Dashboard → Project Settings → Environment Variables → Add GEMINI_API_KEY.',
          icon: KeyRound,
        },
        {
          label: 'Env var: AUTH_SECRET',
          ok: Boolean(health.secrets?.AUTH_SECRET),
          fix: 'Vercel Dashboard → Project Settings → Environment Variables → Add a random 32+ character AUTH_SECRET.',
          icon: KeyRound,
        },
        {
          label: 'Env var: ADMIN_PASSCODE',
          ok: Boolean(health.secrets?.ADMIN_PASSCODE),
          fix: 'Vercel Dashboard → Project Settings → Environment Variables → Add ADMIN_PASSCODE for teacher login.',
          icon: KeyRound,
        },
      ]
    : [
        {
          label: 'D1 database binding (DB)',
          ok: Boolean(health.dbBound ?? health.dbConfigured),
          fix: 'Cloudflare Dashboard → Pages → hilodude-app → Settings → Bindings → Add D1 database named DB pointing to hilodude.',
          icon: Database,
        },
        {
          label: 'Database reachable',
          ok: health.dbReachable,
          fix: 'Run "npm run db:init:remote" once, or retry deployment after binding DB. Tables auto-create on first request.',
          icon: Database,
        },
        {
          label: 'Secret: GEMINI_API_KEY',
          ok: Boolean(health.secrets?.GEMINI_API_KEY),
          fix: 'Run: npx wrangler pages secret put GEMINI_API_KEY --project-name=hilodude-app',
          icon: KeyRound,
        },
        {
          label: 'Secret: AUTH_SECRET',
          ok: Boolean(health.secrets?.AUTH_SECRET),
          fix: 'Run: npx wrangler pages secret put AUTH_SECRET --project-name=hilodude-app',
          icon: KeyRound,
        },
        {
          label: 'Secret: ADMIN_PASSCODE',
          ok: Boolean(health.secrets?.ADMIN_PASSCODE),
          fix: 'Run: npx wrangler pages secret put ADMIN_PASSCODE --project-name=hilodude-app',
          icon: KeyRound,
        },
      ];

  async function handleRetry() {
    setChecking(true);
    try {
      await onRetry();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-amber-50 via-slate-50 to-indigo-50 dark:from-[#0B1120] dark:via-[#0F172A] dark:to-[#111827] px-4 py-10">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[28px] shadow-2xl border border-amber-200 dark:border-amber-900/60 p-7 sm:p-9 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <HilodudeLogo size="sm" showTagline />
        </div>

        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
              Server setup incomplete
            </h1>
            <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base mt-1">
              Hilodude loaded, but one or more required {isVercel ? 'environment variables' : 'database bindings or secrets'} are missing. Fix the items below and redeploy.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.label}
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                item.ok
                  ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20'
                  : 'border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25'
              }`}
            >
              {item.ok ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{item.label}</p>
                {!item.ok && (
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 break-words">
                    {item.fix}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-300 space-y-1.5">
          <p className="font-bold text-slate-900 dark:text-white">Quick fix steps:</p>
          {isVercel ? (
            <ol className="list-decimal list-inside space-y-1">
              <li>Create a free Turso database and copy its URL and Auth Token.</li>
              <li>Add all 5 variables in Vercel → Project Settings → Environment Variables.</li>
              <li>Open Vercel → Deployments → <strong>Redeploy</strong> so the new variables take effect.</li>
            </ol>
          ) : (
            <ol className="list-decimal list-inside space-y-1">
              <li>Add the D1 binding named <code className="font-mono font-semibold">DB</code> pointing to <code className="font-mono">hilodude</code>.</li>
              <li>Add the missing secrets in Cloudflare Pages → Settings → Environment variables (or run <code className="font-mono">npm run setup</code>).</li>
              <li>Click <strong>Retry deployment</strong> in Cloudflare Pages so the new binding and secrets take effect.</li>
            </ol>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <a
            href="/api/health"
            target="_blank"
            rel="noreferrer"
            className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            View /api/health JSON
          </a>
          <button
            onClick={() => void handleRetry()}
            disabled={checking}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold shadow-lg shadow-indigo-500/20"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking...' : 'Check again'}
          </button>
        </div>
      </div>
    </div>
  );
}
