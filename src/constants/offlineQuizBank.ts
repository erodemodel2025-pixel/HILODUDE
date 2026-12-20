import type { Quiz, QuizQuestion, StudentLevel } from '@/src/types';
import { QUIZ_BANK_JUNIOR } from './quizBankJunior';
import { QUIZ_BANK_SCHOOL } from './quizBankSchool';
import { QUIZ_BANK_COLLEGE } from './quizBankCollege';

export const ALL_QUIZ_QUESTIONS: Record<StudentLevel, QuizQuestion[]> = {
  junior: QUIZ_BANK_JUNIOR,
  school: QUIZ_BANK_SCHOOL,
  college: QUIZ_BANK_COLLEGE,
};

export const TOTAL_QUIZ_COUNT =
  QUIZ_BANK_JUNIOR.length + QUIZ_BANK_SCHOOL.length + QUIZ_BANK_COLLEGE.length;

function seededHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildDailyQuiz(
  level: StudentLevel,
  dateKey: string,
  weakTopics: string[] = [],
  size = 10
): Quiz {
  const pool = ALL_QUIZ_QUESTIONS[level] || ALL_QUIZ_QUESTIONS.college;
  const rng = mulberry32(seededHash(`${dateKey}:${level}`));
  const weakSet = new Set(weakTopics.map((t) => t.toLowerCase()));

  // Weight up to 40% toward weak topics when available
  const weakPool = shuffleWithRng(
    pool.filter((q) => weakSet.has(q.topic.toLowerCase())),
    rng
  );
  const restPool = shuffleWithRng(
    pool.filter((q) => !weakSet.has(q.topic.toLowerCase())),
    rng
  );

  const chosen: QuizQuestion[] = [];
  const usedFormats = new Set<string>();
  const usedIds = new Set<string>();

  for (const q of weakPool) {
    if (chosen.length >= Math.min(4, size)) break;
    chosen.push(q);
    usedIds.add(q.id);
    if (q.format) usedFormats.add(q.format);
  }

  // First pass: prefer format variety so a daily quiz feels human-curated
  for (const q of restPool) {
    if (chosen.length >= size) break;
    if (usedIds.has(q.id)) continue;
    if (q.format && usedFormats.has(q.format)) continue;
    chosen.push(q);
    usedIds.add(q.id);
    if (q.format) usedFormats.add(q.format);
  }

  for (const q of restPool) {
    if (chosen.length >= size) break;
    if (usedIds.has(q.id)) continue;
    chosen.push(q);
    usedIds.add(q.id);
  }

  const now = new Date().toISOString();
  return {
    id: `daily_${dateKey}_${level}`,
    title: `Daily English Drill (${dateKey})`,
    level,
    topic: weakTopics.length ? `Mixed + ${weakTopics[0]}` : 'Mixed Exam Skills',
    audienceType: 'level',
    questions: shuffleWithRng(chosen, rng),
    status: 'published',
    isDaily: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildTopicPracticeQuiz(
  level: StudentLevel,
  topic: string,
  size = 10
): Quiz {
  const pool = ALL_QUIZ_QUESTIONS[level] || ALL_QUIZ_QUESTIONS.college;
  const key = topic.toLowerCase();
  const matched = pool.filter(
    (q) => q.topic.toLowerCase() === key || (q.format || '').toLowerCase() === key
  );
  const source = matched.length >= 4 ? matched : pool;
  const rng = mulberry32(seededHash(`${Date.now()}:${topic}:${level}`));
  const now = new Date().toISOString();
  return {
    id: `topic_${key}_${Date.now()}`,
    title: `${topic} Practice`,
    level,
    topic,
    audienceType: 'level',
    questions: shuffleWithRng(source, rng).slice(0, size),
    status: 'published',
    createdAt: now,
    updatedAt: now,
  };
}
