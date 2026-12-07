import { Kysely } from 'kysely';

/**
 * Optional hint revealed during the question: text and/or extra images
 * (`hint_image_urls` is a JSON array), shown `hint_delay` seconds in.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('questions').addColumn('hint_text', 'text').execute();
  await db.schema.alterTable('questions').addColumn('hint_image_urls', 'text').execute();
  await db.schema.alterTable('questions').addColumn('hint_delay', 'integer').execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('questions').dropColumn('hint_text').execute();
  await db.schema.alterTable('questions').dropColumn('hint_image_urls').execute();
  await db.schema.alterTable('questions').dropColumn('hint_delay').execute();
}
