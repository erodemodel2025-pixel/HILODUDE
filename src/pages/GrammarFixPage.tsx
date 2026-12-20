import { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Sparkles, Volume2, Wrench } from 'lucide-react';
import type { Mistake } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { GRAMMAR_TOPICS } from '@/src/constants/config';
import { GRAMMAR_TIPS } from '@/src/constants/badges';
import { BuddyAvatar } from '@/src/components/Avatar/BuddyAvatar';
import { DataService } from '@/src/services/DataService';
import { SpeechService } from '@/src/services/SpeechService';
import { todayISO } from '@/src/utils/helpers';

const STARTER_DRILLS: Mistake[] = [
  { original: 'Yesterday I go to the cricket ground.', corrected: 'Yesterday I went to the cricket ground.', explanation: 'Use simple past "went" with "yesterday".', type: 'tenses' },
  { original: 'She is a honest captain of our house.', corrected: 'She is an honest captain of our house.', explanation: '"Honest" starts with a vowel sound, so use "an".', type: 'articles' },
  { original: 'I have lived in Pune since five years.', corrected: 'I have lived in Pune for five years.', explanation: 'Use "for" for a duration of time.', type: 'prepositions' },
  { original: 'One of my friends live near the station.', corrected: 'One of my friends lives near the station.', explanation: '"One" is singular, so add "-s" to the verb.', type: 'subject-verb' },
  { original: 'Please revert back to me by Monday.', corrected: 'Please reply to me by Monday.', explanation: 'Say "reply" instead of redundant "revert back".', type: 'word choice' },
  { original: 'I, um, actually like studied hard.', corrected: 'I studied hard for this exam.', explanation: 'Skip fillers and pause quietly for one breath.', type: 'filler' },
];

export function GrammarFixPage() {
  const {
    user,
    reports,
    activeReport,
    grammarProgress,
    grammarFixTopic,
    settings,
    setRoute,
    upsertGrammarProgress,
    pushToast,
  } = useAppStore();

  const items = useMemo<Mistake[]>(() => {
    const collected: Mistake[] = [];
    const seen = new Set<string>();
    const sources = activeReport ? [activeReport, ...reports] : reports;
    for (const rep of sources) {
      for (const m of rep.mistakes || []) {
        const key = `${m.original}|${m.corrected}`.toLowerCase();
        if (seen.has(key)) continue;
        if (grammarFixTopic && m.type !== grammarFixTopic) continue;
        seen.add(key);
        collected.push(m);
        if (collected.length >= 8) break;
      }
      if (collected.length >= 8) break;
    }
    if (collected.length > 0) return collected;
    return grammarFixTopic
      ? STARTER_DRILLS.filter((d) => d.type === grammarFixTopic)
      : STARTER_DRILLS;
  }, [activeReport, reports, grammarFixTopic]);

  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState('');
  const [checked, setChecked] = useState<null | 'right' | 'hint'>(null);
  const [fixedCount, setFixedCount] = useState(0);
  const [done, setDone] = useState(false);

  const current = items[idx];
  const tip = current ? GRAMMAR_TIPS[current.type] || GRAMMAR_TIPS.grammar : GRAMMAR_TIPS.grammar;

  async function saveTopicMastery(topic: string, success: boolean) {
    const existing = grammarProgress.find((g) => g.topic === topic);
    const nextAttempts = (existing?.attemptCount || 0) + 1;
    const nextFixed = (existing?.fixedCount || 0) + (success ? 1 : 0);
    const masteryPct = Math.round((nextFixed / Math.max(1, nextAttempts)) * 100);
    const gp = {
      topic,
      fixedCount: nextFixed,
      attemptCount: nextAttempts,
      masteryPct,
      pendingMistakes: existing?.pendingMistakes || [],
      nextReviewDate: todayISO(success ? 3 : 1),
    };
    upsertGrammarProgress(gp);
    try {
      await DataService.saveGrammarProgress(gp);
    } catch {
      // queued offline
    }
  }

  function normalize(s: string): string {
    return s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  }

  async function checkFix() {
    if (!current || !answer.trim()) return;
    const userNorm = normalize(answer);
    const targetNorm = normalize(current.corrected);
    const isClose = userNorm === targetNorm || (targetNorm.length > 6 && userNorm.includes(targetNorm.slice(0, Math.floor(targetNorm.length * 0.78))));

    if (isClose) {
      setChecked('right');
      setFixedCount((c) => c + 1);
      await saveTopicMastery(current.type, true);
    } else {
      setChecked('hint');
      await saveTopicMastery(current.type, false);
    }
  }

  function moveNext() {
    if (idx + 1 >= items.length) {
      setDone(true);
      pushToast('Grammar session complete!', 'success');
      return;
    }
    setIdx((i) => i + 1);
    setAnswer('');
    setChecked(null);
  }

  if (done) {
    return (
      <div className="max-w-xl mx-auto text-center rounded-[32px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-9 shadow-sm space-y-5">
        <div className="flex justify-center">
          <BuddyAvatar buddyId={user?.buddyId || 'balu'} emotion="happy" activity="speaking" size="xl" customBuddies={settings.customBuddies} />
        </div>
        <h1 className="font-display font-bold text-3xl">Nice work fixing {fixedCount} of {items.length}!</h1>
        <p className="text-slate-600 dark:text-slate-400">
          Your grammar mastery bars have been updated and saved to your account.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            onClick={() => setRoute('interview')}
            className="px-6 py-3 rounded-2xl bg-indigo-600 text-white font-bold"
          >
            Practise Interview
          </button>
          <button
            onClick={() => setRoute('practice')}
            className="px-6 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 font-semibold"
          >
            Back to Practice
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={() => setRoute('practice')}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <span className="text-sm font-bold font-mono-num text-indigo-600 dark:text-indigo-400">
          {fixedCount} of {items.length} fixed
        </span>
      </div>

      {/* Progress bar */}
      <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-amber-500 rounded-full transition-all duration-500"
          style={{ width: `${Math.round(((idx + (checked === 'right' ? 1 : 0)) / Math.max(1, items.length)) * 100)}%` }}
        />
      </div>

      {/* Interactive Fix Card */}
      {current && (
        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              <Wrench className="w-3.5 h-3.5" />
              {current.type}
            </span>
            <button
              onClick={() => SpeechService.speak(current.corrected, { rate: 0.92 })}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline"
            >
              <Volume2 className="w-4 h-4" />
              Hear the right version
            </button>
          </div>

          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900 p-4">
            <p className="text-xs font-bold uppercase text-rose-600 dark:text-rose-400 mb-1">Fix this sentence</p>
            <p className="text-lg font-medium text-slate-900 dark:text-slate-100">{current.original}</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="fix-input" className="text-sm font-semibold text-slate-600 dark:text-slate-300 block">
              Write the corrected sentence:
            </label>
            <input
              id="fix-input"
              type="text"
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value);
                if (checked === 'hint') setChecked(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void checkFix();
              }}
              placeholder="Type the neat sentence here..."
              className="w-full px-4 py-3.5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base font-medium focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            {checked !== 'right' ? (
              <>
                <button
                  onClick={() => void checkFix()}
                  disabled={!answer.trim()}
                  className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-bold"
                >
                  Check My Fix
                </button>
                <button
                  onClick={() => setAnswer(current.corrected)}
                  className="px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Show answer
                </button>
              </>
            ) : (
              <button
                onClick={moveNext}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              >
                <Sparkles className="w-4 h-4" />
                {idx + 1 >= items.length ? 'Finish Session' : 'Next Mistake'}
              </button>
            )}
          </div>

          {checked === 'right' && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-bold text-emerald-800 dark:text-emerald-300">Spot on!</p>
                <p className="text-slate-700 dark:text-slate-300 mt-0.5">{current.explanation}</p>
              </div>
            </div>
          )}

          {checked === 'hint' && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 text-sm space-y-1">
              <p className="font-bold text-amber-800 dark:text-amber-300">Almost! Quick rule:</p>
              <p className="text-slate-700 dark:text-slate-300">{tip.rule}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Suggested fix: <strong>{current.corrected}</strong>
              </p>
            </div>
          )}
        </section>
      )}

      {/* Topic Mastery Strip */}
      <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <h2 className="font-display font-bold text-lg mb-4">Grammar Mastery</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {GRAMMAR_TOPICS.map((t) => {
            const gp = grammarProgress.find((g) => g.topic === t.id);
            const pct = gp?.masteryPct || 0;
            return (
              <div key={t.id} className="space-y-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span>{t.label}</span>
                  <span className="font-mono-num">{pct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-teal-500 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
