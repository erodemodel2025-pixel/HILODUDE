import type { Badge } from '@/src/types';

export const BADGES: Badge[] = [
  {
    id: 'first_interview',
    name: 'First Interview',
    description: 'Completed your very first formal mock interview.',
    kidsDescription: 'You finished your very first practice talk!',
    color: '#4F46E5',
    icon: 'mic',
  },
  {
    id: 'streak_7',
    name: '7-Day Streak',
    description: 'Practised English 7 days in a row.',
    kidsDescription: 'Seven sunny days in a row!',
    color: '#D97706',
    icon: 'flame',
  },
  {
    id: 'grammar_hero',
    name: 'Grammar Hero',
    description: 'Scored 8+ in Grammar on an interview report.',
    kidsDescription: 'Super neat sentences!',
    color: '#0D9488',
    icon: 'book',
  },
  {
    id: 'fluent_speaker',
    name: 'Fluent Speaker',
    description: 'Scored 8+ in Fluency with minimal filler words.',
    kidsDescription: 'Smooth, clear speaking!',
    color: '#0284C7',
    icon: 'sparkles',
  },
  {
    id: 'confidence_star',
    name: 'Confidence Star',
    description: 'Scored 8+ in Confidence in a live interview.',
    kidsDescription: 'Brave and smiling voice!',
    color: '#E11D48',
    icon: 'star',
  },
  {
    id: 'interview_ready',
    name: 'Interview Ready',
    description: 'Reached an overall interview score of 85 or higher.',
    kidsDescription: 'Ready for the big stage!',
    color: '#7C3AED',
    icon: 'trophy',
  },
  {
    id: 'quiz_master',
    name: 'Quiz Master',
    description: 'Scored 90% or more on a Daily or Teacher Quiz.',
    kidsDescription: 'Quiz superstar!',
    color: '#059669',
    icon: 'award',
  },
  {
    id: 'comeback_kid',
    name: 'Comeback Kid',
    description: 'Improved your interview score by 10+ points.',
    kidsDescription: 'Awesome jump higher!',
    color: '#EA580C',
    icon: 'trending',
  },
  {
    id: 'marathon',
    name: 'Marathon Speaker',
    description: 'Answered 20 or more questions in an Unlimited interview.',
    kidsDescription: 'You talked through 20 whole questions!',
    color: '#B45309',
    icon: 'zap',
  },
];

export const GRAMMAR_TIPS: Record<string, { rule: string; exampleWrong: string; exampleRight: string }> = {
  tenses: {
    rule: 'Keep the tense consistent with the time clue in your sentence.',
    exampleWrong: 'Yesterday I go to the cricket match.',
    exampleRight: 'Yesterday I went to the cricket match.',
  },
  articles: {
    rule: 'Use "an" before vowel sounds (an honest man, an hour) and "the" for specific items.',
    exampleWrong: 'She is a honest captain of our team.',
    exampleRight: 'She is an honest captain of our team.',
  },
  prepositions: {
    rule: 'Use "at" for exact times, "on" for days/dates, "in" for months/years, "since" for a starting point.',
    exampleWrong: 'I am living in Pune since 2019.',
    exampleRight: 'I have been living in Pune since 2019.',
  },
  'subject-verb': {
    rule: 'A singular subject always takes a singular verb (add -s in simple present).',
    exampleWrong: 'One of my friends live near the station.',
    exampleRight: 'One of my friends lives near the station.',
  },
  'word choice': {
    rule: 'Choose direct, accurate phrasing instead of Indian-English redundancies like "revert back".',
    exampleWrong: 'Please revert back to me with the details.',
    exampleRight: 'Please reply to me with the details.',
  },
  filler: {
    rule: 'Replace "um", "uh", "actually", and "like" with a calm one-second silent pause.',
    exampleWrong: 'I, um, actually like, studied physics.',
    exampleRight: 'I focused deeply on physics this year.',
  },
  grammar: {
    rule: 'Read the sentence aloud — pause slightly to verify subject, verb, and punctuation match.',
    exampleWrong: 'He did not knew the answer.',
    exampleRight: 'He did not know the answer.',
  },
};
