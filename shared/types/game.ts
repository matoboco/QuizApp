import { Question, QuestionType } from './quiz';
import { ScoreBreakdown } from './scoring';
import { TeamStanding } from './teams';

export type GameStatus = 'lobby' | 'starting' | 'question' | 'answers' | 'result' | 'leaderboard' | 'finished';

export interface GameSession {
  id: string;
  quizId: string;
  hostId: string;
  pin: string;
  status: GameStatus;
  currentQuestionIndex: number;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  shareToken?: string;
  /** Number of teams; 0 or missing means everyone plays for themselves */
  teamCount?: number;
  /** The host's names for the teams, by team index; an empty entry means the default name */
  teamNames?: string[];
  /** True when players may not move themselves to another team */
  teamsLocked?: boolean;
}

export interface Player {
  id: string;
  sessionId: string;
  nickname: string;
  score: number;
  streak: number;
  isConnected: boolean;
  joinedAt: string;
  /** Index into TEAMS; set only in team mode */
  team?: number;
}

export interface PlayerAnswer {
  id: string;
  playerId: string;
  sessionId: string;
  questionId: string;
  answerId: string | null;
  isCorrect: boolean;
  timeTaken: number;
  score: number;
  createdAt: string;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  score: number;
  rank: number;
  streak: number;
  team?: number;
  lastScoreBreakdown?: ScoreBreakdown;
}

export interface AnswerDistribution {
  answerId: string;
  answerText: string;
  answerImageUrl?: string;
  count: number;
  isCorrect: boolean;
  orderIndex: number;
}

export interface GameState {
  session: GameSession;
  players: Player[];
  currentQuestion?: Question;
  leaderboard: LeaderboardEntry[];
  answerDistribution?: AnswerDistribution[];
  questionStartedAt?: number;
  totalQuestions: number;
  answeredCount: number;
  /** True once the current question's hint has been shown to players */
  hintRevealed?: boolean;
  /** Team standings, best first; present only in team mode */
  teams?: TeamStanding[];
}

export interface PlayerGameState {
  sessionId: string;
  pin: string;
  status: GameStatus;
  currentQuestionIndex: number;
  totalQuestions: number;
  player: Player;
  currentQuestion?: {
    id: string;
    text: string;
    description?: string;
    imageUrls?: string[];
    /** Present only once the hint has been revealed */
    hintText?: string;
    hintImageUrls?: string[];
    questionType: QuestionType;
    requireAll: boolean;
    timeLimit: number;
    answers: { id: string; text: string; imageUrl?: string; orderIndex: number }[];
    /** Revealed after answer phase for number-guess questions */
    correctNumber?: number;
    /** Revealed after answer phase for number-guess questions */
    tolerance?: number;
  };
  questionStartedAt?: number;
  lastResult?: ScoreBreakdown;
  hasAnswered: boolean;
  /** The player's own rank; set once a leaderboard has been shown. Players never get the full leaderboard. */
  rank?: number;
  finalRank?: number;
  /** Number of teams in this game; 0 or missing means no teams */
  teamCount?: number;
  teamNames?: string[];
  teamsLocked?: boolean;
  /** The player's own team; set together with `rank` */
  teamStanding?: TeamStanding;
}
