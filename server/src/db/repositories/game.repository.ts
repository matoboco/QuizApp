import { v4 as uuidv4 } from 'uuid';
import { getKysely } from '../connection';
import { GameSession, GameStatus } from '@shared/types';

interface GameSessionRow {
  id: string;
  quiz_id: string;
  host_id: string;
  pin: string;
  status: string;
  current_question_index: number;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  share_token: string | null;
  team_count: number | null;
  team_names: string | null;
  teams_locked: number | null;
}

function parseTeamNames(json: string | null): string[] | undefined {
  if (!json) return undefined;
  try {
    const names = JSON.parse(json);
    return Array.isArray(names) ? names.map((n) => (typeof n === 'string' ? n : '')) : undefined;
  } catch {
    return undefined;
  }
}

interface CreateGameData {
  quizId: string;
  hostId: string;
  pin: string;
}

interface UpdateStatusExtra {
  currentQuestionIndex?: number;
  startedAt?: string;
  finishedAt?: string;
}

function rowToGameSession(row: GameSessionRow): GameSession {
  return {
    id: row.id,
    quizId: row.quiz_id,
    hostId: row.host_id,
    pin: row.pin,
    status: row.status as GameStatus,
    currentQuestionIndex: row.current_question_index,
    createdAt: row.created_at,
    startedAt: row.started_at ?? undefined,
    finishedAt: row.finished_at ?? undefined,
    shareToken: row.share_token ?? undefined,
    teamCount: row.team_count ?? 0,
    teamNames: parseTeamNames(row.team_names),
    teamsLocked: row.teams_locked === 1,
  };
}

export class GameRepository {
  async findById(id: string): Promise<GameSession | undefined> {
    const db = getKysely();
    const row = await db
      .selectFrom('game_sessions')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    return row ? rowToGameSession(row as GameSessionRow) : undefined;
  }

  async findByPin(pin: string): Promise<GameSession | undefined> {
    const db = getKysely();
    const row = await db
      .selectFrom('game_sessions')
      .selectAll()
      .where('pin', '=', pin)
      .executeTakeFirst();
    return row ? rowToGameSession(row as GameSessionRow) : undefined;
  }

  async create(data: CreateGameData): Promise<GameSession> {
    const db = getKysely();
    const id = uuidv4();
    const now = new Date().toISOString();

    await db
      .insertInto('game_sessions')
      .values({
        id,
        quiz_id: data.quizId,
        host_id: data.hostId,
        pin: data.pin,
        status: 'lobby',
        current_question_index: 0,
        created_at: now,
      })
      .execute();

    return {
      id,
      quizId: data.quizId,
      hostId: data.hostId,
      pin: data.pin,
      status: 'lobby',
      currentQuestionIndex: 0,
      createdAt: now,
      startedAt: undefined,
      finishedAt: undefined,
      teamCount: 0,
    };
  }

  async updateStatus(id: string, status: GameStatus, extra?: UpdateStatusExtra): Promise<GameSession | undefined> {
    const db = getKysely();

    const updates: Record<string, string | number> = { status };

    if (extra?.currentQuestionIndex !== undefined) {
      updates.current_question_index = extra.currentQuestionIndex;
    }
    if (extra?.startedAt !== undefined) {
      updates.started_at = extra.startedAt;
    }
    if (extra?.finishedAt !== undefined) {
      updates.finished_at = extra.finishedAt;
    }

    await db
      .updateTable('game_sessions')
      .set(updates)
      .where('id', '=', id)
      .execute();

    return this.findById(id);
  }

  async setShareToken(id: string, shareToken: string): Promise<void> {
    const db = getKysely();
    await db
      .updateTable('game_sessions')
      .set({ share_token: shareToken })
      .where('id', '=', id)
      .execute();
  }

  async delete(id: string): Promise<void> {
    const db = getKysely();
    await db.deleteFrom('game_sessions').where('id', '=', id).execute();
  }

  async setTeamCount(id: string, teamCount: number): Promise<void> {
    const db = getKysely();
    await db
      .updateTable('game_sessions')
      .set({ team_count: teamCount })
      .where('id', '=', id)
      .execute();
  }

  async setTeamNames(id: string, names: string[]): Promise<void> {
    const db = getKysely();
    await db
      .updateTable('game_sessions')
      .set({ team_names: JSON.stringify(names) })
      .where('id', '=', id)
      .execute();
  }

  async setTeamsLocked(id: string, locked: boolean): Promise<void> {
    const db = getKysely();
    await db
      .updateTable('game_sessions')
      .set({ teams_locked: locked ? 1 : 0 })
      .where('id', '=', id)
      .execute();
  }

  async findActiveByHostId(hostId: string): Promise<GameSession | undefined> {
    const db = getKysely();
    const row = await db
      .selectFrom('game_sessions')
      .selectAll()
      .where('host_id', '=', hostId)
      .where('status', '!=', 'finished')
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirst();
    return row ? rowToGameSession(row as GameSessionRow) : undefined;
  }
}
