import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { z } from 'zod';
import { db, DATA_DIR } from './db.ts';
import {
  type AuthedRequest,
  hashPassword,
  verifyPassword,
  signToken,
  optionalAuth,
  requireAuth,
  requireAdmin,
  hasEnvAdminPasscode,
  verifyEnvAdminPasscode
} from './auth.ts';

export const apiRouter = express.Router();

const TEST_RAZORPAY_HMAC_KEY =
  process.env.RAZORPAY_KEY_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const INDIAN_PHONE_REGEX = /^[6-9]\d{9}$/;
const INDIAN_PINCODE_REGEX = /^[1-9]\d{5}$/;

function parseJsonSafe<T>(val: string, fallback: T): T {
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

function getSetting<T>(key: string, fallback: T): T {
  const row = db.prepare('SELECT value_json FROM store_settings WHERE key = ?').get(key) as
    | { value_json: string }
    | undefined;
  if (!row) return fallback;
  return parseJsonSafe<T>(row.value_json, fallback);
}

interface StoredRazorpayCredentials {
  keyId?: string;
  keySecret?: string;
  webhookSecret?: string;
}

function getActiveRazorpayConfig(): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  isConfigured: boolean;
  mode: 'live' | 'test_keys' | 'simulation';
  source: 'environment' | 'admin_dashboard' | 'none';
} {
  const envKey = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const envSecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  if (envKey && envSecret) {
    return {
      keyId: envKey,
      keySecret: envSecret,
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '',
      isConfigured: true,
      mode: envKey.startsWith('rzp_live_') ? 'live' : 'test_keys',
      source: 'environment'
    };
  }

  const stored = getSetting<StoredRazorpayCredentials>('razorpay_credentials', {});
  const dbKey = stored.keyId?.trim() || '';
  const dbSecret = stored.keySecret?.trim() || '';
  if (dbKey) {
    const hasSecret = Boolean(dbSecret);
    return {
      keyId: dbKey,
      keySecret: dbSecret,
      webhookSecret: stored.webhookSecret?.trim() || '',
      isConfigured: hasSecret,
      mode: hasSecret ? (dbKey.startsWith('rzp_live_') ? 'live' : 'test_keys') : 'simulation',
      source: 'admin_dashboard'
    };
  }

  return {
    keyId: '',
    keySecret: '',
    webhookSecret: '',
    isConfigured: false,
    mode: 'simulation',
    source: 'none'
  };
}

function getMaskedRazorpayStatus() {
  const cfg = getActiveRazorpayConfig();
  return {
    keyId: cfg.keyId,
    hasKeySecret: Boolean(cfg.keySecret),
    keySecretMasked: cfg.keySecret
      ? `${'•'.repeat(Math.max(8, cfg.keySecret.length - 4))}${cfg.keySecret.slice(-4)}`
      : '',
    hasWebhookSecret: Boolean(cfg.webhookSecret),
    mode: cfg.mode,
    source: cfg.source
  };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function enrichProducts(rows: any[]) {
  if (rows.length === 0) return [];
  const variantsStmt = db.prepare(
    'SELECT * FROM product_variants WHERE product_id = ? ORDER BY is_default DESC, price_inr ASC'
  );
  const imagesStmt = db.prepare(
    'SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC'
  );
  const ratingStmt = db.prepare(
    'SELECT COUNT(*) as count, COALESCE(AVG(rating), 0) as avg FROM reviews WHERE product_id = ? AND is_approved = 1'
  );

  return rows.map((p) => {
    const variants = variantsStmt.all(p.id);
    const images = imagesStmt.all(p.id);
    const ratingInfo = ratingStmt.get(p.id) as { count: number; avg: number };
    return {
      ...p,
      benefits: parseJsonSafe<string[]>(p.benefits, []),
      variants,
      images,
      review_count: ratingInfo.count,
      avg_rating: Math.round(ratingInfo.avg * 10) / 10
    };
  });
}

function computeOrderTotals(params: {
  items: { variantId: number; quantity: number }[];
  state: string;
  paymentMethod: string;
  couponCode?: string;
}) {
  const shippingCfg = getSetting('shipping', {
    freeShippingThresholdInr: 999,
    standardShippingFeeInr: 79,
    codFeeInr: 49,
    codMaxOrderInr: 15000
  });
  const taxCfg = getSetting('tax', {
    companyState: 'Uttarakhand'
  });

  if (params.items.length === 0) {
    throw new Error('Your cart is empty.');
  }

  const lineItems: {
    productId: number;
    variantId: number;
    productName: string;
    variantLabel: string;
    sku: string;
    hsnCode: string;
    quantity: number;
    unitPriceInr: number;
    gstRate: number;
    gstAmountInr: number;
    lineSubtotalInr: number;
    lineTotalInr: number;
    stockQty: number;
  }[] = [];

  let subtotalInr = 0;

  for (const item of params.items) {
    const row = db
      .prepare(
        `SELECT pv.id as variant_id, pv.product_id, pv.label, pv.sku, pv.price_inr, pv.stock_qty,
                p.name as product_name, p.gst_rate, p.hsn_code, p.is_active
         FROM product_variants pv
         JOIN products p ON p.id = pv.product_id
         WHERE pv.id = ?`
      )
      .get(item.variantId) as any;

    if (!row || !row.is_active) {
      throw new Error('One or more selected products are unavailable.');
    }
    if (row.stock_qty < item.quantity) {
      throw new Error(`Insufficient stock for ${row.product_name} (${row.label}). Available: ${row.stock_qty}`);
    }

    const lineSubtotal = Math.round(row.price_inr * item.quantity * 100) / 100;
    subtotalInr += lineSubtotal;

    lineItems.push({
      productId: row.product_id,
      variantId: row.variant_id,
      productName: row.product_name,
      variantLabel: row.label,
      sku: row.sku,
      hsnCode: row.hsn_code || '30049011',
      quantity: item.quantity,
      unitPriceInr: row.price_inr,
      gstRate: row.gst_rate,
      gstAmountInr: 0,
      lineSubtotalInr: lineSubtotal,
      lineTotalInr: lineSubtotal,
      stockQty: row.stock_qty
    });
  }

  let discountInr = 0;
  let appliedCoupon = '';
  if (params.couponCode && params.couponCode.trim()) {
    const code = params.couponCode.trim().toUpperCase();
    const coupon = db
      .prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1')
      .get(code) as any;

    if (!coupon) {
      throw new Error('Invalid or inactive coupon code.');
    }
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
      throw new Error('This coupon code has expired.');
    }
    if (coupon.used_count >= coupon.usage_limit) {
      throw new Error('This coupon has reached its redemption limit.');
    }
    if (subtotalInr < coupon.min_order_inr) {
      throw new Error(`Minimum order of ₹${coupon.min_order_inr} required for code ${code}.`);
    }

    if (coupon.discount_type === 'percent') {
      discountInr = Math.round((subtotalInr * coupon.discount_value) / 100);
      if (coupon.max_discount_inr > 0) {
        discountInr = Math.min(discountInr, coupon.max_discount_inr);
      }
    } else {
      discountInr = Math.min(subtotalInr, coupon.discount_value);
    }
    appliedCoupon = code;
  }

  const discountRatio = subtotalInr > 0 ? (subtotalInr - discountInr) / subtotalInr : 1;
  let gstTotalInr = 0;

  for (const li of lineItems) {
    const taxableLine = li.lineSubtotalInr * discountRatio;
    const gstAmt = Math.round(taxableLine * (li.gstRate / 100) * 100) / 100;
    li.gstAmountInr = gstAmt;
    li.lineTotalInr = Math.round((taxableLine + gstAmt) * 100) / 100;
    gstTotalInr += gstAmt;
  }
  gstTotalInr = Math.round(gstTotalInr * 100) / 100;

  const isIntraState =
    params.state.trim().toLowerCase() === (taxCfg.companyState || 'Uttarakhand').toLowerCase();
  const cgstInr = isIntraState ? Math.round((gstTotalInr / 2) * 100) / 100 : 0;
  const sgstInr = isIntraState ? Math.round((gstTotalInr / 2) * 100) / 100 : 0;
  const igstInr = isIntraState ? 0 : gstTotalInr;

  const discountedSubtotal = subtotalInr - discountInr;
  const shippingInr =
    discountedSubtotal >= shippingCfg.freeShippingThresholdInr ? 0 : shippingCfg.standardShippingFeeInr;
  const codFeeInr = params.paymentMethod === 'cod' ? shippingCfg.codFeeInr : 0;

  if (params.paymentMethod === 'cod' && discountedSubtotal > shippingCfg.codMaxOrderInr) {
    throw new Error(`Cash on Delivery is available only for orders up to ₹${shippingCfg.codMaxOrderInr}.`);
  }

  const totalInr = Math.round((discountedSubtotal + gstTotalInr + shippingInr + codFeeInr) * 100) / 100;

  return {
    lineItems,
    subtotalInr,
    discountInr,
    appliedCoupon,
    gstTotalInr,
    cgstInr,
    sgstInr,
    igstInr,
    shippingInr,
    codFeeInr,
    totalInr,
    isIntraState
  };
}

// ---------- STOREFRONT & CATALOG ----------

apiRouter.get('/storefront/bootstrap', (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.*, COUNT(p.id) as product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
       GROUP BY c.id
       ORDER BY c.display_order ASC, c.id ASC`
    )
    .all();

  const activeProducts = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = 1
       ORDER BY p.is_featured DESC, p.is_bestseller DESC, p.id ASC`
    )
    .all();

  const blogs = db
    .prepare('SELECT * FROM blog_posts WHERE is_published = 1 ORDER BY published_at DESC LIMIT 6')
    .all();

  const reviews = db
    .prepare(
      `SELECT r.*, p.name as product_name, p.slug as product_slug
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       WHERE r.is_approved = 1 AND r.rating >= 4
       ORDER BY r.created_at DESC LIMIT 6`
    )
    .all();

  res.json({
    categories,
    products: enrichProducts(activeProducts),
    blogs,
    testimonials: reviews,
    settings: {
      website: getSetting('website', {}),
      shipping: getSetting('shipping', {}),
      payment: getSetting('payment', {}),
      tax: getSetting('tax', {})
    }
  });
});

apiRouter.get('/categories', (_req, res) => {
  const categories = db
    .prepare(
      `SELECT c.*, COUNT(p.id) as product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
       GROUP BY c.id
       ORDER BY c.display_order ASC, c.id ASC`
    )
    .all();
  res.json({ categories });
});

apiRouter.get('/products', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const dosha = typeof req.query.dosha === 'string' ? req.query.dosha.trim() : '';
  const minPrice = Number(req.query.minPrice) || 0;
  const maxPrice = Number(req.query.maxPrice) || 0;
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
  const featured = req.query.featured === '1' || req.query.featured === 'true';
  const bestseller = req.query.bestseller === '1' || req.query.bestseller === 'true';
  const newArrival = req.query.newArrival === '1' || req.query.newArrival === 'true';

  const where: string[] = ['p.is_active = 1'];
  const params: any[] = [];

  if (q) {
    where.push('(p.name LIKE ? OR p.subtitle LIKE ? OR p.description LIKE ? OR p.ingredients LIKE ? OR c.name LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like, like);
  }
  if (category && category !== 'all') {
    where.push('c.slug = ?');
    params.push(category);
  }
  if (dosha && dosha !== 'all') {
    where.push('p.dosha_suitability LIKE ?');
    params.push(`%${dosha}%`);
  }
  if (minPrice > 0) {
    where.push('p.base_price_inr >= ?');
    params.push(minPrice);
  }
  if (maxPrice > 0) {
    where.push('p.base_price_inr <= ?');
    params.push(maxPrice);
  }
  if (featured) where.push('p.is_featured = 1');
  if (bestseller) where.push('p.is_bestseller = 1');
  if (newArrival) where.push('p.is_new_arrival = 1');

  let orderBy = 'p.is_featured DESC, p.is_bestseller DESC, p.id ASC';
  if (sort === 'price_asc') orderBy = 'p.base_price_inr ASC';
  else if (sort === 'price_desc') orderBy = 'p.base_price_inr DESC';
  else if (sort === 'newest') orderBy = 'p.created_at DESC, p.id DESC';

  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}`
    )
    .all(...params);

  let enriched = enrichProducts(rows);
  if (sort === 'rating') {
    enriched = enriched.sort((a, b) => b.avg_rating - a.avg_rating);
  }

  res.json({ products: enriched });
});

apiRouter.get('/products/:slug', (req, res) => {
  const row = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.slug = ? AND p.is_active = 1`
    )
    .get(req.params.slug) as any;

  if (!row) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const [product] = enrichProducts([row]);
  const reviews = db
    .prepare(
      'SELECT * FROM reviews WHERE product_id = ? AND is_approved = 1 ORDER BY created_at DESC'
    )
    .all(product.id);

  const relatedRows = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.is_active = 1 AND p.id != ?
       ORDER BY (p.category_id = ?) DESC, p.is_bestseller DESC
       LIMIT 4`
    )
    .all(product.id, product.category_id);

  res.json({
    product,
    reviews,
    related: enrichProducts(relatedRows)
  });
});

apiRouter.post('/products/:id/reviews', requireAuth, (req: AuthedRequest, res) => {
  const productId = Number(req.params.id);
  const schema = z.object({
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().min(2).max(120),
    comment: z.string().trim().min(5).max(1200)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review data.' });
    return;
  }

  const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
  if (!product) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const hasPurchased = db
    .prepare(
      `SELECT 1 FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = ? AND oi.product_id = ? AND o.order_status != 'cancelled'
       LIMIT 1`
    )
    .get(req.user!.id, productId);

  const result = db
    .prepare(
      `INSERT INTO reviews (product_id, user_id, author_name, rating, title, comment, is_verified_purchase, is_approved)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      productId,
      req.user!.id,
      req.user!.name,
      parsed.data.rating,
      parsed.data.title,
      parsed.data.comment,
      hasPurchased ? 1 : 0
    );

  const created = db.prepare('SELECT * FROM reviews WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ review: created });
});

// ---------- BLOG ----------

apiRouter.get('/blog', (_req, res) => {
  const posts = db
    .prepare('SELECT * FROM blog_posts WHERE is_published = 1 ORDER BY published_at DESC')
    .all();
  res.json({ posts });
});

apiRouter.get('/blog/:slug', (req, res) => {
  const post = db
    .prepare('SELECT * FROM blog_posts WHERE slug = ? AND is_published = 1')
    .get(req.params.slug);
  if (!post) {
    res.status(404).json({ error: 'Article not found.' });
    return;
  }
  res.json({ post });
});

// ---------- AUTHENTICATION & ADMIN CLAIM ----------

apiRouter.post('/auth/register', (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().regex(INDIAN_PHONE_REGEX, 'Enter a valid 10-digit Indian mobile number.'),
    password: z.string().min(8, 'Password must be at least 8 characters.')
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(parsed.data.email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(parsed.data.password);
  const info = db
    .prepare('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)')
    .run(parsed.data.name, parsed.data.email, parsed.data.phone, passwordHash, 'customer');

  const user = {
    id: Number(info.lastInsertRowid),
    name: parsed.data.name,
    email: parsed.data.email,
    phone: parsed.data.phone,
    role: 'customer' as const
  };

  db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
    user.id,
    'Welcome to Dakshayurveda',
    'Use code VEDA10 at checkout for 10% off your first Ayurvedic formulation.',
    'promo'
  );

  const token = signToken(user);
  res.status(201).json({ user, token });
});

apiRouter.post('/auth/login', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email) as any;
  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role as 'customer' | 'admin'
  };

  const token = signToken(user);
  res.json({ user, token });
});

apiRouter.post('/auth/forgot-password', (req, res) => {
  const schema = z.object({ email: z.string().trim().email().toLowerCase() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }

  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(parsed.data.email) as
    | { id: number; email: string }
    | undefined;

  if (!user) {
    res.json({
      message: 'If an account matches this email, a password reset code has been generated.'
    });
    return;
  }

  const resetCode = crypto.randomInt(100000, 999999).toString();
  const resetHash = crypto.createHash('sha256').update(resetCode).digest('hex');
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare('UPDATE users SET reset_token_hash = ?, reset_expires_at = ? WHERE id = ?').run(
    resetHash,
    expiresAt,
    user.id
  );

  res.json({
    message: 'Password reset verification code generated (valid for 15 minutes).',
    previewResetCode: process.env.NODE_ENV !== 'production' ? resetCode : undefined
  });
});

apiRouter.post('/auth/reset-password', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().toLowerCase(),
    code: z.string().trim().min(6).max(12),
    newPassword: z.string().min(8, 'New password must be at least 8 characters.')
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset parameters.' });
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email) as any;
  if (!user || !user.reset_token_hash || !user.reset_expires_at) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  if (new Date(user.reset_expires_at) < new Date()) {
    res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    return;
  }

  const incomingHash = crypto.createHash('sha256').update(parsed.data.code).digest('hex');
  if (incomingHash !== user.reset_token_hash) {
    res.status(400).json({ error: 'Incorrect reset code.' });
    return;
  }

  const newHash = hashPassword(parsed.data.newPassword);
  db.prepare(
    'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires_at = NULL WHERE id = ?'
  ).run(newHash, user.id);

  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

apiRouter.get('/admin/bootstrap-status', (_req, res) => {
  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }).c;
  const hasEnvPass = hasEnvAdminPasscode();
  res.json({
    needsClaim: adminCount === 0 && !hasEnvPass,
    hasClaimedAdmin: adminCount > 0,
    hasEnvPasscode: hasEnvPass
  });
});

apiRouter.post('/admin/claim', (req, res) => {
  if (hasEnvAdminPasscode()) {
    res.status(403).json({ error: 'Admin passcode is managed via server environment configuration.' });
    return;
  }

  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(8, 'Admin password must be at least 8 characters.')
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin setup input.' });
    return;
  }

  const claimTx = db.transaction(() => {
    const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
    if (existingAdmin) {
      return null;
    }

    const passwordHash = hashPassword(parsed.data.password);
    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(parsed.data.email) as
      | { id: number }
      | undefined;

    if (existingEmail) {
      db.prepare("UPDATE users SET name = ?, password_hash = ?, role = 'admin' WHERE id = ?").run(
        parsed.data.name,
        passwordHash,
        existingEmail.id
      );
      return {
        id: existingEmail.id,
        name: parsed.data.name,
        email: parsed.data.email,
        phone: '',
        role: 'admin' as const
      };
    }

    const info = db
      .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'admin')")
      .run(parsed.data.name, parsed.data.email, '9811472630', passwordHash);

    return {
      id: Number(info.lastInsertRowid),
      name: parsed.data.name,
      email: parsed.data.email,
      phone: '9811472630',
      role: 'admin' as const
    };
  });

  const adminUser = claimTx();
  if (!adminUser) {
    res.status(403).json({ error: 'Administrator access has already been claimed.' });
    return;
  }

  const token = signToken(adminUser);
  res.status(201).json({ user: adminUser, token });
});

apiRouter.post('/auth/admin-login', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().toLowerCase().optional(),
    password: z.string().min(1)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Credentials are required.' });
    return;
  }

  if (hasEnvAdminPasscode() && verifyEnvAdminPasscode(parsed.data.password)) {
    let admin = db.prepare("SELECT id, name, email, phone, role FROM users WHERE role = 'admin' LIMIT 1").get() as
      | { id: number; name: string; email: string; phone: string; role: 'admin' }
      | undefined;

    if (!admin) {
      const email = parsed.data.email || 'admin@dakshayurveda.in';
      const info = db
        .prepare("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'admin')")
        .run('Store Administrator', email, '9811472630', hashPassword(parsed.data.password));
      admin = {
        id: Number(info.lastInsertRowid),
        name: 'Store Administrator',
        email,
        phone: '9811472630',
        role: 'admin'
      };
    }
    const token = signToken(admin);
    res.json({ user: admin, token });
    return;
  }

  if (!parsed.data.email) {
    res.status(401).json({ error: 'Admin email and password are required.' });
    return;
  }

  const row = db
    .prepare("SELECT * FROM users WHERE email = ? AND role = 'admin'")
    .get(parsed.data.email) as any;

  if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: 'admin' as const
  };
  res.json({ user, token: signToken(user) });
});

apiRouter.get('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const unreadCount = (
    db
      .prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { c: number }
  ).c;
  res.json({ user: req.user, unreadNotifications: unreadCount });
});

apiRouter.put('/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(INDIAN_PHONE_REGEX, 'Enter a valid 10-digit Indian mobile number.'),
    currentPassword: z.string().optional(),
    newPassword: z.string().min(8).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
    return;
  }

  if (parsed.data.newPassword) {
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as {
      password_hash: string;
    };
    if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    db.prepare('UPDATE users SET name = ?, phone = ?, password_hash = ? WHERE id = ?').run(
      parsed.data.name,
      parsed.data.phone,
      hashPassword(parsed.data.newPassword),
      req.user!.id
    );
  } else {
    db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(
      parsed.data.name,
      parsed.data.phone,
      req.user!.id
    );
  }

  const updated = db
    .prepare('SELECT id, name, email, phone, role FROM users WHERE id = ?')
    .get(req.user!.id);
  res.json({ user: updated });
});

// ---------- CART, WISHLIST, ADDRESSES & NOTIFICATIONS ----------

function getOrCreateUserCartId(userId: number): number {
  const existing = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(userId) as
    | { id: number }
    | undefined;
  if (existing) return existing.id;
  return Number(db.prepare('INSERT INTO carts (user_id) VALUES (?)').run(userId).lastInsertRowid);
}

function fetchUserCartItems(userId: number) {
  const cartId = getOrCreateUserCartId(userId);
  return db
    .prepare(
      `SELECT ci.id, ci.quantity, ci.product_id, ci.variant_id,
              p.name, p.slug, p.gst_rate, pv.label as variant_label, pv.sku, pv.price_inr, pv.mrp_inr, pv.stock_qty,
              (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order ASC LIMIT 1) as image_url
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id
       JOIN product_variants pv ON pv.id = ci.variant_id
       WHERE ci.cart_id = ? AND p.is_active = 1`
    )
    .all(cartId);
}

apiRouter.get('/cart', requireAuth, (req: AuthedRequest, res) => {
  res.json({ items: fetchUserCartItems(req.user!.id) });
});

apiRouter.post('/cart/sync', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    items: z.array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(20)
      })
    )
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cart payload.' });
    return;
  }

  const cartId = getOrCreateUserCartId(req.user!.id);
  const upsert = db.prepare(
    `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(cart_id, variant_id) DO UPDATE SET quantity = MIN(20, cart_items.quantity + excluded.quantity)`
  );

  const tx = db.transaction(() => {
    for (const item of parsed.data.items) {
      const valid = db
        .prepare('SELECT id FROM product_variants WHERE id = ? AND product_id = ?')
        .get(item.variantId, item.productId);
      if (valid) {
        upsert.run(cartId, item.productId, item.variantId, item.quantity);
      }
    }
  });
  tx();

  res.json({ items: fetchUserCartItems(req.user!.id) });
});

apiRouter.post('/cart/items', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    productId: z.number().int().positive(),
    variantId: z.number().int().positive(),
    quantity: z.number().int().min(1).max(20)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid item selection.' });
    return;
  }

  const variant = db
    .prepare('SELECT id, stock_qty FROM product_variants WHERE id = ? AND product_id = ?')
    .get(parsed.data.variantId, parsed.data.productId) as { id: number; stock_qty: number } | undefined;

  if (!variant || variant.stock_qty < 1) {
    res.status(400).json({ error: 'Selected variant is out of stock.' });
    return;
  }

  const cartId = getOrCreateUserCartId(req.user!.id);
  db.prepare(
    `INSERT INTO cart_items (cart_id, product_id, variant_id, quantity)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(cart_id, variant_id) DO UPDATE SET quantity = MIN(?, cart_items.quantity + excluded.quantity)`
  ).run(cartId, parsed.data.productId, parsed.data.variantId, parsed.data.quantity, variant.stock_qty);

  res.json({ items: fetchUserCartItems(req.user!.id) });
});

apiRouter.patch('/cart/items/:variantId', requireAuth, (req: AuthedRequest, res) => {
  const variantId = Number(req.params.variantId);
  const schema = z.object({ quantity: z.number().int().min(0).max(20) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid quantity.' });
    return;
  }

  const cartId = getOrCreateUserCartId(req.user!.id);
  if (parsed.data.quantity === 0) {
    db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND variant_id = ?').run(cartId, variantId);
  } else {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE cart_id = ? AND variant_id = ?').run(
      parsed.data.quantity,
      cartId,
      variantId
    );
  }
  res.json({ items: fetchUserCartItems(req.user!.id) });
});

apiRouter.delete('/cart/items/:variantId', requireAuth, (req: AuthedRequest, res) => {
  const variantId = Number(req.params.variantId);
  const cartId = getOrCreateUserCartId(req.user!.id);
  db.prepare('DELETE FROM cart_items WHERE cart_id = ? AND variant_id = ?').run(cartId, variantId);
  res.json({ items: fetchUserCartItems(req.user!.id) });
});

apiRouter.get('/wishlist', requireAuth, (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug
       FROM wishlists w
       JOIN products p ON p.id = w.product_id
       JOIN categories c ON c.id = p.category_id
       WHERE w.user_id = ? AND p.is_active = 1
       ORDER BY w.created_at DESC`
    )
    .all(req.user!.id);
  res.json({ products: enrichProducts(rows) });
});

apiRouter.post('/wishlist/toggle', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({ productId: z.number().int().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM wishlists WHERE user_id = ? AND product_id = ?')
    .get(req.user!.id, parsed.data.productId) as { id: number } | undefined;

  if (existing) {
    db.prepare('DELETE FROM wishlists WHERE id = ?').run(existing.id);
    res.json({ wishlisted: false });
  } else {
    db.prepare('INSERT INTO wishlists (user_id, product_id) VALUES (?, ?)').run(
      req.user!.id,
      parsed.data.productId
    );
    res.json({ wishlisted: true });
  }
});

apiRouter.get('/addresses', requireAuth, (req: AuthedRequest, res) => {
  const addresses = db
    .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
    .all(req.user!.id);
  res.json({ addresses });
});

apiRouter.post('/addresses', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    full_name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(INDIAN_PHONE_REGEX, 'Valid 10-digit Indian phone number required.'),
    line1: z.string().trim().min(4).max(200),
    line2: z.string().trim().max(200).optional().default(''),
    landmark: z.string().trim().max(150).optional().default(''),
    city: z.string().trim().min(2).max(80),
    state: z.string().trim().min(2).max(80),
    pincode: z.string().trim().regex(INDIAN_PINCODE_REGEX, 'Valid 6-digit Indian PIN code required.'),
    address_type: z.enum(['Home', 'Work', 'Other']).optional().default('Home'),
    is_default: z.boolean().optional().default(false)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid address.' });
    return;
  }

  const d = parsed.data;
  const tx = db.transaction(() => {
    if (d.is_default) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.user!.id);
    }
    const info = db
      .prepare(
        `INSERT INTO addresses (user_id, full_name, phone, line1, line2, landmark, city, state, pincode, address_type, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user!.id,
        d.full_name,
        d.phone,
        d.line1,
        d.line2,
        d.landmark,
        d.city,
        d.state,
        d.pincode,
        d.address_type,
        d.is_default ? 1 : 0
      );
    return db.prepare('SELECT * FROM addresses WHERE id = ?').get(info.lastInsertRowid);
  });

  res.status(201).json({ address: tx() });
});

apiRouter.delete('/addresses/:id', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const result = db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Address not found.' });
    return;
  }
  res.json({ deleted: true });
});

apiRouter.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(req.user!.id);
  res.json({ notifications });
});

apiRouter.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ---------- COUPONS, CHECKOUT & RAZORPAY VERIFICATION ----------

apiRouter.post('/coupons/validate', (req, res) => {
  const schema = z.object({
    code: z.string().trim().min(2).max(32),
    subtotalInr: z.number().nonnegative()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coupon request.' });
    return;
  }

  const code = parsed.data.code.toUpperCase();
  const coupon = db.prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1').get(code) as any;

  if (!coupon) {
    res.status(404).json({ error: 'Coupon code not found or inactive.' });
    return;
  }
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    res.status(400).json({ error: 'Coupon code has expired.' });
    return;
  }
  if (coupon.used_count >= coupon.usage_limit) {
    res.status(400).json({ error: 'Coupon usage limit reached.' });
    return;
  }
  if (parsed.data.subtotalInr < coupon.min_order_inr) {
    res.status(400).json({ error: `Add ₹${coupon.min_order_inr - parsed.data.subtotalInr} more to apply ${code}.` });
    return;
  }

  let discountInr =
    coupon.discount_type === 'percent'
      ? Math.round((parsed.data.subtotalInr * coupon.discount_value) / 100)
      : coupon.discount_value;

  if (coupon.discount_type === 'percent' && coupon.max_discount_inr > 0) {
    discountInr = Math.min(discountInr, coupon.max_discount_inr);
  }
  discountInr = Math.min(discountInr, parsed.data.subtotalInr);

  res.json({
    coupon: {
      code: coupon.code,
      description: coupon.description,
      discountType: coupon.discount_type,
      discountValue: coupon.discount_value,
      discountInr
    }
  });
});

apiRouter.post('/checkout/calculate', (req, res) => {
  const schema = z.object({
    items: z.array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(20) })).min(1),
    state: z.string().trim().min(2).max(80),
    paymentMethod: z.enum(['razorpay', 'upi', 'card', 'netbanking', 'cod']).default('razorpay'),
    couponCode: z.string().optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid checkout calculation payload.' });
    return;
  }

  try {
    const summary = computeOrderTotals(parsed.data);
    res.json({ summary });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Unable to calculate order totals.' });
  }
});

apiRouter.post('/checkout/create-order', optionalAuth, async (req: AuthedRequest, res) => {
  const schema = z.object({
    items: z.array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(20) })).min(1),
    email: z.string().trim().email(),
    address: z.object({
      full_name: z.string().trim().min(2).max(100),
      phone: z.string().trim().regex(INDIAN_PHONE_REGEX, 'Enter a valid 10-digit Indian mobile number.'),
      line1: z.string().trim().min(4).max(200),
      line2: z.string().trim().max(200).optional().default(''),
      landmark: z.string().trim().max(150).optional().default(''),
      city: z.string().trim().min(2).max(80),
      state: z.string().trim().min(2).max(80),
      pincode: z.string().trim().regex(INDIAN_PINCODE_REGEX, 'Enter a valid 6-digit Indian PIN code.')
    }),
    paymentMethod: z.enum(['razorpay', 'upi', 'card', 'netbanking', 'cod']),
    couponCode: z.string().optional(),
    notes: z.string().max(400).optional().default('')
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid checkout details.' });
    return;
  }

  const d = parsed.data;

  try {
    const shippingCfg = getSetting('shipping', { defaultProvider: 'Delhivery' });
    const summary = computeOrderTotals({
      items: d.items,
      state: d.address.state,
      paymentMethod: d.paymentMethod,
      couponCode: d.couponCode
    });

    const orderNumber = `DAK-${new Date().getFullYear()}-${crypto.randomInt(1050, 9999)}${crypto.randomInt(10, 99)}`;
    const isCod = d.paymentMethod === 'cod';
    const gatewayOrderId = isCod
      ? `cod_${orderNumber}`
      : `order_test_${crypto.randomBytes(6).toString('hex')}`;

    const createTx = db.transaction(() => {
      const orderInfo = db
        .prepare(
          `INSERT INTO orders (
            order_number, user_id, guest_email, shipping_name, shipping_phone, shipping_state, shipping_pincode,
            shipping_address_json, subtotal_inr, discount_inr, coupon_code, gst_total_inr, cgst_inr, sgst_inr, igst_inr,
            shipping_inr, cod_fee_inr, total_inr, payment_method, payment_status, order_status,
            tracking_number, shipping_provider, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderNumber,
          req.user?.id || null,
          d.email.toLowerCase(),
          d.address.full_name,
          d.address.phone,
          d.address.state,
          d.address.pincode,
          JSON.stringify(d.address),
          summary.subtotalInr,
          summary.discountInr,
          summary.appliedCoupon,
          summary.gstTotalInr,
          summary.cgstInr,
          summary.sgstInr,
          summary.igstInr,
          summary.shippingInr,
          summary.codFeeInr,
          summary.totalInr,
          d.paymentMethod,
          isCod ? 'cod_pending' : 'pending',
          isCod ? 'confirmed' : 'placed',
          isCod ? `DLV${crypto.randomInt(10000000, 99999999)}IN` : '',
          shippingCfg.defaultProvider || 'Delhivery',
          d.notes
        );

      const orderId = Number(orderInfo.lastInsertRowid);

      const insertItem = db.prepare(
        `INSERT INTO order_items (
          order_id, product_id, variant_id, product_name, variant_label, sku, hsn_code,
          quantity, unit_price_inr, gst_rate, gst_amount_inr, line_total_inr
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const decStock = db.prepare(
        'UPDATE product_variants SET stock_qty = stock_qty - ? WHERE id = ? AND stock_qty >= ?'
      );
      const logInv = db.prepare(
        'INSERT INTO inventory_logs (product_id, variant_id, delta_qty, reason, reference_id) VALUES (?, ?, ?, ?, ?)'
      );

      for (const li of summary.lineItems) {
        const resDec = decStock.run(li.quantity, li.variantId, li.quantity);
        if (resDec.changes === 0) {
          throw new Error(`Stock exhausted for ${li.productName}.`);
        }
        insertItem.run(
          orderId,
          li.productId,
          li.variantId,
          li.productName,
          li.variantLabel,
          li.sku,
          li.hsnCode,
          li.quantity,
          li.unitPriceInr,
          li.gstRate,
          li.gstAmountInr,
          li.lineTotalInr
        );
        logInv.run(li.productId, li.variantId, -li.quantity, 'Order placed', orderNumber);
      }

      if (summary.appliedCoupon) {
        db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?').run(summary.appliedCoupon);
      }

      db.prepare(
        `INSERT INTO payments (order_id, gateway, gateway_order_id, amount_inr, currency, method_detail, status, verified_server_side)
         VALUES (?, ?, ?, ?, 'INR', ?, ?, 0)`
      ).run(
        orderId,
        isCod ? 'cod' : 'razorpay',
        gatewayOrderId,
        summary.totalInr,
        d.paymentMethod.toUpperCase(),
        isCod ? 'cod_pending' : 'created'
      );

      if (req.user?.id) {
        const cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(req.user.id) as
          | { id: number }
          | undefined;
        if (cart) {
          db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
        }
        db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
          req.user.id,
          `Order ${orderNumber} Received`,
          isCod
            ? `Your Cash on Delivery order for ₹${summary.totalInr} is confirmed.`
            : `Complete your payment for order ${orderNumber} (₹${summary.totalInr}).`,
          'order'
        );
      }

      return orderId;
    });

    const orderId = createTx();

    // Use active Razorpay credentials (Environment Secrets or Admin Dashboard DB config)
    let liveRazorpayOrderId = gatewayOrderId;
    const activeRzp = getActiveRazorpayConfig();
    const rzpKey = activeRzp.keyId;
    const rzpSecret = activeRzp.keySecret;
    const isLiveRazorpayConfigured = activeRzp.isConfigured;

    if (!isCod && isLiveRazorpayConfigured) {
      const authBasic = Buffer.from(`${rzpKey}:${rzpSecret}`).toString('base64');
      const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authBasic}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: Math.round(summary.totalInr * 100),
          currency: 'INR',
          receipt: orderNumber
        })
      });
      if (!rzpResp.ok) {
        const rzpErr = await rzpResp.json().catch(() => ({} as any));
        throw new Error(
          rzpErr?.error?.description ||
            'Razorpay gateway rejected order creation. Verify your Razorpay Key ID & Secret in Admin Settings.'
        );
      }
      const rzpJson = (await rzpResp.json()) as { id: string };
      liveRazorpayOrderId = rzpJson.id;
      db.prepare('UPDATE payments SET gateway_order_id = ? WHERE order_id = ?').run(
        liveRazorpayOrderId,
        orderId
      );
    }

    // Issue server-side HMAC challenge token for Test Mode simulation
    const testVerificationHint =
      !isCod && !isLiveRazorpayConfigured
        ? crypto
            .createHmac('sha256', TEST_RAZORPAY_HMAC_KEY)
            .update(`${liveRazorpayOrderId}|pay_test_${orderNumber}`)
            .digest('hex')
        : undefined;

    const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    const createdItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

    res.status(201).json({
      order: createdOrder,
      items: createdItems,
      razorpay: isCod
        ? null
        : {
            mode: isLiveRazorpayConfigured ? 'razorpay_configured' : 'razorpay_test_mode',
            keyId: isLiveRazorpayConfigured ? rzpKey : 'rzp_test_dakshayurveda',
            gatewayOrderId: liveRazorpayOrderId,
            amountPaise: Math.round(summary.totalInr * 100),
            currency: 'INR',
            testPaymentId: `pay_test_${orderNumber}`,
            testSignature: testVerificationHint
          }
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message || 'Unable to create order.' });
  }
});

apiRouter.post('/payments/razorpay/verify', optionalAuth, (req: AuthedRequest, res) => {
  const schema = z.object({
    orderNumber: z.string().trim().min(4),
    razorpay_order_id: z.string().trim().min(4),
    razorpay_payment_id: z.string().trim().min(4),
    razorpay_signature: z.string().trim().min(8),
    methodDetail: z.string().trim().max(40).optional().default('UPI')
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment verification payload.' });
    return;
  }

  const order = db
    .prepare('SELECT * FROM orders WHERE order_number = ?')
    .get(parsed.data.orderNumber) as any;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const payment = db
    .prepare('SELECT * FROM payments WHERE order_id = ? AND gateway_order_id = ?')
    .get(order.id, parsed.data.razorpay_order_id) as any;

  if (!payment) {
    res.status(400).json({ error: 'Payment record mismatch.' });
    return;
  }

  const activeRzp = getActiveRazorpayConfig();
  const verificationSecret = activeRzp.isConfigured ? activeRzp.keySecret : TEST_RAZORPAY_HMAC_KEY;

  const expectedSignature = crypto
    .createHmac('sha256', verificationSecret)
    .update(`${parsed.data.razorpay_order_id}|${parsed.data.razorpay_payment_id}`)
    .digest('hex');

  const sigBufA = Buffer.from(expectedSignature);
  const sigBufB = Buffer.from(parsed.data.razorpay_signature);
  const isSignatureValid = sigBufA.length === sigBufB.length && crypto.timingSafeEqual(sigBufA, sigBufB);

  if (!isSignatureValid) {
    db.prepare("UPDATE orders SET payment_status = 'failed' WHERE id = ?").run(order.id);
    res.status(400).json({ error: 'Payment signature verification failed.' });
    return;
  }

  const awb = order.tracking_number || `DLV${crypto.randomInt(10000000, 99999999)}IN`;

  const verifyTx = db.transaction(() => {
    db.prepare(
      `UPDATE payments
       SET gateway_payment_id = ?, gateway_signature = ?, method_detail = ?, status = 'captured', verified_server_side = 1
       WHERE id = ?`
    ).run(parsed.data.razorpay_payment_id, parsed.data.razorpay_signature, parsed.data.methodDetail, payment.id);

    db.prepare(
      `UPDATE orders
       SET payment_status = 'paid', order_status = 'confirmed', tracking_number = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(awb, order.id);

    if (order.user_id) {
      db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
        order.user_id,
        `Payment Verified for ${order.order_number}`,
        `₹${order.total_inr} received via ${parsed.data.methodDetail}. Preparing dispatch.`,
        'payment'
      );
    }
  });
  verifyTx();

  const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);

  res.json({ verified: true, order: updatedOrder, items });
});

apiRouter.get('/orders/mine', requireAuth, (req: AuthedRequest, res) => {
  const orders = db
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id) as any[];

  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const payStmt = db.prepare('SELECT * FROM payments WHERE order_id = ?');

  const enriched = orders.map((o) => ({
    ...o,
    shipping_address: parseJsonSafe(o.shipping_address_json, {}),
    items: itemStmt.all(o.id),
    payment: payStmt.get(o.id)
  }));

  res.json({ orders: enriched });
});

apiRouter.get('/orders/track', (req, res) => {
  const orderNumber = typeof req.query.orderNumber === 'string' ? req.query.orderNumber.trim().toUpperCase() : '';
  const contact = typeof req.query.contact === 'string' ? req.query.contact.trim().toLowerCase() : '';

  if (!orderNumber || !contact) {
    res.status(400).json({ error: 'Order Number and registered phone or email are required.' });
    return;
  }

  const order = db
    .prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?')
    .get(orderNumber) as any;

  if (!order) {
    res.status(404).json({ error: 'No order found matching that Order Number.' });
    return;
  }

  const matchesPhone = order.shipping_phone === contact || order.shipping_phone.endsWith(contact);
  const matchesEmail = order.guest_email.toLowerCase() === contact;

  if (!matchesPhone && !matchesEmail) {
    res.status(403).json({ error: 'Verification failed. Phone or email does not match this order.' });
    return;
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const payment = db.prepare('SELECT gateway, method_detail, status, verified_server_side FROM payments WHERE order_id = ?').get(order.id);

  res.json({
    order: {
      ...order,
      shipping_address: parseJsonSafe(order.shipping_address_json, {}),
      items,
      payment
    },
    seller: getSetting('website', {})
  });
});

apiRouter.get('/orders/:orderNumber/invoice', optionalAuth, (req: AuthedRequest, res) => {
  const orderNumber = req.params.orderNumber.trim().toUpperCase();
  const order = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?').get(orderNumber) as any;

  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const contact = typeof req.query.contact === 'string' ? req.query.contact.trim().toLowerCase() : '';
  const isOwner = req.user && (req.user.role === 'admin' || req.user.id === order.user_id);
  const isVerifiedGuest =
    contact &&
    (order.shipping_phone === contact || order.guest_email.toLowerCase() === contact);

  if (!isOwner && !isVerifiedGuest) {
    res.status(403).json({ error: 'Unauthorized invoice access.' });
    return;
  }

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(order.id);
  const seller = getSetting('website', {});

  res.json({
    invoice: {
      invoiceNumber: `INV-${order.order_number}`,
      orderNumber: order.order_number,
      issuedAt: order.created_at,
      seller,
      buyer: parseJsonSafe(order.shipping_address_json, {}),
      order,
      items
    }
  });
});

// ---------- NEWSLETTER & CONTACT ----------

apiRouter.post('/newsletter/subscribe', (req, res) => {
  const schema = z.object({
    email: z.string().trim().email().toLowerCase(),
    name: z.string().trim().max(100).optional().default('')
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  db.prepare(
    `INSERT INTO newsletter_subscribers (email, name, status) VALUES (?, ?, 'active')
     ON CONFLICT(email) DO UPDATE SET status = 'active'`
  ).run(parsed.data.email, parsed.data.name);

  res.status(201).json({ message: 'Subscribed to Dakshayurveda Seasonal Wellness Letters.' });
});

apiRouter.post('/contact', (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().toLowerCase(),
    phone: z.string().trim().max(20).optional().default(''),
    subject: z.string().trim().min(3).max(140),
    message: z.string().trim().min(10).max(2000)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please complete all fields.' });
    return;
  }

  db.prepare(
    'INSERT INTO contact_messages (name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?)'
  ).run(parsed.data.name, parsed.data.email, parsed.data.phone, parsed.data.subject, parsed.data.message);

  res.status(201).json({ message: 'Thank you. Our Haridwar care desk will respond within 24 hours.' });
});

// ---------- ADMIN DASHBOARD ROUTES (RBAC PROTECTED) ----------

apiRouter.get('/admin/analytics', requireAdmin, (_req, res) => {
  const totals = db
    .prepare(
      `SELECT
        COUNT(*) as totalOrders,
        COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN total_inr ELSE 0 END), 0) as totalRevenue,
        SUM(CASE WHEN order_status IN ('placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery') THEN 1 ELSE 0 END) as pendingOrders,
        SUM(CASE WHEN order_status = 'delivered' THEN 1 ELSE 0 END) as completedOrders,
        SUM(CASE WHEN order_status = 'cancelled' THEN 1 ELSE 0 END) as cancelledOrders
       FROM orders`
    )
    .get() as any;

  const totalCustomers = (
    db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get() as { c: number }
  ).c;

  const dailySales = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day,
              COUNT(*) as orders,
              COALESCE(SUM(CASE WHEN order_status != 'cancelled' THEN total_inr ELSE 0 END), 0) as revenue
       FROM orders
       GROUP BY substr(created_at, 1, 10)
       ORDER BY day ASC
       LIMIT 14`
    )
    .all();

  const bestSellers = db
    .prepare(
      `SELECT oi.product_name, oi.sku, SUM(oi.quantity) as units_sold, SUM(oi.line_total_inr) as revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.order_status != 'cancelled'
       GROUP BY oi.product_id, oi.sku
       ORDER BY units_sold DESC
       LIMIT 5`
    )
    .all();

  const lowStock = db
    .prepare(
      `SELECT pv.id as variant_id, p.id as product_id, p.name as product_name, pv.label, pv.sku, pv.stock_qty
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.stock_qty <= 20
       ORDER BY pv.stock_qty ASC
       LIMIT 10`
    )
    .all();

  const recentOrders = db
    .prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 8')
    .all();

  res.json({
    kpis: {
      totalRevenue: Math.round(totals.totalRevenue || 0),
      totalOrders: totals.totalOrders || 0,
      pendingOrders: totals.pendingOrders || 0,
      completedOrders: totals.completedOrders || 0,
      cancelledOrders: totals.cancelledOrders || 0,
      totalCustomers
    },
    dailySales,
    bestSellers,
    lowStock,
    recentOrders,
    razorpayStatus: getMaskedRazorpayStatus()
  });
});

apiRouter.get('/admin/products', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, c.name as category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       ORDER BY p.id DESC`
    )
    .all();
  res.json({ products: enrichProducts(rows) });
});

apiRouter.post('/admin/upload-image', requireAdmin, (req, res) => {
  const schema = z.object({
    dataUrl: z.string().trim().min(20)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid image upload payload.' });
    return;
  }

  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(parsed.data.dataUrl);
  if (!match) {
    res.status(400).json({ error: 'Only PNG, JPG, or WEBP images are supported.' });
    return;
  }

  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    res.status(400).json({ error: 'Image file must be under 4 MB.' });
    return;
  }

  const uploadsDir = path.join(DATA_DIR, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const filename = `prod-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, filename), buffer);

  res.status(201).json({ url: `/uploads/${filename}` });
});

apiRouter.post('/admin/products', requireAdmin, (req, res) => {
  const schema = z.object({
    category_id: z.number().int().positive(),
    name: z.string().trim().min(2, 'Product name must be at least 2 characters.').max(160),
    subtitle: z.string().trim().max(240).default(''),
    description: z.string().trim().min(10, 'Description must be at least 10 characters.'),
    benefits: z.array(z.string().trim()).default([]),
    ingredients: z.string().trim().default(''),
    dosage: z.string().trim().default(''),
    dosha_suitability: z.string().trim().default('Tridoshic'),
    hsn_code: z.string().trim().default('30049011'),
    gst_rate: z.number().min(0).max(28).default(12),
    is_featured: z.boolean().default(false),
    is_bestseller: z.boolean().default(false),
    is_new_arrival: z.boolean().default(true),
    is_active: z.boolean().default(true),
    image_url: z.string().trim().default('/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg'),
    variants: z
      .array(
        z.object({
          label: z.string().trim().min(1, 'Pack size label is required.'),
          sku: z.string().trim().min(2, 'SKU must be at least 2 characters.'),
          price_inr: z.number().positive('Selling price must be greater than 0.'),
          mrp_inr: z.number().positive('MRP must be greater than 0.'),
          stock_qty: z.number().int().min(0),
          weight_grams: z.number().int().positive().default(100)
        })
      )
      .min(1, 'At least one pack variant is required.')
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product payload.' });
    return;
  }

  const d = parsed.data;
  const baseSlug = slugify(d.name) || 'ayurvedic-formulation';
  const slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
  const basePrice = d.variants[0].price_inr;
  const baseMrp = d.variants[0].mrp_inr;

  try {
    const createTx = db.transaction(() => {
      const pInfo = db
        .prepare(
          `INSERT INTO products (
            category_id, name, slug, subtitle, description, benefits, ingredients, dosage,
            dosha_suitability, hsn_code, gst_rate, base_price_inr, mrp_inr,
            is_featured, is_bestseller, is_new_arrival, is_active, meta_title, meta_description
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          d.category_id,
          d.name,
          slug,
          d.subtitle,
          d.description,
          JSON.stringify(d.benefits),
          d.ingredients,
          d.dosage,
          d.dosha_suitability,
          d.hsn_code,
          d.gst_rate,
          basePrice,
          baseMrp,
          d.is_featured ? 1 : 0,
          d.is_bestseller ? 1 : 0,
          d.is_new_arrival ? 1 : 0,
          d.is_active ? 1 : 0,
          `${d.name} | Dakshayurveda`,
          d.subtitle || d.description.slice(0, 145)
        );

      const productId = Number(pInfo.lastInsertRowid);
      db.prepare('INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES (?, ?, ?, 0)').run(
        productId,
        d.image_url,
        d.name
      );

      const insVar = db.prepare(
        `INSERT INTO product_variants (product_id, label, sku, price_inr, mrp_inr, stock_qty, weight_grams, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      d.variants.forEach((v, idx) => {
        insVar.run(productId, v.label, v.sku, v.price_inr, v.mrp_inr, v.stock_qty, v.weight_grams, idx === 0 ? 1 : 0);
      });
      return productId;
    });

    const productId = createTx();
    const row = db
      .prepare(
        `SELECT p.*, c.name as category_name
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.id = ?`
      )
      .get(productId);
    res.status(201).json({ product: enrichProducts([row])[0] });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') && msg.includes('sku')) {
      res.status(400).json({ error: 'A variant with that SKU already exists. Please use a unique SKU.' });
      return;
    }
    res.status(400).json({ error: err.message || 'Could not create product.' });
  }
});

apiRouter.put('/admin/products/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    name: z.string().trim().min(2).max(160),
    subtitle: z.string().trim().max(240).optional(),
    description: z.string().trim().min(10).optional(),
    category_id: z.number().int().positive().optional(),
    benefits: z.array(z.string().trim()).optional(),
    ingredients: z.string().trim().optional(),
    dosage: z.string().trim().optional(),
    dosha_suitability: z.string().trim().optional(),
    hsn_code: z.string().trim().optional(),
    gst_rate: z.number().min(0).max(28).optional(),
    base_price_inr: z.number().positive().optional(),
    mrp_inr: z.number().positive().optional(),
    is_featured: z.boolean().optional(),
    is_bestseller: z.boolean().optional(),
    is_new_arrival: z.boolean().optional(),
    is_active: z.boolean().optional(),
    image_url: z.string().trim().optional(),
    variants: z
      .array(
        z.object({
          id: z.number().int().positive().optional(),
          label: z.string().trim().min(1),
          sku: z.string().trim().min(2),
          price_inr: z.number().positive(),
          mrp_inr: z.number().positive(),
          stock_qty: z.number().int().min(0),
          weight_grams: z.number().int().positive().default(100)
        })
      )
      .optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product update fields.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const d = parsed.data;
  const nextBasePrice =
    d.variants && d.variants.length > 0 ? d.variants[0].price_inr : d.base_price_inr ?? existing.base_price_inr;
  const nextBaseMrp =
    d.variants && d.variants.length > 0 ? d.variants[0].mrp_inr : d.mrp_inr ?? existing.mrp_inr;

  try {
    const updateTx = db.transaction(() => {
      db.prepare(
        `UPDATE products
         SET name = ?, subtitle = ?, description = ?, category_id = ?, benefits = ?, ingredients = ?,
             dosage = ?, dosha_suitability = ?, hsn_code = ?, gst_rate = ?,
             base_price_inr = ?, mrp_inr = ?, is_featured = ?, is_bestseller = ?, is_new_arrival = ?, is_active = ?
         WHERE id = ?`
      ).run(
        d.name ?? existing.name,
        d.subtitle !== undefined ? d.subtitle : existing.subtitle,
        d.description !== undefined ? d.description : existing.description,
        d.category_id ?? existing.category_id,
        d.benefits !== undefined ? JSON.stringify(d.benefits) : existing.benefits,
        d.ingredients !== undefined ? d.ingredients : existing.ingredients,
        d.dosage !== undefined ? d.dosage : existing.dosage,
        d.dosha_suitability !== undefined ? d.dosha_suitability : existing.dosha_suitability,
        d.hsn_code !== undefined ? d.hsn_code : existing.hsn_code,
        d.gst_rate ?? existing.gst_rate,
        nextBasePrice,
        nextBaseMrp,
        d.is_featured !== undefined ? (d.is_featured ? 1 : 0) : existing.is_featured,
        d.is_bestseller !== undefined ? (d.is_bestseller ? 1 : 0) : existing.is_bestseller,
        d.is_new_arrival !== undefined ? (d.is_new_arrival ? 1 : 0) : existing.is_new_arrival,
        d.is_active !== undefined ? (d.is_active ? 1 : 0) : existing.is_active,
        id
      );

      if (d.variants && d.variants.length > 0) {
        const updVar = db.prepare(
          `UPDATE product_variants
           SET label = ?, sku = ?, price_inr = ?, mrp_inr = ?, stock_qty = ?, weight_grams = ?, is_default = ?
           WHERE id = ? AND product_id = ?`
        );
        const insVar = db.prepare(
          `INSERT INTO product_variants (product_id, label, sku, price_inr, mrp_inr, stock_qty, weight_grams, is_default)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        );
        d.variants.forEach((v, idx) => {
          const isDef = idx === 0 ? 1 : 0;
          if (v.id) {
            updVar.run(v.label, v.sku, v.price_inr, v.mrp_inr, v.stock_qty, v.weight_grams, isDef, v.id, id);
          } else {
            insVar.run(id, v.label, v.sku, v.price_inr, v.mrp_inr, v.stock_qty, v.weight_grams, isDef);
          }
        });
      } else if (d.base_price_inr) {
        db.prepare('UPDATE product_variants SET price_inr = ? WHERE product_id = ? AND is_default = 1').run(
          d.base_price_inr,
          id
        );
      }

      if (d.image_url) {
        const firstImg = db
          .prepare('SELECT id FROM product_images WHERE product_id = ? ORDER BY sort_order ASC LIMIT 1')
          .get(id) as { id: number } | undefined;
        if (firstImg) {
          db.prepare('UPDATE product_images SET image_url = ? WHERE id = ?').run(d.image_url, firstImg.id);
        } else {
          db.prepare('INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES (?, ?, ?, 0)').run(
            id,
            d.image_url,
            d.name
          );
        }
      }
    });

    updateTx();
    const updated = db
      .prepare(
        `SELECT p.*, c.name as category_name
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.id = ?`
      )
      .get(id);
    res.json({ product: enrichProducts([updated])[0] });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (msg.includes('UNIQUE') && msg.includes('sku')) {
      res.status(400).json({ error: 'A variant with that SKU already exists. Please use a unique SKU.' });
      return;
    }
    res.status(400).json({ error: err.message || 'Could not update product.' });
  }
});

apiRouter.delete('/admin/products/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(id);
  res.json({ archived: true });
});

apiRouter.post('/admin/categories', requireAdmin, (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(300).default(''),
    image_url: z.string().trim().default('/src/assets/images/hero_ayurvedic_apothecary_1795844635909.jpg')
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid category data.' });
    return;
  }

  const slug = slugify(parsed.data.name);
  const info = db
    .prepare('INSERT INTO categories (name, slug, description, image_url) VALUES (?, ?, ?, ?)')
    .run(parsed.data.name, slug, parsed.data.description, parsed.data.image_url);
  res.status(201).json({ category: db.prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid) });
});

apiRouter.delete('/admin/categories/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const prodCount = (db.prepare('SELECT COUNT(*) as c FROM products WHERE category_id = ? AND is_active = 1').get(id) as { c: number }).c;
  if (prodCount > 0) {
    res.status(400).json({ error: 'Reassign or archive active products in this category before deleting.' });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ deleted: true });
});

apiRouter.get('/admin/inventory', requireAdmin, (_req, res) => {
  const variants = db
    .prepare(
      `SELECT pv.*, p.name as product_name, p.slug as product_slug, p.is_active
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       ORDER BY pv.stock_qty ASC, p.name ASC`
    )
    .all();
  const logs = db
    .prepare(
      `SELECT il.*, p.name as product_name, pv.label as variant_label, pv.sku
       FROM inventory_logs il
       JOIN products p ON p.id = il.product_id
       JOIN product_variants pv ON pv.id = il.variant_id
       ORDER BY il.created_at DESC LIMIT 40`
    )
    .all();
  res.json({ variants, logs });
});

apiRouter.post('/admin/inventory/adjust', requireAdmin, (req, res) => {
  const schema = z.object({
    variantId: z.number().int().positive(),
    newStockQty: z.number().int().min(0).max(100000),
    reason: z.string().trim().min(2).max(120)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid stock adjustment payload.' });
    return;
  }

  const v = db.prepare('SELECT * FROM product_variants WHERE id = ?').get(parsed.data.variantId) as any;
  if (!v) {
    res.status(404).json({ error: 'Variant not found.' });
    return;
  }

  const delta = parsed.data.newStockQty - v.stock_qty;
  db.transaction(() => {
    db.prepare('UPDATE product_variants SET stock_qty = ? WHERE id = ?').run(parsed.data.newStockQty, v.id);
    db.prepare(
      'INSERT INTO inventory_logs (product_id, variant_id, delta_qty, reason, reference_id) VALUES (?, ?, ?, ?, ?)'
    ).run(v.product_id, v.id, delta, parsed.data.reason, 'ADMIN_ADJ');
  })();

  res.json({ ok: true });
});

apiRouter.get('/admin/orders', requireAdmin, (_req, res) => {
  const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all() as any[];
  const itemStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const payStmt = db.prepare('SELECT * FROM payments WHERE order_id = ?');
  res.json({
    orders: orders.map((o) => ({
      ...o,
      shipping_address: parseJsonSafe(o.shipping_address_json, {}),
      items: itemStmt.all(o.id),
      payment: payStmt.get(o.id)
    }))
  });
});

apiRouter.patch('/admin/orders/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    order_status: z.enum([
      'placed',
      'confirmed',
      'packed',
      'shipped',
      'out_for_delivery',
      'delivered',
      'cancelled'
    ]),
    payment_status: z.enum(['pending', 'paid', 'failed', 'cod_pending', 'refunded']).optional(),
    shipping_provider: z.string().trim().max(60).optional(),
    tracking_number: z.string().trim().max(60).optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order status update.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const d = parsed.data;
  db.prepare(
    `UPDATE orders
     SET order_status = ?, payment_status = ?, shipping_provider = ?, tracking_number = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    d.order_status,
    d.payment_status ?? existing.payment_status,
    d.shipping_provider ?? existing.shipping_provider,
    d.tracking_number ?? existing.tracking_number,
    id
  );

  if (existing.user_id) {
    db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
      existing.user_id,
      `Order ${existing.order_number} Updated`,
      `Status changed to ${d.order_status.replace(/_/g, ' ').toUpperCase()}${
        d.tracking_number ? ` · AWB: ${d.tracking_number}` : ''
      }`,
      'order'
    );
  }

  res.json({ order: db.prepare('SELECT * FROM orders WHERE id = ?').get(id) });
});

apiRouter.get('/admin/customers', requireAdmin, (_req, res) => {
  const customers = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.created_at,
              COUNT(o.id) as order_count,
              COALESCE(SUM(CASE WHEN o.order_status != 'cancelled' THEN o.total_inr ELSE 0 END), 0) as total_spent
       FROM users u
       LEFT JOIN orders o ON o.user_id = u.id
       WHERE u.role = 'customer'
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    )
    .all();
  res.json({ customers });
});

apiRouter.get('/admin/coupons', requireAdmin, (_req, res) => {
  res.json({ coupons: db.prepare('SELECT * FROM coupons ORDER BY id DESC').all() });
});

apiRouter.post('/admin/coupons', requireAdmin, (req, res) => {
  const schema = z.object({
    code: z.string().trim().min(3).max(24).toUpperCase(),
    description: z.string().trim().max(160).default(''),
    discount_type: z.enum(['percent', 'flat']),
    discount_value: z.number().positive(),
    min_order_inr: z.number().int().min(0).default(0),
    max_discount_inr: z.number().int().min(0).default(0),
    usage_limit: z.number().int().positive().default(500),
    expires_at: z.string().optional().default('2027-12-31')
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid coupon.' });
    return;
  }

  const d = parsed.data;
  try {
    const info = db
      .prepare(
        `INSERT INTO coupons (code, description, discount_type, discount_value, min_order_inr, max_discount_inr, usage_limit, expires_at, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        d.code,
        d.description,
        d.discount_type,
        d.discount_value,
        d.min_order_inr,
        d.max_discount_inr,
        d.usage_limit,
        d.expires_at
      );
    res.status(201).json({ coupon: db.prepare('SELECT * FROM coupons WHERE id = ?').get(info.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'A coupon with this code already exists.' });
  }
});

apiRouter.patch('/admin/coupons/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Coupon not found.' });
    return;
  }
  const nextActive = existing.is_active ? 0 : 1;
  db.prepare('UPDATE coupons SET is_active = ? WHERE id = ?').run(nextActive, id);
  res.json({ coupon: db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) });
});

apiRouter.delete('/admin/coupons/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM coupons WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

apiRouter.get('/admin/blog', requireAdmin, (_req, res) => {
  res.json({ posts: db.prepare('SELECT * FROM blog_posts ORDER BY published_at DESC').all() });
});

apiRouter.post('/admin/blog', requireAdmin, (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(4).max(180),
    excerpt: z.string().trim().min(10).max(320),
    content: z.string().trim().min(20),
    category: z.string().trim().min(2).max(60),
    author_name: z.string().trim().default('Vaidya Raghavendra Sharma'),
    read_time_min: z.number().int().min(1).max(30).default(5),
    image_url: z.string().trim().default('/src/assets/images/story_ayurvedic_craft_1795844638769.jpg'),
    is_published: z.boolean().default(true)
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid article fields.' });
    return;
  }

  const d = parsed.data;
  const slug = `${slugify(d.title)}-${crypto.randomInt(10, 99)}`;
  const info = db
    .prepare(
      `INSERT INTO blog_posts (title, slug, excerpt, content, category, author_name, read_time_min, image_url, meta_title, meta_description, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      d.title,
      slug,
      d.excerpt,
      d.content,
      d.category,
      d.author_name,
      d.read_time_min,
      d.image_url,
      `${d.title} | Dakshayurveda`,
      d.excerpt,
      d.is_published ? 1 : 0
    );

  res.status(201).json({ post: db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(info.lastInsertRowid) });
});

apiRouter.patch('/admin/blog/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Article not found.' });
    return;
  }
  db.prepare('UPDATE blog_posts SET is_published = ? WHERE id = ?').run(existing.is_published ? 0 : 1, id);
  res.json({ post: db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(id) });
});

apiRouter.delete('/admin/blog/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM blog_posts WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

apiRouter.get('/admin/reviews', requireAdmin, (_req, res) => {
  const reviews = db
    .prepare(
      `SELECT r.*, p.name as product_name
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       ORDER BY r.created_at DESC`
    )
    .all();
  res.json({ reviews });
});

apiRouter.patch('/admin/reviews/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reviews WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'Review not found.' });
    return;
  }
  db.prepare('UPDATE reviews SET is_approved = ? WHERE id = ?').run(existing.is_approved ? 0 : 1, id);
  res.json({ review: db.prepare('SELECT * FROM reviews WHERE id = ?').get(id) });
});

apiRouter.delete('/admin/reviews/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM reviews WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

apiRouter.get('/admin/inbox', requireAdmin, (_req, res) => {
  const subscribers = db.prepare('SELECT * FROM newsletter_subscribers ORDER BY created_at DESC').all();
  const messages = db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC').all();
  res.json({ subscribers, messages });
});

apiRouter.patch('/admin/contact-messages/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare("UPDATE contact_messages SET status = 'resolved' WHERE id = ?").run(id);
  res.json({ ok: true });
});

apiRouter.get('/admin/settings', requireAdmin, (_req, res) => {
  res.json({
    website: getSetting('website', {}),
    shipping: getSetting('shipping', {}),
    payment: getSetting('payment', {}),
    tax: getSetting('tax', {}),
    razorpayStatus: getMaskedRazorpayStatus()
  });
});

apiRouter.put('/admin/settings', requireAdmin, (req, res) => {
  const schema = z.object({
    key: z.enum(['website', 'shipping', 'payment', 'tax']),
    value: z.record(z.string(), z.unknown())
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings update.' });
    return;
  }

  db.prepare(
    "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES (?, ?, datetime('now'))"
  ).run(parsed.data.key, JSON.stringify(parsed.data.value));

  res.json({ ok: true });
});

apiRouter.get('/admin/payments', requireAdmin, (_req, res) => {
  const payments = db
    .prepare(
      `SELECT p.id, p.order_id, p.gateway, p.gateway_order_id, p.gateway_payment_id,
              p.amount_inr, p.currency, p.method_detail, p.status, p.verified_server_side, p.created_at,
              o.order_number, o.shipping_name, o.shipping_phone, o.payment_method, o.payment_status, o.total_inr
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       ORDER BY p.created_at DESC
       LIMIT 50`
    )
    .all();

  res.json({
    payments,
    paymentSettings: getSetting('payment', {}),
    razorpayStatus: getMaskedRazorpayStatus()
  });
});

apiRouter.put('/admin/payment-credentials', requireAdmin, (req, res) => {
  const schema = z.object({
    keyId: z
      .string()
      .trim()
      .regex(/^rzp_(test|live)_[A-Za-z0-9]+$/, 'Razorpay Key ID must start with rzp_test_ or rzp_live_.'),
    keySecret: z
      .string()
      .trim()
      .refine((val) => val.length === 0 || val.length >= 8, {
        message: 'Razorpay Key Secret must be at least 8 characters when provided.'
      })
      .optional(),
    webhookSecret: z.string().trim().optional()
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid Razorpay credentials.' });
    return;
  }

  const existing = getSetting<StoredRazorpayCredentials>('razorpay_credentials', {});
  const providedSecret = parsed.data.keySecret?.trim() || '';
  const nextSecret = providedSecret || existing.keySecret?.trim() || '';

  const nextCreds: StoredRazorpayCredentials = {
    keyId: parsed.data.keyId,
    keySecret: nextSecret,
    webhookSecret:
      parsed.data.webhookSecret !== undefined && parsed.data.webhookSecret !== ''
        ? parsed.data.webhookSecret
        : existing.webhookSecret || ''
  };

  db.prepare(
    "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('razorpay_credentials', ?, datetime('now'))"
  ).run(JSON.stringify(nextCreds));

  const paymentSettings = getSetting<Record<string, any>>('payment', {});
  if (nextSecret) {
    paymentSettings.testModeLabel = parsed.data.keyId.startsWith('rzp_live_')
      ? 'Razorpay Live Mode Active'
      : 'Razorpay Test Keys Active';
  } else {
    paymentSettings.testModeLabel = 'Razorpay Test Mode Active (Password Pending)';
  }
  db.prepare(
    "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('payment', ?, datetime('now'))"
  ).run(JSON.stringify(paymentSettings));

  res.json({ razorpayStatus: getMaskedRazorpayStatus() });
});

apiRouter.post('/admin/payment-credentials/test', requireAdmin, async (req, res) => {
  const schema = z.object({
    keyId: z.string().trim().optional(),
    keySecret: z.string().trim().optional()
  });
  const parsed = schema.safeParse(req.body || {});
  const active = getActiveRazorpayConfig();

  const keyId = parsed.success && parsed.data.keyId ? parsed.data.keyId : active.keyId;
  const keySecret = parsed.success && parsed.data.keySecret ? parsed.data.keySecret : active.keySecret;

  if (!keyId || !keySecret) {
    res.status(400).json({ error: 'Enter both Razorpay Key ID and Key Secret to verify connection.' });
    return;
  }

  try {
    const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const resp = await fetch('https://api.razorpay.com/v1/orders?count=1', {
      headers: { Authorization: `Basic ${authBasic}` }
    });
    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({} as any));
      res.status(400).json({
        error: errBody?.error?.description || 'Razorpay rejected these credentials (check Key ID / Secret).'
      });
      return;
    }
    res.json({
      ok: true,
      mode: keyId.startsWith('rzp_live_') ? 'live' : 'test_keys',
      message: `Verified Razorpay ${keyId.startsWith('rzp_live_') ? 'Live' : 'Test'} credentials successfully.`
    });
  } catch {
    res.status(502).json({ error: 'Could not reach Razorpay API from server network.' });
  }
});

apiRouter.delete('/admin/payment-credentials', requireAdmin, (_req, res) => {
  db.prepare("DELETE FROM store_settings WHERE key = 'razorpay_credentials'").run();
  const paymentSettings = getSetting<Record<string, any>>('payment', {});
  paymentSettings.testModeLabel = 'Razorpay Test Mode Active';
  db.prepare(
    "INSERT OR REPLACE INTO store_settings (key, value_json, updated_at) VALUES ('payment', ?, datetime('now'))"
  ).run(JSON.stringify(paymentSettings));

  res.json({ razorpayStatus: getMaskedRazorpayStatus() });
});

