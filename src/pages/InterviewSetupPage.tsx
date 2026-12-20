import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Camera,
  CheckCircle2,
  ExternalLink,
  History,
  Infinity as InfinityIcon,
  Keyboard,
  Lock,
  Mic,
  RefreshCw,
  UserCheck,
  Volume2,
} from 'lucide-react';
import type { QuestionLimit, SubjectName, TopicType } from '@/src/types';
import { JUDGE_ROTATION, SUBJECTS } from '@/src/constants/config';
import { useAppStore } from '@/src/store/useAppStore';
import {
  isInIframe,
  MicVolumeMonitor,
  playTestChime,
  queryPermissionState,
  requestMediaWithFallback,
  stopStream,
} from '@/src/services/CameraService';

export function InterviewSetupPage() {
  const { user, reports, setActiveSetup, setRoute } = useAppStore();
  const [phase, setPhase] = useState<'setup' | 'check'>('setup');

  const [topicType, setTopicType] = useState<TopicType>('general');
  const [subject, setSubject] = useState<SubjectName>('Physics');
  const [limit, setLimit] = useState<QuestionLimit>(5);

  // Permission check state (NEVER calls getUserMedia on mount!)
  const [camPerm, setCamPerm] = useState<string>('unknown');
  const [micPerm, setMicPerm] = useState<string>('unknown');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [hasVideo, setHasVideo] = useState(false);
  const [hasAudio, setHasAudio] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [iframeBlocked, setIframeBlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const volRef = useRef<MicVolumeMonitor | null>(null);
  const inFrame = isInIframe();

  useEffect(() => {
    if (phase !== 'check') return;
    void queryPermissionState('camera').then(setCamPerm);
    void queryPermissionState('microphone').then(setMicPerm);
  }, [phase]);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  useEffect(() => {
    return () => {
      volRef.current?.stop();
      stopStream(stream);
    };
  }, [stream]);

  async function handleAllowMedia() {
    setChecking(true);
    setErrorMsg('');
    volRef.current?.stop();
    stopStream(stream);

    const res = await requestMediaWithFallback();
    setStream(res.stream);
    setHasVideo(res.hasVideo);
    setHasAudio(res.hasAudio);
    setErrorMsg(res.friendlyMessage);
    setIframeBlocked(res.isIframeBlocked);
    setChecking(false);

    void queryPermissionState('camera').then(setCamPerm);
    void queryPermissionState('microphone').then(setMicPerm);

    if (res.stream && res.hasAudio) {
      const mon = new MicVolumeMonitor();
      mon.start(res.stream, (lvl) => setMicLevel(lvl));
      volRef.current = mon;
    }
  }

  function enterRoom(mode: 'video' | 'audio' | 'typed') {
    // Auto-rotate the formal judge across interviews — NOT user-selectable
    const judgeId = JUDGE_ROTATION[reports.length % JUDGE_ROTATION.length];
    volRef.current?.stop();
    stopStream(stream);
    setStream(null);

    setActiveSetup({
      topicType,
      subject: topicType === 'subject' ? subject : undefined,
      questionLimit: limit,
      cameraEnabled: mode === 'video',
      audioOnly: mode === 'audio',
      typedMode: mode === 'typed',
      judgeId,
    });
    setRoute('interview-live');
  }

  const isKids = user?.level === 'junior';

  if (phase === 'check') {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="text-center">
          <h1 className="font-display font-bold text-3xl mb-2">Quick Mic & Camera Check</h1>
          <p className="text-slate-600 dark:text-slate-400">
            Click the button below so your browser asks cleanly for permission.
          </p>
        </div>

        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
          {/* Iframe warning + Open in New Tab */}
          {inFrame && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="text-sm text-amber-900 dark:text-amber-200">
                <strong className="block">Running inside a preview frame</strong>
                Some browsers block cameras in embedded frames. If permission fails, open in a full tab.
              </div>
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shrink-0"
              >
                Open in New Tab
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          )}

          {/* Camera Preview / Prompt Box */}
          <div className="aspect-video rounded-2xl bg-slate-900 overflow-hidden relative flex items-center justify-center">
            {hasVideo && stream ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover -scale-x-100"
              />
            ) : (
              <div className="text-center px-6 space-y-3 text-slate-300">
                <Camera className="w-12 h-12 mx-auto text-slate-500" />
                <p className="text-sm">
                  {hasAudio
                    ? 'Microphone connected! Video camera unavailable — Audio-Only mode works great.'
                    : 'Your camera preview appears here once you allow access.'}
                </p>
              </div>
            )}
          </div>

          {/* Primary explicit permission button */}
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              onClick={() => void handleAllowMedia()}
              disabled={checking}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md transition-all"
            >
              {checking ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
              {stream ? 'Retry Camera & Mic' : 'Allow Camera & Microphone'}
            </button>

            <button
              type="button"
              onClick={playTestChime}
              className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold"
            >
              <Volume2 className="w-5 h-5 text-teal-600" />
              Test sound
            </button>
          </div>

          {/* Live Mic Volume Meter */}
          {hasAudio && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" /> Mic is live — try saying “Good morning”
                </span>
                <span>{Math.round(micLevel * 100)}%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full transition-all duration-75"
                  style={{ width: `${Math.max(4, Math.min(100, micLevel * 100))}%` }}
                />
              </div>
            </div>
          )}

          {/* Friendly Lock-Icon Fix Guide when blocked */}
          {(errorMsg || camPerm === 'denied' || micPerm === 'denied') && (
            <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 p-4 space-y-3 text-sm text-rose-900 dark:text-rose-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <p>{errorMsg || 'Permission appears blocked in your browser settings.'}</p>
              </div>
              <div className="flex items-center gap-3 bg-white/80 dark:bg-slate-900/70 rounded-xl p-3 text-xs text-slate-700 dark:text-slate-300">
                <Lock className="w-5 h-5 text-indigo-600 shrink-0" />
                <span>
                  Look beside the website address bar → click the <strong>Lock / Tune icon</strong> → set{' '}
                  <strong>Camera</strong> and <strong>Microphone</strong> to <strong>Allow</strong> → click{' '}
                  <strong>Retry</strong>.
                </span>
              </div>
              {iframeBlocked && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 underline"
                >
                  Open this page in a new tab <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Enter room options */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 justify-between">
            <button
              onClick={() => setPhase('setup')}
              className="px-5 py-3 rounded-2xl text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Back
            </button>

            <div className="flex flex-wrap gap-2.5 justify-end">
              <button
                onClick={() => enterRoom('typed')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Keyboard className="w-4 h-4" />
                Typed Answers
              </button>
              {hasAudio && !hasVideo && (
                <button
                  onClick={() => enterRoom('audio')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-md"
                >
                  <Mic className="w-5 h-5" />
                  Enter Room (Audio)
                </button>
              )}
              {hasVideo && hasAudio && (
                <button
                  onClick={() => enterRoom('video')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-md"
                >
                  <Camera className="w-5 h-5" />
                  Enter Interview Room
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="text-center">
        <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight mb-2">
          Start Interview
        </h1>
        <p className="text-slate-600 dark:text-slate-400">
          Three quick taps and you are seated across from your formal interviewer.
        </p>
      </div>

      {/* Tap 1: Choose Interview Focus */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          1. Choose interview type
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {[
            {
              id: 'general' as TopicType,
              title: 'General Interview',
              desc: 'Intro, strengths, stories & goals.',
              icon: UserCheck,
            },
            {
              id: 'subject' as TopicType,
              title: 'Subject Interview',
              desc: 'Core concepts in one subject.',
              icon: BookOpen,
            },
            {
              id: 'pyq' as TopicType,
              title: 'PYQ-Style Questions',
              desc: `${user?.goal || 'Premier'} panel patterns.`,
              icon: History,
            },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = topicType === opt.id;
            return (
              <button
                key={opt.id}
                onClick={() => setTopicType(opt.id)}
                className={`p-5 rounded-3xl border-2 text-left transition-all ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-3 ${
                    active ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display font-bold text-lg">{opt.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Inline subject picker only when Subject is tapped */}
        {topicType === 'subject' && (
          <div className="pt-2 flex flex-wrap gap-2">
            {SUBJECTS.map((s) => (
              <button
                key={s}
                onClick={() => setSubject(s)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  subject === s
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Tap 2: Choose Length */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          2. Choose length
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {([5, 8, 12, null] as QuestionLimit[]).map((val) => {
            const active = limit === val;
            return (
              <button
                key={String(val)}
                onClick={() => setLimit(val)}
                className={`p-4 rounded-2xl border-2 text-center transition-all ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-300'
                }`}
              >
                <span className="font-display font-bold text-2xl flex items-center justify-center gap-1">
                  {val === null ? (
                    <>
                      <InfinityIcon className="w-6 h-6" /> Unlimited
                    </>
                  ) : (
                    `${val} Qs`
                  )}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 block mt-0.5">
                  {val === null ? 'Check-in every 10' : val === 5 ? '~4 mins' : val === 8 ? '~7 mins' : '~11 mins'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Tap 3: Enter Interview Room */}
      <div className="pt-2 flex justify-center">
        <button
          onClick={() => setPhase('check')}
          className={`inline-flex items-center justify-center gap-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-xl shadow-indigo-500/25 transition-all active:scale-[0.98] ${
            isKids ? 'px-10 py-5 text-xl' : 'px-9 py-4 text-lg'
          }`}
        >
          <Mic className="w-6 h-6" />
          Enter Interview Room
        </button>
      </div>
    </div>
  );
}
