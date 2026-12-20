export type Role = 'student' | 'admin';

export type StudentLevel = 'junior' | 'school' | 'college';

export type InstituteGoal =
  | 'IIT'
  | 'IIM'
  | 'NIT'
  | 'ISB'
  | 'Medical'
  | 'Top School'
  | 'Study Abroad'
  | 'General';

export type BuddyId =
  | 'balu'
  | 'web_wing'
  | 'shadow_kid'
  | 'captain_shield'
  | 'iron_spark'
  | 'sorcerer_mia'
  | 'robo_buddy'
  | 'dino_dash';

export type JudgeId = 'judge_male' | 'judge_female' | 'judge_prof';

export type TopicType = 'general' | 'subject' | 'pyq';

export type SubjectName =
  | 'Maths'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'English'
  | 'Computer Science'
  | 'Commerce & Economics'
  | 'General Awareness';

export type QuestionLimit = 5 | 8 | 12 | null; // null = Unlimited

export type AvatarEmotion =
  | 'neutral'
  | 'pleased'
  | 'thoughtful'
  | 'encouraging'
  | 'concerned'
  | 'surprised'
  | 'happy';

export type AvatarActivity =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'writing'
  | 'sipping';

export type HandGesture =
  | 'none'
  | 'open_palm'
  | 'count_one'
  | 'count_two'
  | 'count_three'
  | 'point'
  | 'shrug'
  | 'thumbs_up'
  | 'clap'
  | 'wave'
  | 'go_on_roll'
  | 'steepled'
  | 'chin_touch'
  | 'write_note'
  | 'raise_pause';

export type Viseme = 'closed' | 'aa' | 'ee' | 'oo' | 'fv' | 'mbp';

export type GrammarTopic =
  | 'tenses'
  | 'articles'
  | 'prepositions'
  | 'subject-verb'
  | 'word choice'
  | 'filler'
  | 'grammar';

export type MistakeType =
  | 'tenses'
  | 'articles'
  | 'prepositions'
  | 'subject-verb'
  | 'word choice'
  | 'filler'
  | 'too short'
  | 'unclear'
  | 'off-topic'
  | 'grammar';

export interface CustomBuddyAsset {
  buddyId: BuddyId;
  imageUrl: string;
  label?: string;
}

export interface BuddyMeta {
  id: BuddyId;
  name: string;
  tagline: string;
  catchphrase: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  voicePitch: number;
}

export interface JudgeMeta {
  id: JudgeId;
  name: string;
  title: string;
  department: string;
  voicePitch: number;
  voiceRate: number;
}

export interface User {
  id: string;
  usernameKey: string;
  displayName: string;
  role: Role;
  level: StudentLevel;
  goal: InstituteGoal;
  buddyId: BuddyId;
  weeklyGoal: number;
  xp: number;
  levelNumber: number;
  streak: number;
  streakFreeze: boolean;
  lastActiveDate: string;
  activeDates: string[];
  lastPracticeAt: string;
  onboardingDone: boolean;
  badges: string[];
  createdAt: string;
}

export interface CameraObservation {
  timestamp: string;
  eyeContact: 'good' | 'fair' | 'away';
  posture: 'upright' | 'slouching' | 'leaning';
  smile: 'warm' | 'neutral' | 'tense';
  notes: string;
}

export interface TurnEval {
  score: number;
  mistakes: Array<{
    original: string;
    corrected: string;
    explanation: string;
    type: string;
  }>;
  note: string;
  modelAnswer: string;
}

export interface InterviewTurnRecord {
  id: string;
  turnIndex: number;
  questionText: string;
  studentAnswer: string;
  isFollowUp: boolean;
  usedHint: boolean;
  typedFallback: boolean;
  skipped: boolean;
  durationSec: number;
  wpm: number;
  pauseCount: number;
  fillerCounts: Record<string, number>;
  evalJson: TurnEval | null;
}

export interface ResumableInterview {
  id: string;
  topicType: TopicType;
  subject: string;
  judgeId: JudgeId;
  questionLimit: QuestionLimit;
  currentIndex: number;
  summary: string;
  cameraNotes: CameraObservation[];
  durationSec: number;
  startedAt: string;
  turns: InterviewTurnRecord[];
}

export interface InterviewSetupConfig {
  topicType: TopicType;
  subject?: SubjectName;
  questionLimit: QuestionLimit;
  cameraEnabled: boolean;
  audioOnly: boolean;
  typedMode: boolean;
  judgeId: JudgeId;
  resumeInterview?: ResumableInterview | null;
}

export interface Mistake {
  original: string;
  corrected: string;
  explanation: string;
  type: MistakeType;
  questionIndex?: number;
}

export interface SkillScores {
  grammar: number;
  vocabulary: number;
  fluency: number;
  clarity: number;
  confidence: number;
  relevance: number;
  bodyLanguage: number | null;
  timeManagement: number;
  depth: number;
}

export interface ReportTip {
  title: string;
  detail: string;
  exercise: string;
}

export interface ModelAnswer {
  question: string;
  answer: string;
}

export interface GroundedSource {
  url: string;
  title?: string;
}

export interface Report {
  id: string;
  interviewId: string;
  userId: string;
  userName: string;
  level: StudentLevel;
  goal: InstituteGoal;
  topicType: TopicType;
  subject: string;
  overallScore: number;
  scores: SkillScores;
  mistakes: Mistake[];
  fillerWords: Record<string, number>;
  wpm: number;
  pauses: number;
  avgAnswerWords: number;
  vocabVariety: number;
  strengths: string[];
  weaknesses: string[];
  tips: ReportTip[];
  modelAnswers: ModelAnswer[];
  coachSummary: string;
  webCoachAdvice?: string;
  webCoachSources?: GroundedSource[];
  nextPractice: string[];
  sharedWithTeacher: boolean;
  previousScore?: number;
  createdAt: string;
  isPartial?: boolean;
}

export type QuizFormat =
  | 'mcq'
  | 'error_spotting'
  | 'sentence_improvement'
  | 'one_word'
  | 'idiom'
  | 'synonym'
  | 'antonym'
  | 'spelling'
  | 'fill_blank'
  | 'para_jumble'
  | 'cloze'
  | 'passage'
  | 'gk';

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string] | string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  format?: QuizFormat;
  level?: StudentLevel;
  passage?: string;
}

export interface Quiz {
  id: string;
  title: string;
  level: StudentLevel | 'all';
  topic: string;
  dueDate?: string;
  audienceType: 'all' | 'level' | 'selected';
  assignedStudentIds?: string[];
  questions: QuizQuestion[];
  status: 'draft' | 'published';
  isDaily?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  userId: string;
  userName: string;
  level: StudentLevel;
  isDaily: boolean;
  score: number;
  total: number;
  accuracy: number;
  answers: Array<{
    questionId: string;
    topic: string;
    selectedIndex: number;
    correctIndex: number;
    isCorrect: boolean;
  }>;
  completedAt: string;
}

export interface CustomInterviewQuestion {
  id: string;
  level: StudentLevel | 'all';
  topicType: TopicType;
  subject: string;
  question: string;
  followUp?: string;
  idealNote?: string;
  active: boolean;
  createdAt: string;
}

export interface GrammarProgress {
  topic: string;
  fixedCount: number;
  attemptCount: number;
  masteryPct: number;
  pendingMistakes: Mistake[];
  nextReviewDate: string;
}

export interface TeacherNote {
  id: string;
  toUserId: string;
  fromName: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  kidsDescription: string;
  color: string;
  icon: 'mic' | 'flame' | 'book' | 'sparkles' | 'star' | 'trophy' | 'award' | 'trending' | 'zap';
}

export interface AppSettings {
  enableCamera: boolean;
  defaultQuestionCount: 5 | 8 | 12;
  textModel: string;
  fastModel: string;
  customBuddies: CustomBuddyAsset[];
}

export interface BankQuestion {
  id: string;
  question: string;
  followUp: string;
  modelOutline: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  frequencyTag: 'Frequently asked' | 'Common' | 'Occasional';
  level: StudentLevel | 'all';
}

export type AppRoute =
  | 'login'
  | 'onboarding'
  | 'home'
  | 'interview'
  | 'interview-live'
  | 'report'
  | 'practice'
  | 'grammar-fix'
  | 'progress'
  | 'admin';

export type AdminTab =
  | 'overview'
  | 'users'
  | 'leaderboard'
  | 'weak-areas'
  | 'quizzes'
  | 'questions'
  | 'inbox'
  | 'settings';
