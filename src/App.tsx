import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';
import { AppShell } from '@/src/components/Layout/AppShell';
import { LoginPage } from '@/src/pages/LoginPage';
import { OnboardingPage } from '@/src/pages/OnboardingPage';
import { HomePage } from '@/src/pages/HomePage';
import { InterviewSetupPage } from '@/src/pages/InterviewSetupPage';
import { InterviewLivePage } from '@/src/pages/InterviewLivePage';
import { ReportPage } from '@/src/pages/ReportPage';
import { PracticePage } from '@/src/pages/PracticePage';
import { GrammarFixPage } from '@/src/pages/GrammarFixPage';
import { ProgressPage } from '@/src/pages/ProgressPage';
import { AdminPage } from '@/src/pages/AdminPage';
import { ServerSetupScreen } from '@/src/components/Setup/ServerSetupScreen';

export default function App() {
  const {
    authReady,
    authError,
    serverSetupIssue,
    checkServerHealth,
    clearAuthError,
    boot,
    route,
    role,
    user,
    toasts,
    dismissToast,
  } = useAppStore();

  useEffect(() => {
    void boot();
  }, [boot]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  let view = null;
  if (!authReady) {
    view = (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FC] dark:bg-[#0B1120]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-500">Loading SpeakUp Academy...</p>
        </div>
      </div>
    );
  } else if (serverSetupIssue) {
    view = (
      <ServerSetupScreen
        health={serverSetupIssue}
        onRetry={async () => {
          const ok = await checkServerHealth();
          if (ok) await boot();
          return ok;
        }}
      />
    );
  } else if (role === 'admin') {
    view = <AdminPage />;
  } else if (!user) {
    view = <LoginPage />;
  } else if (!user.onboardingDone || route === 'onboarding') {
    view = <OnboardingPage />;
  } else if (route === 'interview-live') {
    view = <InterviewLivePage />;
  } else {
    view = (
      <AppShell>
        {route === 'interview' ? (
          <InterviewSetupPage />
        ) : route === 'report' ? (
          <ReportPage />
        ) : route === 'practice' ? (
          <PracticePage />
        ) : route === 'grammar-fix' ? (
          <GrammarFixPage />
        ) : route === 'progress' ? (
          <ProgressPage />
        ) : (
          <HomePage />
        )}
      </AppShell>
    );
  }

  return (
    <>
      {authError && (
        <div
          role="alert"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] max-w-lg w-[calc(100%-2rem)] flex items-center gap-2.5 px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/90 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 text-xs sm:text-sm font-semibold shadow-lg no-print"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="flex-1">{authError}</span>
          <button
            onClick={clearAuthError}
            aria-label="Dismiss alert"
            className="p-0.5 rounded hover:bg-amber-200/60 dark:hover:bg-amber-800/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {view}

      {/* Global Toast Host */}
      <div className="fixed bottom-20 md:bottom-5 right-4 z-[60] flex flex-col gap-2 max-w-sm pointer-events-none no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-xl text-sm font-semibold border ${
              t.tone === 'success'
                ? 'bg-emerald-600 text-white border-emerald-500'
                : t.tone === 'error'
                  ? 'bg-rose-600 text-white border-rose-500'
                  : t.tone === 'warning'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            <span>{t.message}</span>
            <button onClick={() => dismissToast(t.id)} className="opacity-80 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
