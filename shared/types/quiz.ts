export type QuestionType = 'multiple-choice' | 'true-false' | 'multi-select' | 'ordering' | 'number-guess';

export interface Quiz {
  id: string;
  title: string;
  description: string;
  hostId: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  questions: Question[];
}

export interface QuizSummary {
  id: string;
  title: string;
  description: string;
  isPublished: boolean;
  questionCount: number;
  gameCount: number;
  hostUsername?: string;
  createdAt: string;
  updatedAt: string;
}

export const MAX_QUESTION_IMAGES = 4;

export interface Question {
  id: string;
  quizId: string;
  text: string;
  description?: string; // optional hint/instruction shown to players
  imageUrls?: string[]; // question + hint images together: up to MAX_QUESTION_IMAGES
  // Optional hint revealed during the question
  hintText?: string;
  hintImageUrls?: string[];
  hintDelay?: number; // seconds after the question starts; default: half the time limit
  questionType: QuestionType;
  requireAll: boolean; // multi-select: require all correct answers
  timeLimit: number; // seconds
  points: number;
  orderIndex: number;
  answers: Answer[];
  correctNumber?: number;
  tolerance?: number;
}

export interface Answer {
  id: string;
  questionId: string;
  /** May be empty when the answer is an image */
  text: string;
  /** Picture shown as the answer; `text`, if any, is its caption */
  imageUrl?: string;
  isCorrect: boolean;
  orderIndex: number;
}

export interface CreateQuizRequest {
  title: string;
  description?: string;
}

export interface UpdateQuizRequest {
  title?: string;
  description?: string;
  isPublished?: boolean;
  questions?: CreateQuestionInput[];
}

export interface CreateQuestionInput {
  id?: string;
  text: string;
  description?: string;
  imageUrls?: string[];
  hintText?: string;
  hintImageUrls?: string[];
  hintDelay?: number;
  questionType?: QuestionType;
  requireAll?: boolean;
  timeLimit: number;
  points: number;
  orderIndex: number;
  answers: CreateAnswerInput[];
  correctNumber?: number;
  tolerance?: number;
}

export interface CreateAnswerInput {
  id?: string;
  text: string;
  imageUrl?: string;
  isCorrect: boolean;
  orderIndex: number;
}

export const ANSWER_COLORS = [
  '#e21b3c', // red
  '#1368ce', // blue
  '#d89e00', // gold
  '#26890c', // green
  '#9b2fae', // purple
  '#d35400', // orange
  '#0097a7', // teal
  '#c2185b', // pink
] as const;
export const ANSWER_SHAPES = ['triangle', 'diamond', 'circle', 'square', 'hexagon', 'star', 'pentagon', 'heart'] as const;
export type AnswerShape = typeof ANSWER_SHAPES[number];

export const DEFAULT_TIME_LIMIT = 20;
export const MIN_TIME_LIMIT = 5;
export const MAX_TIME_LIMIT = 120;
export const DEFAULT_POINTS = 1000;
export const MIN_ANSWERS = 2;
export const MAX_ANSWERS = 8;
export const QUESTION_TYPES: QuestionType[] = ['multiple-choice', 'true-false', 'multi-select', 'ordering', 'number-guess'];
export const DEFAULT_TOLERANCE = 100;

/** Question types whose answers may be pictures. */
export function supportsAnswerImages(questionType: QuestionType): boolean {
  return questionType === 'multiple-choice' || questionType === 'multi-select' || questionType === 'ordering';
}

/** True when the question's answers are pictures (then every answer must have one). */
export function hasImageAnswers(q: { answers: { imageUrl?: string }[] }): boolean {
  return q.answers.some((a) => !!a.imageUrl);
}

/** Whether a question has a hint, and when (seconds into the question) it is revealed. */
export function hasHint(q: { hintText?: string; hintImageUrls?: string[] }): boolean {
  return !!q.hintText || (q.hintImageUrls?.length ?? 0) > 0;
}

export function effectiveHintDelay(q: { hintDelay?: number; timeLimit: number }): number {
  const delay = q.hintDelay ?? Math.floor(q.timeLimit / 2);
  return Math.max(1, Math.min(delay, q.timeLimit - 1));
}
