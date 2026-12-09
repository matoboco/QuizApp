import { Kysely } from 'kysely';

/** Team mode settings: custom team names (JSON array) and whether players may switch team. */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('game_sessions').addColumn('team_names', 'text').execute();
  await db.schema
    .alterTable('game_sessions')
    .addColumn('teams_locked', 'integer', (col) => col.notNull().defaultTo(0))
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('game_sessions').dropColumn('teams_locked').execute();
  await db.schema.alterTable('game_sessions').dropColumn('team_names').execute();
}
