/**
 * A game simulated in the browser for the quiz preview: the same phases,
 * timings and scoring as a real game (see server/src/game/game.engine.ts),
 * with a handful of made-up players answering alongside the person previewing.
 * Nothing here talks to the server and nothing is stored.
 */
import type { Question, Quiz } from '@shared/types/quiz';
import type {
  AnswerDistribution,
  GameState,
  GameStatus,
  LeaderboardEntry,
  Player,
  PlayerGameState,
} from '@shared/types/game';
import type { ScoreBreakdown } from '@shared/types/scoring';
import { scoreAnswer } from '@shared/types/answer-check';
import { computeTeamStandings } from '@shared/types/teams';

export const PREVIEW_PLAYER_ID = 'preview-you';
const SESSION_ID = 'preview';

/** Phase lengths of the real game engine, in milliseconds. */
export const PHASE_MS = { starting: 3000, answers: 3000, result: 5000, leaderboard: 5000 } as const;

const BOT_NAMES = ['Aneta', 'Boris', 'Cyril', 'Dana', 'Emil', 'Fero', 'Gabika'];

export interface SimBot {
  id: string;
  /** Chance of answering a question correctly */
  skill: number;
}

export interface SimState {
  status: GameStatus;
  /** Index of the current question; -1 before the first one */
  index: number;
  startedAt?: number;
  hintRevealed: boolean;
  players: Player[];
  bots: SimBot[];
  answers: Record<string, { answerId: string | string[]; breakdown: ScoreBreakdown }>;
  /** Changes whenever a question (re)starts, so stale timers and screens can be told apart */
  run: number;
}

export function sortedQuestions(quiz: Quiz): Question[] {
  return [...quiz.questions].sort((a, b) => a.orderIndex - b.orderIndex);
}

export function createSim(run = 0): SimState {
  const joinedAt = new Date().toISOString();
  const bots = BOT_NAMES.map((_, i) => ({ id: `preview-bot-${i}`, skill: 0.35 + Math.random() * 0.55 }));
  const player = (id: string, nickname: string): Player => ({
    id,
    sessionId: SESSION_ID,
    nickname,
    score: 0,
    streak: 0,
    isConnected: true,
    joinedAt,
  });
  return {
    status: 'starting',
    index: -1,
    hintRevealed: false,
    players: [player(PREVIEW_PLAYER_ID, 'You'), ...bots.map((b, i) => player(b.id, BOT_NAMES[i]))],
    bots,
    answers: {},
    run,
  };
}

// ── Transitions (each mirrors a method of the game engine) ─────────────

export function beginQuestion(sim: SimState, index: number): SimState {
  return { ...sim, status: 'question', index, startedAt: Date.now(), hintRevealed: false, answers: {}, run: sim.run + 1 };
}

export function showAnswers(sim: SimState): SimState {
  if (sim.status !== 'question') return sim;
  // Players who did not answer lose their streak
  const players = sim.players.map((p) => (sim.answers[p.id] ? p : { ...p, streak: 0 }));
  return { ...sim, status: 'answers', players };
}

export function recordAnswer(
  sim: SimState,
  question: Question,
  playerId: string,
  answerId: string | string[],
  timeTaken: number,
): SimState {
  if (sim.status !== 'question' || sim.answers[playerId]) return sim;
  const player = sim.players.find((p) => p.id === playerId);
  if (!player) return sim;

  const { breakdown, streak } = scoreAnswer(question, answerId, timeTaken, player.streak);
  const next: SimState = {
    ...sim,
    players: sim.players.map((p) => (p.id === playerId ? { ...p, score: p.score + breakdown.totalPoints, streak } : p)),
    answers: { ...sim.answers, [playerId]: { answerId, breakdown } },
  };
  // Like the real game, the question ends as soon as everybody has answered
  return next.players.every((p) => next.answers[p.id]) ? showAnswers(next) : next;
}

export function showResult(sim: SimState): SimState {
  return sim.status === 'answers' ? { ...sim, status: 'result' } : sim;
}

export function showLeaderboard(sim: SimState): SimState {
  return sim.status === 'result' ? { ...sim, status: 'leaderboard' } : sim;
}

export function nextQuestion(sim: SimState, totalQuestions: number): SimState {
  if (sim.status !== 'starting' && sim.status !== 'leaderboard') return sim;
  return sim.index + 1 < totalQuestions ? beginQuestion(sim, sim.index + 1) : endGame(sim);
}

export function endGame(sim: SimState): SimState {
  return sim.status === 'finished' ? sim : { ...sim, status: 'finished' };
}

// ── Made-up players ────────────────────────────────────────────────────

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** An answer a player of the given skill might give. */
export function botAnswer(question: Question, skill: number): string | string[] {
  const answers = [...question.answers].sort((a, b) => a.orderIndex - b.orderIndex);
  const knows = Math.random() < skill;

  switch (question.questionType) {
    case 'number-guess': {
      const tolerance = question.tolerance ?? 1;
      const correct = question.correctNumber ?? 0;
      if (knows && Math.random() < 0.3) return String(correct);
      const spread = tolerance * (knows ? 0.6 : 2);
      const guess = correct + (Math.random() * 2 - 1) * spread;
      return String(Number.isInteger(correct) && Number.isInteger(tolerance) ? Math.round(guess) : Math.round(guess * 100) / 100);
    }
    case 'ordering': {
      const ids = answers.map((a) => a.id);
      return knows ? ids : shuffle(ids);
    }
    case 'multi-select': {
      const picked = answers.filter((a) => (a.isCorrect ? knows || Math.random() < 0.5 : !knows && Math.random() < 0.3));
      return (picked.length > 0 ? picked : [answers[Math.floor(Math.random() * answers.length)]]).map((a) => a.id);
    }
    default: {
      const correct = answers.find((a) => a.isCorrect);
      const wrong = answers.filter((a) => !a.isCorrect);
      if ((knows && correct) || wrong.length === 0) return (correct ?? answers[0]).id;
      return wrong[Math.floor(Math.random() * wrong.length)].id;
    }
  }
}

/** When (ms into the question) each made-up player answers; a few never do. */
export function botAnswerTimes(sim: SimState, question: Question): { bot: SimBot; delay: number }[] {
  return sim.bots
    .filter(() => Math.random() > 0.1)
    .map((bot) => ({ bot, delay: question.timeLimit * 1000 * (0.1 + Math.random() * 0.7) }));
}

// ── What the screens are given (mirrors game-state.manager.ts) ─────────

/**
 * The players dealt into `teamCount` teams in join order, as the real lobby
 * does (0 = no teams). Teams are only a way of looking at the same game, so
 * the number can be changed in the middle of a preview.
 */
function withTeams(players: Player[], teamCount: number): Player[] {
  return teamCount > 0 ? players.map((p, i) => ({ ...p, team: i % teamCount })) : players;
}

export function leaderboardOf(sim: SimState, teamCount = 0): LeaderboardEntry[] {
  return withTeams(sim.players, teamCount)
    .map((player, position) => ({ player, position }))
    .sort((a, b) => b.player.score - a.player.score || a.position - b.position)
    .map(({ player }, i) => ({
      playerId: player.id,
      nickname: player.nickname,
      score: player.score,
      rank: i + 1,
      streak: player.streak,
      team: player.team,
      lastScoreBreakdown: sim.answers[player.id]?.breakdown,
    }));
}

function distributionOf(sim: SimState, question: Question): AnswerDistribution[] {
  if (question.questionType === 'number-guess') return [];
  const given = Object.values(sim.answers).map((a) => a.answerId);
  return question.answers.map((answer) => ({
    answerId: answer.id,
    answerText: answer.text,
    answerImageUrl: answer.imageUrl,
    count: given.filter((id) => (Array.isArray(id) ? id.includes(answer.id) : id === answer.id)).length,
    isCorrect: question.questionType === 'ordering' ? true : answer.isCorrect,
    orderIndex: answer.orderIndex,
  }));
}

/** The state the host screen and displays receive. */
export function hostStateOf(sim: SimState, quiz: Quiz, questions: Question[], teamCount = 0): GameState {
  const question = questions[sim.index];
  const players = withTeams(sim.players, teamCount);
  return {
    session: {
      id: SESSION_ID,
      quizId: quiz.id,
      hostId: quiz.hostId,
      pin: '000000',
      status: sim.status,
      currentQuestionIndex: Math.max(sim.index, 0),
      createdAt: sim.players[0].joinedAt,
      teamCount,
    },
    players,
    currentQuestion: question,
    leaderboard: leaderboardOf(sim, teamCount),
    answerDistribution: sim.status === 'result' && question ? distributionOf(sim, question) : undefined,
    questionStartedAt: sim.startedAt,
    totalQuestions: questions.length,
    answeredCount: Object.keys(sim.answers).length,
    hintRevealed: sim.hintRevealed,
    teams: teamCount > 0 ? computeTeamStandings(players, teamCount) : undefined,
  };
}

/** The state a player's phone receives: no correct answers, no hint before its time. */
export function playerStateOf(sim: SimState, questions: Question[], teamCount = 0): PlayerGameState {
  const question = questions[sim.index];
  const players = withTeams(sim.players, teamCount);
  const me = players.find((p) => p.id === PREVIEW_PLAYER_ID)!;
  const revealAnswer = sim.status !== 'question' && sim.status !== 'starting';
  const showRank = sim.status === 'leaderboard' || sim.status === 'finished';
  const rank = showRank ? leaderboardOf(sim).find((e) => e.playerId === PREVIEW_PLAYER_ID)?.rank : undefined;

  return {
    sessionId: SESSION_ID,
    pin: '000000',
    status: sim.status,
    currentQuestionIndex: Math.max(sim.index, 0),
    totalQuestions: questions.length,
    player: me,
    currentQuestion: question && {
      id: question.id,
      text: question.text,
      description: question.description,
      imageUrls: question.imageUrls,
      ...(sim.hintRevealed ? { hintText: question.hintText, hintImageUrls: question.hintImageUrls } : {}),
      questionType: question.questionType,
      requireAll: question.requireAll,
      timeLimit: question.timeLimit,
      answers: question.answers.map((a) => ({ id: a.id, text: a.text, imageUrl: a.imageUrl, orderIndex: a.orderIndex })),
      ...(revealAnswer && question.questionType === 'number-guess'
        ? { correctNumber: question.correctNumber, tolerance: question.tolerance }
        : {}),
    },
    questionStartedAt: sim.startedAt,
    lastResult: sim.answers[PREVIEW_PLAYER_ID]?.breakdown,
    hasAnswered: !!sim.answers[PREVIEW_PLAYER_ID],
    rank,
    finalRank: sim.status === 'finished' ? rank : undefined,
    teamCount,
    // Like the rank, the player's own team standing arrives with the leaderboard
    teamStanding: showRank && teamCount > 0
      ? computeTeamStandings(players, teamCount).find((t) => t.team === me.team)
      : undefined,
  };
}

// ── Messages between the preview page and its two embedded screens ─────

export type PreviewRole = 'host' | 'player';
export type PreviewControl = 'show-answers' | 'show-result' | 'show-leaderboard' | 'next-question' | 'end-game' | 'restart' | 'exit';

export interface PreviewHostPayload {
  gameState: GameState;
  isLastQuestion: boolean;
}

export interface PreviewPlayerPayload {
  playerState: PlayerGameState;
  countdown: number | null;
  run: number;
}

export type PreviewMessage =
  | { source: 'quiz-preview'; type: 'ready'; role: PreviewRole }
  | { source: 'quiz-preview'; type: 'state'; role: 'host'; payload: PreviewHostPayload }
  | { source: 'quiz-preview'; type: 'state'; role: 'player'; payload: PreviewPlayerPayload }
  | { source: 'quiz-preview'; type: 'answer'; run: number; answerId: string | string[] }
  | { source: 'quiz-preview'; type: 'control'; action: PreviewControl };

export function isPreviewMessage(event: MessageEvent): event is MessageEvent<PreviewMessage> {
  return event.origin === window.location.origin && event.data?.source === 'quiz-preview';
}
