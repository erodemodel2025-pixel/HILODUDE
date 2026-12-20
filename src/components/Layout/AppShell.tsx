import { useState, type ReactNode } from 'react';
import {
  Award,
  BookOpen,
  Flame,
  Home,
  LogOut,
  Mic,
  Moon,
  Sun,
  TrendingUp,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { AppRoute, BuddyId, InstituteGoal, StudentLevel } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { BUDDY_LIST, INSTITUTE_GOALS, LEVEL_META } from '@/src/constants/config';
import { xpIntoLevel } from '@/src/utils/helpers';
import { BuddyAvatar } from '@/src/components/Avatar/BuddyAvatar';
import { DataService } from '@/src/services/DataService';

const NAV_ITEMS: Array<{ route: AppRoute; label: string; icon: typeof Home }> = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'interview', label: 'Interview', icon: Mic },
  { route: 'practice', label: 'Practice', icon: BookOpen },
  { route: 'progress', label: 'Progress', icon: TrendingUp },
];

export function AppShell({ children }: { children: ReactNode }) {
  const {
    route,
    setRoute,
    user,
    settings,
    theme,
    toggleTheme,
    logout,
    setUser,
    pushToast,
    celebrateBadge,
    dismissBadge,
  } = useAppStore();

  const [profileOpen, setProfileOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const isKids = user?.level === 'junior';
  const xpInfo = xpIntoLevel(user?.xp || 0);

  async function updateUserPref(patch: Partial<{ buddyId: BuddyId; level: StudentLevel; goal: InstituteGoal }>) {
    if (!user) return;
    setSavingProfile(true);
    try {
      const res = await DataService.updateProfile(patch);
      setUser(res.user);
      pushToast('Profile updated!', 'success');
    } catch {
      pushToast("Could not save profile right now.", 'warning');
    } finally {
      setSavingProfile(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Clean top bar — ZERO demo banners */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 no-print">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            onClick={() => setRoute('home')}
            className="flex items-center gap-2.5 text-left group shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
              <Mic className="w-5 h-5" />
            </div>
            <div className="leading-tight hidden sm:block">
              <span className="font-display font-bold text-base tracking-tight block">SpeakUp</span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Interview Academy</span>
            </div>
          </button>

          {/* Desktop 4-item navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {NAV_ITEMS.map(({ route: r, label, icon: Icon }) => {
              const active = route === r || (r === 'practice' && route === 'grammar-fix') || (r === 'interview' && route === 'report');
              return (
                <button
                  key={r}
                  onClick={() => setRoute(r)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Right compact stats + controls */}
          <div className="flex items-center gap-2 sm:gap-3">
            {user && (
              <>
                <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
                  <span className="text-indigo-600 dark:text-indigo-400 font-mono-num">Lv {user.levelNumber}</span>
                  <div className="w-16 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-500"
                      style={{ width: `${xpInfo.pct}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 text-sm font-bold font-mono-num">
                  <Flame className="w-4 h-4 fill-amber-500 text-amber-500" />
                  {user.streak}
                </div>
              </>
            )}

            <button
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </button>

            {user && (
              <button
                onClick={() => setProfileOpen(true)}
                aria-label="Open profile"
                className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-900/60 flex items-center justify-center overflow-hidden">
                  <BuddyAvatar buddyId={user.buddyId} size="sm" customBuddies={settings.customBuddies} className="!w-8 !h-8" />
                </div>
                <span className="hidden sm:inline text-sm font-semibold max-w-[96px] truncate">{user.displayName}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-28 md:pb-10">
        {children}
      </main>

      {/* Mobile 4-icon bottom nav */}
      <nav
        aria-label="Bottom navigation"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 px-2 py-1.5 no-print"
      >
        {NAV_ITEMS.map(({ route: r, label, icon: Icon }) => {
          const active = route === r || (r === 'practice' && route === 'grammar-fix');
          return (
            <button
              key={r}
              onClick={() => setRoute(r)}
              className={`flex flex-col items-center justify-center gap-1 py-2 rounded-xl font-semibold transition-colors ${
                isKids ? 'text-sm' : 'text-xs'
              } ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50/80 dark:bg-indigo-950/50'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className={isKids ? 'w-6 h-6' : 'w-5 h-5'} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Profile & Buddy Switcher Modal */}
      {profileOpen && user && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center">
                  <UserIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-xl">{user.displayName}</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {LEVEL_META[user.level].label} · Goal: {user.goal}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setProfileOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2">Learning Level</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['junior', 'school', 'college'] as StudentLevel[]).map((lv) => (
                    <button
                      key={lv}
                      disabled={savingProfile}
                      onClick={() => void updateUserPref({ level: lv })}
                      className={`py-2.5 px-3 rounded-xl text-sm font-semibold border transition-colors ${
                        user.level === lv
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {LEVEL_META[lv].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2">Target Goal</p>
                <div className="flex flex-wrap gap-2">
                  {INSTITUTE_GOALS.map((g) => (
                    <button
                      key={g.id}
                      disabled={savingProfile}
                      onClick={() => void updateUserPref({ goal: g.id })}
                      className={`py-1.5 px-3 rounded-xl text-sm font-semibold border transition-colors ${
                        user.goal === g.id
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2">Your Practice Buddy</p>
                <div className="grid grid-cols-4 gap-2">
                  {BUDDY_LIST.map((b) => (
                    <button
                      key={b.id}
                      disabled={savingProfile}
                      onClick={() => void updateUserPref({ buddyId: b.id })}
                      className={`flex flex-col items-center p-2 rounded-2xl border transition-all ${
                        user.buddyId === b.id
                          ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 scale-[1.03]'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <BuddyAvatar buddyId={b.id} size="sm" customBuddies={settings.customBuddies} />
                      <span className="text-[11px] font-semibold mt-1 text-center leading-tight">{b.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <button
                  onClick={() => {
                    setProfileOpen(false);
                    void logout();
                  }}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  Sign out
                </button>
                <button
                  onClick={() => setProfileOpen(false)}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Badge Unlocked Celebration */}
      {celebrateBadge && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-sm w-full rounded-3xl p-8 text-center shadow-2xl border border-amber-200 dark:border-amber-800">
            <div
              className="w-20 h-20 rounded-3xl mx-auto flex items-center justify-center text-white shadow-lg mb-4"
              style={{ backgroundColor: celebrateBadge.color }}
            >
              <Award className="w-10 h-10" />
            </div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400 mb-1">
              Badge Earned!
            </p>
            <h3 className="font-display font-bold text-2xl mb-2">{celebrateBadge.name}</h3>
            <p className="text-slate-600 dark:text-slate-300 text-sm mb-6">
              {isKids ? celebrateBadge.kidsDescription : celebrateBadge.description}
            </p>
            <button
              onClick={dismissBadge}
              className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
            >
              Awesome!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
