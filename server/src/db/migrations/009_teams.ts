import { Kysely } from 'kysely';

/** Team mode: a game can be split into teams, and each player belongs to one. */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('game_sessions')
    .addColumn('team_count', 'integer', (col) => col.notNull().defaultTo(0))
    .execute();
  await db.schema.alterTable('players').addColumn('team', 'integer').execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('players').dropColumn('team').execute();
  await db.schema.alterTable('game_sessions').dropColumn('team_count').execute();
}
