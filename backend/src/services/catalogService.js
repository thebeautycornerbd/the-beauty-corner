import { db } from '../config/db.js';

const CARD_COLUMNS = [
  'p.id',
  'p.slug',
  'p.name',
  'p.regular_price_minor',
  'p.sale_price_minor',
  'p.currency',
  'p.is_new_arrival',
  'p.is_best_seller',
  'c.name as department_name',
  'c.slug as department_slug',
  'c.image_url as department_image_url',
  'sc.name as subcategory_name',
  'sc.slug as subcategory_slug',
];

/**
 * Adds images, colours and stock status to product rows.
 * Two batched queries, so the number of queries does not grow with the number of products.
 */
async function hydrateCards(rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [images, variants] = await Promise.all([
    db('product_images')
      .whereIn('product_id', ids)
      .where('media_type', 'image')
      .orderBy([{ column: 'product_id' }, { column: 'sort_order' }, { column: 'id' }])
      .select('product_id', 'url', 'alt'),
    db('product_variants as v')
      .leftJoin('inventory as i', 'i.variant_id', 'v.id')
      .whereIn('v.product_id', ids)
      .where('v.is_active', true)
      .select(
        'v.product_id',
        'v.attributes',
        db.raw('GREATEST(COALESCE(i.quantity_on_hand, 0) - COALESCE(i.reserved, 0), 0) AS available'),
      ),
  ]);

  return rows.map((row) => {
    const myVariants = variants.filter((v) => v.product_id === row.id);
    const colors = [];
    for (const v of myVariants) {
      const name = v.attributes?.color;
      if (name && !colors.some((c) => c.name === name)) {
        colors.push({ name, hex: v.attributes?.colorHex ?? null });
      }
    }
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      departmentName: row.department_name,
      departmentSlug: row.department_slug,
      departmentImageUrl: row.department_image_url,
      subcategoryName: row.subcategory_name,
      subcategorySlug: row.subcategory_slug,
      regularPrice: row.regular_price_minor,
      salePrice: row.sale_price_minor,
      currency: row.currency,
      isNewArrival: row.is_new_arrival,
      isBestSeller: row.is_best_seller,
      inStock: myVariants.some((v) => Number(v.available) > 0),
      images: images.filter((img) => img.product_id === row.id).map((img) => ({ url: img.url, alt: img.alt })),
      colors,
    };
  });
}

async function fetchCards({ where, orderBy, limit }) {
  const rows = await db('products as p')
    .join('categories as c', 'c.id', 'p.category_id')
    .leftJoin('categories as sc', 'sc.id', 'p.subcategory_id')
    .where('p.status', 'active')
    .modify(where)
    .orderBy(orderBy)
    .limit(limit)
    .select(CARD_COLUMNS);
  return hydrateCards(rows);
}

export async function getHomeCollections() {
  const newest = [{ column: 'p.created_at', order: 'desc' }];
  const [newArrivals, bestSellers, featured] = await Promise.all([
    fetchCards({ where: (q) => q.where('p.is_new_arrival', true), orderBy: newest, limit: 8 }),
    fetchCards({
      where: (q) => q.where('p.is_best_seller', true),
      orderBy: [{ column: 'p.sales_count', order: 'desc' }, ...newest],
      limit: 8,
    }),
    fetchCards({ where: (q) => q.where('p.is_featured', true), orderBy: newest, limit: 8 }),
  ]);
  return { newArrivals, bestSellers, featured };
}

export async function getCategoryTree() {
  const rows = await db('categories')
    .where({ is_active: true })
    .orderBy([{ column: 'sort_order' }, { column: 'name' }])
    .select('id', 'parent_id', 'name', 'slug', 'description', 'image_url');

  return rows
    .filter((r) => r.parent_id === null)
    .map((dept) => ({
      id: dept.id,
      name: dept.name,
      slug: dept.slug,
      description: dept.description,
      imageUrl: dept.image_url,
      children: rows
        .filter((c) => c.parent_id === dept.id)
        .map((c) => ({ id: c.id, name: c.name, slug: c.slug, imageUrl: c.image_url })),
    }));
}

export async function getPublicSettings() {
  const rows = await db('store_settings').where({ is_public: true }).select('key', 'value');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
