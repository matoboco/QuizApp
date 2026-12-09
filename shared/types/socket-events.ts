import { GameState, PlayerGameState, LeaderboardEntry, AnswerDistribution, GameStatus } from './game';
import { ScoreBreakdown } from './scoring';
import { QuestionType } from './quiz';
import { Reaction } from './reactions';
import { TeamStanding } from './teams';

// Client -> Server events
export interface ClientToServerEvents {
  // Host events
  'host:start-game': (sessionId: string) => void;
  'host:next-question': (sessionId: string) => void;
  'host:show-answers': (sessionId: string) => void;
  'host:show-result': (sessionId: string) => void;
  'host:show-leaderboard': (sessionId: string) => void;
  'host:end-game': (sessionId: string) => void;
  'host:kick-player': (data: { sessionId: string; playerId: string }) => void;
  /** Lobby only: close a game that has not started; it is deleted as if it had never been opened */
  'host:cancel-game': (sessionId: string, callback: (response: { success: boolean }) => void) => void;
  /** Lobby only: split the players into `teamCount` teams (0 = no teams) */
  'host:set-teams': (data: { sessionId: string; teamCount: number }) => void;
  /** Lobby only: deal the players into the teams again, at random */
  'host:shuffle-teams': (sessionId: string) => void;
  /** Lobby only: allow or forbid players to move themselves to another team */
  'host:set-teams-locked': (data: { sessionId: string; locked: boolean }) => void;
  /** Lobby only: move one player to another team (works when the teams are locked too) */
  'host:move-player': (data: { sessionId: string; playerId: string; team: number }) => void;
  /** Lobby only: give a team a name; an empty name restores the default */
  'host:rename-team': (data: { sessionId: string; team: number; name: string }) => void;

  // Player events
  'player:join': (data: { pin: string; nickname: string }, callback: (response: { success: boolean; error?: string; playerId?: string; sessionId?: string; token?: string }) => void) => void;
  'player:submit-answer': (data: { sessionId: string; questionId: string; answerId: string | string[] }) => void;
  /** An emoji reaction for the big screen; ignored unless it is one of REACTION_EMOJIS */
  'player:react': (emoji: string) => void;
  /** Lobby only: move to another team */
  'player:set-team': (team: number) => void;

  // Display events
  'display:attach': (data: { pin: string }, callback: (response: { success: boolean; error?: string; sessionId?: string; displayId?: string; token?: string }) => void) => void;

  // Common events
  'reconnect-game': (data: { sessionId: string; playerId?: string }) => void;
}

// Server -> Client events
export interface ServerToClientEvents {
  // Host events
  'game:state-update': (state: GameState) => void;
  'game:player-joined': (player: { id: string; nickname: string }) => void;
  'game:player-left': (playerId: string) => void;
  'game:player-reconnected': (player: { id: string; nickname: string }) => void;
  'game:player-answered': (data: { playerId: string; totalAnswered: number; totalPlayers: number }) => void;
  'game:answer-distribution': (distribution: AnswerDistribution[]) => void;
  'game:leaderboard': (leaderboard: LeaderboardEntry[]) => void;
  'game:finished': (leaderboard: LeaderboardEntry[]) => void;
  'game:reaction': (reaction: Reaction) => void;

  // Player events
  'player:state-update': (state: PlayerGameState) => void;
  'player:question': (data: { id: string; text: string; imageUrls?: string[]; questionType: QuestionType; requireAll: boolean; timeLimit: number; answers: { id: string; text: string; imageUrl?: string; orderIndex: number }[]; questionIndex: number; totalQuestions: number }) => void;
  'player:hint': (data: { questionId: string; text?: string; imageUrls?: string[] }) => void;
  'player:answer-result': (result: ScoreBreakdown) => void;
  'player:game-status': (status: GameStatus) => void;
  'player:kicked': () => void;
  'player:game-finished': (data: { rank: number; totalScore: number; teamStanding?: TeamStanding }) => void;

  // Display events
  'display:count-update': (count: number) => void;

  // Common events
  'error': (message: string) => void;
  'game:countdown': (seconds: number) => void;
  /** Images of the upcoming question, to be fetched ahead of time */
  'game:preload-images': (urls: string[]) => void;
  'game:time-up': () => void;
  /** The host closed the game before it started */
  'game:cancelled': () => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  userId?: string;
  playerId?: string;
  displayId?: string;
  sessionId?: string;
  type: 'host' | 'player' | 'display';
}
