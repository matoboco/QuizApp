import crypto from 'crypto';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  LeaderboardEntry,
} from '@shared/types';
import { hasHint, effectiveHintDelay } from '@shared/types';
import { gameStateManager } from './game-state.manager';
import {
  gameRepository,
  quizRepository,
  playerRepository,
  playerAnswerRepository,
} from '../db/repositories';

type TypedServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

// Room name helpers
function hostRoom(sessionId: string): string {
  return `host:${sessionId}`;
}

function playerRoom(sessionId: string): string {
  return `player:${sessionId}`;
}

function playerIndividualRoom(playerId: string): string {
  return `player:${playerId}`;
}

class GameEngine {
  private io!: TypedServer;
  private questionTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
  // The single pending automatic phase change per session (e.g. "show results in 3 s")
  // Pending hint reveal for the question being asked
  private hintTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
  private advanceTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();
  // Sessions whose start is in progress (guards against a double "Start")
  private startingSessions: Set<string> = new Set();

  /**
   * Initialize the engine with the Socket.IO server instance.
   * Must be called before any other methods.
   */
  initialize(io: TypedServer): void {
    this.io = io;
  }

  /**
   * Ensure in-memory game state exists for a lobby session.
   * Called when host connects so the lobby UI can render immediately.
   * Returns the GameState or undefined if session/quiz not found.
   */
  async ensureLobbyState(sessionId: string): Promise<ReturnType<typeof gameStateManager.getGameState>> {
    // Already in memory? Just return it.
    const existing = gameStateManager.getGameState(sessionId);
    if (existing) return existing;

    const session = await gameRepository.findById(sessionId);
    if (!session) return undefined;

    const quiz = await quizRepository.findById(session.quizId);
    if (!quiz) return undefined;

    // Create in-memory state and load existing players from DB
    gameStateManager.createGameState(session, quiz);
    const players = await playerRepository.findBySessionId(sessionId);
    for (const player of players) {
      gameStateManager.addPlayer(sessionId, player);
    }

    return gameStateManager.getGameState(sessionId);
  }

  /**
   * Start a game: load quiz data, initialize in-memory state,
   * update DB status, and emit state to host.
   */
  async startGame(sessionId: string): Promise<void> {
    // A game starts once: ignore repeated requests (double click, second tab).
    if (this.startingSessions.has(sessionId)) return;
    this.startingSessions.add(sessionId);
    try {
      await this.startGameOnce(sessionId);
    } finally {
      this.startingSessions.delete(sessionId);
    }
  }

  private async startGameOnce(sessionId: string): Promise<void> {
    const session = await gameRepository.findById(sessionId);
    if (!session) {
      this.emitError(hostRoom(sessionId), 'Game session not found');
      return;
    }

    const currentStatus = gameStateManager.getStatus(sessionId) ?? session.status;
    if (currentStatus !== 'lobby') return;

    const quiz = await quizRepository.findById(session.quizId);
    if (!quiz) {
      this.emitError(hostRoom(sessionId), 'Quiz not found');
      return;
    }

    if (quiz.questions.length === 0) {
      this.emitError(hostRoom(sessionId), 'Quiz has no questions');
      return;
    }

    // Ensure in-memory game state exists (may already from lobby)
    if (!gameStateManager.getGameState(sessionId)) {
      gameStateManager.createGameState(session, quiz);
    }

    // Load existing players from DB into state (in case any are missing)
    const players = await playerRepository.findBySessionId(sessionId);
    for (const player of players) {
      gameStateManager.addPlayer(sessionId, player);
    }

    // Update DB status
    await gameRepository.updateStatus(sessionId, 'starting', {
      startedAt: new Date().toISOString(),
    });
    gameStateManager.setStatus(sessionId, 'starting');

    // Emit state to host
    const state = gameStateManager.getGameState(sessionId);
    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }

    // Notify all players that the game is starting
    this.io.to(playerRoom(sessionId)).emit('player:game-status', 'starting');

    // Auto-advance to the first question after a brief "Get Ready" delay
    // Let clients fetch the first question's images during "Get Ready"
    this.emitPreload(sessionId, 0);

    this.scheduleAdvance(sessionId, 3000, () => this.nextQuestion(sessionId));
  }

  /**
   * Advance to the next question. Emits the question to players
   * (without correct answer info), emits full state to host,
   * and starts the countdown timer.
   */
  async nextQuestion(sessionId: string): Promise<void> {
    // Only valid after "Get Ready" or a leaderboard; a repeated request
    // (double click) would otherwise skip a question.
    const status = gameStateManager.getStatus(sessionId);
    if (status !== 'starting' && status !== 'leaderboard') return;

    this.clearAdvance(sessionId);
    this.clearTimer(sessionId);

    const questionIndex = gameStateManager.advanceToQuestion(sessionId);
    if (questionIndex === -1) {
      // No more questions -- end the game
      await this.endGame(sessionId);
      return;
    }

    // Update DB with current question index
    await gameRepository.updateStatus(sessionId, 'question', {
      currentQuestionIndex: questionIndex,
    });

    const question = gameStateManager.getCurrentQuestion(sessionId);
    const state = gameStateManager.getGameState(sessionId);
    if (!question || !state) return;

    // Emit full state to host (includes correct answers)
    this.io.to(hostRoom(sessionId)).emit('game:state-update', state);

    // Emit question to players (without correct answers)
    this.io.to(playerRoom(sessionId)).emit('player:question', {
      id: question.id,
      text: question.text,
      imageUrls: question.imageUrls,
      questionType: question.questionType,
      requireAll: question.requireAll,
      timeLimit: question.timeLimit,
      answers: question.answers.map((a) => ({
        id: a.id,
        text: a.text,
        imageUrl: a.imageUrl,
        orderIndex: a.orderIndex,
      })),
      questionIndex: state.session.currentQuestionIndex,
      totalQuestions: state.totalQuestions,
    });

    // Notify players of the new status
    this.io.to(playerRoom(sessionId)).emit('player:game-status', 'question');

    // Start countdown timer
    this.startCountdown(sessionId, question.timeLimit);

    // The hint is sent to players only when its time comes, so it cannot be read early
    if (hasHint(question)) {
      const timer = setTimeout(() => {
        this.hintTimers.delete(sessionId);
        this.revealHint(sessionId, question.id);
      }, effectiveHintDelay(question) * 1000);
      this.hintTimers.set(sessionId, timer);
    }
  }

  /**
   * Submit an answer for a player. Records it in state and DB,
   * emits result to the player, emits progress to host,
   * and checks if all players have answered.
   */
  async submitAnswer(
    sessionId: string,
    playerId: string,
    questionId: string,
    answerId: string | string[]
  ): Promise<void> {
    const question = gameStateManager.getCurrentQuestion(sessionId);
    if (!question || question.id !== questionId) {
      this.io.to(playerIndividualRoom(playerId)).emit('error', 'Invalid question');
      return;
    }

    // Calculate time taken
    const state = gameStateManager.getGameState(sessionId);
    if (!state || state.session.status !== 'question') {
      this.io.to(playerIndividualRoom(playerId)).emit('error', 'Not accepting answers');
      return;
    }

    const timeTaken = state.questionStartedAt
      ? Date.now() - state.questionStartedAt
      : 0;

    // Record in state and get score breakdown
    const scoreBreakdown = gameStateManager.recordAnswer(
      sessionId,
      playerId,
      answerId,
      timeTaken
    );

    if (!scoreBreakdown) {
      // Already answered or invalid
      this.io.to(playerIndividualRoom(playerId)).emit('error', 'Answer already submitted or invalid');
      return;
    }

    // Queue for batch DB write (will be flushed at end of question phase)
    const dbAnswerId = Array.isArray(answerId) ? answerId[0] || null : answerId;
    const dbIsCorrect = question.questionType === 'number-guess'
      ? scoreBreakdown.correctRatio > 0
      : scoreBreakdown.isCorrect;
    gameStateManager.addPendingAnswerWrite(sessionId, {
      playerId,
      sessionId,
      questionId,
      answerId: dbAnswerId,
      isCorrect: dbIsCorrect,
      timeTaken,
      score: scoreBreakdown.totalPoints,
    });

    // Emit result to the individual player
    this.io.to(playerIndividualRoom(playerId)).emit('player:answer-result', scoreBreakdown);

    // Emit progress to host (optimized: single call instead of N getPlayerGameState calls)
    const progress = gameStateManager.getAnswerProgress(sessionId);
    if (progress) {
      this.io.to(hostRoom(sessionId)).emit('game:player-answered', {
        playerId,
        totalAnswered: progress.answered,
        totalPlayers: progress.total,
      });
    }

    // Check if all connected players have answered
    if (gameStateManager.hasAllPlayersAnswered(sessionId)) {
      this.finishQuestion(sessionId);
    }
  }

  /**
   * Tell clients which images the question at `index` will need, so they are
   * already downloaded when its countdown starts. Hint images are left out:
   * players must not be able to see them early.
   */
  private emitPreload(sessionId: string, index: number): void {
    const urls = gameStateManager.getQuestionImageUrls(sessionId, index);
    if (urls.length === 0) return;
    this.io.to(hostRoom(sessionId)).emit('game:preload-images', urls);
    this.io.to(playerRoom(sessionId)).emit('game:preload-images', urls);
  }

  /**
   * Show the current question's hint to players, host and displays.
   */
  private revealHint(sessionId: string, questionId: string): void {
    const question = gameStateManager.revealHint(sessionId, questionId);
    if (!question) return;

    this.io.to(playerRoom(sessionId)).emit('player:hint', {
      questionId: question.id,
      text: question.hintText,
      imageUrls: question.hintImageUrls,
    });

    const state = gameStateManager.getGameState(sessionId);
    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }
  }

  /**
   * The question is over (time ran out or everyone answered): stop the
   * countdown, tell everybody, and move to the answers phase after a brief pause.
   */
  private finishQuestion(sessionId: string): void {
    this.clearTimer(sessionId);
    this.io.to(hostRoom(sessionId)).emit('game:time-up');
    this.io.to(playerRoom(sessionId)).emit('game:time-up');
    this.scheduleAdvance(sessionId, 1500, () => this.showAnswers(sessionId));
  }

  /**
   * Show answers phase: set status and emit to host.
   * Auto-advances to result phase after 3 seconds.
   */
  async showAnswers(sessionId: string): Promise<void> {
    if (gameStateManager.getStatus(sessionId) !== 'question') return;

    // The question may be ended by hand while the countdown is still running:
    // stop it, or it would fire "time up" in the middle of a later phase.
    this.clearAdvance(sessionId);
    this.clearTimer(sessionId);

    // Leave the question phase before anything asynchronous happens, so a
    // second request or a late answer cannot slip in.
    gameStateManager.setStatus(sessionId, 'answers');

    // Reset streak for players who didn't answer in time
    gameStateManager.resetStreaksForUnanswered(sessionId);

    // Batch flush: write all answers and player scores to DB in one go.
    // A failed write must not freeze the game for everybody.
    try {
      await this.flushCurrentQuestionToDB(sessionId);
    } catch (err) {
      console.error(`[game-engine] Failed to persist answers for session ${sessionId}:`, err);
    }

    await gameRepository.updateStatus(sessionId, 'answers');

    const state = gameStateManager.getGameState(sessionId);
    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }

    // Notify players
    this.io.to(playerRoom(sessionId)).emit('player:game-status', 'answers');

    // Auto-advance to result phase
    this.scheduleAdvance(sessionId, 3000, () => this.showResult(sessionId));
  }

  /**
   * Show result phase: set status, emit answer distribution to host.
   * Auto-advances to leaderboard phase after 5 seconds.
   */
  async showResult(sessionId: string): Promise<void> {
    if (gameStateManager.getStatus(sessionId) !== 'answers') return;
    this.clearAdvance(sessionId);

    gameStateManager.setStatus(sessionId, 'result');
    await gameRepository.updateStatus(sessionId, 'result');

    const distribution = gameStateManager.getAnswerDistribution(sessionId);
    const state = gameStateManager.getGameState(sessionId);

    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }

    this.io.to(hostRoom(sessionId)).emit('game:answer-distribution', distribution);

    // Notify players
    this.io.to(playerRoom(sessionId)).emit('player:game-status', 'result');

    // Auto-advance to leaderboard phase
    this.scheduleAdvance(sessionId, 5000, () => this.showLeaderboard(sessionId));
  }

  /**
   * Show leaderboard phase: set status, emit leaderboard to all participants.
   * Auto-advances to next question (or ends game) after 5 seconds.
   */
  async showLeaderboard(sessionId: string): Promise<void> {
    if (gameStateManager.getStatus(sessionId) !== 'result') return;
    this.clearAdvance(sessionId);

    gameStateManager.setStatus(sessionId, 'leaderboard');
    await gameRepository.updateStatus(sessionId, 'leaderboard');

    const leaderboard = gameStateManager.getLeaderboard(sessionId);
    const state = gameStateManager.getGameState(sessionId);

    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }

    // Host and displays only; each player gets just their own rank below
    this.io.to(hostRoom(sessionId)).emit('game:leaderboard', leaderboard);

    // Send individual player state updates so each player sees their own rank
    this.emitPlayerStates(sessionId);

    // Let clients fetch the next question's images while the leaderboard is up
    if (state) {
      this.emitPreload(sessionId, state.session.currentQuestionIndex + 1);
    }

    // Auto-advance to next question or end game
    this.scheduleAdvance(sessionId, 5000, async () => {
      const s = gameStateManager.getGameState(sessionId);
      if (!s) return;
      const isLastQuestion = s.session.currentQuestionIndex >= s.totalQuestions - 1;
      if (isLastQuestion) {
        await this.endGame(sessionId);
      } else {
        await this.nextQuestion(sessionId);
      }
    });
  }

  /**
   * End the game: set status to finished, persist final scores,
   * emit final results, and schedule cleanup.
   */
  async endGame(sessionId: string): Promise<void> {
    const status = gameStateManager.getStatus(sessionId);
    if (!status || status === 'finished') return;

    this.clearAdvance(sessionId);
    this.clearTimer(sessionId);

    gameStateManager.setStatus(sessionId, 'finished');
    await gameRepository.updateStatus(sessionId, 'finished', {
      finishedAt: new Date().toISOString(),
    });

    // Auto-generate share token so results can be shared immediately
    const shareToken = crypto.randomBytes(16).toString('hex');
    await gameRepository.setShareToken(sessionId, shareToken);
    gameStateManager.setShareToken(sessionId, shareToken);

    const leaderboard = gameStateManager.getLeaderboard(sessionId);

    // Batch flush: persist any remaining pending answers and final scores to DB
    try {
      await this.flushCurrentQuestionToDB(sessionId);
    } catch (err) {
      console.error(`[game-engine] Failed to persist final scores for session ${sessionId}:`, err);
    }

    // Emit final state to host
    const state = gameStateManager.getGameState(sessionId);
    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }

    // Emit finished event to host
    this.io.to(hostRoom(sessionId)).emit('game:finished', leaderboard);

    // Emit final results to each player individually with their rank
    this.emitFinalResults(sessionId, leaderboard);

    // Schedule cleanup of in-memory state after 5 minutes
    setTimeout(() => {
      gameStateManager.removeGameState(sessionId);
      console.log(`[game-engine] Cleaned up game state for session ${sessionId}`);
    }, 5 * 60 * 1000);
  }

  /**
   * Close a game that is still in the lobby. The session and its players are
   * deleted, so the quiz does not count as played (and stays editable).
   * Returns false if the game has already started or does not exist.
   */
  async cancelLobby(sessionId: string): Promise<boolean> {
    if (gameStateManager.getStatus(sessionId) !== 'lobby' || this.startingSessions.has(sessionId)) return false;

    // Out of memory first, so nobody can join or start it while it is being deleted
    gameStateManager.removeGameState(sessionId);
    this.io.to(playerRoom(sessionId)).emit('game:cancelled');
    this.io.to(hostRoom(sessionId)).emit('game:cancelled');

    await playerRepository.deleteBySessionId(sessionId);
    await gameRepository.delete(sessionId);
    return true;
  }

  /**
   * Kick a player from the game.
   */
  async kickPlayer(sessionId: string, playerId: string): Promise<void> {
    // Notify the player they've been kicked
    this.io.to(playerIndividualRoom(playerId)).emit('player:kicked');

    // Remove from in-memory state
    gameStateManager.removePlayer(sessionId, playerId);

    // Remove from DB (cascade deletes any player_answers)
    await playerRepository.delete(playerId);

    // Notify host
    this.io.to(hostRoom(sessionId)).emit('game:player-left', playerId);

    const state = gameStateManager.getGameState(sessionId);
    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }

    // The kicked player may have been the only one still thinking.
    if (state?.session.status === 'question' && gameStateManager.hasAllPlayersAnswered(sessionId)) {
      this.finishQuestion(sessionId);
    }
  }

  /**
   * Lobby only: split the players into teams (0 = no teams), or deal them
   * again at random when `shuffle` is set.
   */
  async setTeams(sessionId: string, teamCount: number, shuffle = false): Promise<void> {
    const assignments = gameStateManager.setTeams(sessionId, teamCount, shuffle);
    if (!assignments) return;

    this.emitLobbyState(sessionId);
    this.emitPlayerStates(sessionId);

    await gameRepository.setTeamCount(sessionId, teamCount);
    await playerRepository.setTeamBatch(assignments);
  }

  async shuffleTeams(sessionId: string): Promise<void> {
    const teamCount = gameStateManager.getGameState(sessionId)?.session.teamCount ?? 0;
    if (teamCount > 0) await this.setTeams(sessionId, teamCount, true);
  }

  /**
   * Lobby only: a player moves to another team.
   */
  async setPlayerTeam(sessionId: string, playerId: string, team: number): Promise<void> {
    if (!gameStateManager.switchOwnTeam(sessionId, playerId, team)) return;
    await this.afterPlayerMoved(sessionId, playerId, team);
  }

  /**
   * Lobby only: the host moves a player to another team, locked or not.
   */
  async movePlayerToTeam(sessionId: string, playerId: string, team: number): Promise<void> {
    if (!gameStateManager.movePlayerToTeam(sessionId, playerId, team)) return;
    await this.afterPlayerMoved(sessionId, playerId, team);
  }

  private async afterPlayerMoved(sessionId: string, playerId: string, team: number): Promise<void> {

    this.emitLobbyState(sessionId);
    const playerState = gameStateManager.getPlayerGameState(sessionId, playerId);
    if (playerState) {
      this.io.to(playerIndividualRoom(playerId)).emit('player:state-update', playerState);
    }

    await playerRepository.setTeam(playerId, team);
  }

  /**
   * Lobby only: allow or forbid players to move themselves to another team.
   */
  async setTeamsLocked(sessionId: string, locked: boolean): Promise<void> {
    if (!gameStateManager.setTeamsLocked(sessionId, locked)) return;
    this.emitLobbyState(sessionId);
    this.emitPlayerStates(sessionId);
    await gameRepository.setTeamsLocked(sessionId, locked);
  }

  /**
   * Lobby only: the host names a team.
   */
  async renameTeam(sessionId: string, team: number, name: unknown): Promise<void> {
    const names = gameStateManager.renameTeam(sessionId, team, name);
    if (!names) return;
    this.emitLobbyState(sessionId);
    this.emitPlayerStates(sessionId);
    await gameRepository.setTeamNames(sessionId, names);
  }

  private emitLobbyState(sessionId: string): void {
    const state = gameStateManager.getGameState(sessionId);
    if (state) {
      this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
    }
  }

  /**
   * Handle player reconnection: rejoin rooms and send current state.
   */
  async handleReconnect(
    socketId: string,
    sessionId: string,
    playerId?: string
  ): Promise<void> {
    const socket = this.io.sockets.sockets.get(socketId);
    if (!socket) return;

    if (playerId) {
      // Player reconnecting
      gameStateManager.setPlayerConnected(sessionId, playerId, true);
      await playerRepository.setConnected(playerId, true);

      // Rejoin rooms
      socket.join(playerRoom(sessionId));
      socket.join(playerIndividualRoom(playerId));

      // Send current player state
      const playerState = gameStateManager.getPlayerGameState(sessionId, playerId);
      if (playerState) {
        socket.emit('player:state-update', playerState);
      }

      // Notify host of reconnection
      const state = gameStateManager.getGameState(sessionId);
      if (state) {
        this.io.to(hostRoom(sessionId)).emit('game:state-update', state);
      }
    } else {
      // Host reconnecting
      socket.join(hostRoom(sessionId));

      const state = gameStateManager.getGameState(sessionId);
      if (state) {
        socket.emit('game:state-update', state);
      }
    }
  }

  /**
   * Batch flush pending answer writes and player scores to DB.
   * Called at end of question phase (showAnswers) or endGame.
   */
  private async flushCurrentQuestionToDB(sessionId: string): Promise<void> {
    // Batch INSERT all pending answer records
    const pendingWrites = gameStateManager.flushPendingAnswerWrites(sessionId);
    if (pendingWrites.length > 0) {
      await playerAnswerRepository.createMany(pendingWrites);
    }

    // Batch UPDATE all player scores in a single transaction
    const allScores = gameStateManager.getAllPlayerScores(sessionId);
    await playerRepository.updateScoreBatch(allScores);
  }

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  /**
   * Start a countdown timer for a question.
   * Emits countdown events every second and auto-advances when time runs out.
   */
  private startCountdown(sessionId: string, timeLimitSeconds: number): void {
    let remaining = timeLimitSeconds;

    const tick = () => {
      if (remaining <= 0) {
        // Time is up
        this.finishQuestion(sessionId);
        return;
      }

      this.io.to(hostRoom(sessionId)).emit('game:countdown', remaining);
      this.io.to(playerRoom(sessionId)).emit('game:countdown', remaining);
      remaining--;

      const timer = setTimeout(tick, 1000);
      this.questionTimers.set(sessionId, timer);
    };

    // Start the first tick immediately
    tick();
  }

  /**
   * Clear the countdown timer for a session.
   */
  private clearTimer(sessionId: string): void {
    const timer = this.questionTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.questionTimers.delete(sessionId);
    }
    // A hint that has not been shown yet is no longer needed either
    const hintTimer = this.hintTimers.get(sessionId);
    if (hintTimer) {
      clearTimeout(hintTimer);
      this.hintTimers.delete(sessionId);
    }
  }

  /**
   * Schedule the next automatic phase change, replacing any pending one.
   * Each phase method checks the status itself, so a change that the host
   * already made by hand is simply skipped.
   */
  private scheduleAdvance(sessionId: string, delayMs: number, action: () => Promise<void>): void {
    this.clearAdvance(sessionId);
    const timer = setTimeout(() => {
      this.advanceTimers.delete(sessionId);
      action().catch((err) => {
        console.error(`[game-engine] Automatic phase change failed for session ${sessionId}:`, err);
      });
    }, delayMs);
    this.advanceTimers.set(sessionId, timer);
  }

  private clearAdvance(sessionId: string): void {
    const timer = this.advanceTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.advanceTimers.delete(sessionId);
    }
  }

  /**
   * Emit an error to a specific room.
   */
  private emitError(room: string, message: string): void {
    this.io.to(room).emit('error', message);
  }

  /**
   * Emit individual player state updates to each player in a session.
   */
  private emitPlayerStates(sessionId: string): void {
    const state = gameStateManager.getGameState(sessionId);
    if (!state) return;

    // Precompute leaderboard once for all players (avoids N redundant sorts)
    const leaderboard = gameStateManager.getLeaderboard(sessionId);
    const teams = state.teams;

    for (const player of state.players) {
      const playerState = gameStateManager.getPlayerGameState(sessionId, player.id, leaderboard, teams);
      if (playerState) {
        this.io.to(playerIndividualRoom(player.id)).emit('player:state-update', playerState);
      }
    }
  }

  /**
   * Emit final game results to each player with their individual rank.
   */
  private emitFinalResults(sessionId: string, leaderboard: LeaderboardEntry[]): void {
    const teams = gameStateManager.getTeamStandings(sessionId);
    for (const entry of leaderboard) {
      this.io.to(playerIndividualRoom(entry.playerId)).emit('player:game-finished', {
        rank: entry.rank,
        totalScore: entry.score,
        teamStanding: entry.team !== undefined ? teams?.find((t) => t.team === entry.team) : undefined,
      });
    }
  }
}

export const gameEngine = new GameEngine();
