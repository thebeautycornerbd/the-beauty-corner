/** Add first-class video support to product media without changing existing image rows. */
export async function up(knex) {
  await knex.schema.alterTable('product_images', (t) => { t.text('media_type').notNullable().defaultTo('image'); });
  await knex.raw("ALTER TABLE product_images ADD CONSTRAINT product_images_media_type_chk CHECK (media_type IN ('image', 'video'))");
}
export async function down(knex) {
  await knex.raw('ALTER TABLE product_images DROP CONSTRAINT IF EXISTS product_images_media_type_chk');
  await knex.schema.alterTable('product_images', (t) => { t.dropColumn('media_type'); });
}
