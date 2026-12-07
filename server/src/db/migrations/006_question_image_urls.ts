import { Kysely } from 'kysely';

/**
 * Questions can have several images: `image_urls` holds a JSON array of
 * URLs. The single `image_url` column is kept but no longer written.
 */
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('questions')
    .addColumn('image_urls', 'text')
    .execute();

  const rows = await db
    .selectFrom('questions')
    .select(['id', 'image_url'])
    .where('image_url', 'is not', null)
    .execute();

  for (const row of rows) {
    if (!row.image_url) continue;
    await db
      .updateTable('questions')
      .set({ image_urls: JSON.stringify([row.image_url]) })
      .where('id', '=', row.id)
      .execute();
  }
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('questions').dropColumn('image_urls').execute();
}
