import { useState } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Home,
  RotateCcw,
  Share2,
  Sparkles,
  Volume2,
  Wrench,
} from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';
import { BUDDIES } from '@/src/constants/config';
import { BuddyAvatar } from '@/src/components/Avatar/BuddyAvatar';
import { HilodudeLogo } from '@/src/components/Brand/HilodudeLogo';
import { PdfService } from '@/src/services/PdfService';
import { DataService } from '@/src/services/DataService';
import { SpeechService } from '@/src/services/SpeechService';
import { formatShortDate, highlightDiff, mistakeHeading } from '@/src/utils/helpers';

export function ReportPage() {
  const { activeReport, user, settings, setRoute, pushToast, setActiveReport } = useAppStore();
  const [sharing, setSharing] = useState(false);

  if (!activeReport) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-slate-500">No report selected yet.</p>
        <button onClick={() => setRoute('home')} className="px-6 py-3 rounded-2xl bg-indigo-600 text-white font-bold">
          Go Home
        </button>
      </div>
    );
  }

  const r = activeReport;
  const isKids = r.level === 'junior';
  const buddy = BUDDIES[user?.buddyId || 'balu'] || BUDDIES.balu;
  const fillerData = Object.entries(r.fillerWords || {}).map(([word, count]) => ({ word, count }));

  const scoreItems: Array<[string, number | null]> = [
    ['Grammar', r.scores.grammar],
    ['Vocabulary', r.scores.vocabulary],
    ['Fluency', r.scores.fluency],
    ['Clarity', r.scores.clarity],
    ['Confidence', r.scores.confidence],
    ['Relevance', r.scores.relevance],
    ['Time Mgmt', r.scores.timeManagement],
    ['Depth', r.scores.depth],
    ['Body Language', r.scores.bodyLanguage],
  ];

  async function shareTeacher() {
    setSharing(true);
    try {
      await DataService.shareReportWithTeacher(r.id);
      setActiveReport({ ...r, sharedWithTeacher: true });
      pushToast('Shared with your teacher!', 'success');
    } catch {
      pushToast('Could not share right now. Try again shortly.', 'warning');
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Live progressive finalizing banner */}
      {r.isPartial && (
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 px-4 py-3 flex items-center gap-3 text-sm font-semibold text-indigo-800 dark:text-indigo-200">
          <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin shrink-0" />
          Instant metrics are ready! Polishing personalised tips & model answers...
        </div>
      )}

      {/* Hero Overall Score + Buddy */}
      <section className="print-card rounded-[28px] bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white p-7 sm:p-9 shadow-xl flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="text-center sm:text-left space-y-2 max-w-xl">
          <div className="flex justify-center sm:justify-start mb-1">
            <HilodudeLogo size="sm" inverted />
          </div>
          <p className="text-indigo-200 text-sm font-semibold">
            {r.goal} · {r.topicType === 'subject' ? r.subject : r.topicType.toUpperCase()} · {formatShortDate(r.createdAt)}
          </p>
          <h1 className="font-display font-bold text-4xl sm:text-5xl font-mono-num">
            {r.overallScore} <span className="text-2xl text-indigo-200 font-normal">/ 100</span>
          </h1>
          <p className="text-indigo-100 text-base leading-relaxed">{r.coachSummary}</p>
        </div>
        <div className="shrink-0">
          <BuddyAvatar buddyId={user?.buddyId || 'balu'} emotion="happy" size="lg" customBuddies={settings.customBuddies} />
        </div>
      </section>

      {/* Primary Action Buttons */}
      <div className="flex flex-wrap gap-3 no-print">
        <button
          onClick={() => setRoute('grammar-fix')}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold shadow-md"
        >
          <Wrench className="w-5 h-5" />
          Fix My Mistakes
        </button>
        <button
          onClick={() => setRoute('interview')}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
        >
          <RotateCcw className="w-4 h-4" />
          Try Again
        </button>
        <button
          onClick={() => PdfService.exportReport(r)}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Download className="w-4 h-4" />
          Download PDF
        </button>
        <button
          disabled={sharing || r.sharedWithTeacher}
          onClick={() => void shareTeacher()}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-70"
        >
          {r.sharedWithTeacher ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
          {r.sharedWithTeacher ? 'Shared with Teacher' : 'Share with Teacher'}
        </button>
        <button
          onClick={() => setRoute('home')}
          className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Home className="w-4 h-4" />
          Home
        </button>
      </div>

      {/* Skill Breakdown Grid */}
      <section className="print-card rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm">
        <h2 className="font-display font-bold text-xl mb-4">Skill Scores (out of 10)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {scoreItems
            .filter(([, val]) => val !== null)
            .map(([label, val]) => (
              <div key={label} className="space-y-1.5">
                <div className="flex justify-between text-sm font-semibold">
                  <span>{label}</span>
                  <span className="font-mono-num text-indigo-600 dark:text-indigo-400">{val} / 10</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      (val || 0) >= 8 ? 'bg-emerald-500' : (val || 0) >= 6 ? 'bg-indigo-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, (val || 0) * 10)}%` }}
                  />
                </div>
              </div>
            ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 text-center">
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
            <p className="text-xs font-semibold text-slate-500">Pace</p>
            <p className="font-mono-num font-bold text-xl">{r.wpm} WPM</p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
            <p className="text-xs font-semibold text-slate-500">Pauses</p>
            <p className="font-mono-num font-bold text-xl">{r.pauses}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
            <p className="text-xs font-semibold text-slate-500">Avg Words</p>
            <p className="font-mono-num font-bold text-xl">{r.avgAnswerWords}</p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3">
            <p className="text-xs font-semibold text-slate-500">Vocab Variety</p>
            <p className="font-mono-num font-bold text-xl">{r.vocabVariety}%</p>
          </div>
        </div>
      </section>

      {/* Mistakes Found / Let's Polish This */}
      {r.mistakes.length > 0 && (
        <section className="print-card rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-display font-bold text-xl">{mistakeHeading(r.level)}</h2>
            <button
              onClick={() => setRoute('grammar-fix')}
              className="text-sm font-bold text-amber-600 dark:text-amber-400 hover:underline no-print"
            >
              Practise fixing these →
            </button>
          </div>
          <div className="space-y-3">
            {r.mistakes.map((m, i) => {
              const diff = highlightDiff(m.original, m.corrected);
              return (
                <div key={i} className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {m.type}
                    </span>
                    <button
                      onClick={() => SpeechService.speak(m.corrected, { rate: 0.92 })}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline no-print"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Hear it correctly
                    </button>
                  </div>
                  <p className="text-sm">
                    <span className="font-semibold text-rose-600 dark:text-rose-400 mr-1.5">You said:</span>
                    {diff.origParts.map((p, idx) => (
                      <span key={idx} className={p.changed ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-200 px-1 rounded mr-1' : 'mr-1'}>
                        {p.text}
                      </span>
                    ))}
                  </p>
                  <p className="text-sm">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 mr-1.5">Better:</span>
                    {diff.corrParts.map((p, idx) => (
                      <span key={idx} className={p.changed ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 font-semibold px-1 rounded mr-1' : 'mr-1'}>
                        {p.text}
                      </span>
                    ))}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{m.explanation}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filler Words Chart + Strengths/Weaknesses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="print-card rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm">
          <h2 className="font-display font-bold text-xl mb-4">Filler Words Used</h2>
          {fillerData.length === 0 ? (
            <p className="text-sm text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl p-4">
              {isKids ? 'Super clean speaking — zero filler words spotted!' : 'Clean delivery — no frequent filler words detected.'}
            </p>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fillerData}>
                  <XAxis dataKey="word" stroke="#64748B" fontSize={12} />
                  <YAxis allowDecimals={false} stroke="#64748B" fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#F59E0B" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="print-card rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm space-y-4">
          <div>
            <h3 className="font-display font-bold text-lg text-emerald-700 dark:text-emerald-400 mb-2">Strengths</h3>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              {r.strengths.map((s, i) => (
                <li key={i} className="flex gap-2"><span>•</span><span>{s}</span></li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-display font-bold text-lg text-amber-700 dark:text-amber-400 mb-2">Focus Next</h3>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
              {r.weaknesses.map((w, i) => (
                <li key={i} className="flex gap-2"><span>•</span><span>{w}</span></li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      {/* Top 5 Tips */}
      <section className="print-card rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm">
        <h2 className="font-display font-bold text-xl mb-4">Top 5 Improvement Tips</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {r.tips.map((t, i) => (
            <div key={i} className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 space-y-1">
              <p className="font-bold text-sm text-indigo-700 dark:text-indigo-300">
                {i + 1}. {t.title}
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-300">{t.detail}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                <strong>Try:</strong> {t.exercise}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Model Answers */}
      {r.modelAnswers.length > 0 && (
        <section className="print-card rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-6 shadow-sm space-y-3">
          <h2 className="font-display font-bold text-xl">Model Answers</h2>
          {r.modelAnswers.map((ma, i) => (
            <div key={i} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
              <p className="text-xs font-bold uppercase text-slate-500">{ma.question}</p>
              <p className="text-sm text-slate-800 dark:text-slate-200">{ma.answer}</p>
            </div>
          ))}
        </section>
      )}

      {/* Grounded Buddy Web Coach Card */}
      {r.webCoachAdvice && (
        <section className="print-card rounded-3xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 p-6 space-y-3">
          <h2 className="font-display font-bold text-lg flex items-center gap-2 text-indigo-900 dark:text-indigo-200">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            {buddy.name}’s Current Panel Insights ({r.goal})
          </h2>
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">{r.webCoachAdvice}</p>
          {r.webCoachSources && r.webCoachSources.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {r.webCoachSources.map((s, i) => (
                <a
                  key={i}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 hover:underline"
                >
                  {s.title || new URL(s.url).hostname}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
