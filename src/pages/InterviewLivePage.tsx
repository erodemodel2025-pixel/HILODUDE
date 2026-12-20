import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Lightbulb,
  Keyboard,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AvatarActivity,
  AvatarEmotion,
  CameraObservation,
  InterviewTurnRecord,
  Viseme,
} from '@/src/types';
import { JUDGES } from '@/src/constants/config';
import { pickBankQuestions } from '@/src/constants/pyqBank';
import { RoomScene } from '@/src/components/InterviewRoom/RoomScene';
import { useAppStore } from '@/src/store/useAppStore';
import { DataService } from '@/src/services/DataService';
import { AIService } from '@/src/services/AIService';
import { SpeechService, isSpeechRecognitionSupported } from '@/src/services/SpeechService';
import {
  captureVideoFrameBase64,
  MicVolumeMonitor,
  requestMediaWithFallback,
  stopStream,
} from '@/src/services/CameraService';
import { buildInstantReport, mergeFinalAI } from '@/src/services/ScoringService';
import { calcWpm, detectFillers, formatDuration, uid } from '@/src/utils/helpers';

function greetingForHour(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function InterviewLivePage() {
  const {
    user,
    reports,
    activeSetup,
    reducedMotion,
    setRoute,
    setActiveReport,
    addReport,
    pushToast,
    setResumableInterview,
  } = useAppStore();

  const setup = activeSetup;
  const judgeId = setup?.judgeId || 'judge_male';
  const judge = JUDGES[judgeId];
  const isResuming = Boolean(setup?.resumeInterview);

  const [interviewId, setInterviewId] = useState<string | null>(setup?.resumeInterview?.id || null);
  const [bank, setBank] = useState<string[]>([]);
  const [turns, setTurns] = useState<InterviewTurnRecord[]>(setup?.resumeInterview?.turns || []);
  const [qIndex, setQIndex] = useState<number>(setup?.resumeInterview?.currentIndex || 0);
  const [currentQuestion, setCurrentQuestion] = useState<string>('');
  const [spokenSubtitle, setSpokenSubtitle] = useState<string>('');
  const [summary, setSummary] = useState<string>(setup?.resumeInterview?.summary || '');

  const [activity, setActivity] = useState<AvatarActivity>('idle');
  const [emotion, setEmotion] = useState<AvatarEmotion>('neutral');
  const [viseme, setViseme] = useState<Viseme>('closed');
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micPeak, setMicPeak] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interim, setInterim] = useState('');

  const [typedOpen, setTypedOpen] = useState(Boolean(setup?.typedMode));
  const [typedDraft, setTypedDraft] = useState('');
  const [hintText, setHintText] = useState('');
  const [hintLoading, setHintLoading] = useState(false);
  const [usedHintThisTurn, setUsedHintThisTurn] = useState(false);

  const [elapsedSec, setElapsedSec] = useState(setup?.resumeInterview?.durationSec || 0);
  const [silenceSec, setSilenceSec] = useState(0);
  const [showContinueModal, setShowContinueModal] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [cameraNotes, setCameraNotes] = useState<CameraObservation[]>(setup?.resumeInterview?.cameraNotes || []);

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const volMonitorRef = useRef<MicVolumeMonitor | null>(null);
  const turnStartRef = useRef<number>(Date.now());
  const turnsRef = useRef<InterviewTurnRecord[]>(turns);
  const lastAudioRef = useRef<number>(Date.now());
  const startedRef = useRef(false);

  turnsRef.current = turns;

  // Pause CSS animations when tab hidden
  useEffect(() => {
    const onVis = () => document.body.classList.toggle('tab-hidden', document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      document.body.classList.remove('tab-hidden');
    };
  }, []);

  // Elapsed timer
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!finishing) setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishing]);

  // Silence nudge timer (8s gentle prompt while candidate's mic is on)
  useEffect(() => {
    const t = window.setInterval(() => {
      if (micActive && !transcript.trim() && !interim.trim()) {
        const diff = Math.floor((Date.now() - lastAudioRef.current) / 1000);
        setSilenceSec(diff);
      } else {
        setSilenceSec(0);
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [micActive, transcript, interim]);

  // Start candidate media only if opted into video/audio in Setup Check screen
  useEffect(() => {
    if (!setup || setup.typedMode) return;
    let active = true;
    void (async () => {
      const res = await requestMediaWithFallback();
      if (!active) {
        stopStream(res.stream);
        return;
      }
      streamRef.current = res.stream;
      if (videoRef.current && res.hasVideo && res.stream) {
        videoRef.current.srcObject = res.stream;
      }
      if (res.stream && res.hasAudio) {
        const mon = new MicVolumeMonitor();
        mon.start(res.stream, (lvl, peak) => {
          setMicLevel(lvl);
          setMicPeak(peak);
          if (lvl > 0.14) lastAudioRef.current = Date.now();
        });
        volMonitorRef.current = mon;
      }
    })();
    return () => {
      active = false;
      volMonitorRef.current?.stop();
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, [setup]);

  // Optional 8s transient frame posture check (never stores images)
  useEffect(() => {
    if (!setup?.cameraEnabled) return;
    const interval = window.setInterval(() => {
      if (finishing || activity !== 'listening') return;
      const b64 = captureVideoFrameBase64(videoRef.current);
      if (!b64) return;
      void AIService.observeFrame(b64).then((obs) => {
        if (!obs) return;
        setCameraNotes((prev) => [
          ...prev.slice(-12),
          { timestamp: new Date().toISOString(), ...obs },
        ]);
      });
    }, 8000);
    return () => window.clearInterval(interval);
  }, [setup?.cameraEnabled, finishing, activity]);

  const speakLine = useCallback(
    (text: string, nextEmotion: AvatarEmotion = 'neutral', onDone?: () => void) => {
      setEmotion(nextEmotion);
      setActivity('speaking');
      setSpokenSubtitle(text);
      SpeechService.speak(text, {
        pitch: judge.voicePitch,
        rate: judge.voiceRate,
        preferFemale: judgeId === 'judge_female',
        onViseme: setViseme,
        onEnd: () => {
          setViseme('closed');
          setActivity('idle');
          onDone?.();
        },
      });
    },
    [judge.voicePitch, judge.voiceRate, judgeId]
  );

  // Initialize question bank & interview DB row once
  useEffect(() => {
    if (!setup || !user || startedRef.current) return;
    startedRef.current = true;

    void (async () => {
      let customQs: string[] = [];
      try {
        const list = await DataService.getCustomQuestions();
        customQs = list
          .filter(
            (q) =>
              q.active &&
              (q.level === 'all' || q.level === user.level) &&
              q.topicType === setup.topicType
          )
          .map((q) => q.question);
      } catch {
        // ignore
      }

      const curated = pickBankQuestions(user.level, user.goal, setup.topicType, setup.subject).map((q) => q.question);
      const merged = [...customQs, ...curated];
      setBank(merged);

      if (isResuming && setup.resumeInterview) {
        const nextQ = merged[setup.resumeInterview.currentIndex % merged.length] || merged[0];
        setCurrentQuestion(nextQ);
        speakLine(`Welcome back, ${user.displayName}. Let us continue. ${nextQ}`, 'pleased');
        return;
      }

      try {
        const created = await DataService.createInterview({
          topicType: setup.topicType,
          subject: setup.subject,
          judgeId,
          questionLimit: setup.questionLimit,
        });
        setInterviewId(created.id);
      } catch {
        pushToast("Could not sync session start, continuing locally.", 'warning');
      }

      const openingQ = merged[0] || 'Please introduce yourself.';
      setCurrentQuestion(openingQ);
      const opening = `${greetingForHour()}, ${user.displayName}. Please have a seat. We will begin your interview now. ${openingQ}`;
      speakLine(opening, 'pleased');
    })();

    return () => {
      SpeechService.stopSpeaking();
      SpeechService.stopListening();
    };
  }, [setup, user, isResuming, judgeId, speakLine, pushToast]);

  function startMic() {
    SpeechService.stopSpeaking();
    setViseme('closed');
    setHintText('');
    if (!isSpeechRecognitionSupported()) {
      setTypedOpen(true);
      pushToast('Voice recognition is unavailable here — please type your answer.', 'info');
      return;
    }
    setTranscript('');
    setInterim('');
    turnStartRef.current = Date.now();
    lastAudioRef.current = Date.now();
    const ok = SpeechService.startListening({
      lang: 'en-IN',
      onTranscript: (finalText, interimText) => {
        setTranscript(finalText);
        setInterim(interimText);
        lastAudioRef.current = Date.now();
      },
      onError: () => {
        setMicActive(false);
        setActivity('idle');
      },
      onEnd: () => {
        setMicActive(false);
      },
    });
    if (ok) {
      setMicActive(true);
      setActivity('listening');
    } else {
      setTypedOpen(true);
    }
  }

  function stopMicAndSubmit() {
    SpeechService.stopListening();
    setMicActive(false);
    const answer = `${transcript} ${interim}`.trim();
    setTranscript('');
    setInterim('');
    if (!answer) {
      setActivity('idle');
      pushToast('Say a short answer first, or tap Type Answer.', 'info');
      return;
    }
    void submitAnswer(answer, false);
  }

  async function finishInterview(finalTurns: InterviewTurnRecord[]) {
    if (!user || !setup || finishing) return;
    setFinishing(true);
    SpeechService.stopListening();
    setMicActive(false);
    volMonitorRef.current?.stop();
    stopStream(streamRef.current);

    const activeId = interviewId || uid('int');
    speakLine('Thank you for your time. That concludes the interview. Preparing your feedback report now.', 'pleased');

    const prevScore = reports[0]?.overallScore;
    const instant = buildInstantReport({
      interviewId: activeId,
      userId: user.id,
      userName: user.displayName,
      level: user.level,
      goal: user.goal,
      topicType: setup.topicType,
      subject: setup.subject || '',
      turns: finalTurns,
      cameraNotes,
      previousScore: prevScore,
    });

    // Show instant report in <1s!
    setActiveReport(instant);
    setResumableInterview(null);
    setRoute('report');

    // Run fast single aggregation call (<10s) & save to SQLite/D1
    const avgTurnScore = finalTurns.filter((t) => t.evalJson).length
      ? Number(
          (
            finalTurns.reduce((a, t) => a + (t.evalJson?.score || 0), 0) /
            finalTurns.filter((t) => t.evalJson).length
          ).toFixed(1)
        )
      : Number((instant.overallScore / 10).toFixed(1));

    const aiSummary = await AIService.finalizeReport({
      level: user.level,
      goal: user.goal,
      avgTurnScore,
      wpm: instant.wpm,
      fillerWords: instant.fillerWords,
      mistakeCount: instant.mistakes.length,
      notes: finalTurns.map((t) => t.evalJson?.note || '').filter(Boolean),
    });

    const finalReport = mergeFinalAI(instant, aiSummary);
    try {
      const saved = await DataService.saveReport(finalReport);
      addReport(saved.report || finalReport, saved.user);
    } catch {
      addReport(finalReport);
    }

    // Grounded web coach runs asynchronously after report renders
    void AIService.getWebCoachAdvice(user.goal, user.level, setup.topicType, finalReport.weaknesses).then((wc) => {
      if (!wc.advice) return;
      const withCoach = { ...finalReport, webCoachAdvice: wc.advice, webCoachSources: wc.sources };
      setActiveReport(withCoach);
      void DataService.saveReport(withCoach).catch(() => {});
    });
  }

  async function submitAnswer(answerText: string, typedFallback: boolean) {
    if (!user || !setup) return;
    const durationSec = Math.max(2, Math.round((Date.now() - turnStartRef.current) / 1000));
    const turnId = uid('trn');
    const newTurn: InterviewTurnRecord = {
      id: turnId,
      turnIndex: qIndex,
      questionText: currentQuestion,
      studentAnswer: answerText,
      isFollowUp: false,
      usedHint: usedHintThisTurn,
      typedFallback,
      skipped: false,
      durationSec,
      wpm: calcWpm(answerText, durationSec),
      pauseCount: silenceSec >= 4 ? 1 : 0,
      fillerCounts: detectFillers(answerText),
      evalJson: null,
    };

    const nextTurns = [...turns, newTurn];
    setTurns(nextTurns);
    setUsedHintThisTurn(false);
    setHintText('');
    setTypedDraft('');
    if (!setup.typedMode) setTypedOpen(false);
    setActivity('thinking');

    // Autosave turn immediately to DB
    if (interviewId) {
      void DataService.saveTurn(interviewId, { ...newTurn, totalElapsedSec: elapsedSec }).catch(() => {});
    }

    // Non-blocking background incremental evaluation for <15s final report!
    void AIService.evalTurn(user.level, currentQuestion, answerText).then((ev) => {
      if (!ev) return;
      setTurns((prev) => prev.map((t) => (t.id === turnId ? { ...t, evalJson: ev } : t)));
      if (interviewId) {
        void DataService.saveTurnEval(turnId, ev).catch(() => {});
      }
    });

    const nextIdx = qIndex + 1;

    // Fixed limit reached?
    if (setup.questionLimit !== null && nextIdx >= setup.questionLimit) {
      await finishInterview(nextTurns);
      return;
    }

    // Unlimited mode check-in every 10 questions
    if (setup.questionLimit === null && nextIdx > 0 && nextIdx % 10 === 0) {
      setQIndex(nextIdx);
      setShowContinueModal(true);
      setActivity('idle');
      return;
    }

    await askNextQuestion(nextIdx, answerText, nextTurns);
  }

  async function askNextQuestion(nextIdx: number, lastAnswer: string, _currentTurns: InterviewTurnRecord[]) {
    if (!user || !setup) return;
    const bankQ = bank[nextIdx % Math.max(1, bank.length)] || 'Could you share one achievement you are proud of?';
    const next = await AIService.nextTurn({
      level: user.level,
      goal: user.goal,
      topicType: setup.topicType,
      questionIndex: nextIdx + 1,
      limit: setup.questionLimit,
      allowFollowUp: nextIdx % 2 === 1,
      difficulty: Math.min(5, 2 + Math.floor(nextIdx / 3)),
      summary,
      studentAnswer: lastAnswer,
      nextBankQuestion: bankQ,
    });

    setQIndex(nextIdx);
    setSummary(next.summaryUpdate || summary);
    setCurrentQuestion(next.questionOnly || bankQ);
    turnStartRef.current = Date.now();
    speakLine(next.spokenText || bankQ, next.emotion || 'neutral');
  }

  async function handleHint() {
    if (hintLoading || !currentQuestion) return;
    setHintLoading(true);
    setUsedHintThisTurn(true);
    const text = await AIService.getHint(currentQuestion);
    setHintText(text);
    setHintLoading(false);
  }

  if (!setup || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div>
          <p className="mb-4 text-slate-600 dark:text-slate-300">No active interview configured.</p>
          <button onClick={() => setRoute('interview')} className="px-6 py-3 rounded-2xl bg-indigo-600 text-white font-bold">
            Go to Setup
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#1B1410] overflow-hidden">
      {/* Minimal formal top bar — NO nav, NO buddy, NO XP */}
      <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-between px-4 sm:px-6 py-3 bg-gradient-to-b from-black/65 to-transparent text-white/90 text-xs sm:text-sm font-medium">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${micActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'}`} />
            {setup.questionLimit === null
              ? `Question ${qIndex + 1} · Unlimited`
              : `Question ${Math.min(qIndex + 1, setup.questionLimit)} of ${setup.questionLimit}`}
          </span>
          <span className="font-mono-num text-white/70">{formatDuration(elapsedSec)}</span>
        </div>

        <button
          onClick={() => void finishInterview(turnsRef.current)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-700/85 hover:bg-rose-600 text-white font-semibold transition-colors"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          End
        </button>
      </div>

      {/* Candidate small corner camera tile */}
      {setup.cameraEnabled && (
        <div className="absolute top-14 right-4 z-30 w-28 sm:w-36 aspect-video rounded-xl overflow-hidden border-2 border-amber-200/40 shadow-2xl bg-black">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover -scale-x-100" />
        </div>
      )}

      {/* Gentle Hint or Silence Prompt */}
      {(hintText || silenceSec >= 8) && (
        <div className="absolute top-16 left-4 z-30 max-w-xs rounded-xl bg-slate-950/80 backdrop-blur-md border border-amber-300/35 text-amber-100 px-4 py-2.5 text-xs sm:text-sm shadow-xl">
          {hintText ? `Hint: ${hintText}` : 'Take your time — you may begin whenever you are ready.'}
        </div>
      )}

      {/* Live transcript preview above desk when listening */}
      {micActive && (transcript || interim) && (
        <div className="absolute inset-x-4 bottom-[27%] z-30 flex justify-center pointer-events-none">
          <div className="max-w-xl px-4 py-2 rounded-xl bg-emerald-950/80 backdrop-blur-md border border-emerald-400/30 text-emerald-50 text-sm text-center">
            {transcript} <span className="opacity-70">{interim}</span>
          </div>
        </div>
      )}

      {/* Full-screen realistic formal Room Scene */}
      <RoomScene
        judgeId={judgeId}
        activity={activity}
        emotion={emotion}
        viseme={viseme}
        micLevel={micLevel}
        micPeak={micPeak}
        reducedMotion={reducedMotion}
        subtitleText={activity === 'speaking' || !micActive ? spokenSubtitle : ''}
      >
        {/* Minimal formal bottom control bar */}
        <div className="flex items-center justify-center gap-2.5 sm:gap-4 bg-black/55 backdrop-blur-md px-4 sm:px-6 py-2.5 rounded-2xl border border-white/15 shadow-2xl">
          <button
            onClick={() => speakLine(currentQuestion, 'neutral')}
            aria-label="Repeat question"
            title="Repeat Question"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-white/85 hover:text-white hover:bg-white/10 text-xs sm:text-sm font-semibold transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">Repeat</span>
          </button>

          {/* Primary Mic Button */}
          <button
            onClick={() => (micActive ? stopMicAndSubmit() : startMic())}
            className={`relative flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold text-sm sm:text-base transition-all ${
              micActive
                ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-lg shadow-emerald-500/35'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg'
            }`}
          >
            {micActive && <span className="absolute inset-0 rounded-xl border-2 border-emerald-300 mic-ring pointer-events-none" />}
            {micActive ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            {micActive ? 'Done Speaking' : 'Speak'}
          </button>

          <button
            onClick={() => setTypedOpen((v) => !v)}
            aria-label="Type answer"
            title="Type Answer"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-white/85 hover:text-white hover:bg-white/10 text-xs sm:text-sm font-semibold transition-colors"
          >
            <Keyboard className="w-4 h-4" />
            <span className="hidden sm:inline">Type</span>
          </button>

          <button
            onClick={() => void handleHint()}
            disabled={hintLoading}
            aria-label="Hint"
            title="Hint"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-amber-200 hover:bg-white/10 text-xs sm:text-sm font-semibold transition-colors"
          >
            <Lightbulb className="w-4 h-4" />
            <span className="hidden sm:inline">{hintLoading ? '...' : 'Hint'}</span>
          </button>

          <button
            onClick={() => void finishInterview(turnsRef.current)}
            aria-label="End interview"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-300 hover:bg-rose-900/40 text-xs sm:text-sm font-semibold transition-colors"
          >
            <Volume2 className="w-4 h-4 hidden" />
            <PhoneOff className="w-4 h-4" />
            <span className="hidden sm:inline">End</span>
          </button>
        </div>
      </RoomScene>

      {/* Typed Answer Drawer */}
      {typedOpen && (
        <div className="absolute inset-x-4 bottom-24 z-40 max-w-2xl mx-auto bg-slate-950/92 backdrop-blur-md border border-white/20 rounded-2xl p-4 shadow-2xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-amber-200">Type your formal answer</span>
            <button onClick={() => setTypedOpen(false)} className="text-white/60 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex gap-2">
            <textarea
              rows={2}
              value={typedDraft}
              onChange={(e) => setTypedDraft(e.target.value)}
              placeholder="Write your reply here..."
              className="flex-1 rounded-xl bg-white/10 text-white placeholder:text-white/40 px-3 py-2 text-sm border border-white/15 focus:outline-none focus:border-amber-300 resize-none"
            />
            <button
              disabled={!typedDraft.trim()}
              onClick={() => void submitAnswer(typedDraft.trim(), true)}
              className="px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-600 text-slate-950 font-bold flex items-center justify-center"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Unlimited Mode 10-question Check-in */}
      {showContinueModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 max-w-sm w-full rounded-3xl p-7 text-center shadow-2xl">
            <h2 className="font-display font-bold text-2xl mb-2">10 questions complete!</h2>
            <p className="text-slate-600 dark:text-slate-400 text-sm mb-6">
              You are doing wonderfully. Would you like to continue for another round or view your report?
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => {
                  setShowContinueModal(false);
                  void askNextQuestion(qIndex, 'Ready to continue.', turns);
                }}
                className="w-full py-3 rounded-2xl bg-indigo-600 text-white font-bold"
              >
                Continue Interview
              </button>
              <button
                onClick={() => {
                  setShowContinueModal(false);
                  void finishInterview(turns);
                }}
                className="w-full py-3 rounded-2xl border border-slate-200 dark:border-slate-700 font-semibold"
              >
                Finish & See Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
