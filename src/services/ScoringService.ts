import type {
  CameraObservation,
  InstituteGoal,
  InterviewTurnRecord,
  Mistake,
  MistakeType,
  Report,
  SkillScores,
  StudentLevel,
  TopicType,
} from '@/src/types';
import { clampScore, countWords, detectFillers, uid, vocabVarietyScore } from '@/src/utils/helpers';
import type { FinalizeReportAIResult } from './AIService';

const LOCAL_PATTERNS: Array<{ re: RegExp; corrected: string; explanation: string; type: MistakeType }> = [
  { re: /\brevert back\b/i, corrected: 'reply', explanation: '"Revert back" is redundant — just say "reply".', type: 'word choice' },
  { re: /\breturn back\b/i, corrected: 'return', explanation: '"Return" already means go or give back.', type: 'word choice' },
  { re: /\bprepone\b/i, corrected: 'bring forward', explanation: 'Use "bring forward" or "move up" in formal English.', type: 'word choice' },
  { re: /\bdid not went\b/i, corrected: 'did not go', explanation: 'After "did not", always use the base verb.', type: 'tenses' },
  { re: /\bdid not knew\b/i, corrected: 'did not know', explanation: 'After "did not", use "know" not "knew".', type: 'tenses' },
  { re: /\bpassed out from\b/i, corrected: 'graduated from', explanation: '"Pass out" means faint — say "graduated from".', type: 'word choice' },
  { re: /\bhe go\b/i, corrected: 'he goes', explanation: 'Singular "he" takes "goes" in present tense.', type: 'subject-verb' },
  { re: /\bshe go\b/i, corrected: 'she goes', explanation: 'Singular "she" takes "goes" in present tense.', type: 'subject-verb' },
  { re: /\bmore better\b/i, corrected: 'better', explanation: 'Never use "more" before "better".', type: 'grammar' },
  { re: /\bdiscuss about\b/i, corrected: 'discuss', explanation: '"Discuss" does not need "about".', type: 'prepositions' },
  { re: /\bcope up with\b/i, corrected: 'cope with', explanation: 'Use "cope with" without "up".', type: 'prepositions' },
  { re: /\b(a) (honest|hour|apple|orange|umbrella|idea|engineer)\b/i, corrected: 'an $2', explanation: 'Use "an" before a vowel sound.', type: 'articles' },
  { re: /\bsince (\d+|two|three|four|five) (years?|months?|days?)\b/i, corrected: 'for $1 $2', explanation: 'Use "for" with a length of time, not "since".', type: 'prepositions' },
  { re: /\bfurnitures\b/i, corrected: 'furniture', explanation: '"Furniture" is uncountable — never add "s".', type: 'grammar' },
  { re: /\bchildrens\b/i, corrected: 'children', explanation: '"Children" is already plural.', type: 'grammar' },
];

export function detectLocalMistakes(text: string, questionIndex: number): Mistake[] {
  const found: Mistake[] = [];
  for (const p of LOCAL_PATTERNS) {
    const match = text.match(p.re);
    if (match) {
      const original = match[0];
      const corrected = original.replace(p.re, p.corrected);
      found.push({
        original,
        corrected,
        explanation: p.explanation,
        type: p.type,
        questionIndex,
      });
    }
  }
  return found.slice(0, 3);
}

function normalizeMistakeType(raw: string): MistakeType {
  const s = (raw || '').toLowerCase();
  if (s.includes('tense')) return 'tenses';
  if (s.includes('article')) return 'articles';
  if (s.includes('prep')) return 'prepositions';
  if (s.includes('subject') || s.includes('verb')) return 'subject-verb';
  if (s.includes('fill')) return 'filler';
  if (s.includes('word')) return 'word choice';
  if (s.includes('short')) return 'too short';
  if (s.includes('unclear')) return 'unclear';
  if (s.includes('topic')) return 'off-topic';
  return 'grammar';
}

export function buildInstantReport(params: {
  interviewId: string;
  userId: string;
  userName: string;
  level: StudentLevel;
  goal: InstituteGoal;
  topicType: TopicType;
  subject: string;
  turns: InterviewTurnRecord[];
  cameraNotes: CameraObservation[];
  previousScore?: number;
}): Report {
  const { turns, cameraNotes, level } = params;
  const answered = turns.filter((t) => !t.skipped && t.studentAnswer.trim().length > 0);
  const allText = answered.map((t) => t.studentAnswer).join(' ');

  const fillerWords: Record<string, number> = {};
  let totalFillers = 0;
  let totalWords = 0;
  let totalPauses = 0;
  let wpmSum = 0;
  let wpmCount = 0;

  const mistakes: Mistake[] = [];
  const modelAnswers: Array<{ question: string; answer: string }> = [];
  const evalScores: number[] = [];

  for (const t of answered) {
    totalWords += countWords(t.studentAnswer);
    totalPauses += t.pauseCount || 0;
    if (t.wpm > 0) {
      wpmSum += t.wpm;
      wpmCount += 1;
    }
    const f = Object.keys(t.fillerCounts || {}).length ? t.fillerCounts : detectFillers(t.studentAnswer);
    for (const [k, v] of Object.entries(f)) {
      fillerWords[k] = (fillerWords[k] || 0) + v;
      totalFillers += v;
    }
    if (t.evalJson) {
      if (typeof t.evalJson.score === 'number') evalScores.push(t.evalJson.score);
      for (const m of t.evalJson.mistakes || []) {
        mistakes.push({
          original: m.original,
          corrected: m.corrected,
          explanation: m.explanation,
          type: normalizeMistakeType(m.type),
          questionIndex: t.turnIndex,
        });
      }
      if (t.evalJson.modelAnswer) {
        modelAnswers.push({ question: t.questionText, answer: t.evalJson.modelAnswer });
      }
    } else {
      mistakes.push(...detectLocalMistakes(t.studentAnswer, t.turnIndex));
    }
  }

  // Flag frequent fillers as actionable mistakes too
  const topFiller = Object.entries(fillerWords).sort((a, b) => b[1] - a[1])[0];
  if (topFiller && topFiller[1] >= 2) {
    mistakes.push({
      original: `Used "${topFiller[0]}" ${topFiller[1]} times`,
      corrected: 'Pause silently for one calm second instead',
      explanation: 'Silent pauses sound composed and authoritative in formal interviews.',
      type: 'filler',
    });
  }

  const avgAnswerWords = answered.length ? Math.round(totalWords / answered.length) : 0;
  const wpm = wpmCount ? Math.round(wpmSum / wpmCount) : answered.length ? 115 : 0;
  const vocab = vocabVarietyScore(allText);

  const baseFromEvals = evalScores.length
    ? evalScores.reduce((a, b) => a + b, 0) / evalScores.length
    : Math.min(8.2, 4.5 + Math.min(3.5, avgAnswerWords / 18));

  const fillerPenalty = Math.min(2.5, totalFillers * 0.35);
  const paceScore = wpm === 0 ? 5 : wpm >= 100 && wpm <= 155 ? 8.6 : wpm >= 80 && wpm <= 175 ? 7.2 : 5.8;
  const depthScore = avgAnswerWords >= 45 ? 8.5 : avgAnswerWords >= 25 ? 7.4 : avgAnswerWords >= 12 ? 6.0 : 4.2;

  let bodyLanguage: number | null = null;
  if (cameraNotes.length > 0) {
    const goodEye = cameraNotes.filter((c) => c.eyeContact === 'good').length / cameraNotes.length;
    const upright = cameraNotes.filter((c) => c.posture === 'upright').length / cameraNotes.length;
    bodyLanguage = clampScore(5.5 + goodEye * 2.5 + upright * 2.0);
  }

  const grammarScore = clampScore(baseFromEvals + 0.5 - Math.min(2.5, mistakes.filter((m) => m.type !== 'filler').length * 0.45));
  const fluencyScore = clampScore(paceScore - fillerPenalty * 0.7);
  const vocabScore = clampScore(4.5 + (vocab / 100) * 4.8);
  const clarityScore = clampScore((baseFromEvals + paceScore) / 2);
  const confidenceScore = clampScore((fluencyScore + (bodyLanguage ?? paceScore)) / 2);
  const relevanceScore = clampScore(baseFromEvals);
  const timeScore = clampScore(paceScore * 0.95);

  const scores: SkillScores = {
    grammar: grammarScore,
    vocabulary: vocabScore,
    fluency: fluencyScore,
    clarity: clarityScore,
    confidence: confidenceScore,
    relevance: relevanceScore,
    bodyLanguage,
    timeManagement: timeScore,
    depth: clampScore(depthScore),
  };

  const vals = [grammarScore, vocabScore, fluencyScore, clarityScore, confidenceScore, relevanceScore, timeScore, scores.depth];
  if (bodyLanguage !== null) vals.push(bodyLanguage);
  const overallScore = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10);

  return {
    id: uid('rep'),
    interviewId: params.interviewId,
    userId: params.userId,
    userName: params.userName,
    level,
    goal: params.goal,
    topicType: params.topicType,
    subject: params.subject,
    overallScore,
    scores,
    mistakes: mistakes.slice(0, 12),
    fillerWords,
    wpm,
    pauses: totalPauses,
    avgAnswerWords,
    vocabVariety: vocab,
    strengths: [
      answered.length >= 3 ? 'Completed your interview calmly from start to finish.' : 'Great courage stepping into the interview room.',
      wpm >= 95 && wpm <= 160 ? 'Maintained a clear, steady speaking pace.' : 'Showed willingness to respond clearly to formal questions.',
      vocab >= 60 ? 'Used varied, thoughtful words in your replies.' : 'Kept your answers polite and easy to follow.',
    ],
    weaknesses: [
      totalFillers >= 3 ? `Replace filler words (${Object.keys(fillerWords).slice(0, 2).join(', ')}) with brief pauses.` : 'Add one specific real-life example to strengthen key answers.',
      mistakes.length > 0 ? 'Review the highlighted sentence tweaks below and fix them in one quick drill.' : 'Aim for slightly fuller 3-sentence answers (Answer → Reason → Example).',
    ],
    tips: [
      {
        title: 'Use Answer–Reason–Example',
        detail: 'Give your main point in one line, back it with one reason, and finish with a short real example.',
        exercise: 'Re-answer one question today in 45 seconds using this 3-part rhythm.',
      },
      {
        title: 'Swap Fillers for Quiet Pauses',
        detail: 'A silent one-second breath sounds confident and gives your brain time to pick stronger words.',
        exercise: 'Read a paragraph aloud and pause silently at every comma.',
      },
      {
        title: 'Polish Core Grammar Patterns',
        detail: 'Small fixes in tenses, articles, and prepositions lift your overall impression immediately.',
        exercise: 'Run your "Fix My Mistakes" session right after viewing this report.',
      },
      {
        title: 'Steady Speaking Pace',
        detail: 'Aim for 110–145 words per minute so interviewers catch every key idea easily.',
        exercise: 'Time yourself speaking 120 words in one calm minute.',
      },
      {
        title: 'Strong Closing Sentence',
        detail: 'End each reply on a clear, confident statement rather than trailing off.',
        exercise: 'End your next three answers with a firm takeaway line.',
      },
    ],
    modelAnswers: modelAnswers.slice(0, 5),
    coachSummary:
      level === 'junior'
        ? `Wonderful job, ${params.userName}! You answered ${answered.length} questions bravely. Keep smiling, take calm breaths, and practise a few neat sentences every day.`
        : `Solid formal performance, ${params.userName}. You completed ${answered.length} questions at ${wpm || 115} WPM with an overall readiness score of ${overallScore}/100. Focusing on your top two polish areas will lift your next session rapidly.`,
    nextPractice: [
      'Complete your Fix My Mistakes grammar drill',
      'Take today’s 10-question Daily Quiz',
      'Retry a 5-question interview in 2 days',
    ],
    sharedWithTeacher: false,
    previousScore: params.previousScore,
    createdAt: new Date().toISOString(),
    isPartial: true,
  };
}

export function mergeFinalAI(base: Report, ai: FinalizeReportAIResult | null): Report {
  if (!ai) return { ...base, isPartial: false };
  return {
    ...base,
    strengths: ai.strengths?.length ? ai.strengths : base.strengths,
    weaknesses: ai.weaknesses?.length ? ai.weaknesses : base.weaknesses,
    tips: ai.tips?.length >= 3 ? ai.tips.slice(0, 5) : base.tips,
    coachSummary: ai.coachSummary || base.coachSummary,
    nextPractice: ai.nextPractice?.length ? ai.nextPractice : base.nextPractice,
    isPartial: false,
  };
}
