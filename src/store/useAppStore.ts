import { create } from 'zustand';
import type {
  AppRoute,
  AppSettings,
  Badge,
  GrammarProgress,
  InterviewSetupConfig,
  Quiz,
  QuizAttempt,
  Report,
  ResumableInterview,
  TeacherNote,
  User,
} from '@/src/types';
import { clearAuthToken, DataService, getAuthToken, setAuthToken, type HealthResponse } from '@/src/services/DataService';
import { BADGES } from '@/src/constants/badges';
import { uid } from '@/src/utils/helpers';

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

const isDev = Boolean(import.meta.env?.DEV);
function debugLog(event: string, detail?: unknown) {
  if (isDev) {
    // eslint-disable-next-line no-console
    console.debug(`[HILODUDE Auth] ${event}`, detail ?? '');
  }
}

interface AppState {
  authReady: boolean;
  loading: boolean;
  authError: string | null;
  serverSetupIssue: HealthResponse | null;
  token: string | null;
  route: AppRoute;
  role: 'student' | 'admin' | null;
  user: User | null;
  reports: Report[];
  attempts: QuizAttempt[];
  resumableInterview: ResumableInterview | null;
  grammarProgress: GrammarProgress[];
  notes: TeacherNote[];
  assignedQuizzes: Quiz[];
  settings: AppSettings;

  activeSetup: InterviewSetupConfig | null;
  activeReport: Report | null;
  activeQuiz: Quiz | null;
  grammarFixTopic: string | null;

  theme: 'light' | 'dark';
  reducedMotion: boolean;
  toasts: ToastMessage[];
  celebrateBadge: Badge | null;

  boot: () => Promise<void>;
  checkServerHealth: () => Promise<boolean>;
  hydrateMe: (opts?: { preserveCurrentViewOnFail?: boolean }) => Promise<void>;
  applyLoginSuccess: (payload: {
    token: string;
    user: User;
    isNewUser: boolean;
    profileComplete: boolean;
  }) => void;
  applyAdminLoginSuccess: (token: string) => void;
  clearAuthError: () => void;

  setRoute: (route: AppRoute) => void;
  setTheme: (theme: 'light' | 'dark') => void;
  toggleTheme: () => void;
  setReducedMotion: (v: boolean) => void;
  pushToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  dismissBadge: () => void;

  setUser: (u: User | null) => void;
  setActiveSetup: (s: InterviewSetupConfig | null) => void;
  setActiveReport: (r: Report | null) => void;
  setActiveQuiz: (q: Quiz | null) => void;
  setGrammarFixTopic: (t: string | null) => void;
  setResumableInterview: (r: ResumableInterview | null) => void;
  setSettings: (s: AppSettings) => void;

  addReport: (r: Report, updatedUser?: User) => void;
  addAttempt: (a: QuizAttempt, updatedUser?: User) => void;
  upsertGrammarProgress: (gp: GrammarProgress) => void;
  markNoteReadLocal: (id: string) => void;
  logout: () => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettings = {
  enableCamera: true,
  defaultQuestionCount: 5,
  textModel: 'gemini-helium',
  fastModel: 'gemini-3.5-flash-lite',
  customBuddies: [],
};

function readTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('hilodude_theme_v2');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore
  }
  return 'light';
}

function applyThemeDom(theme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem('hilodude_theme_v2', theme);
  } catch {
    // ignore
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  authReady: false,
  loading: false,
  authError: null,
  serverSetupIssue: null,
  token: getAuthToken(),
  route: 'login',
  role: null,
  user: null,
  reports: [],
  attempts: [],
  resumableInterview: null,
  grammarProgress: [],
  notes: [],
  assignedQuizzes: [],
  settings: DEFAULT_SETTINGS,

  activeSetup: null,
  activeReport: null,
  activeQuiz: null,
  grammarFixTopic: null,

  theme: readTheme(),
  reducedMotion: false,
  toasts: [],
  celebrateBadge: null,

  async checkServerHealth() {
    try {
      const h = await DataService.health();
      const isVercel = h.platform === 'vercel';
      const hasDbIssue = h.dbConfigured === false || h.dbBound === false || h.dbReachable === false;
      const hasCoreSecretIssue =
        h.secrets &&
        (!h.secrets.GEMINI_API_KEY || !h.secrets.AUTH_SECRET || !h.secrets.ADMIN_PASSCODE);
      const hasTursoIssue =
        isVercel &&
        h.secrets &&
        (!h.secrets.TURSO_DATABASE_URL || !h.secrets.TURSO_AUTH_TOKEN);
      if (hasDbIssue || hasCoreSecretIssue || hasTursoIssue) {
        set({ serverSetupIssue: h });
        return false;
      }
      set({ serverSetupIssue: null });
      return true;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 404) {
        set({
          serverSetupIssue: {
            ok: false,
            platform: 'vercel',
            dbConfigured: false,
            dbBound: false,
            dbReachable: false,
            tables: [],
            apiMissing: true,
            secrets: {
              GEMINI_API_KEY: false,
              AUTH_SECRET: false,
              ADMIN_PASSCODE: false,
              TURSO_DATABASE_URL: false,
              TURSO_AUTH_TOKEN: false,
            },
            version: '2.0.0',
          },
        });
        return false;
      }
      // Transient network error — don't falsely lock into setup helper
      return true;
    }
  },

  async boot() {
    applyThemeDom(get().theme);
    const storedToken = getAuthToken();
    debugLog('boot start', { hasStoredToken: Boolean(storedToken) });
    const healthy = await get().checkServerHealth();
    if (!healthy) {
      set({ authReady: true });
      return;
    }
    await get().hydrateMe({ preserveCurrentViewOnFail: false });
    set({ authReady: true });
    debugLog('boot done', { authReady: true, route: get().route, hasUser: Boolean(get().user) });
  },

  async hydrateMe(opts) {
    const preserve = Boolean(opts?.preserveCurrentViewOnFail);
    set({ loading: true });
    try {
      const me = await DataService.getMe();
      debugLog('/api/me result', { authenticated: me.authenticated, role: me.role, userId: me.user?.id });

      if (!me.authenticated) {
        if (!preserve) {
          clearAuthToken();
          set({
            token: null,
            role: null,
            user: null,
            route: 'login',
            loading: false,
          });
        } else {
          set({
            loading: false,
            authError: 'Could not sync your latest saved progress right now — continuing with your active session.',
          });
        }
        return;
      }

      if (me.role === 'admin') {
        set({
          role: 'admin',
          user: null,
          settings: { ...DEFAULT_SETTINGS, ...(me.settings || {}) },
          route: 'admin',
          authError: null,
          loading: false,
        });
        return;
      }

      const prevBadges = new Set(get().user?.badges || []);
      const nextUser = me.user || null;
      const newBadgeId = nextUser?.badges.find((b) => prevBadges.size > 0 && !prevBadges.has(b));
      const newBadge = newBadgeId ? BADGES.find((b) => b.id === newBadgeId) || null : null;
      const currentRoute = get().route;
      const nextRoute: AppRoute =
        nextUser && !nextUser.onboardingDone
          ? 'onboarding'
          : currentRoute === 'login' || currentRoute === 'onboarding'
            ? 'home'
            : currentRoute;

      set({
        role: 'student',
        user: nextUser,
        reports: me.reports || [],
        attempts: me.attempts || [],
        resumableInterview: me.resumableInterview || null,
        grammarProgress: me.grammar || [],
        notes: me.notes || [],
        assignedQuizzes: me.assignedQuizzes || [],
        settings: { ...DEFAULT_SETTINGS, ...(me.settings || {}) },
        celebrateBadge: newBadge || get().celebrateBadge,
        route: nextRoute,
        authError: null,
        loading: false,
      });
      debugLog('store hydrated from /api/me', { nextRoute });
    } catch (err) {
      const status = (err as { status?: number })?.status;
      debugLog('/api/me failed', { status, message: (err as Error)?.message });

      if (status === 401) {
        if (preserve) {
          set({
            loading: false,
            authError: 'Session verification returned 401 — please refresh or sign in again if saving fails.',
          });
        } else {
          clearAuthToken();
          let pubSettings = DEFAULT_SETTINGS;
          try {
            pubSettings = await DataService.getPublicSettings();
          } catch {
            // ignore
          }
          set({
            token: null,
            role: null,
            user: null,
            reports: [],
            attempts: [],
            resumableInterview: null,
            grammarProgress: [],
            notes: [],
            assignedQuizzes: [],
            settings: { ...DEFAULT_SETTINGS, ...pubSettings },
            route: 'login',
            loading: false,
          });
        }
        return;
      }

      set({
        loading: false,
        authError: preserve
          ? 'Could not finish loading your history — retrying in the background.'
          : null,
      });
      if (!preserve) {
        get().pushToast("Can't reach the server, retrying...", 'warning');
      }
    }
  },

  applyLoginSuccess({ token, user, isNewUser, profileComplete }) {
    // 1. Persist hybrid token immediately (memory + localStorage try/catch)
    setAuthToken(token);
    const goOnboarding = isNewUser || profileComplete === false || !user.onboardingDone;
    const nextRoute: AppRoute = goOnboarding ? 'onboarding' : 'home';

    // 2. Update store immediately WITHOUT waiting for a second /api/me call
    set({
      token,
      role: 'student',
      user,
      authReady: true,
      loading: false,
      authError: null,
      route: nextRoute,
    });
    debugLog('store updated from login response', { userId: user.id, isNewUser, profileComplete, nextRoute });

    if (typeof window !== 'undefined') window.scrollTo(0, 0);

    if (goOnboarding) {
      get().pushToast(`Welcome, ${user.displayName}!`, 'success');
    } else {
      get().pushToast(`Welcome back, ${user.displayName}! Continue where you left off`, 'success');
    }

    // 3. Hydrate reports, quizzes, grammar progress, and resumable interviews asynchronously
    //    (NEVER reverts to login if this follow-up call fails inside a restricted iframe)
    void get().hydrateMe({ preserveCurrentViewOnFail: true });
  },

  applyAdminLoginSuccess(token) {
    setAuthToken(token);
    set({
      token,
      role: 'admin',
      user: null,
      authReady: true,
      loading: false,
      authError: null,
      route: 'admin',
    });
    debugLog('route changed to admin');
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  },

  clearAuthError: () => set({ authError: null }),

  setRoute: (route) => {
    debugLog('route changed', { route });
    set({ route });
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  },

  setTheme: (theme) => {
    applyThemeDom(theme);
    set({ theme });
  },

  toggleTheme: () => {
    const next = get().theme === 'light' ? 'dark' : 'light';
    applyThemeDom(next);
    set({ theme: next });
  },

  setReducedMotion: (v) => set({ reducedMotion: v }),

  pushToast: (message, tone = 'info') => {
    const id = uid('tst');
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, tone }] }));
    window.setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3800);
  },

  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  dismissBadge: () => set({ celebrateBadge: null }),

  setUser: (user) => set({ user }),
  setActiveSetup: (activeSetup) => set({ activeSetup }),
  setActiveReport: (activeReport) => set({ activeReport }),
  setActiveQuiz: (activeQuiz) => set({ activeQuiz }),
  setGrammarFixTopic: (grammarFixTopic) => set({ grammarFixTopic }),
  setResumableInterview: (resumableInterview) => set({ resumableInterview }),
  setSettings: (settings) => set({ settings }),

  addReport: (r, updatedUser) => {
    const prevBadges = new Set(get().user?.badges || []);
    const earned = updatedUser?.badges.find((b) => !prevBadges.has(b));
    const badgeObj = earned ? BADGES.find((b) => b.id === earned) || null : null;
    set((s) => ({
      reports: [r, ...s.reports.filter((x) => x.id !== r.id)],
      activeReport: r,
      resumableInterview: null,
      user: updatedUser || s.user,
      celebrateBadge: badgeObj || s.celebrateBadge,
    }));
  },

  addAttempt: (a, updatedUser) => {
    const prevBadges = new Set(get().user?.badges || []);
    const earned = updatedUser?.badges.find((b) => !prevBadges.has(b));
    const badgeObj = earned ? BADGES.find((b) => b.id === earned) || null : null;
    set((s) => ({
      attempts: [a, ...s.attempts],
      user: updatedUser || s.user,
      celebrateBadge: badgeObj || s.celebrateBadge,
    }));
  },

  upsertGrammarProgress: (gp) =>
    set((s) => {
      const rest = s.grammarProgress.filter((g) => g.topic !== gp.topic);
      return { grammarProgress: [...rest, gp] };
    }),

  markNoteReadLocal: (id) =>
    set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),

  async logout() {
    try {
      await DataService.logout();
    } catch {
      clearAuthToken();
    }
    set({
      token: null,
      role: null,
      user: null,
      authError: null,
      reports: [],
      attempts: [],
      resumableInterview: null,
      grammarProgress: [],
      notes: [],
      assignedQuizzes: [],
      activeReport: null,
      activeSetup: null,
      activeQuiz: null,
      route: 'login',
    });
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  },
}));
