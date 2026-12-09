import {
  GameState,
  GameSession,
  GameStatus,
  Player,
  LeaderboardEntry,
  AnswerDistribution,
  PlayerGameState,
  Question,
} from '@shared/types';
import { Quiz } from '@shared/types';
import { ScoreBreakdown } from '@shared/types';
import { computeTeamStandings, isValidTeamCount, normalizeTeamName, MAX_TEAMS, type TeamStanding } from '@shared/types';
import { scoreAnswer } from './answer-checker';

// Data structure for deferred DB writes (batched at end of question)
export interface PendingAnswerWrite {
  playerId: string;
  sessionId: string;
  questionId: string;
  answerId: string | null;
  isCorrect: boolean;
  timeTaken: number;
  score: number;
}

// Internal state that extends GameState with tracking data not sent to clients
interface InternalGameState extends GameState {
  // Full list of questions from the quiz (with correct answers)
  questions: Question[];
  // Map of playerId -> answer data for the current question
  currentAnswers: Map<string, { answerId: string | string[]; timeTaken: number; scoreBreakdown: ScoreBreakdown }>;
  // Deferred DB writes for current question
  pendingAnswerWrites: PendingAnswerWrite[];
  // Leaderboard cache
  _cachedLeaderboard: LeaderboardEntry[] | null;
  _leaderboardDirty: boolean;
}

class GameStateManager {
  private states: Map<string, InternalGameState> = new Map();

  /**
   * Initialize a full game state from a session and its quiz data.
   * Stores all questions so they can be served one at a time.
   */
  createGameState(session: GameSession, quiz: Quiz): GameState {
    const state: InternalGameState = {
      session: { ...session, status: 'lobby' },
      players: [],
      leaderboard: [],
      totalQuestions: quiz.questions.length,
      questions: quiz.questions,
      currentAnswers: new Map(),
      pendingAnswerWrites: [],
      _cachedLeaderboard: null,
      _leaderboardDirty: true,
    };

    this.states.set(session.id, state);
    return this.toPublicState(state);
  }

  /**
   * Get the public game state for a session (or undefined if not found).
   */
  getGameState(sessionId: string): GameState | undefined {
    const state = this.states.get(sessionId);
    if (!state) return undefined;
    return this.toPublicState(state);
  }

  /**
   * Remove game state for a session (cleanup).
   */
  removeGameState(sessionId: string): void {
    this.states.delete(sessionId);
  }

  /**
   * Add a player to the game state.
   */
  addPlayer(sessionId: string, player: Player): void {
    const state = this.states.get(sessionId);
    if (!state) return;

    // Avoid adding duplicate players
    const existing = state.players.find((p) => p.id === player.id);
    if (!existing) {
      const added = { ...player };
      const teamCount = state.session.teamCount ?? 0;
      if (teamCount === 0) {
        added.team = undefined;
      } else if (added.team === undefined || added.team < 0 || added.team >= teamCount) {
        // New players go to the team with the fewest members
        added.team = this.smallestTeam(state);
      }
      state.players.push(added);
      state._leaderboardDirty = true;
    }
  }

  private smallestTeam(state: InternalGameState): number {
    const counts = new Array<number>(state.session.teamCount ?? 0).fill(0);
    for (const p of state.players) {
      if (p.team !== undefined && p.team < counts.length) counts[p.team]++;
    }
    return counts.indexOf(Math.min(...counts));
  }

  /** Host of a session that is in memory. */
  getHostId(sessionId: string): string | undefined {
    return this.states.get(sessionId)?.session.hostId;
  }

  /** Team of a player, or undefined (no such player, or no teams). */
  getPlayerTeam(sessionId: string, playerId: string): number | undefined {
    return this.states.get(sessionId)?.players.find((p) => p.id === playerId)?.team;
  }

  /**
   * Lobby only: split the players evenly into `teamCount` teams (0 = no teams),
   * in join order or at random. Returns every player's new team for the
   * database, or undefined if nothing was changed.
   */
  setTeams(sessionId: string, teamCount: number, shuffle = false): { id: string; team: number | null }[] | undefined {
    const state = this.states.get(sessionId);
    if (!state || state.session.status !== 'lobby' || !isValidTeamCount(teamCount)) return undefined;

    state.session.teamCount = teamCount;
    const order = [...state.players];
    if (shuffle) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    order.forEach((player, i) => {
      player.team = teamCount === 0 ? undefined : i % teamCount;
    });
    state._leaderboardDirty = true;
    return state.players.map((p) => ({ id: p.id, team: p.team ?? null }));
  }

  /** Lobby only: the host moves a player; locking the teams does not stop the host. */
  movePlayerToTeam(sessionId: string, playerId: string, team: number): boolean {
    const state = this.states.get(sessionId);
    if (!state || state.session.status !== 'lobby') return false;
    return this.movePlayer(state, playerId, team);
  }

  /** Lobby only: a player moves themselves, unless the host has locked the teams. */
  switchOwnTeam(sessionId: string, playerId: string, team: number): boolean {
    const state = this.states.get(sessionId);
    if (!state || state.session.status !== 'lobby' || state.session.teamsLocked) return false;
    return this.movePlayer(state, playerId, team);
  }

  /** Lobby only: allow or forbid players to switch team themselves. */
  setTeamsLocked(sessionId: string, locked: boolean): boolean {
    const state = this.states.get(sessionId);
    if (!state || state.session.status !== 'lobby' || typeof locked !== 'boolean') return false;
    state.session.teamsLocked = locked;
    return true;
  }

  /**
   * Lobby only: name a team ('' restores the default name). Returns all the
   * names for the database, or undefined if nothing was changed.
   */
  renameTeam(sessionId: string, team: number, rawName: unknown): string[] | undefined {
    const state = this.states.get(sessionId);
    if (!state || state.session.status !== 'lobby') return undefined;
    if (!Number.isInteger(team) || team < 0 || team >= MAX_TEAMS) return undefined;
    const name = normalizeTeamName(rawName);
    if (name === undefined) return undefined;

    const names = Array.from({ length: MAX_TEAMS }, (_, i) => state.session.teamNames?.[i] ?? '');
    names[team] = name;
    state.session.teamNames = names;
    return names;
  }

  private movePlayer(state: InternalGameState, playerId: string, team: number): boolean {
    const teamCount = state.session.teamCount ?? 0;
    if (!Number.isInteger(team) || team < 0 || team >= teamCount) return false;
    const player = state.players.find((p) => p.id === playerId);
    if (!player || player.team === team) return false;
    player.team = team;
    state._leaderboardDirty = true;
    return true;
  }

  /** Team standings, best first; undefined when the game has no teams. */
  getTeamStandings(sessionId: string): TeamStanding[] | undefined {
    const state = this.states.get(sessionId);
    const teamCount = state?.session.teamCount ?? 0;
    if (!state || teamCount === 0) return undefined;
    return computeTeamStandings(state.players, teamCount, state.session.teamNames);
  }

  /**
   * Remove a player from the game state.
   */
  removePlayer(sessionId: string, playerId: string): void {
    const state = this.states.get(sessionId);
    if (!state) return;

    state.players = state.players.filter((p) => p.id !== playerId);
    // Drop the player's answer to the current question too: their DB row is
    // deleted, so a queued answer write would violate the foreign key.
    state.currentAnswers.delete(playerId);
    state.pendingAnswerWrites = state.pendingAnswerWrites.filter((w) => w.playerId !== playerId);
    state._leaderboardDirty = true;
  }

  /**
   * Nickname of a player who is still in the session (not kicked).
   */
  getPlayerNickname(sessionId: string, playerId: string): string | undefined {
    return this.states.get(sessionId)?.players.find((p) => p.id === playerId)?.nickname;
  }

  /**
   * Mark a player as connected or disconnected.
   */
  setPlayerConnected(sessionId: string, playerId: string, connected: boolean): void {
    const state = this.states.get(sessionId);
    if (!state) return;

    const player = state.players.find((p) => p.id === playerId);
    if (player) {
      player.isConnected = connected;
    }
  }

  /**
   * Advance to the next question. Increments currentQuestionIndex, sets status to 'question',
   * records questionStartedAt, and clears current answers map.
   * Returns the new question index, or -1 if there are no more questions.
   */
  advanceToQuestion(sessionId: string): number {
    const state = this.states.get(sessionId);
    if (!state) return -1;

    const nextIndex = state.session.currentQuestionIndex + 1;

    // If this is the first question (moving from lobby/starting), use index 0
    const targetIndex = state.session.status === 'lobby' || state.session.status === 'starting'
      ? 0
      : nextIndex;

    if (targetIndex >= state.questions.length) {
      return -1; // No more questions
    }

    state.session.currentQuestionIndex = targetIndex;
    state.session.status = 'question';
    state.questionStartedAt = Date.now();
    state.currentAnswers = new Map();
    state.pendingAnswerWrites = [];
    state.hintRevealed = false;
    state._leaderboardDirty = true;
    state._cachedLeaderboard = null;

    // Set the current question (with correct answer info -- host view)
    state.currentQuestion = state.questions[targetIndex];

    return targetIndex;
  }

  /**
   * Current status of a session, or undefined if it is not in memory.
   */
  getStatus(sessionId: string): GameStatus | undefined {
    return this.states.get(sessionId)?.session.status;
  }

  /**
   * Mark the current question's hint as shown. Returns the question if this
   * is `questionId`, still being asked, and its hint was not shown before.
   */
  revealHint(sessionId: string, questionId: string): Question | undefined {
    const state = this.states.get(sessionId);
    const question = state?.currentQuestion;
    if (!state || !question || question.id !== questionId) return undefined;
    if (state.session.status !== 'question' || state.hintRevealed) return undefined;
    state.hintRevealed = true;
    return question;
  }

  /**
   * Update the game status.
   */
  setStatus(sessionId: string, status: GameStatus): void {
    const state = this.states.get(sessionId);
    if (!state) return;

    state.session.status = status;
  }

  /**
   * Set the share token on the session.
   */
  setShareToken(sessionId: string, shareToken: string): void {
    const state = this.states.get(sessionId);
    if (!state) return;

    state.session.shareToken = shareToken;
  }

  /**
   * Record a player's answer for the current question.
   * Calculates score using the shared scoring function with correctRatio support.
   * Updates the player's score and streak in state.
   * Returns the ScoreBreakdown, or undefined if invalid.
   */
  recordAnswer(
    sessionId: string,
    playerId: string,
    answerId: string | string[],
    timeTaken: number
  ): ScoreBreakdown | undefined {
    const state = this.states.get(sessionId);
    if (!state) return undefined;

    // Don't allow duplicate answers for the same question
    if (state.currentAnswers.has(playerId)) {
      return undefined;
    }

    const question = state.currentQuestion;
    if (!question) return undefined;

    const player = state.players.find((p) => p.id === playerId);
    if (!player) return undefined;

    // Same scoring rules as the quiz preview on the client
    const { breakdown: scoreBreakdown, streak } = scoreAnswer(question, answerId, timeTaken, player.streak);

    // Update player state
    player.score += scoreBreakdown.totalPoints;
    player.streak = streak;

    // Mark leaderboard cache as dirty since score changed
    state._leaderboardDirty = true;

    // Record the answer
    state.currentAnswers.set(playerId, {
      answerId,
      timeTaken,
      scoreBreakdown,
    });

    return scoreBreakdown;
  }

  /**
   * Reset streaks for players who didn't answer in time.
   * Should be called when transitioning to answers phase.
   * Returns array of {playerId, score} for players whose streaks were reset.
   */
  resetStreaksForUnanswered(sessionId: string): { playerId: string; score: number }[] {
    const state = this.states.get(sessionId);
    if (!state) return [];

    const resetPlayers: { playerId: string; score: number }[] = [];
    for (const player of state.players) {
      if (!state.currentAnswers.has(player.id)) {
        player.streak = 0;
        resetPlayers.push({ playerId: player.id, score: player.score });
      }
    }
    if (resetPlayers.length > 0) {
      state._leaderboardDirty = true;
    }
    return resetPlayers;
  }

  /**
   * Add a pending answer write for batch DB insertion.
   */
  addPendingAnswerWrite(sessionId: string, write: PendingAnswerWrite): void {
    const state = this.states.get(sessionId);
    if (!state) return;
    state.pendingAnswerWrites.push(write);
  }

  /**
   * Get and clear all pending answer writes for batch DB insertion.
   */
  flushPendingAnswerWrites(sessionId: string): PendingAnswerWrite[] {
    const state = this.states.get(sessionId);
    if (!state) return [];
    const writes = state.pendingAnswerWrites;
    state.pendingAnswerWrites = [];
    return writes;
  }

  /**
   * Get answer progress for the current question (how many connected players have answered).
   */
  getAnswerProgress(sessionId: string): { answered: number; total: number } | undefined {
    const state = this.states.get(sessionId);
    if (!state) return undefined;
    const connectedPlayers = state.players.filter((p) => p.isConnected);
    const answered = connectedPlayers.filter((p) => state.currentAnswers.has(p.id)).length;
    return { answered, total: connectedPlayers.length };
  }

  /**
   * Get all player scores for batch DB update.
   */
  getAllPlayerScores(sessionId: string): { id: string; score: number; streak: number }[] {
    const state = this.states.get(sessionId);
    if (!state) return [];
    return state.players.map((p) => ({ id: p.id, score: p.score, streak: p.streak }));
  }

  /**
   * Get sorted leaderboard entries from the current state.
   */
  getLeaderboard(sessionId: string): LeaderboardEntry[] {
    const state = this.states.get(sessionId);
    if (!state) return [];

    // Return cached leaderboard if available and not dirty
    if (!state._leaderboardDirty && state._cachedLeaderboard) {
      return state._cachedLeaderboard;
    }

    const sorted = [...state.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Tiebreaker: earlier join time
      return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
    });

    const leaderboard = sorted.map((player, index) => {
      const answerData = state.currentAnswers.get(player.id);
      return {
        playerId: player.id,
        nickname: player.nickname,
        score: player.score,
        rank: index + 1,
        streak: player.streak,
        team: player.team,
        lastScoreBreakdown: answerData?.scoreBreakdown,
      };
    });

    // Cache the result
    state._cachedLeaderboard = leaderboard;
    state._leaderboardDirty = false;

    return leaderboard;
  }

  /**
   * Get the answer distribution for the current question.
   * For multi-select and ordering, a single player's answer can count toward multiple answers.
   */
  getAnswerDistribution(sessionId: string): AnswerDistribution[] {
    const state = this.states.get(sessionId);
    if (!state || !state.currentQuestion) return [];

    const question = state.currentQuestion;

    // Number-guess questions have no predefined answers
    if (question.questionType === 'number-guess') {
      return [];
    }

    return question.answers.map((answer) => {
      let count = 0;
      state.currentAnswers.forEach((data) => {
        if (Array.isArray(data.answerId)) {
          // multi-select or ordering: check if this answer is in the array
          if (data.answerId.includes(answer.id)) {
            count++;
          }
        } else {
          if (data.answerId === answer.id) {
            count++;
          }
        }
      });

      // For ordering questions, mark as "correct" based on orderIndex position
      const isCorrect = question.questionType === 'ordering'
        ? true // all answers in ordering are part of the sequence
        : answer.isCorrect;

      return {
        answerId: answer.id,
        answerText: answer.text,
        answerImageUrl: answer.imageUrl,
        count,
        isCorrect,
        orderIndex: answer.orderIndex,
      };
    });
  }

  /**
   * Get the PlayerGameState for a specific player.
   * Strips correct answer information from question data.
   */
  getPlayerGameState(
    sessionId: string,
    playerId: string,
    precomputedLeaderboard?: LeaderboardEntry[],
    precomputedTeams?: TeamStanding[]
  ): PlayerGameState | undefined {
    const state = this.states.get(sessionId);
    if (!state) return undefined;

    const player = state.players.find((p) => p.id === playerId);
    if (!player) return undefined;

    // Build question data — reveal correct answer for number-guess after answer phase
    let currentQuestion: PlayerGameState['currentQuestion'] | undefined;
    if (state.currentQuestion) {
      const revealAnswer = state.session.status !== 'question' && state.session.status !== 'starting';
      currentQuestion = {
        id: state.currentQuestion.id,
        text: state.currentQuestion.text,
        description: state.currentQuestion.description,
        imageUrls: state.currentQuestion.imageUrls,
        // The hint stays hidden from players until it is revealed
        ...(state.hintRevealed ? {
          hintText: state.currentQuestion.hintText,
          hintImageUrls: state.currentQuestion.hintImageUrls,
        } : {}),
        questionType: state.currentQuestion.questionType,
        requireAll: state.currentQuestion.requireAll,
        timeLimit: state.currentQuestion.timeLimit,
        answers: state.currentQuestion.answers.map((a) => ({
          id: a.id,
          text: a.text,
          imageUrl: a.imageUrl,
          orderIndex: a.orderIndex,
        })),
        ...(revealAnswer && state.currentQuestion.questionType === 'number-guess' ? {
          correctNumber: state.currentQuestion.correctNumber,
          tolerance: state.currentQuestion.tolerance,
        } : {}),
      };
    }

    // Check if this player has answered the current question
    const hasAnswered = state.currentAnswers.has(playerId);
    const answerData = state.currentAnswers.get(playerId);

    // Only the player's own rank is sent: the full leaderboard grows with the
    // number of players and no player screen shows it.
    let rank: number | undefined;
    if (state.session.status === 'leaderboard' || state.session.status === 'finished') {
      const leaderboard = precomputedLeaderboard || this.getLeaderboard(sessionId);
      rank = leaderboard.find((e) => e.playerId === playerId)?.rank;
    }

    // Likewise only the player's own team
    let teamStanding: TeamStanding | undefined;
    if (rank !== undefined && player.team !== undefined) {
      const teams = precomputedTeams || this.getTeamStandings(sessionId);
      teamStanding = teams?.find((t) => t.team === player.team);
    }

    return {
      sessionId: state.session.id,
      pin: state.session.pin,
      status: state.session.status,
      currentQuestionIndex: state.session.currentQuestionIndex,
      totalQuestions: state.totalQuestions,
      player: { ...player },
      currentQuestion,
      questionStartedAt: state.questionStartedAt,
      lastResult: answerData?.scoreBreakdown,
      hasAnswered,
      rank,
      finalRank: state.session.status === 'finished' ? rank : undefined,
      teamCount: state.session.teamCount ?? 0,
      teamNames: state.session.teamNames,
      teamsLocked: state.session.teamsLocked ?? false,
      teamStanding,
    };
  }

  /**
   * Check if all connected players have answered the current question.
   */
  hasAllPlayersAnswered(sessionId: string): boolean {
    const state = this.states.get(sessionId);
    if (!state) return false;

    const connectedPlayers = state.players.filter((p) => p.isConnected);
    if (connectedPlayers.length === 0) return false;

    return connectedPlayers.every((p) => state.currentAnswers.has(p.id));
  }

  /**
   * Get the current question from stored quiz data (with full answer info including isCorrect).
   */
  getCurrentQuestion(sessionId: string): Question | undefined {
    const state = this.states.get(sessionId);
    if (!state) return undefined;

    return state.currentQuestion;
  }

  /**
   * Images (question and answer images, without hint images) of the question at `index`, if there is one.
   */
  getQuestionImageUrls(sessionId: string, index: number): string[] {
    const question = this.states.get(sessionId)?.questions[index];
    if (!question) return [];
    const answerImages = question.answers.map((a) => a.imageUrl).filter((url): url is string => !!url);
    return [...(question.imageUrls ?? []), ...answerImages];
  }

  /**
   * Convert internal state to public GameState (strips internal tracking data).
   */
  private toPublicState(state: InternalGameState): GameState {
    return {
      session: { ...state.session },
      players: state.players.map((p) => ({ ...p })),
      currentQuestion: state.currentQuestion ? { ...state.currentQuestion } : undefined,
      leaderboard: this.getLeaderboard(state.session.id),
      answerDistribution: state.session.status === 'result'
        ? this.getAnswerDistribution(state.session.id)
        : undefined,
      questionStartedAt: state.questionStartedAt,
      totalQuestions: state.totalQuestions,
      answeredCount: state.currentAnswers.size,
      hintRevealed: state.hintRevealed ?? false,
      teams: this.getTeamStandings(state.session.id),
    };
  }
}

export const gameStateManager = new GameStateManager();
