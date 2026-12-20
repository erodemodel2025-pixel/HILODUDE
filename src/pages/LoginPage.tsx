import { useState, type FormEvent } from 'react';
import { Delete, Loader2, Lock, Mic, ShieldCheck, X } from 'lucide-react';
import { DataService } from '@/src/services/DataService';
import { useAppStore } from '@/src/store/useAppStore';

const isDev = Boolean(import.meta.env?.DEV);

export function LoginPage() {
  const { applyLoginSuccess, applyAdminLoginSuccess, hydrateMe } = useAppStore();
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [adminOpen, setAdminOpen] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [adminErr, setAdminErr] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const canSubmit = !busy && username.trim().length >= 2 && pin.length === 4;

  function pushDigit(d: string) {
    if (busy) return;
    setError('');
    if (pin.length < 4) setPin((p) => p + d);
  }

  function popDigit() {
    if (busy) return;
    setError('');
    setPin((p) => p.slice(0, -1));
  }

  async function handleSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    setError('');

    const trimmed = username.trim();
    if (trimmed.length < 2) {
      setError('Please enter your name (at least 2 letters).');
      return;
    }
    if (pin.length !== 4) {
      setError('Tap your 4-digit PIN.');
      return;
    }

    setBusy(true);
    try {
      const res = await DataService.continueAuth(trimmed, pin);
      if (isDev) {
        // eslint-disable-next-line no-console
        console.debug('[SpeakUp Auth] login response received', {
          ok: res.ok,
          hasToken: Boolean(res.token),
          isNewUser: res.isNewUser,
          profileComplete: res.profileComplete,
          userId: res.user?.id,
        });
      }

      if (!res.ok || !res.token || !res.user) {
        setError('Something went wrong, tap Continue again');
        return;
      }

      // Immediately update global store & navigate WITHOUT waiting for a second /api/me call
      setBusy(false);
      applyLoginSuccess({
        token: res.token,
        user: res.user,
        isNewUser: res.isNewUser,
        profileComplete: res.profileComplete,
      });
    } catch (err) {
      const typedErr = err as Error & { code?: string; status?: number };
      const msg = String(typedErr?.message || '');
      const isWrongPin =
        typedErr?.status === 401 ||
        typedErr?.code === 'WRONG_PIN' ||
        /wrong pin/i.test(msg);
      const isNetwork =
        err instanceof TypeError ||
        /failed to fetch|can't reach|network/i.test(msg);

      if (isWrongPin) {
        setError('Wrong PIN, try again');
        setPin('');
      } else if (isNetwork) {
        setError("Can't reach the server, retrying...");
      } else {
        setError('Something went wrong, tap Continue again');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminSubmit(e: FormEvent) {
    e.preventDefault();
    if (adminBusy) return;
    setAdminErr('');
    setAdminBusy(true);
    try {
      const res = await DataService.adminLogin(passcode);
      setAdminOpen(false);
      setPasscode('');
      applyAdminLoginSuccess(res.token);
      void hydrateMe({ preserveCurrentViewOnFail: true });
    } catch (err) {
      setAdminErr((err as Error)?.message || 'Wrong admin passcode, try again.');
    } finally {
      setAdminBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-[#EEF2FF] via-[#F8FAFC] to-[#E0F2FE] dark:from-[#0B1120] dark:via-[#0F172A] dark:to-[#111827] px-4 py-8">
      <div className="flex-1 flex items-center justify-center">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[28px] shadow-[0_24px_60px_rgba(15,23,42,0.1)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)] border border-slate-200/80 dark:border-slate-800 p-7 sm:p-9">
          <div className="flex flex-col items-center text-center mb-7">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25 mb-4">
              <Mic className="w-8 h-8" />
            </div>
            <h1 className="font-display font-bold text-3xl tracking-tight text-slate-900 dark:text-white">
              SpeakUp Academy
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base mt-1.5">
              Enter your name and 4-digit PIN to begin or continue.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="username" className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Your Name
              </label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                disabled={busy}
                placeholder="e.g. Aarav Kumar"
                value={username}
                onChange={(e) => {
                  setError('');
                  setUsername(e.target.value);
                }}
                className="w-full px-4 py-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-lg font-medium placeholder:text-slate-400 focus:border-indigo-500 transition-colors disabled:opacity-60"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  4-Digit PIN
                </label>
                <span className="text-xs text-slate-400">New names auto-create an account</span>
              </div>

              {/* PIN dots */}
              <div className="flex justify-center gap-4 mb-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                      pin.length > i
                        ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50'
                    }`}
                  >
                    {pin.length > i && (
                      <div className="w-3.5 h-3.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                    )}
                  </div>
                ))}
              </div>

              {/* Big kid-friendly number pad */}
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={busy}
                    onClick={() => pushDigit(digit)}
                    className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 active:scale-95 text-2xl font-bold font-mono-num text-slate-800 dark:text-slate-100 transition-all disabled:opacity-50"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setPin('');
                  }}
                  className="h-14 rounded-2xl text-sm font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  Clear
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => pushDigit('0')}
                  className="h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 active:scale-95 text-2xl font-bold font-mono-num text-slate-800 dark:text-slate-100 transition-all disabled:opacity-50"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={popDigit}
                  aria-label="Backspace"
                  className="h-14 rounded-2xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  <Delete className="w-6 h-6" />
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-center text-sm font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl py-2.5 px-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full py-4 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed text-white text-lg font-bold shadow-lg shadow-indigo-500/20 transition-all active:scale-[0.98] inline-flex items-center justify-center gap-2"
            >
              {busy ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Continue'
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Subtle Teacher / Admin entry at bottom */}
      <footer className="text-center pt-6">
        <button
          onClick={() => setAdminOpen(true)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
        >
          <ShieldCheck className="w-4 h-4" />
          Teacher / Admin
        </button>
      </footer>

      {/* Admin Passcode Modal */}
      {adminOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-indigo-600" />
                Teacher / Admin
              </h2>
              <button onClick={() => setAdminOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              <input
                type="password"
                placeholder="Enter admin passcode"
                autoFocus
                disabled={adminBusy}
                value={passcode}
                onChange={(e) => {
                  setAdminErr('');
                  setPasscode(e.target.value);
                }}
                className="w-full px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
              />
              {adminErr && <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{adminErr}</p>}
              <button
                type="submit"
                disabled={adminBusy || !passcode}
                className="w-full py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold inline-flex items-center justify-center gap-2"
              >
                {adminBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  'Open Teacher Dashboard'
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
