import crypto from 'crypto';
import { Server, Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
} from '@shared/types';
import { isReactionEmoji, reactionsAllowed, REACTION_COOLDOWN_MS, isValidTeamCount } from '@shared/types';
import { socketAuthMiddleware } from './socket.auth';
import { handleReconnection } from './reconnection.handler';
import { gameEngine } from '../game/game.engine';
import { gameStateManager } from '../game/game-state.manager';
import {
  gameRepository,
  playerRepository,
} from '../db/repositories';
import { authService } from '../auth/auth.service';

type TypedServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

type TypedSocket = Socket<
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

// At most this many reactions per second reach the big screen of one game,
// however many players are tapping; the rest are dropped.
const MAX_REACTIONS_PER_SECOND = 25;
const reactionWindows = new Map<string, { second: number; count: number }>();

function takeReactionSlot(sessionId: string): boolean {
  const second = Math.floor(Date.now() / 1000);
  const window = reactionWindows.get(sessionId);
  if (!window || window.second !== second) {
    // Forget games that have gone quiet so the map does not grow forever
    if (reactionWindows.size > 500) {
      for (const [id, w] of reactionWindows) {
        if (w.second !== second) reactionWindows.delete(id);
      }
    }
    reactionWindows.set(sessionId, { second, count: 1 });
    return true;
  }
  if (window.count >= MAX_REACTIONS_PER_SECOND) return false;
  window.count++;
  return true;
}

/**
 * Set up all Socket.IO event handlers.
 * Applies authentication middleware and registers host/player/common events.
 */
export function setupSocketHandlers(io: TypedServer): void {
  // Apply authentication middleware
  io.use(socketAuthMiddleware);

  io.on('connection', async (socket: TypedSocket) => {
    console.log(
      `[socket.io] Client connected: ${socket.id} (type: ${socket.data.type}, userId: ${socket.data.userId || 'none'}, playerId: ${socket.data.playerId || 'none'}, displayId: ${socket.data.displayId || 'none'})`
    );

    // --- Join appropriate rooms on connection ---
    try {
      if (socket.data.type === 'host' && socket.data.userId) {
        // Host: find their active session and join host room
        const activeSession = await gameRepository.findActiveByHostId(socket.data.userId);
        if (activeSession) {
          socket.join(hostRoom(activeSession.id));
          console.log(`[socket.io] Host ${socket.data.userId} joined room ${hostRoom(activeSession.id)}`);

          // Ensure in-memory state exists (creates it for lobby sessions)
          const state = await gameEngine.ensureLobbyState(activeSession.id);
          if (state) {
            socket.emit('game:state-update', state);
          }
        }
      } else if (socket.data.type === 'player' && socket.data.playerId && socket.data.sessionId) {
        // Returning player with token: join rooms automatically
        const { playerId, sessionId } = socket.data;
        socket.join(playerRoom(sessionId));
        socket.join(playerIndividualRoom(playerId));

        // Mark player as connected
        gameStateManager.setPlayerConnected(sessionId, playerId, true);
        await playerRepository.setConnected(playerId, true);

        console.log(`[socket.io] Player ${playerId} joined rooms for session ${sessionId}`);

        // Send current player state
        const playerState = gameStateManager.getPlayerGameState(sessionId, playerId);
        if (playerState) {
          socket.emit('player:state-update', playerState);
        }
      } else if (socket.data.type === 'display' && socket.data.displayId && socket.data.sessionId) {
        // Returning display with token: rejoin host room
        const { displayId, sessionId } = socket.data;
        socket.join(hostRoom(sessionId));

        console.log(`[socket.io] Display ${displayId} rejoined room ${hostRoom(sessionId)}`);

        // Send current game state
        const state = await gameEngine.ensureLobbyState(sessionId);
        if (state) {
          socket.emit('game:state-update', state);
        }

        // Notify host of display count
        const displayCount = await getDisplayCount(io, sessionId);
        io.to(hostRoom(sessionId)).emit('display:count-update', displayCount);
      }
    } catch (err) {
      console.error(`[socket.io] Error during connection setup for ${socket.id}:`, err);
      socket.emit('error', 'An error occurred during connection setup');
    }

    // --- Register host events ---
    registerHostEvents(socket);

    // --- Register player events ---
    registerPlayerEvents(socket, io);

    // --- Register display events ---
    registerDisplayEvents(socket, io);

    // --- Register common events ---
    registerCommonEvents(socket, io);

    // --- Handle disconnect ---
    socket.on('disconnect', async (reason) => {
      console.log(`[socket.io] Client disconnected: ${socket.id} (reason: ${reason})`);

      try {
        if (socket.data.type === 'player' && socket.data.playerId && socket.data.sessionId) {
          const { playerId, sessionId } = socket.data;

          // Mark player as disconnected
          gameStateManager.setPlayerConnected(sessionId, playerId, false);
          await playerRepository.setConnected(playerId, false);

          // Notify host that a player disconnected
          const state = gameStateManager.getGameState(sessionId);
          if (state) {
            io.to(hostRoom(sessionId)).emit('game:player-left', playerId);
            io.to(hostRoom(sessionId)).emit('game:state-update', state);
          }

          console.log(`[socket.io] Player ${playerId} disconnected from session ${sessionId}`);
        } else if (socket.data.type === 'display' && socket.data.sessionId) {
          const { displayId, sessionId } = socket.data;

          // Notify host of updated display count
          const displayCount = await getDisplayCount(io, sessionId);
          io.to(hostRoom(sessionId)).emit('display:count-update', displayCount);

          console.log(`[socket.io] Display ${displayId || 'unknown'} disconnected from session ${sessionId}`);
        }
      } catch (err) {
        console.error(`[socket.io] Error handling disconnect for ${socket.id}:`, err);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Host event handlers
// ---------------------------------------------------------------------------

function registerHostEvents(socket: TypedSocket): void {
  socket.on('host:start-game', async (sessionId: string) => {
    try {
      if (socket.data.type !== 'host') {
        socket.emit('error', 'Only hosts can start games');
        return;
      }

      // Verify the host owns this session
      const session = await gameRepository.findById(sessionId);
      if (!session || session.hostId !== socket.data.userId) {
        socket.emit('error', 'Unauthorized: you do not own this game session');
        return;
      }

      // Join the host room for this session (in case not already joined)
      socket.join(hostRoom(sessionId));

      console.log(`[socket.io] Host starting game for session ${sessionId}`);
      await gameEngine.startGame(sessionId);
    } catch (err) {
      console.error(`[socket.io] Error in host:start-game for session ${sessionId}:`, err);
      socket.emit('error', 'An error occurred while starting the game');
    }
  });

  socket.on('host:next-question', async (sessionId: string) => {
    try {
      if (socket.data.type !== 'host') {
        socket.emit('error', 'Only hosts can advance questions');
        return;
      }

      console.log(`[socket.io] Host advancing to next question for session ${sessionId}`);
      await gameEngine.nextQuestion(sessionId);
    } catch (err) {
      console.error(`[socket.io] Error in host:next-question for session ${sessionId}:`, err);
      socket.emit('error', 'An error occurred while advancing the question');
    }
  });

  socket.on('host:show-answers', async (sessionId: string) => {
    try {
      if (socket.data.type !== 'host') {
        socket.emit('error', 'Only hosts can show answers');
        return;
      }

      console.log(`[socket.io] Host showing answers for session ${sessionId}`);
      await gameEngine.showAnswers(sessionId);
    } catch (err) {
      console.error(`[socket.io] Error in host:show-answers for session ${sessionId}:`, err);
      socket.emit('error', 'An error occurred while showing answers');
    }
  });

  socket.on('host:show-result', async (sessionId: string) => {
    try {
      if (socket.data.type !== 'host') {
        socket.emit('error', 'Only hosts can show results');
        return;
      }

      console.log(`[socket.io] Host showing result for session ${sessionId}`);
      await gameEngine.showResult(sessionId);
    } catch (err) {
      console.error(`[socket.io] Error in host:show-result for session ${sessionId}:`, err);
      socket.emit('error', 'An error occurred while showing results');
    }
  });

  socket.on('host:show-leaderboard', async (sessionId: string) => {
    try {
      if (socket.data.type !== 'host') {
        socket.emit('error', 'Only hosts can show leaderboard');
        return;
      }

      console.log(`[socket.io] Host showing leaderboard for session ${sessionId}`);
      await gameEngine.showLeaderboard(sessionId);
    } catch (err) {
      console.error(`[socket.io] Error in host:show-leaderboard for session ${sessionId}:`, err);
      socket.emit('error', 'An error occurred while showing the leaderboard');
    }
  });

  socket.on('host:end-game', async (sessionId: string) => {
    try {
      if (socket.data.type !== 'host') {
        socket.emit('error', 'Only hosts can end games');
        return;
      }

      console.log(`[socket.io] Host ending game for session ${sessionId}`);
      await gameEngine.endGame(sessionId);
    } catch (err) {
      console.error(`[socket.io] Error in host:end-game for session ${sessionId}:`, err);
      socket.emit('error', 'An error occurred while ending the game');
    }
  });

  socket.on('host:kick-player', async (data: { sessionId: string; playerId: string }) => {
    try {
      if (socket.data.type !== 'host') {
        socket.emit('error', 'Only hosts can kick players');
        return;
      }

      console.log(`[socket.io] Host kicking player ${data.playerId} from session ${data.sessionId}`);
      await gameEngine.kickPlayer(data.sessionId, data.playerId);
    } catch (err) {
      console.error(`[socket.io] Error in host:kick-player for session ${data.sessionId}:`, err);
      socket.emit('error', 'An error occurred while kicking the player');
    }
  });

  // Team setup is only for the host who owns the game
  const ownsSession = (sessionId: string): boolean =>
    socket.data.type === 'host' && !!socket.data.userId && gameStateManager.getHostId(sessionId) === socket.data.userId;

  socket.on('host:cancel-game', async (sessionId: string, callback?: (response: { success: boolean }) => void) => {
    const reply = (success: boolean) => typeof callback === 'function' && callback({ success });
    try {
      // The lobby may not be in memory (e.g. after a server restart)
      if (socket.data.type !== 'host' || typeof sessionId !== 'string') return reply(false);
      await gameEngine.ensureLobbyState(sessionId);
      if (!ownsSession(sessionId)) return reply(false);
      reply(await gameEngine.cancelLobby(sessionId));
    } catch (err) {
      console.error('[socket.io] Error in host:cancel-game:', err);
      reply(false);
    }
  });

  socket.on('host:set-teams', async (data: { sessionId: string; teamCount: number }) => {
    try {
      if (!data || !ownsSession(data.sessionId) || !isValidTeamCount(data.teamCount)) return;
      await gameEngine.setTeams(data.sessionId, data.teamCount);
    } catch (err) {
      console.error('[socket.io] Error in host:set-teams:', err);
      socket.emit('error', 'An error occurred while setting up teams');
    }
  });

  socket.on('host:shuffle-teams', async (sessionId: string) => {
    try {
      if (!ownsSession(sessionId)) return;
      await gameEngine.shuffleTeams(sessionId);
    } catch (err) {
      console.error('[socket.io] Error in host:shuffle-teams:', err);
      socket.emit('error', 'An error occurred while shuffling teams');
    }
  });

  socket.on('host:set-teams-locked', async (data: { sessionId: string; locked: boolean }) => {
    try {
      if (!data || !ownsSession(data.sessionId)) return;
      await gameEngine.setTeamsLocked(data.sessionId, data.locked);
    } catch (err) {
      console.error('[socket.io] Error in host:set-teams-locked:', err);
      socket.emit('error', 'An error occurred while locking teams');
    }
  });

  socket.on('host:move-player', async (data: { sessionId: string; playerId: string; team: number }) => {
    try {
      if (!data || !ownsSession(data.sessionId) || typeof data.playerId !== 'string') return;
      await gameEngine.movePlayerToTeam(data.sessionId, data.playerId, data.team);
    } catch (err) {
      console.error('[socket.io] Error in host:move-player:', err);
      socket.emit('error', 'An error occurred while moving the player');
    }
  });

  socket.on('host:rename-team', async (data: { sessionId: string; team: number; name: string }) => {
    try {
      if (!data || !ownsSession(data.sessionId)) return;
      await gameEngine.renameTeam(data.sessionId, data.team, data.name);
    } catch (err) {
      console.error('[socket.io] Error in host:rename-team:', err);
      socket.emit('error', 'An error occurred while renaming the team');
    }
  });
}

// ---------------------------------------------------------------------------
// Player event handlers
// ---------------------------------------------------------------------------

function registerPlayerEvents(socket: TypedSocket, io: TypedServer): void {
  socket.on('player:join', async (
    data: { pin: string; nickname: string },
    callback: (response: { success: boolean; error?: string; playerId?: string; sessionId?: string }) => void
  ) => {
    try {
      // Find the session by PIN
      const session = await gameRepository.findByPin(data.pin);
      if (!session) {
        callback({ success: false, error: 'Game not found. Check your PIN and try again.' });
        return;
      }

      // Verify the game is in lobby status
      if (session.status !== 'lobby') {
        callback({ success: false, error: 'This game is no longer accepting new players.' });
        return;
      }

      // Check nickname uniqueness within the session
      const nicknameTaken = await playerRepository.existsNicknameInSession(session.id, data.nickname);
      if (nicknameTaken) {
        callback({ success: false, error: 'That nickname is already taken. Please choose another.' });
        return;
      }

      // Create the player in DB
      const player = await playerRepository.create({
        sessionId: session.id,
        nickname: data.nickname,
      });

      // Generate player JWT
      const token = authService.generatePlayerToken(player.id, session.id);

      // Update socket data with player info
      socket.data.playerId = player.id;
      socket.data.sessionId = session.id;
      socket.data.type = 'player';

      // Join player rooms
      socket.join(playerRoom(session.id));
      socket.join(playerIndividualRoom(player.id));

      // Add to in-memory game state; in team mode this also picks the player's team
      await gameEngine.ensureLobbyState(session.id);
      gameStateManager.addPlayer(session.id, player);
      const team = gameStateManager.getPlayerTeam(session.id, player.id);
      if (team !== undefined) {
        await playerRepository.setTeam(player.id, team);
      }

      // Notify host that a new player joined
      io.to(hostRoom(session.id)).emit('game:player-joined', {
        id: player.id,
        nickname: player.nickname,
      });

      // Send updated state to host
      const state = gameStateManager.getGameState(session.id);
      if (state) {
        io.to(hostRoom(session.id)).emit('game:state-update', state);
      }

      console.log(`[socket.io] Player ${player.nickname} (${player.id}) joined session ${session.id}`);

      // Respond to the player with success (include JWT token for reconnection)
      callback({
        success: true,
        playerId: player.id,
        sessionId: session.id,
        token,
      });

      // Also send the player token via the handshake-style auth update
      // The client should store this token for reconnection
      // We emit a state update so the player has initial context
      const playerState = gameStateManager.getPlayerGameState(session.id, player.id);
      if (playerState) {
        socket.emit('player:state-update', playerState);
      }
    } catch (err) {
      console.error('[socket.io] Error in player:join:', err);
      callback({ success: false, error: 'An unexpected error occurred. Please try again.' });
    }
  });

  socket.on('player:submit-answer', async (data: { sessionId: string; questionId: string; answerId: string | string[] }) => {
    try {
      const playerId = socket.data.playerId;
      if (!playerId) {
        socket.emit('error', 'You must join a game before submitting answers');
        return;
      }

      console.log(`[socket.io] Player ${playerId} submitted answer for question ${data.questionId}`);
      await gameEngine.submitAnswer(data.sessionId, playerId, data.questionId, data.answerId);
    } catch (err) {
      console.error(`[socket.io] Error in player:submit-answer for player ${socket.data.playerId}:`, err);
      socket.emit('error', 'An error occurred while submitting your answer');
    }
  });

  socket.on('player:set-team', async (team: number) => {
    try {
      const { playerId, sessionId } = socket.data;
      if (socket.data.type !== 'player' || !playerId || !sessionId) return;
      await gameEngine.setPlayerTeam(sessionId, playerId, team);
    } catch (err) {
      console.error(`[socket.io] Error in player:set-team for player ${socket.data.playerId}:`, err);
    }
  });

  let lastReactionAt = 0;
  socket.on('player:react', (emoji: string) => {
    const { playerId, sessionId } = socket.data;
    if (socket.data.type !== 'player' || !playerId || !sessionId) return;
    if (!isReactionEmoji(emoji)) return;

    const now = Date.now();
    // A little slack so a client that honours the cooldown is never dropped by jitter
    if (now - lastReactionAt < REACTION_COOLDOWN_MS - 100) return;

    const status = gameStateManager.getStatus(sessionId);
    if (!status || !reactionsAllowed(status)) return;
    const nickname = gameStateManager.getPlayerNickname(sessionId, playerId);
    if (!nickname) return;

    lastReactionAt = now;
    if (!takeReactionSlot(sessionId)) return;
    io.to(hostRoom(sessionId)).emit('game:reaction', { emoji, nickname });
  });
}

// ---------------------------------------------------------------------------
// Display event handlers
// ---------------------------------------------------------------------------

function registerDisplayEvents(socket: TypedSocket, io: TypedServer): void {
  socket.on('display:attach', async (
    data: { pin: string },
    callback: (response: { success: boolean; error?: string; sessionId?: string; displayId?: string; token?: string }) => void
  ) => {
    try {
      // Find session by PIN
      const session = await gameRepository.findByPin(data.pin);
      if (!session) {
        callback({ success: false, error: 'Game not found. Check your PIN and try again.' });
        return;
      }

      // Allow attaching during any phase except finished
      if (session.status === 'finished') {
        callback({ success: false, error: 'This game has already finished.' });
        return;
      }

      // Generate display ID and token
      const displayId = crypto.randomUUID();
      const token = authService.generateDisplayToken(displayId, session.id);

      // Update socket data
      socket.data.displayId = displayId;
      socket.data.sessionId = session.id;
      socket.data.type = 'display';

      // Join host room to receive all game events
      socket.join(hostRoom(session.id));

      // Send current game state
      const state = await gameEngine.ensureLobbyState(session.id);
      if (state) {
        socket.emit('game:state-update', state);
      }

      // Notify host of display count
      const displayCount = await getDisplayCount(io, session.id);
      io.to(hostRoom(session.id)).emit('display:count-update', displayCount);

      console.log(`[socket.io] Display ${displayId} attached to session ${session.id}`);

      callback({
        success: true,
        sessionId: session.id,
        displayId,
        token,
      });
    } catch (err) {
      console.error('[socket.io] Error in display:attach:', err);
      callback({ success: false, error: 'An unexpected error occurred. Please try again.' });
    }
  });
}

/**
 * Count the number of display sockets connected to a session's host room.
 */
async function getDisplayCount(io: TypedServer, sessionId: string): Promise<number> {
  const room = hostRoom(sessionId);
  const sockets = await io.in(room).fetchSockets();
  return sockets.filter((s) => s.data.type === 'display').length;
}

// ---------------------------------------------------------------------------
// Common event handlers
// ---------------------------------------------------------------------------

function registerCommonEvents(socket: TypedSocket, io: TypedServer): void {
  socket.on('reconnect-game', async (data: { sessionId: string; playerId?: string }) => {
    try {
      console.log(
        `[socket.io] Reconnect request: session=${data.sessionId}, playerId=${data.playerId || 'host'}`
      );

      // Delegate to the dedicated reconnection handler
      await handleReconnection(socket, data.sessionId, data.playerId);
    } catch (err) {
      console.error(`[socket.io] Error in reconnect-game for session ${data.sessionId}:`, err);
      socket.emit('error', 'An error occurred during reconnection');
    }
  });
}
