import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Download,
  Inbox,
  LogOut,
  MessageSquarePlus,
  Plus,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  AlertTriangle,
  Upload,
} from 'lucide-react';
import type { AdminTab, AppSettings, BuddyId, CustomInterviewQuestion, StudentLevel, TopicType } from '@/src/types';
import { BUDDY_LIST, SUBJECTS } from '@/src/constants/config';
import { DataService, type AdminOverviewResponse } from '@/src/services/DataService';
import { AIService } from '@/src/services/AIService';
import { useAppStore } from '@/src/store/useAppStore';
import { QuizBuilderTab } from '@/src/components/AdminPanel/QuizBuilderTab';
import { downloadCsv, downloadJson, formatShortDate, uid } from '@/src/utils/helpers';

const TABS: Array<{ id: AdminTab; label: string; icon: typeof BarChart3 }> = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'users', label: 'Students', icon: Users },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'weak-areas', label: 'Weak Areas', icon: AlertTriangle },
  { id: 'quizzes', label: 'Quizzes', icon: BookOpen },
  { id: 'questions', label: 'Questions', icon: MessageSquarePlus },
  { id: 'inbox', label: 'Shared Reports', icon: Inbox },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export function AdminPage() {
  const { logout, pushToast, setSettings } = useAppStore();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [aiWeakSummary, setAiWeakSummary] = useState('');
  const [noteTarget, setNoteTarget] = useState('');
  const [noteText, setNoteText] = useState('');

  // Custom question form
  const [cqText, setCqText] = useState('');
  const [cqFollowUp, setCqFollowUp] = useState('');
  const [cqIdeal, setCqIdeal] = useState('');
  const [cqLevel, setCqLevel] = useState<StudentLevel | 'all'>('all');
  const [cqType, setCqType] = useState<TopicType>('general');
  const [cqSubject, setCqSubject] = useState('General');

  // Settings form
  const [draftSettings, setDraftSettings] = useState<AppSettings | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await DataService.getAdminOverview();
      setData(res);
      setDraftSettings(res.settings);
      setSettings(res.settings);
    } catch {
      pushToast('Failed to load admin overview.', 'error');
    } finally {
      setLoading(false);
    }
  }, [pushToast, setSettings]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function addCustomQuestion() {
    if (!cqText.trim()) return;
    const item: CustomInterviewQuestion = {
      id: uid('cq'),
      level: cqLevel,
      topicType: cqType,
      subject: cqSubject,
      question: cqText.trim(),
      followUp: cqFollowUp.trim(),
      idealNote: cqIdeal.trim(),
      active: true,
      createdAt: new Date().toISOString(),
    };
    try {
      await DataService.saveCustomQuestion(item);
      setCqText('');
      setCqFollowUp('');
      setCqIdeal('');
      await loadOverview();
      pushToast('Custom question added!', 'success');
    } catch {
      pushToast('Could not save question.', 'error');
    }
  }

  async function deleteCQ(id: string) {
    try {
      await DataService.deleteCustomQuestion(id);
      await loadOverview();
    } catch {
      pushToast('Could not remove question.', 'error');
    }
  }

  async function sendNote() {
    if (!noteTarget || !noteText.trim()) return;
    try {
      await DataService.sendTeacherNote(noteTarget, noteText.trim());
      setNoteText('');
      pushToast('Encouragement note sent!', 'success');
    } catch {
      pushToast('Could not send note.', 'error');
    }
  }

  async function saveAdminSettings() {
    if (!draftSettings) return;
    try {
      const res = await DataService.saveSettings(draftSettings);
      setSettings(res.settings);
      pushToast('Settings saved to database!', 'success');
    } catch {
      pushToast('Could not save settings.', 'error');
    }
  }

  function handleBuddyImageUpload(buddyId: BuddyId, file: File | null) {
    if (!file || !draftSettings) return;
    if (file.size > 1_200_000) {
      pushToast('Please pick an image smaller than 1.2 MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      const rest = (draftSettings.customBuddies || []).filter((c) => c.buddyId !== buddyId);
      setDraftSettings({
        ...draftSettings,
        customBuddies: [...rest, { buddyId, imageUrl: url }],
      });
    };
    reader.readAsDataURL(file);
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FC] dark:bg-[#0B1120]">
        <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const avgScore = data.reports.length
    ? Math.round(data.reports.reduce((a, b) => a + b.overallScore, 0) / data.reports.length)
    : 0;
  const avgQuiz = data.attempts.length
    ? Math.round(data.attempts.reduce((a, b) => a + b.accuracy, 0) / data.attempts.length)
    : 0;
  const sharedReports = data.reports.filter((r) => r.sharedWithTeacher);

  const mistakeCounts: Record<string, number> = {};
  for (const r of data.reports) {
    for (const m of r.mistakes || []) {
      mistakeCounts[m.type] = (mistakeCounts[m.type] || 0) + 1;
    }
  }
  const topMistakes = Object.entries(mistakeCounts).sort((a, b) => b[1] - a[1]);

  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-indigo-600" />
          <span className="font-display font-bold text-lg">HILODUDE Admin Console</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadJson('hilodude-export.json', data)}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> JSON
          </button>
          <button
            onClick={() =>
              downloadCsv(
                'hilodude-students.csv',
                ['Name', 'Level', 'Goal', 'XP', 'Streak'],
                data.users.map((u) => [u.displayName, u.level, u.goal, u.xp, u.streak])
              )
            }
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-sm font-semibold"
          >
            <LogOut className="w-4 h-4" /> Exit
          </button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Students', data.users.length],
                ['Interviews', data.reports.length],
                ['Avg Score', data.reports.length ? `${avgScore}/100` : '—'],
                ['Avg Quiz', data.attempts.length ? `${avgQuiz}%` : '—'],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">{label}</p>
                  <p className="font-display font-bold text-3xl font-mono-num mt-1">{val}</p>
                </div>
              ))}
            </div>
            {data.users.length === 0 && (
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-slate-500">
                No students yet — real student accounts will appear here automatically as they sign in with their name and 4-digit PIN.
              </div>
            )}
          </div>
        )}

        {/* STUDENTS */}
        {tab === 'users' && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <h3 className="font-display font-bold text-lg">Send Encouragement Note</h3>
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  value={noteTarget}
                  onChange={(e) => setNoteTarget(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="">Pick student...</option>
                  {data.users.map((u) => (
                    <option key={u.id} value={u.id}>{u.displayName}</option>
                  ))}
                </select>
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Write a warm encouraging message..."
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <button
                  onClick={() => void sendNote()}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                >
                  Send
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-4">Name</th>
                    <th className="p-4">Level</th>
                    <th className="p-4">Goal</th>
                    <th className="p-4">XP</th>
                    <th className="p-4">Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.users.length === 0 ? (
                    <tr><td colSpan={5} className="p-8 text-center text-slate-500">No students yet.</td></tr>
                  ) : (
                    data.users.map((u) => (
                      <tr key={u.id}>
                        <td className="p-4 font-semibold">{u.displayName}</td>
                        <td className="p-4 capitalize">{u.level}</td>
                        <td className="p-4">{u.goal}</td>
                        <td className="p-4 font-mono-num">{u.xp}</td>
                        <td className="p-4 font-mono-num">{u.streak}d</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* LEADERBOARD */}
        {tab === 'leaderboard' && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h3 className="font-display font-bold text-xl">XP Leaderboard</h3>
            {data.users.length === 0 ? (
              <p className="text-sm text-slate-500">No students yet.</p>
            ) : (
              [...data.users]
                .sort((a, b) => b.xp - a.xp)
                .map((u, idx) => (
                  <div key={u.id} className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <span className="font-semibold">
                      <span className="font-mono-num text-indigo-600 mr-3">#{idx + 1}</span>
                      {u.displayName}
                    </span>
                    <span className="font-mono-num text-sm font-bold">{u.xp} XP · {u.streak}d streak</span>
                  </div>
                ))
            )}
          </div>
        )}

        {/* WEAK AREAS */}
        {tab === 'weak-areas' && (
          <div className="space-y-4">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h3 className="font-display font-bold text-xl">Common Mistake Patterns</h3>
                <button
                  onClick={async () => {
                    const txt = await AIService.getWeakAreasSummary({ topMistakes, totalReports: data.reports.length });
                    setAiWeakSummary(txt || 'Encourage students to focus on concise 3-part answers and silent pauses.');
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                >
                  <Sparkles className="w-4 h-4" /> Coach Summary
                </button>
              </div>
              {aiWeakSummary && (
                <p className="text-sm bg-indigo-50 dark:bg-indigo-950/40 rounded-2xl p-4">{aiWeakSummary}</p>
              )}
              {topMistakes.length === 0 ? (
                <p className="text-sm text-slate-500">No interview mistakes recorded yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {topMistakes.map(([type, count]) => (
                    <div key={type} className="space-y-1">
                      <div className="flex justify-between text-sm font-semibold">
                        <span className="capitalize">{type}</span>
                        <span className="font-mono-num">{count}</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-amber-500 rounded-full" style={{ width: `${Math.min(100, (count / topMistakes[0][1]) * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* QUIZZES */}
        {tab === 'quizzes' && (
          <QuizBuilderTab quizzes={data.quizzes} students={data.users} onRefresh={loadOverview} onToast={pushToast} />
        )}

        {/* CUSTOM QUESTIONS */}
        {tab === 'questions' && (
          <div className="space-y-5">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h3 className="font-display font-bold text-xl">Add Custom Interview Question</h3>
              <textarea
                rows={2}
                placeholder="Enter interview question..."
                value={cqText}
                onChange={(e) => setCqText(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={cqLevel} onChange={(e) => setCqLevel(e.target.value as StudentLevel | 'all')} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  <option value="all">All levels</option>
                  <option value="junior">Junior</option>
                  <option value="school">School</option>
                  <option value="college">College</option>
                </select>
                <select value={cqType} onChange={(e) => setCqType(e.target.value as TopicType)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  <option value="general">General</option>
                  <option value="subject">Subject</option>
                  <option value="pyq">PYQ-Style</option>
                </select>
                <select value={cqSubject} onChange={(e) => setCqSubject(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                  <option value="General">General</option>
                  {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input placeholder="Optional follow-up question" value={cqFollowUp} onChange={(e) => setCqFollowUp(e.target.value)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                <input placeholder="Optional ideal answer hint" value={cqIdeal} onChange={(e) => setCqIdeal(e.target.value)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
              </div>
              <button onClick={() => void addCustomQuestion()} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold">
                <Plus className="w-4 h-4" /> Save Question
              </button>
            </div>

            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
              <h3 className="font-display font-bold text-lg">Saved Custom Questions ({data.customQuestions.length})</h3>
              {data.customQuestions.length === 0 ? (
                <p className="text-sm text-slate-500">No custom questions added yet.</p>
              ) : (
                data.customQuestions.map((cq) => (
                  <div key={cq.id} className="flex items-start justify-between gap-3 py-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                    <div>
                      <p className="font-semibold text-sm">{cq.question}</p>
                      <p className="text-xs text-slate-500">{cq.level} · {cq.topicType} · {cq.subject}</p>
                    </div>
                    <button onClick={() => void deleteCQ(cq.id)} className="p-2 text-rose-500">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* INBOX */}
        {tab === 'inbox' && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <h3 className="font-display font-bold text-xl">Reports Shared by Students ({sharedReports.length})</h3>
            {sharedReports.length === 0 ? (
              <p className="text-sm text-slate-500">No reports shared yet.</p>
            ) : (
              sharedReports.map((r) => (
                <div key={r.id} className="py-3 border-b border-slate-100 dark:border-slate-800 last:border-0 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm">{r.userName} · {r.goal}</p>
                    <p className="text-xs text-slate-500">{formatShortDate(r.createdAt)} · {r.coachSummary.slice(0, 90)}...</p>
                  </div>
                  <span className="font-mono-num font-bold text-indigo-600">{r.overallScore}/100</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* SETTINGS (includes Custom Buddy Image Upload!) */}
        {tab === 'settings' && draftSettings && (
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
            <h3 className="font-display font-bold text-xl">Platform Settings</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <span className="text-sm font-semibold">Enable Camera Checks</span>
                <input
                  type="checkbox"
                  checked={draftSettings.enableCamera}
                  onChange={(e) => setDraftSettings({ ...draftSettings, enableCamera: e.target.checked })}
                  className="w-5 h-5"
                />
              </label>
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-sm font-semibold">Default Question Count</span>
                <select
                  value={draftSettings.defaultQuestionCount}
                  onChange={(e) => setDraftSettings({ ...draftSettings, defaultQuestionCount: Number(e.target.value) as 5 | 8 | 12 })}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value={5}>5</option>
                  <option value={8}>8</option>
                  <option value={12}>12</option>
                </select>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <h4 className="font-bold text-base">Custom Buddy Artwork (optional)</h4>
                <p className="text-xs text-slate-500">Upload your own licensed PNG/SVG character images to replace the built-in buddies.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {BUDDY_LIST.map((b) => {
                  const custom = (draftSettings.customBuddies || []).find((c) => c.buddyId === b.id);
                  return (
                    <div key={b.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 text-center space-y-2">
                      {custom?.imageUrl ? (
                        <img src={custom.imageUrl} alt={b.name} className="w-12 h-12 rounded-xl object-cover mx-auto" />
                      ) : (
                        <div className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center text-white font-bold text-xs" style={{ backgroundColor: b.primaryColor }}>
                          {b.name.slice(0, 2)}
                        </div>
                      )}
                      <p className="text-xs font-bold">{b.name}</p>
                      <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 cursor-pointer hover:underline">
                        <Upload className="w-3 h-3" /> Upload
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/svg+xml"
                          className="hidden"
                          onChange={(e) => handleBuddyImageUpload(b.id, e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              onClick={() => void saveAdminSettings()}
              className="px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
            >
              Save Settings
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
