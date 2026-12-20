import { useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import type { Quiz, QuizQuestion, StudentLevel, User } from '@/src/types';
import { AIService } from '@/src/services/AIService';
import { DataService } from '@/src/services/DataService';
import { uid } from '@/src/utils/helpers';

interface QuizBuilderTabProps {
  quizzes: Quiz[];
  students: User[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'warning' | 'info' | 'error') => void;
}

export function QuizBuilderTab({ quizzes, students, onRefresh, onToast }: QuizBuilderTabProps) {
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('Prepositions & Tenses');
  const [level, setLevel] = useState<StudentLevel | 'all'>('school');
  const [audience, setAudience] = useState<'all' | 'level' | 'selected'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  async function generateWithAI() {
    setGenerating(true);
    try {
      const qs = await AIService.generateQuiz(topic, level, 5);
      setQuestions((prev) => [...prev, ...qs]);
      if (!title) setTitle(`${topic} Quiz`);
      onToast(`Drafted ${qs.length} teacher-style questions!`, 'success');
    } catch {
      onToast('Could not generate right now — you can add questions manually.', 'warning');
    } finally {
      setGenerating(false);
    }
  }

  function addManual() {
    setQuestions((prev) => [
      ...prev,
      {
        id: uid('mq'),
        prompt: '',
        options: ['', '', '', ''],
        correctIndex: 0,
        explanation: '',
        topic,
      },
    ]);
  }

  async function saveQuiz(status: 'draft' | 'published') {
    if (!title.trim() || questions.length === 0) {
      onToast('Add a quiz title and at least one question.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await DataService.saveQuiz({
        id: uid('quiz'),
        title: title.trim(),
        topic,
        level,
        audienceType: audience,
        assignedStudentIds: audience === 'selected' ? selectedIds : [],
        questions,
        status,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      setTitle('');
      setQuestions([]);
      await onRefresh();
      onToast(status === 'published' ? 'Quiz published to students!' : 'Quiz saved as draft.', 'success');
    } catch {
      onToast('Failed to save quiz.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function removeQuiz(id: string) {
    try {
      await DataService.deleteQuiz(id);
      await onRefresh();
      onToast('Quiz removed.', 'info');
    } catch {
      onToast('Could not delete quiz.', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <h3 className="font-display font-bold text-xl">Create & Assign Quiz</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            placeholder="Quiz title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
          <input
            placeholder="Topic (e.g. Idioms, Articles)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as StudentLevel | 'all')}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value="all">All levels</option>
            <option value="junior">Junior</option>
            <option value="school">School</option>
            <option value="college">College</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as 'all' | 'level' | 'selected')}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          >
            <option value="all">Assign to: Everyone</option>
            <option value="level">Assign to: Matching Level</option>
            <option value="selected">Assign to: Selected Students</option>
          </select>

          <button
            type="button"
            disabled={generating}
            onClick={() => void generateWithAI()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? 'Drafting...' : 'Generate 5 (Teacher Style)'}
          </button>

          <button
            type="button"
            onClick={addManual}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
          >
            <Plus className="w-4 h-4" /> Add Manual
          </button>
        </div>

        {audience === 'selected' && students.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {students.map((s) => {
              const on = selectedIds.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedIds((p) => (on ? p.filter((id) => id !== s.id) : [...p, s.id]))}
                  className={`px-3 py-1 rounded-xl text-xs font-semibold border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  {s.displayName}
                </button>
              );
            })}
          </div>
        )}

        {questions.length > 0 && (
          <div className="space-y-3 pt-2">
            {questions.map((q, qi) => (
              <div key={q.id} className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-4 space-y-2">
                <div className="flex gap-2">
                  <input
                    value={q.prompt}
                    placeholder={`Question ${qi + 1}`}
                    onChange={(e) => {
                      const v = e.target.value;
                      setQuestions((p) => p.map((x, idx) => (idx === qi ? { ...x, prompt: v } : x)));
                    }}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <button onClick={() => setQuestions((p) => p.filter((_, idx) => idx !== qi))} className="p-2 text-rose-500">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <input
                        type="radio"
                        checked={q.correctIndex === oi}
                        onChange={() => setQuestions((p) => p.map((x, idx) => (idx === qi ? { ...x, correctIndex: oi } : x)))}
                      />
                      <input
                        value={opt}
                        placeholder={`Option ${oi + 1}`}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuestions((p) =>
                            p.map((x, idx) => {
                              if (idx !== qi) return x;
                              const nextOpts = [...x.options];
                              nextOpts[oi] = val;
                              return { ...x, options: nextOpts };
                            })
                          );
                        }}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <div className="flex gap-3 pt-2">
              <button
                disabled={saving}
                onClick={() => void saveQuiz('published')}
                className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold"
              >
                Publish Quiz
              </button>
              <button
                disabled={saving}
                onClick={() => void saveQuiz('draft')}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
              >
                Save Draft
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Saved quizzes list */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
        <h3 className="font-display font-bold text-lg">Published & Draft Quizzes ({quizzes.length})</h3>
        {quizzes.length === 0 ? (
          <p className="text-sm text-slate-500">No teacher quizzes created yet.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {quizzes.map((qz) => (
              <div key={qz.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">{qz.title}</p>
                  <p className="text-xs text-slate-500">
                    {qz.topic} · {qz.level} · {qz.questions.length} Qs · {qz.status}
                  </p>
                </div>
                <button onClick={() => void removeQuiz(qz.id)} className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
