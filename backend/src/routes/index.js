import { Router } from 'express';
import { cloudinaryUploadSignature } from '../controllers/cloudinaryController.js';
import rateLimit from 'express-rate-limit';
import health from './health.js';
import { categories, home, publicSettings, catalogProduct } from '../controllers/catalogController.js';
import { subscribe } from '../controllers/newsletterController.js';
import { validateBody } from '../middleware/validate.js';
import { newsletterSchema } from '../validators/newsletter.js';
import { adminSetupSchema, adminLoginSchema } from '../validators/adminAuth.js';
import { adminSetupStatus, setupAdmin, loginAdmin, refreshAdmin, logoutAdmin, currentAdmin } from '../controllers/adminAuthController.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { requireTrustedOrigin } from '../middleware/requireTrustedOrigin.js';
import { adminStats, adminProducts, createProduct, updateProduct, deleteProduct, adminCategories, saveCategory, deleteCategory, adminOrders, updateOrder, adminCustomers, adminSettings, updateSettings, adminCoupons, saveCoupon, adminReviews, updateReview, createOrder, trackOrder } from '../controllers/adminStoreController.js';


const router = Router();
const newsletterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please try again later.' } },
});
const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please try again later.' } },
});

router.use('/health', health);
router.get('/settings/public', publicSettings);
router.get('/catalog/categories', categories);
router.get('/catalog/products/:slug', catalogProduct);
router.get('/catalog/home', home);
router.post('/newsletter', newsletterLimiter, validateBody(newsletterSchema), subscribe);

router.post('/store/orders', createOrder);
router.get('/store/orders/track', trackOrder);
router.get('/admin/auth/setup-status', adminSetupStatus);
router.post('/admin/auth/setup', requireTrustedOrigin, adminAuthLimiter, validateBody(adminSetupSchema), setupAdmin);
router.post('/admin/auth/login', requireTrustedOrigin, adminAuthLimiter, validateBody(adminLoginSchema), loginAdmin);
router.post('/admin/auth/refresh', requireTrustedOrigin, adminAuthLimiter, refreshAdmin);
router.post('/admin/auth/logout', requireTrustedOrigin, logoutAdmin);
router.get('/admin/auth/me', requireAdmin, currentAdmin);
router.get('/admin/stats', requireAdmin, adminStats);
router.post('/admin/uploads/signature', requireAdmin, cloudinaryUploadSignature);
router.get('/admin/products', requireAdmin, adminProducts);
router.post('/admin/products', requireAdmin, createProduct);
router.patch('/admin/products/:id', requireAdmin, updateProduct);
router.delete('/admin/products/:id', requireAdmin, deleteProduct);
router.get('/admin/categories', requireAdmin, adminCategories);
router.post('/admin/categories', requireAdmin, saveCategory);
router.patch('/admin/categories/:id', requireAdmin, saveCategory);
router.delete('/admin/categories/:id', requireAdmin, deleteCategory);
router.get('/admin/orders', requireAdmin, adminOrders);
router.patch('/admin/orders/:id', requireAdmin, updateOrder);
router.get('/admin/customers', requireAdmin, adminCustomers);
router.get('/admin/settings', requireAdmin, adminSettings);
router.patch('/admin/settings', requireAdmin, updateSettings);
router.get('/admin/coupons', requireAdmin, adminCoupons);
router.post('/admin/coupons', requireAdmin, saveCoupon);
router.patch('/admin/coupons/:id', requireAdmin, saveCoupon);
router.get('/admin/reviews', requireAdmin, adminReviews);
router.patch('/admin/reviews/:id', requireAdmin, updateReview);

export default router;
