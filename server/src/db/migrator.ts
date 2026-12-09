import { Migrator } from 'kysely';
import type { Migration, MigrationProvider } from 'kysely';
import { getKysely } from './connection';
import * as migration001 from './migrations/001_initial_schema';
import * as migration002 from './migrations/002_question_description';
import * as migration003 from './migrations/003_user_roles';
import * as migration004 from './migrations/004_game_share_token';
import * as migration005 from './migrations/005_number_guess';
import * as migration006 from './migrations/006_question_image_urls';
import * as migration007 from './migrations/007_question_hint';
import * as migration008 from './migrations/008_answer_image';
import * as migration009 from './migrations/009_teams';
import * as migration010 from './migrations/010_team_settings';

/**
 * Inline migration provider that embeds migrations directly in the bundle.
 * This is needed because the production build uses esbuild to produce a
 * single JS file, so FileMigrationProvider cannot scan a directory at runtime.
 */
class InlineMigrationProvider implements MigrationProvider {
  async getMigrations(): Promise<Record<string, Migration>> {
    return {
      '001_initial_schema': migration001,
      '002_question_description': migration002,
      '003_user_roles': migration003,
      '004_game_share_token': migration004,
      '005_number_guess': migration005,
      '006_question_image_urls': migration006,
      '007_question_hint': migration007,
      '008_answer_image': migration008,
      '009_teams': migration009,
      '010_team_settings': migration010,
    };
  }
}

export async function runMigrations(): Promise<void> {
  const db = getKysely();

  const migrator = new Migrator({
    db,
    provider: new InlineMigrationProvider(),
  });

  const { error, results } = await migrator.migrateToLatest();

  results?.forEach((it) => {
    if (it.status === 'Success') {
      console.log(`[migrator] Migration "${it.migrationName}" executed successfully`);
    } else if (it.status === 'Error') {
      console.error(`[migrator] Migration "${it.migrationName}" failed`);
    }
  });

  if (error) {
    console.error('[migrator] Failed to apply migrations:', error);
    throw error;
  }
}
