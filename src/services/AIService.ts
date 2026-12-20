import type {
  AvatarEmotion,
  GroundedSource,
  InstituteGoal,
  QuizQuestion,
  ReportTip,
  StudentLevel,
  TopicType,
  TurnEval,
} from '@/src/types';

import { buildAuthHeaders } from '@/src/services/DataService';

async function callProxy<T>(action: string, payload: Record<string, unknown>, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('/api/gemini', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(),
      body: JSON.stringify({ action, payload }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`AI proxy error (${res.status})`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface TurnAIResult {
  reaction: string;
  nextAction: 'followup' | 'next';
  spokenText: string;
  questionOnly: string;
  emotion: AvatarEmotion;
  qualityEstimate: number;
  summaryUpdate: string;
}

export interface FinalizeReportAIResult {
  strengths: string[];
  weaknesses: string[];
  tips: ReportTip[];
  coachSummary: string;
  nextPractice: string[];
}

export interface CameraObsResult {
  eyeContact: 'good' | 'fair' | 'away';
  posture: 'upright' | 'slouching' | 'leaning';
  smile: 'warm' | 'neutral' | 'tense';
  notes: string;
}

export const AIService = {
  async nextTurn(params: {
    level: StudentLevel;
    goal: InstituteGoal;
    topicType: TopicType;
    questionIndex: number;
    limit: number | null;
    allowFollowUp: boolean;
    difficulty: number;
    summary: string;
    studentAnswer: string;
    nextBankQuestion: string;
  }): Promise<TurnAIResult> {
    try {
      return await callProxy<TurnAIResult>('turn', params, 12000);
    } catch {
      return {
        reaction: 'Thank you for sharing that.',
        nextAction: 'next',
        spokenText: `Thank you. ${params.nextBankQuestion}`,
        questionOnly: params.nextBankQuestion,
        emotion: 'neutral',
        qualityEstimate: 3,
        summaryUpdate: params.summary,
      };
    }
  },

  async getHint(question: string): Promise<string> {
    try {
      const r = await callProxy<{ text: string }>('hint', { question }, 8000);
      return r.text || 'Try starting with: "In my experience, ..."';
    } catch {
      return 'Start with one clear sentence, then share one short example.';
    }
  },

  async evalTurn(level: StudentLevel, question: string, answer: string): Promise<TurnEval | null> {
    if (!answer.trim()) return null;
    try {
      return await callProxy<TurnEval>('eval-turn', { level, question, answer }, 12000);
    } catch {
      return null;
    }
  },

  async finalizeReport(payload: {
    level: StudentLevel;
    goal: InstituteGoal;
    avgTurnScore: number;
    wpm: number;
    fillerWords: Record<string, number>;
    mistakeCount: number;
    notes: string[];
  }): Promise<FinalizeReportAIResult | null> {
    try {
      return await callProxy<FinalizeReportAIResult>('finalize-report', payload, 10000);
    } catch {
      return null;
    }
  },

  async observeFrame(imageBase64: string): Promise<CameraObsResult | null> {
    try {
      return await callProxy<CameraObsResult>('observe-frame', { imageBase64 }, 9000);
    } catch {
      return null;
    }
  },

  async getWebCoachAdvice(
    institute: InstituteGoal,
    level: StudentLevel,
    topicType: TopicType,
    weaknesses: string[]
  ): Promise<{ advice: string; sources: GroundedSource[] }> {
    try {
      return await callProxy<{ advice: string; sources: GroundedSource[] }>(
        'web-coach',
        { institute, level, topicType, weaknesses },
        14000
      );
    } catch {
      return { advice: '', sources: [] };
    }
  },

  async generateQuiz(topic: string, level: StudentLevel | 'all', count: number): Promise<QuizQuestion[]> {
    const r = await callProxy<{ questions: Array<Omit<QuizQuestion, 'id'>> }>(
      'generate-quiz',
      { topic, level, count },
      25000
    );
    return (r.questions || []).map((q, i) => ({
      ...q,
      id: `ai_q_${Date.now()}_${i}`,
      options: q.options.slice(0, 4),
      correctIndex: Math.min(3, Math.max(0, Number(q.correctIndex) || 0)),
    }));
  },

  async getWeakAreasSummary(stats: unknown): Promise<string> {
    try {
      const r = await callProxy<{ summary: string }>('weak-areas-summary', { stats }, 12000);
      return r.summary || '';
    } catch {
      return '';
    }
  },
};
