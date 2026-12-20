import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, Sparkles, Wrench, XCircle } from 'lucide-react';
import type { Quiz } from '@/src/types';
import { useAppStore } from '@/src/store/useAppStore';
import { buildDailyQuiz, buildTopicPracticeQuiz, TOTAL_QUIZ_COUNT } from '@/src/constants/offlineQuizBank';
import { DataService } from '@/src/services/DataService';
import { todayISO } from '@/src/utils/helpers';
import { GRAMMAR_TOPICS } from '@/src/constants/config';
import { BuddyAvatar } from '@/src/components/Avatar/BuddyAvatar';

export function PracticePage() {
  const {
    user,
    attempts,
    assignedQuizzes,
    grammarProgress,
    settings,
    setRoute,
    setGrammarFixTopic,
    addAttempt,
    pushToast,
  } = useAppStore();

  const [runningQuiz, setRunningQuiz] = useState<Quiz | null>(null);
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Array<{ questionId: string; topic: string; selectedIndex: number; correctIndex: number; isCorrect: boolean }>>([]);
  const [finished, setFinished] = useState(false);

  const weakTopics = useMemo(() => {
    const map: Record<string, { right: number; total: number }> = {};
    for (const a of attempts) {
      for (const ans of a.answers || []) {
        const k = ans.topic || 'grammar';
        if (!map[k]) map[k] = { right: 0, total: 0 };
        map[k].total += 1;
        if (ans.isCorrect) map[k].right += 1;
      }
    }
    return Object.entries(map)
      .filter(([, v]) => v.total >= 2 && v.right / v.total < 0.7)
      .sort((a, b) => a[1].right / a[1].total - b[1].right / b[1].total)
      .map(([k]) => k);
  }, [attempts]);

  const dailyQuiz = useMemo(
    () => buildDailyQuiz(user?.level || 'college', todayISO(), weakTopics, 10),
    [user?.level, weakTopics]
  );

  const dailyDoneToday = attempts.some((a) => a.isDaily && a.completedAt.startsWith(todayISO()));

  function startQuiz(q: Quiz) {
    setRunningQuiz(q);
    setQIdx(0);
    setSelected(null);
    setAnswers([]);
    setFinished(false);
  }

  async function chooseOption(idx: number) {
    if (!runningQuiz || selected !== null) return;
    const question = runningQuiz.questions[qIdx];
    const isCorrect = idx === question.correctIndex;
    setSelected(idx);
    setAnswers((prev) => [
      ...prev,
      {
        questionId: question.id,
        topic: question.topic,
        selectedIndex: idx,
        correctIndex: question.correctIndex,
        isCorrect,
      },
    ]);
  }

  async function nextQuestion() {
    if (!runningQuiz || !user) return;
    if (qIdx + 1 < runningQuiz.questions.length) {
      setQIdx((i) => i + 1);
      setSelected(null);
      return;
    }

    const score = answers.filter((a) => a.isCorrect).length;
    const total = runningQuiz.questions.length;
    setFinished(true);
    try {
      const saved = await DataService.saveQuizAttempt({
        quizId: runningQuiz.id,
        quizTitle: runningQuiz.title,
        isDaily: Boolean(runningQuiz.isDaily),
        score,
        total,
        answers,
      });
      addAttempt(
        {
          id: saved.id,
          quizId: runningQuiz.id,
          quizTitle: runningQuiz.title,
          userId: user.id,
          userName: user.displayName,
          level: user.level,
          isDaily: Boolean(runningQuiz.isDaily),
          score,
          total,
          accuracy: saved.accuracy,
          answers,
          completedAt: new Date().toISOString(),
        },
        saved.user
      );
      pushToast(`Quiz saved! +${saved.xpGain} XP`, 'success');
    } catch {
      pushToast('Quiz finished! Syncing when back online.', 'warning');
    }
  }

  if (runningQuiz && finished) {
    const score = answers.filter((a) => a.isCorrect).length;
    const total = runningQuiz.questions.length;
    const pct = Math.round((score / Math.max(1, total)) * 100);
    return (
      <div className="max-w-xl mx-auto rounded-[32px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center shadow-sm space-y-5">
        <div className="flex justify-center">
          <BuddyAvatar buddyId={user?.buddyId || 'balu'} emotion="happy" activity="speaking" size="xl" customBuddies={settings.customBuddies} />
        </div>
        <h1 className="font-display font-bold text-4xl font-mono-num">{score} / {total} ({pct}%)</h1>
        <p className="text-slate-600 dark:text-slate-400">
          {pct >= 80 ? 'Sharp accuracy! You are building real exam instincts.' : 'Great practice — every review locks the rule in faster.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button onClick={() => setRunningQuiz(null)} className="px-6 py-3 rounded-2xl bg-indigo-600 text-white font-bold">
            Back to Practice
          </button>
          <button onClick={() => setRoute('grammar-fix')} className="px-6 py-3 rounded-2xl bg-amber-500 text-slate-950 font-bold">
            Fix Mistakes
          </button>
        </div>
      </div>
    );
  }

  if (runningQuiz) {
    const q = runningQuiz.questions[qIdx];
    const progressPct = Math.round(((qIdx + (selected !== null ? 1 : 0)) / Math.max(1, runningQuiz.questions.length)) * 100);
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between text-sm font-semibold">
          <button onClick={() => setRunningQuiz(null)} className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            Exit quiz
          </button>
          <span className="font-mono-num text-indigo-600 dark:text-indigo-400">
            Question {qIdx + 1} of {runningQuiz.questions.length}
          </span>
        </div>

        <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-teal-500 rounded-full transition-all duration-300" style={{ width: `${progressPct}%` }} />
        </div>

        <section className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
            <span>{q.topic}</span>
            {q.format && <span className="text-slate-400">· {q.format.replace(/_/g, ' ')}</span>}
          </div>

          {q.passage && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-4 text-sm italic text-slate-700 dark:text-slate-300 border-l-4 border-teal-500">
              {q.passage}
            </div>
          )}

          <h2 className="font-display font-bold text-xl sm:text-2xl leading-snug">{q.prompt}</h2>

          <div className="grid gap-3">
            {q.options.map((opt, i) => {
              const isPicked = selected === i;
              const isRight = i === q.correctIndex;
              let cls = 'border-slate-200 dark:border-slate-700 hover:border-indigo-400 bg-white dark:bg-slate-900';
              if (selected !== null) {
                if (isRight) cls = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                else if (isPicked) cls = 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200';
                else cls = 'border-slate-200 dark:border-slate-800 opacity-60';
              }
              return (
                <button
                  key={i}
                  disabled={selected !== null}
                  onClick={() => void chooseOption(i)}
                  className={`p-4 rounded-2xl border-2 text-left font-medium flex items-center justify-between gap-3 transition-all ${cls}`}
                >
                  <span>
                    <strong className="mr-2 text-slate-400">{String.fromCharCode(65 + i)}.</strong>
                    {opt}
                  </span>
                  {selected !== null && isRight && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                  {selected !== null && isPicked && !isRight && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                </button>
              );
            })}
          </div>

          {selected !== null && (
            <div className="pt-2 space-y-4">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-4 text-sm text-slate-700 dark:text-slate-300">
                <strong>Why:</strong> {q.explanation}
              </div>
              <button
                onClick={() => void nextQuestion()}
                className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-2"
              >
                {qIdx + 1 >= runningQuiz.questions.length ? 'See Score' : 'Next Question'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display font-bold text-3xl sm:text-4xl">Practice Hub</h1>
        <p className="text-slate-600 dark:text-slate-400 mt-1">
          {TOTAL_QUIZ_COUNT}+ teacher-crafted exam questions & interactive grammar repair.
        </p>
      </div>

      {/* Daily Quiz Hero */}
      <section className="rounded-[28px] bg-gradient-to-br from-teal-600 to-slate-900 text-white p-7 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-lg">
        <div className="space-y-2 max-w-xl">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-xl">
            <Sparkles className="w-3.5 h-3.5" />
            {dailyDoneToday ? 'Done today · Replay anytime' : 'Today’s 10-question set'}
          </span>
          <h2 className="font-display font-bold text-2xl sm:text-3xl">Daily English Quiz</h2>
          <p className="text-teal-100 text-sm">
            {weakTopics.length > 0
              ? `Weighted gently toward your practice areas: ${weakTopics.slice(0, 2).join(', ')}.`
              : 'Mixed error spotting, idioms, prepositions, passages & GK basics.'}
          </p>
        </div>
        <button
          onClick={() => startQuiz(dailyQuiz)}
          className="px-7 py-4 rounded-2xl bg-white text-teal-800 hover:bg-teal-50 font-bold text-base shadow-lg shrink-0"
        >
          {dailyDoneToday ? 'Practise Again' : 'Start Daily Quiz'}
        </button>
      </section>

      {/* Assigned by Teacher */}
      {assignedQuizzes.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display font-bold text-xl flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-indigo-600" />
            From My Teacher
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assignedQuizzes.map((qz) => (
              <button
                key={qz.id}
                onClick={() => startQuiz(qz)}
                className="text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 hover:border-indigo-400 transition-colors"
              >
                <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{qz.topic}</p>
                <h3 className="font-display font-bold text-lg mt-0.5">{qz.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{qz.questions.length} questions{qz.dueDate ? ` · Due ${qz.dueDate}` : ''}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Fix My Mistakes Grammar Deck */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-xl flex items-center gap-2">
            <Wrench className="w-5 h-5 text-amber-500" />
            Fix My Mistakes
          </h2>
          <button
            onClick={() => {
              setGrammarFixTopic(null);
              setRoute('grammar-fix');
            }}
            className="text-sm font-bold text-amber-600 dark:text-amber-400 hover:underline"
          >
            Start full drill →
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {GRAMMAR_TOPICS.map((t) => {
            const gp = grammarProgress.find((g) => g.topic === t.id);
            const pct = gp?.masteryPct || 0;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setGrammarFixTopic(t.id);
                  setRoute('grammar-fix');
                }}
                className="text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-amber-400 transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{t.label}</span>
                  <span className="text-xs font-mono-num font-bold text-slate-500">{pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.tip}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Topic Drills from 410+ bank */}
      <section className="space-y-3">
        <h2 className="font-display font-bold text-xl flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-teal-600" />
          Topic Drills
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {['tenses', 'articles', 'prepositions', 'subject-verb', 'word choice', 'spelling', 'idiom', 'one_word', 'gk'].map((tp) => (
            <button
              key={tp}
              onClick={() => startQuiz(buildTopicPracticeQuiz(user?.level || 'college', tp, 10))}
              className="px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-500 text-sm font-semibold capitalize transition-colors"
            >
              {tp.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
