import { Kysely } from 'kysely';

/** An answer can be a picture instead of (or together with) its text. */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('answers').addColumn('image_url', 'text').execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('answers').dropColumn('image_url').execute();
}
