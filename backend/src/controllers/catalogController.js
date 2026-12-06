import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { db } from '../config/db.js';
import { getCategoryTree, getHomeCollections, getPublicSettings } from '../services/catalogService.js';

const cache = (res) => res.set('Cache-Control', 'public, max-age=60');

export const categories = asyncHandler(async (req, res) => {
  cache(res).json({ categories: await getCategoryTree() });
});

export const home = asyncHandler(async (req, res) => {
  cache(res).json(await getHomeCollections());
});

export const publicSettings = asyncHandler(async (req, res) => {
  cache(res).json({ settings: await getPublicSettings() });
});

export const catalogProduct = asyncHandler(async (req, res) => {
  const product = await db('products as p').join('categories as c', 'c.id', 'p.category_id').leftJoin('categories as sc', 'sc.id', 'p.subcategory_id').where({ 'p.slug': req.params.slug, 'p.status': 'active' }).select('p.*', 'c.name as department_name', 'sc.name as subcategory_name').first();
  if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
  const [media, variants] = await Promise.all([
    db('product_images').where({ product_id: product.id }).orderBy('sort_order').orderBy('id'),
    db('product_variants as v').leftJoin('inventory as i', 'i.variant_id', 'v.id').where({ 'v.product_id': product.id, 'v.is_active': true }).select('v.id', 'v.sku', 'v.attributes', 'v.price_override_minor', db.raw('GREATEST(COALESCE(i.quantity_on_hand, 0) - COALESCE(i.reserved, 0), 0) AS available')),
  ]);
  res.set('Cache-Control', 'public, max-age=60').json({ product: { id: product.id, slug: product.slug, name: product.name, description: product.description, brand: product.brand, departmentName: product.department_name, subcategoryName: product.subcategory_name, regularPrice: product.regular_price_minor, salePrice: product.sale_price_minor, images: media.map((item) => ({ url: item.url, alt: item.alt, mediaType: item.media_type || 'image' })), variants: variants.map((item) => ({ id: item.id, sku: item.sku, attributes: item.attributes, priceOverride: item.price_override_minor, available: Number(item.available) })) } });
});
