import type { BuddyId, BuddyMeta, InstituteGoal, JudgeId, JudgeMeta, StudentLevel, SubjectName } from '@/src/types';

// Note: Secrets (GEMINI_API_KEY, AUTH_SECRET, ADMIN_PASSCODE) are NEVER stored in client code.

export const LEVEL_META: Record<
  StudentLevel,
  { label: string; shortLabel: string; ages: string; description: string; speechRate: number }
> = {
  junior: {
    label: 'Junior Explorer',
    shortLabel: 'Junior',
    ages: 'Ages 6–10',
    description: 'Big buttons, warm words, short fun answers.',
    speechRate: 0.9,
  },
  school: {
    label: 'School Star',
    shortLabel: 'School',
    ages: 'Ages 11–16',
    description: 'Clear speaking, grammar mastery, school interviews.',
    speechRate: 0.96,
  },
  college: {
    label: 'Premier Scholar',
    shortLabel: 'College',
    ages: 'Ages 17+',
    description: 'Formal IIT, IIM, NIT & global interview panels.',
    speechRate: 1.0,
  },
};

export const INSTITUTE_GOALS: Array<{ id: InstituteGoal; label: string; subtitle: string }> = [
  { id: 'IIT', label: 'IIT', subtitle: 'Engineering & STEM' },
  { id: 'IIM', label: 'IIM', subtitle: 'Management & Case' },
  { id: 'NIT', label: 'NIT', subtitle: 'National Tech' },
  { id: 'ISB', label: 'ISB', subtitle: 'Leadership & MBA' },
  { id: 'Medical', label: 'Medical', subtitle: 'AIIMS & NEET' },
  { id: 'Top School', label: 'Top School', subtitle: 'Admissions & Olympiad' },
  { id: 'Study Abroad', label: 'Study Abroad', subtitle: 'Global Universities' },
  { id: 'General', label: 'General', subtitle: 'Everyday English' },
];

export const SUBJECTS: SubjectName[] = [
  'Maths',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Computer Science',
  'Commerce & Economics',
  'General Awareness',
];

export const BUDDIES: Record<BuddyId, BuddyMeta> = {
  balu: {
    id: 'balu',
    name: 'Balu',
    tagline: 'Cheerful Jungle Bear',
    catchphrase: 'Take a deep breath — you have got this!',
    primaryColor: '#8B5E3C',
    secondaryColor: '#D4A373',
    accentColor: '#F59E0B',
    voicePitch: 0.95,
  },
  web_wing: {
    id: 'web_wing',
    name: 'Web Wing',
    tagline: 'Friendly Rooftop Sprinter',
    catchphrase: 'Quick mind, calm voice. Swing right in!',
    primaryColor: '#DC2626',
    secondaryColor: '#1D4ED8',
    accentColor: '#F8FAFC',
    voicePitch: 1.12,
  },
  shadow_kid: {
    id: 'shadow_kid',
    name: 'Shadow Kid',
    tagline: 'Stealthy Night Ninja',
    catchphrase: 'Stay sharp, pause quietly, speak with power.',
    primaryColor: '#312E81',
    secondaryColor: '#1E293B',
    accentColor: '#38BDF8',
    voicePitch: 1.0,
  },
  captain_shield: {
    id: 'captain_shield',
    name: 'Captain Shield',
    tagline: 'Brave Team Leader',
    catchphrase: 'Stand tall and lead with every sentence!',
    primaryColor: '#1E40AF',
    secondaryColor: '#DC2626',
    accentColor: '#E2E8F0',
    voicePitch: 0.92,
  },
  iron_spark: {
    id: 'iron_spark',
    name: 'Iron Spark',
    tagline: 'Cool Tech Inventor',
    catchphrase: 'Let us upgrade your English one tip at a time.',
    primaryColor: '#B91C1C',
    secondaryColor: '#F59E0B',
    accentColor: '#38BDF8',
    voicePitch: 1.02,
  },
  sorcerer_mia: {
    id: 'sorcerer_mia',
    name: 'Sorcerer Mia',
    tagline: 'Magical Book Wizard',
    catchphrase: 'Great words are real magic. Let us cast a spell!',
    primaryColor: '#7C3AED',
    secondaryColor: '#EC4899',
    accentColor: '#FDE047',
    voicePitch: 1.16,
  },
  robo_buddy: {
    id: 'robo_buddy',
    name: 'Robo-Buddy',
    tagline: 'Kind Future Helper',
    catchphrase: 'Systems green! Ready to celebrate your progress.',
    primaryColor: '#0D9488',
    secondaryColor: '#334155',
    accentColor: '#2DD4BF',
    voicePitch: 1.08,
  },
  dino_dash: {
    id: 'dino_dash',
    name: 'Dino Dash',
    tagline: 'Peppy Green Dino',
    catchphrase: 'Roar! Let us smash those grammar questions!',
    primaryColor: '#15803D',
    secondaryColor: '#86EFAC',
    accentColor: '#FACC15',
    voicePitch: 1.18,
  },
};

export const BUDDY_LIST: BuddyMeta[] = Object.values(BUDDIES);

// 3 auto-rotating formal judges — NOT user-selectable
export const JUDGES: Record<JudgeId, JudgeMeta> = {
  judge_male: {
    id: 'judge_male',
    name: 'Dr. Arvind Mehta',
    title: 'Chair of Admissions Panel',
    department: 'Premier Interview Board',
    voicePitch: 0.9,
    voiceRate: 0.96,
  },
  judge_female: {
    id: 'judge_female',
    name: 'Prof. Nandini Iyer',
    title: 'Senior Interviewer',
    department: 'Academic Evaluation Committee',
    voicePitch: 1.08,
    voiceRate: 0.98,
  },
  judge_prof: {
    id: 'judge_prof',
    name: 'Prof. Raghavendra Rao',
    title: 'Dean Emeritus',
    department: 'Honours Selection Board',
    voicePitch: 0.84,
    voiceRate: 0.92,
  },
};

export const JUDGE_ROTATION: JudgeId[] = ['judge_male', 'judge_female', 'judge_prof'];

export const FILLER_WORDS = [
  'um',
  'uh',
  'er',
  'ah',
  'like',
  'you know',
  'actually',
  'basically',
  'sort of',
  'kind of',
  'mean',
  'well',
  'literally',
  'so yeah',
];

export const XP_VALUES = {
  INTERVIEW_COMPLETE: 60,
  HIGH_SCORE_BONUS: 25,
  DAILY_QUIZ: 40,
  ASSIGNED_QUIZ: 35,
  PERFECT_QUIZ_BONUS: 20,
  GRAMMAR_FIX_SESSION: 30,
};

export const LEVEL_XP_STEP = 150;

export const GRAMMAR_TOPICS: Array<{ id: string; label: string; tip: string }> = [
  { id: 'tenses', label: 'Tenses', tip: 'Match verb tense to when the action happened (past, present, future).' },
  { id: 'articles', label: 'Articles (a/an/the)', tip: 'Use "an" before vowel sounds, "the" for specific things.' },
  { id: 'prepositions', label: 'Prepositions', tip: 'Watch "in", "on", "at", "for", "since", and "from".' },
  { id: 'subject-verb', label: 'Subject-Verb', tip: 'Singular subjects take singular verbs ("He goes", not "He go").' },
  { id: 'word choice', label: 'Word Choice', tip: 'Pick precise, formal words instead of vague or repeated phrases.' },
  { id: 'filler', label: 'Filler Words', tip: 'Pause silently for one second instead of saying "um" or "like".' },
];
