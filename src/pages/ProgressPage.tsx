import {
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Flame, Mic, Sparkles, TrendingUp } from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';
import { BADGES } from '@/src/constants/badges';
import { GRAMMAR_TOPICS } from '@/src/constants/config';
import { formatShortDate, todayISO, xpIntoLevel } from '@/src/utils/helpers';

export function ProgressPage() {
  const { user, reports, attempts, grammarProgress, setActiveReport, setRoute } = useAppStore();
  if (!user) return null;

  const xpInfo = xpIntoLevel(user.xp);
  const latest = reports[0];
  const previous = reports[1];
  const readiness = latest?.overallScore ?? 0;

  const weekStart = todayISO(-6);
  const weekSessions = reports.filter((r) => r.createdAt.slice(0, 10) >= weekStart).length;
  const weekPct = Math.min(100, Math.round((weekSessions / Math.max(1, user.weeklyGoal)) * 100));

  const trendData = [...reports]
    .reverse()
    .slice(-12)
    .map((r) => ({ date: formatShortDate(r.createdAt), score: r.overallScore }));

  const radarData = latest
    ? [
        { skill: 'Grammar', score: latest.scores.grammar },
        { skill: 'Vocab', score: latest.scores.vocabulary },
        { skill: 'Fluency', score: latest.scores.fluency },
        { skill: 'Clarity', score: latest.scores.clarity },
        { skill: 'Confidence', score: latest.scores.confidence },
        { skill: 'Depth', score: latest.scores.depth },
      ]
    : [];

  const quizAvg = attempts.length
    ? Math.round(attempts.reduce((a, b) => a + b.accuracy, 0) / attempts.length)
    : 0;

  // Last 28 days streak heatmap
  const calendarDays = Array.from({ length: 28 }, (_, i) => {
    const key = todayISO(i - 27);
    return { key, active: user.activeDates.includes(key) };
  });

  const ringCirc = 2 * Math.PI * 36;
  const ringOffset = ringCirc - (weekPct / 100) * ringCirc;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-3xl sm:text-4xl">Progress Dashboard</h1>
        <p className="text-slate-600 dark:text-slate-400 mt-1">
          Every interview, quiz, and grammar fix is saved permanently to your account.
        </p>
      </div>

      {/* Top Progress Bars & Weekly Ring */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-500" /> Level {user.levelNumber}
            </span>
            <span className="font-mono-num text-sm font-bold">{user.xp} XP</span>
          </div>
          <div className="h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-indigo-600 rounded-full transition-all duration-700" style={{ width: `${xpInfo.pct}%` }} />
          </div>
          <p className="text-xs text-slate-500">{xpInfo.needed - xpInfo.current} XP to Level {user.levelNumber + 1}</p>
        </div>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-500">Weekly Goal</p>
            <p className="font-display font-bold text-3xl font-mono-num">
              {weekSessions} / {user.weeklyGoal}
            </p>
            <p className="text-xs text-slate-500">Interviews this week</p>
          </div>
          <svg viewBox="0 0 88 88" className="w-20 h-20 shrink-0 -rotate-90">
            <circle cx="44" cy="44" r="36" fill="none" stroke="currentColor" strokeWidth="9" className="text-slate-100 dark:text-slate-800" />
            <circle
              cx="44"
              cy="44"
              r="36"
              fill="none"
              stroke="#F59E0B"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={ringCirc}
              strokeDashoffset={ringOffset}
              className="transition-all duration-700"
            />
          </svg>
        </div>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-500">Interview Readiness</span>
            <span className="font-mono-num text-sm font-bold text-teal-600 dark:text-teal-400">{readiness}/100</span>
          </div>
          <div className="h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-indigo-500 to-teal-500 rounded-full transition-all duration-700" style={{ width: `${readiness}%` }} />
          </div>
          <p className="text-xs text-slate-500">Quiz average: <strong className="font-mono-num">{quizAvg}%</strong> ({attempts.length} quizzes)</p>
        </div>
      </div>

      {/* Empty state if brand new student */}
      {reports.length === 0 ? (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-4">
          <Mic className="w-10 h-10 mx-auto text-indigo-500" />
          <h2 className="font-display font-bold text-2xl">Your charts wake up after your first interview</h2>
          <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto text-sm">
            Zero dummy data here — every score, grammar bar, and trend line comes strictly from your real practice sessions.
          </p>
          <button
            onClick={() => setRoute('interview')}
            className="px-7 py-3.5 rounded-2xl bg-indigo-600 text-white font-bold"
          >
            Start First Interview
          </button>
        </section>
      ) : (
        <>
          {/* Trend + Radar */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
              <h2 className="font-display font-bold text-xl mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-indigo-600" /> Score Trend
              </h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <XAxis dataKey="date" stroke="#64748B" fontSize={12} />
                    <YAxis domain={[0, 100]} stroke="#64748B" fontSize={12} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="#4F46E5" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
              <h2 className="font-display font-bold text-xl mb-4">Skill Profile</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData}>
                    <PolarGrid />
                    <PolarAngleAxis dataKey="skill" fontSize={12} />
                    <Radar name="Score" dataKey="score" stroke="#0D9488" fill="#0D9488" fillOpacity={0.35} />
                    <Tooltip />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Per-Skill Bars with Deltas */}
          {latest && (
            <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
              <h2 className="font-display font-bold text-xl mb-4">Latest Skills vs Previous</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(
                  [
                    ['Grammar', 'grammar'],
                    ['Vocabulary', 'vocabulary'],
                    ['Fluency', 'fluency'],
                    ['Clarity', 'clarity'],
                    ['Confidence', 'confidence'],
                    ['Depth', 'depth'],
                  ] as Array<[string, keyof typeof latest.scores]>
                ).map(([label, key]) => {
                  const cur = Number(latest.scores[key] || 0);
                  const prevVal = previous ? Number(previous.scores[key] || 0) : null;
                  const delta = prevVal !== null ? Number((cur - prevVal).toFixed(1)) : null;
                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-sm font-semibold">
                        <span>{label}</span>
                        <span className="font-mono-num">
                          {cur}/10{' '}
                          {delta !== null && delta !== 0 && (
                            <span className={delta > 0 ? 'text-emerald-600 text-xs' : 'text-rose-600 text-xs'}>
                              ({delta > 0 ? `+${delta}` : delta})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${Math.min(100, cur * 10)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Grammar Mastery & 28-day Streak Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3">
          <h2 className="font-display font-bold text-xl">Grammar Mastery</h2>
          {GRAMMAR_TOPICS.map((t) => {
            const pct = grammarProgress.find((g) => g.topic === t.id)?.masteryPct || 0;
            return (
              <div key={t.id} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.label}</span>
                  <span className="font-mono-num">{pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-teal-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </section>

        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-xl flex items-center gap-2">
              <Flame className="w-5 h-5 text-amber-500" /> 28-Day Streak
            </h2>
            <span className="text-sm font-bold text-amber-600 dark:text-amber-400 font-mono-num">{user.streak} day{user.streak === 1 ? '' : 's'}</span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((d) => (
              <div
                key={d.key}
                title={d.key}
                className={`aspect-square rounded-lg transition-colors ${
                  d.active ? 'bg-amber-500 shadow-sm' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        </section>
      </div>

      {/* Badges Shelf */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <h2 className="font-display font-bold text-xl mb-4 flex items-center gap-2">
          <Award className="w-5 h-5 text-indigo-600" /> Badges Shelf
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {BADGES.map((b) => {
            const earned = user.badges.includes(b.id);
            return (
              <div
                key={b.id}
                className={`rounded-2xl p-4 border text-center transition-all ${
                  earned
                    ? 'border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-950/30'
                    : 'border-slate-200 dark:border-slate-800 opacity-50 grayscale'
                }`}
              >
                <div
                  className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center text-white mb-2"
                  style={{ backgroundColor: b.color }}
                >
                  <Award className="w-5 h-5" />
                </div>
                <p className="font-bold text-xs">{b.name}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Past Interview Reports */}
      {reports.length > 0 && (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
          <h2 className="font-display font-bold text-xl mb-4">Interview History</h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reports.map((r) => (
              <button
                key={r.id}
                onClick={() => {
                  setActiveReport(r);
                  setRoute('report');
                }}
                className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded-xl transition-colors"
              >
                <div>
                  <p className="font-semibold text-sm">
                    {r.goal} · {r.topicType === 'subject' ? r.subject : r.topicType.toUpperCase()}
                  </p>
                  <p className="text-xs text-slate-500">{formatShortDate(r.createdAt)}</p>
                </div>
                <span className="font-mono-num font-bold text-lg text-indigo-600 dark:text-indigo-400">
                  {r.overallScore}/100
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
