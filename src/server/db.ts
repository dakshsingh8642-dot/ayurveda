import type { Database as SqlJsDatabase, SqlValue } from 'sql.js';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';
import { APP_ROOT } from './paths.ts';

const require = createRequire(import.meta.url);
const CUSTOM_DATA_DIR = process.env.DATA_DIR?.trim();

function ensureWritableDir(primaryDir: string): string {
  try {
    fs.mkdirSync(primaryDir, { recursive: true });
    fs.accessSync(primaryDir, fs.constants.R_OK | fs.constants.W_OK);
    return primaryDir;
  } catch (err: any) {
    console.error(
      `Warning: DATA_DIR "${primaryDir}" is not writable (${err?.message || err}). Falling back to temporary directory.`
    );
    const fallback = path.join(os.tmpdir(), 'dakshayurveda-data');
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

export const DATA_DIR = ensureWritableDir(
  CUSTOM_DATA_DIR ? path.resolve(CUSTOM_DATA_DIR) : path.join(APP_ROOT, 'data')
);

const DB_PATH = path.join(DATA_DIR, 'dakshayurveda.db');

let rawDb: SqlJsDatabase | null = null;
let txDepth = 0;
let isDirty = false;
let initialized = false;
let initPromise: Promise<void> | null = null;

export function isDatabaseReady(): boolean {
  return initialized && rawDb !== null;
}

function requireDb(): SqlJsDatabase {
  if (!rawDb) {
    throw new Error('Database not initialized. Call initDatabase() before querying.');
  }
  return rawDb;
}

function normalizeParams(args: any[]): SqlValue[] {
  const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
  return flat.map((v) => {
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v as SqlValue;
  });
}

function persistDb(force = false) {
  if (!rawDb) return;
  if (!force && !isDirty) return;
  if (txDepth > 0) return;

  const data = rawDb.export();
  const buffer = Buffer.from(data);
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, buffer);
  fs.renameSync(tmpPath, DB_PATH);
  isDirty = false;
}

async function loadSqlJsModule() {
  const asmCandidates = ['sql.js/dist/sql-asm-memory-growth.js', 'sql.js/dist/sql-asm.js'];
  for (const modName of asmCandidates) {
    try {
      const initAsm = require(modName);
      if (typeof initAsm === 'function') {
        return await initAsm();
      }
    } catch {
      // Try next candidate
    }
  }

  // Last-resort fallback to WASM build if a future sql.js release omits asm.js
  const initSqlJs = require('sql.js');
  const wasmCandidates = [
    () => require.resolve('sql.js/dist/sql-wasm.wasm'),
    () => path.join(APP_ROOT, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm')
  ];
  for (const resolvePath of wasmCandidates) {
    try {
      const p = resolvePath();
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p);
        const ab = new ArrayBuffer(buf.byteLength);
        new Uint8Array(ab).set(buf);
        return await initSqlJs({ wasmBinary: ab });
      }
    } catch {
      // Try next candidate
    }
  }
  throw new Error('Could not initialize sql.js database driver.');
}

function isValidSqliteBuffer(buf: Buffer): boolean {
  return buf.length >= 100 && buf.subarray(0, 15).toString('utf8') === 'SQLite format 3';
}

export const db = {
  prepare(sql: string) {
    return {
      run(...args: any[]): { changes: number; lastInsertRowid: number } {
        const instance = requireDb();
        const params = normalizeParams(args);
        instance.run(sql, params);
        const changes = instance.getRowsModified();
        let lastInsertRowid = 0;
        const idRes = instance.exec('SELECT last_insert_rowid() AS id');
        if (idRes[0]?.values?.[0]?.[0] !== undefined) {
          lastInsertRowid = Number(idRes[0].values[0][0]) || 0;
        }
        isDirty = true;
        persistDb();
        return { changes, lastInsertRowid };
      },
      get(...args: any[]): any {
        const instance = requireDb();
        const stmt = instance.prepare(sql);
        try {
          stmt.bind(normalizeParams(args));
          if (!stmt.step()) return undefined;
          return stmt.getAsObject();
        } finally {
          stmt.free();
        }
      },
      all(...args: any[]): any[] {
        const instance = requireDb();
        const stmt = instance.prepare(sql);
        const rows: any[] = [];
        try {
          stmt.bind(normalizeParams(args));
          while (stmt.step()) {
            rows.push(stmt.getAsObject());
          }
          return rows;
        } finally {
          stmt.free();
        }
      }
    };
  },
  exec(sql: string) {
    const instance = requireDb();
    instance.exec(sql);
    isDirty = true;
    persistDb();
  },
  pragma(pragmaExpr: string) {
    const instance = requireDb();
    const trimmed = pragmaExpr.trim();
    if (/^foreign_keys\b/i.test(trimmed)) {
      instance.run(`PRAGMA ${trimmed}`);
    }
    // journal_mode and busy_timeout are not needed for sql.js single-file WASM storage
  },
  transaction<T extends (...args: any[]) => any>(fn: T): T {
    return ((...args: any[]) => {
      const instance = requireDb();
      const isOuter = txDepth === 0;
      const savepoint = `sp_${txDepth}`;
      if (isOuter) {
        instance.exec('BEGIN');
      } else {
        instance.exec(`SAVEPOINT ${savepoint}`);
      }
      txDepth += 1;
      try {
        const result = fn(...args);
        txDepth -= 1;
        if (isOuter) {
          instance.exec('COMMIT');
          persistDb(true);
        } else {
          instance.exec(`RELEASE SAVEPOINT ${savepoint}`);
        }
        return result;
      } catch (err) {
        txDepth -= 1;
        try {
          if (isOuter) {
            instance.exec('ROLLBACK');
          } else {
            instance.exec(`ROLLBACK TO SAVEPOINT ${savepoint}`);
            instance.exec(`RELEASE SAVEPOINT ${savepoint}`);
          }
        } catch {
          // Ignore rollback cleanup failure
        }
        throw err;
      }
    }) as T;
  },
  close() {
    if (!rawDb) return;
    try {
      persistDb();
      rawDb.close();
    } finally {
      rawDb = null;
      initialized = false;
      initPromise = null;
    }
  }
};

export function initDatabase(): Promise<void> {
  if (initialized && rawDb) return Promise.resolve();
  if (initPromise) return initPromise;
  initPromise = doInitDatabase().catch((err) => {
    initPromise = null;
    throw err;
  });
  return initPromise;
}

async function doInitDatabase() {
  if (initialized && rawDb) return;

  const SQL = await loadSqlJsModule();

  let loadedDb: SqlJsDatabase;
  if (fs.existsSync(DB_PATH)) {
    const fileBuf = fs.readFileSync(DB_PATH);
    if (isValidSqliteBuffer(fileBuf)) {
      try {
        loadedDb = new SQL.Database(new Uint8Array(fileBuf));
        // Sanity check that tables can be read cleanly
        loadedDb.exec('SELECT name FROM sqlite_master LIMIT 1');
      } catch (err: any) {
        console.warn(`Existing DB could not be opened cleanly (${err?.message || err}); creating a fresh database.`);
        loadedDb = new SQL.Database();
        isDirty = true;
      }
    } else {
      loadedDb = new SQL.Database();
      isDirty = true;
    }
  } else {
    loadedDb = new SQL.Database();
    isDirty = true;
  }

  rawDb = loadedDb;
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      reset_token_hash TEXT,
      reset_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      subtitle TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      benefits TEXT NOT NULL DEFAULT '[]',
      ingredients TEXT NOT NULL DEFAULT '',
      dosage TEXT NOT NULL DEFAULT '',
      dosha_suitability TEXT NOT NULL DEFAULT 'Tridoshic',
      hsn_code TEXT NOT NULL DEFAULT '30049011',
      gst_rate REAL NOT NULL DEFAULT 12,
      base_price_inr INTEGER NOT NULL,
      mrp_inr INTEGER NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_bestseller INTEGER NOT NULL DEFAULT 0,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      meta_title TEXT NOT NULL DEFAULT '',
      meta_description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_variants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      sku TEXT NOT NULL UNIQUE,
      price_inr INTEGER NOT NULL,
      mrp_inr INTEGER NOT NULL,
      stock_qty INTEGER NOT NULL DEFAULT 0,
      weight_grams INTEGER NOT NULL DEFAULT 100,
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS inventory_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variant_id INTEGER NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
      delta_qty INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reference_id TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      variant_id INTEGER NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity > 0),
      UNIQUE(cart_id, variant_id)
    );

    CREATE TABLE IF NOT EXISTS wishlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      line1 TEXT NOT NULL,
      line2 TEXT NOT NULL DEFAULT '',
      landmark TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      pincode TEXT NOT NULL,
      address_type TEXT NOT NULL DEFAULT 'Home',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS coupons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percent', 'flat')),
      discount_value REAL NOT NULL,
      min_order_inr INTEGER NOT NULL DEFAULT 0,
      max_discount_inr INTEGER NOT NULL DEFAULT 0,
      usage_limit INTEGER NOT NULL DEFAULT 1000,
      used_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      guest_email TEXT NOT NULL DEFAULT '',
      shipping_name TEXT NOT NULL,
      shipping_phone TEXT NOT NULL,
      shipping_state TEXT NOT NULL,
      shipping_pincode TEXT NOT NULL,
      shipping_address_json TEXT NOT NULL,
      subtotal_inr REAL NOT NULL,
      discount_inr REAL NOT NULL DEFAULT 0,
      coupon_code TEXT NOT NULL DEFAULT '',
      gst_total_inr REAL NOT NULL DEFAULT 0,
      cgst_inr REAL NOT NULL DEFAULT 0,
      sgst_inr REAL NOT NULL DEFAULT 0,
      igst_inr REAL NOT NULL DEFAULT 0,
      shipping_inr REAL NOT NULL DEFAULT 0,
      cod_fee_inr REAL NOT NULL DEFAULT 0,
      total_inr REAL NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'pending',
      order_status TEXT NOT NULL DEFAULT 'placed',
      tracking_number TEXT NOT NULL DEFAULT '',
      shipping_provider TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      variant_label TEXT NOT NULL,
      sku TEXT NOT NULL,
      hsn_code TEXT NOT NULL DEFAULT '30049011',
      quantity INTEGER NOT NULL,
      unit_price_inr REAL NOT NULL,
      gst_rate REAL NOT NULL,
      gst_amount_inr REAL NOT NULL,
      line_total_inr REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      gateway TEXT NOT NULL,
      gateway_order_id TEXT NOT NULL DEFAULT '',
      gateway_payment_id TEXT NOT NULL DEFAULT '',
      gateway_signature TEXT NOT NULL DEFAULT '',
      amount_inr REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      method_detail TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'created',
      verified_server_side INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      title TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      is_verified_purchase INTEGER NOT NULL DEFAULT 0,
      is_approved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS blog_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      excerpt TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      author_name TEXT NOT NULL DEFAULT 'Vaidya Raghavendra Sharma',
      read_time_min INTEGER NOT NULL DEFAULT 5,
      image_url TEXT NOT NULL DEFAULT '',
      meta_title TEXT NOT NULL DEFAULT '',
      meta_description TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1,
      published_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'new',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'order',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.transaction(() => {
    seedInitialData();
  })();
  initialized = true;
  persistDb(true);
}

function seedInitialData() {
  const categoryCount = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
  if (categoryCount > 0) return;

  const insertSetting = db.prepare(
    'INSERT OR REPLACE INTO store_settings (key, value_json) VALUES (?, ?)'
  );

  insertSetting.run(
    'website',
    JSON.stringify({
      brandName: 'Dakshayurveda',
      tagline: 'Pure Classical Formulations from Haridwar',
      supportEmail: 'care@dakshayurveda.in',
      supportPhone: '+91 98114 72630',
      whatsappNumber: '919811472630',
      address: 'Plot 14, Herbal Industrial Estate, Sidcul, Haridwar, Uttarakhand 249403',
      gstin: '05AABCD4829K1Z4',
      originState: 'Uttarakhand',
      ayushLicense: 'UK.AY-412/2021',
      announcementText: 'Complimentary pan-India shipping on orders above ₹999 · Use code VEDA10 for 10% off'
    })
  );

  insertSetting.run(
    'shipping',
    JSON.stringify({
      freeShippingThresholdInr: 999,
      standardShippingFeeInr: 79,
      codFeeInr: 49,
      codMaxOrderInr: 15000,
      estimatedDeliveryDays: '3–5 business days across India',
      defaultProvider: 'Delhivery'
    })
  );

  insertSetting.run(
    'payment',
    JSON.stringify({
      razorpayEnabled: true,
      upiEnabled: true,
      cardsEnabled: true,
      netbankingEnabled: true,
      walletsEnabled: true,
      codEnabled: true,
      testModeLabel: 'Razorpay Test Mode Active'
    })
  );

  insertSetting.run(
    'tax',
    JSON.stringify({
      pricesIncludeGst: false,
      defaultMedicamentGstRate: 12,
      defaultSkincareGstRate: 18,
      companyState: 'Uttarakhand'
    })
  );

  // Categories
  const insertCat = db.prepare(
    'INSERT INTO categories (name, slug, description, image_url, display_order) VALUES (?, ?, ?, ?, ?)'
  );

  const catRasayana = insertCat.run(
    'Rasayana & Immunity',
    'rasayana-immunity',
    'Classical adaptogenic tonics, chyawanprash, and vitality churnas formulated per Charaka Samhita.',
    '/src/assets/images/product_chyawanprash_jar_1795844636850.jpg',
    1
  ).lastInsertRowid as number;

  const catHair = insertCat.run(
    'Keshya Hair Care',
    'keshya-hair-care',
    'Slow-simmered Tel Pak Vidhi herbal hair oils infused with wild Brahmi, Bhringraj, and Amla.',
    '/src/assets/images/product_brahmi_oil_1795844636851.jpg',
    2
  ).lastInsertRowid as number;

  const catSkin = insertCat.run(
    'Saundarya Skincare',
    'saundarya-skincare',
    'Saffron-infused Kumkumadi elixirs, sandalwood hydrosols, and botanical barrier serums.',
    '/src/assets/images/product_kumkumadi_serum_1795844636657.jpg',
    3
  ).lastInsertRowid as number;

  const catStress = insertCat.run(
    'Manas & Sleep',
    'manas-sleep',
    'Nagori Ashwagandha, Jatamansi, and calming nervine formulations for restorative rest.',
    '/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg',
    4
  ).lastInsertRowid as number;

  const catDigest = insertCat.run(
    'Agni & Digestion',
    'agni-digestion',
    'Triphala, Hingwashtak, and gut-balancing botanicals crafted for metabolic harmony.',
    '/src/assets/images/story_ayurvedic_craft_1795844638769.jpg',
    5
  ).lastInsertRowid as number;

  // Products
  const insertProduct = db.prepare(`
    INSERT INTO products (
      category_id, name, slug, subtitle, description, benefits, ingredients,
      dosage, dosha_suitability, hsn_code, gst_rate, base_price_inr, mrp_inr,
      is_featured, is_bestseller, is_new_arrival, is_active, meta_title, meta_description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const insertVariant = db.prepare(`
    INSERT INTO product_variants (product_id, label, sku, price_inr, mrp_inr, stock_qty, weight_grams, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertImage = db.prepare(`
    INSERT INTO product_images (product_id, image_url, alt_text, sort_order) VALUES (?, ?, ?, ?)
  `);

  const productsSeed = [
    {
      cat: catStress,
      name: 'Nagori Ashwagandha Rasayana Churna',
      slug: 'nagori-ashwagandha-rasayana-churna',
      subtitle: 'Single-origin winter-harvested Withania somnifera root powder',
      description:
        'Stone-milled from sun-dried Nagori Ashwagandha roots harvested in Madhya Pradesh. Rich in natural withanolides, this classical Rasayana supports stress resilience, restorative sleep, and daily muscular stamina without synthetic binders.',
      benefits: [
        'Balances elevated cortisol and mental fatigue',
        'Supports deep sleep architecture and nervous calm',
        'Enhances physical endurance and recovery',
        'Third-party tested for heavy metals and microbial purity'
      ],
      ingredients: '100% Organic Withania somnifera (Nagori Ashwagandha) Dried Root Powder — 5% natural withanolides.',
      dosage: 'Take 1 level teaspoon (3g) with warm A2 milk or lukewarm water twice daily after meals, or as directed by a Vaidya.',
      dosha: 'Vata-Kapha Pacifying',
      hsn: '30049011',
      gst: 12,
      price: 549,
      mrp: 699,
      featured: 1,
      bestseller: 1,
      newArrival: 0,
      image: '/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg',
      gallery: [
        '/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg',
        '/src/assets/images/story_ayurvedic_craft_1795844638769.jpg'
      ],
      variants: [
        { label: '150g Apothecary Jar', sku: 'DAK-ASH-150', price: 549, mrp: 699, stock: 42, grams: 150, def: 1 },
        { label: '300g Family Jar', sku: 'DAK-ASH-300', price: 999, mrp: 1299, stock: 24, grams: 300, def: 0 }
      ]
    },
    {
      cat: catHair,
      name: 'Brahmi & Bhringraj Keshya Hair Elixir',
      slug: 'brahmi-bhringraj-keshya-hair-elixir',
      subtitle: '72-hour copper vessel Taila Paka botanical scalp infusion',
      description:
        'Prepared strictly following the classical Sneha Kalpana method, wild-harvested Bhringraj, fresh Brahmi, Amla, and Hibiscus petals are slow-simmered in cold-pressed black sesame oil for 72 hours to strengthen follicles and calm scalp heat.',
      benefits: [
        'Reduces seasonal hair fall and breakage at the root',
        'Nourishes dry scalp and supports thicker hair density',
        'Cools excess Pitta to ease premature greying',
        'Zero mineral oil, silicones, or synthetic fragrance'
      ],
      ingredients: 'Eclipta alba (Bhringraj), Bacopa monnieri (Brahmi), Phyllanthus emblica (Amla), Hibiscus rosa-sinensis, Cold-Pressed Black Sesame Oil, Coconut Milk.',
      dosage: 'Warm 5–8 ml slightly and massage into the scalp using gentle circular strokes 60 minutes before washing or overnight.',
      dosha: 'Pitta-Vata Pacifying',
      hsn: '33059019',
      gst: 18,
      price: 799,
      mrp: 950,
      featured: 1,
      bestseller: 1,
      newArrival: 0,
      image: '/src/assets/images/product_brahmi_oil_1795844636851.jpg',
      gallery: [
        '/src/assets/images/product_brahmi_oil_1795844636851.jpg',
        '/src/assets/images/hero_ayurvedic_apothecary_1795844635909.jpg'
      ],
      variants: [
        { label: '100ml Amber Dropper', sku: 'DAK-BRH-100', price: 799, mrp: 950, stock: 58, grams: 120, def: 1 },
        { label: '200ml Refill Bottle', sku: 'DAK-BRH-200', price: 1449, mrp: 1799, stock: 19, grams: 240, def: 0 }
      ]
    },
    {
      cat: catSkin,
      name: 'Kumkumadi Tailam Radiance Serum',
      slug: 'kumkumadi-tailam-radiance-serum',
      subtitle: 'Pampore Kashmiri Saffron & 26-herb Ashtanga Hridaya night oil',
      description:
        'An opulent nocturnal facial elixir crafted with authentic Grade-A Pampore Mongra saffron, Red Sandalwood, Manjistha, and Vetiver infused in cow milk and sesame lipid base to brighten dull skin and refine uneven tone.',
      benefits: [
        'Visibly brightens complexion and fades post-blemish marks',
        'Deeply replenishes moisture barrier without clogging pores',
        'Rich in natural crocin antioxidants from Kashmiri Kesar',
        'Small-batch Haridwar apothecary distillation'
      ],
      ingredients: 'Crocus sativus (Kashmiri Saffron), Pterocarpus santalinus (Rakta Chandana), Rubia cordifolia (Manjistha), Vetiveria zizanioides, Nelumbo nucifera, Sesame Oil.',
      dosage: 'Apply 3–4 drops onto damp cleansed skin at night and press gently upward until absorbed.',
      dosha: 'Tridoshic',
      hsn: '33049990',
      gst: 18,
      price: 1299,
      mrp: 1599,
      featured: 1,
      bestseller: 1,
      newArrival: 1,
      image: '/src/assets/images/product_kumkumadi_serum_1795844636657.jpg',
      gallery: [
        '/src/assets/images/product_kumkumadi_serum_1795844636657.jpg',
        '/src/assets/images/hero_ayurvedic_apothecary_1795844635909.jpg'
      ],
      variants: [
        { label: '30ml Frosted Dropper', sku: 'DAK-KUM-030', price: 1299, mrp: 1599, stock: 34, grams: 60, def: 1 },
        { label: '50ml Collector Edition', sku: 'DAK-KUM-050', price: 1999, mrp: 2499, stock: 12, grams: 95, def: 0 }
      ]
    },
    {
      cat: catRasayana,
      name: 'Vedic Royal Chyawanprash Lehyam',
      slug: 'vedic-royal-chyawanprash-lehyam',
      subtitle: 'Wild forest Amla, Bilona A2 ghee, and raw wildflower honey',
      description:
        'Hand-cooked in small iron kadhais using fresh winter Pratapgarh Amla, 38 forest botanicals, A2 Desi Gir Cow Bilona Ghee, and unheated forest honey. Formulated to fortify seasonal immunity, respiratory clarity, and digestive fire.',
      benefits: [
        'Rich natural Vitamin C complex for year-round immunity',
        'Strengthens respiratory vitality during seasonal transitions',
        'Supports healthy Ojas, vigor, and nutrient assimilation',
        'Sweetened solely with raw wild honey and organic jaggery'
      ],
      ingredients: 'Fresh Phyllanthus emblica (Amla), Dashamoola, Ashwagandha, Giloy, Pippali, Cardamom, Cinnamon, A2 Bilona Ghee, Raw Forest Honey.',
      dosage: 'Consume 1–2 teaspoons (12g) every morning followed by warm milk or lukewarm water.',
      dosha: 'Tridoshic',
      hsn: '30049011',
      gst: 12,
      price: 899,
      mrp: 1099,
      featured: 1,
      bestseller: 1,
      newArrival: 0,
      image: '/src/assets/images/product_chyawanprash_jar_1795844636850.jpg',
      gallery: [
        '/src/assets/images/product_chyawanprash_jar_1795844636850.jpg',
        '/src/assets/images/story_ayurvedic_craft_1795844638769.jpg'
      ],
      variants: [
        { label: '500g Glass Jar', sku: 'DAK-CHY-500', price: 899, mrp: 1099, stock: 46, grams: 500, def: 1 },
        { label: '1kg Family Jar', sku: 'DAK-CHY-1KG', price: 1649, mrp: 1999, stock: 20, grams: 1000, def: 0 }
      ]
    },
    {
      cat: catDigest,
      name: 'Triphala Gut Harmony Churna',
      slug: 'triphala-gut-harmony-churna',
      subtitle: 'Desi Amalaki, Bibhitaki & Haritaki in classical 1:2:4 ratio',
      description:
        'Gentle non-habit-forming bowel tonic and digestive rejuvenator blending hand-deseeded Amalaki, Bibhitaki, and Haritaki fruits sun-dried in shaded bamboo trays for optimal potency.',
      benefits: [
        'Promotes gentle daily elimination without dependency',
        'Balances Agni (digestive fire) and relieves bloating',
        'Supports gut microbiome diversity and detoxification'
      ],
      ingredients: 'Emblica officinalis (Amalaki), Terminalia bellirica (Bibhitaki), Terminalia chebula (Haritaki) in traditional Ayurvedic proportion.',
      dosage: 'Steep 1 teaspoon in warm water at bedtime and drink after cooling slightly.',
      dosha: 'Tridoshic',
      hsn: '30049011',
      gst: 12,
      price: 399,
      mrp: 499,
      featured: 0,
      bestseller: 1,
      newArrival: 0,
      image: '/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg',
      gallery: ['/src/assets/images/product_ashwagandha_elixir_1795844635468.jpg'],
      variants: [
        { label: '200g Glass Jar', sku: 'DAK-TRI-200', price: 399, mrp: 499, stock: 65, grams: 200, def: 1 },
        { label: '400g Value Pack', sku: 'DAK-TRI-400', price: 729, mrp: 949, stock: 30, grams: 400, def: 0 }
      ]
    },
    {
      cat: catRasayana,
      name: 'Tulsi & Giloy Ojas Immunity Drops',
      slug: 'tulsi-giloy-ojas-immunity-drops',
      subtitle: 'Concentrated Panch Tulsi ark with wild Guduchi stem extract',
      description:
        'Steam-distilled hydro-extract combining Rama, Krishna, Vana, Kapoor, and Shukla Tulsi leaves with Neem-grown Giloy for rapid daily respiratory and immune defense.',
      benefits: [
        'Supports clear sinuses and seasonal respiratory comfort',
        'Concentrated antioxidant protection in 3 drops',
        'Alcohol-free, sugar-free pure herbal ark'
      ],
      ingredients: 'Ocimum sanctum (Panch Tulsi Distillate 80%), Tinospora cordifolia (Guduchi Extract 20%).',
      dosage: 'Add 3–4 drops to a cup of warm water or herbal tea twice daily.',
      dosha: 'Kapha-Vata Pacifying',
      hsn: '30049011',
      gst: 12,
      price: 349,
      mrp: 449,
      featured: 0,
      bestseller: 0,
      newArrival: 1,
      image: '/src/assets/images/product_brahmi_oil_1795844636851.jpg',
      gallery: ['/src/assets/images/product_brahmi_oil_1795844636851.jpg'],
      variants: [
        { label: '30ml Dropper', sku: 'DAK-TUL-030', price: 349, mrp: 449, stock: 80, grams: 45, def: 1 },
        { label: '60ml Twin Pack', sku: 'DAK-TUL-060', price: 629, mrp: 849, stock: 35, grams: 90, def: 0 }
      ]
    },
    {
      cat: catStress,
      name: 'Jatamansi & Shankhapushpi Calm Tonic',
      slug: 'jatamansi-shankhapushpi-calm-tonic',
      subtitle: 'Himalayan Medhya Rasayana for mental clarity and restful sleep',
      description:
        'Wild-crafted Himalayan Jatamansi rhizome paired with Shankhapushpi and Brahmi to quiet racing thoughts, improve focus during demanding workdays, and ease evening wind-down.',
      benefits: [
        'Calms nervous restlessness without daytime grogginess',
        'Enhances cognitive recall and meditative focus',
        'Standardized decoction for consistent potency'
      ],
      ingredients: 'Nardostachys jatamansi, Convolvulus pluricaulis (Shankhapushpi), Bacopa monnieri (Brahmi), Yashtimadhu.',
      dosage: 'Take 15ml diluted with equal warm water 30 minutes before sleep.',
      dosha: 'Vata-Pitta Pacifying',
      hsn: '30049011',
      gst: 12,
      price: 679,
      mrp: 829,
      featured: 0,
      bestseller: 0,
      newArrival: 1,
      image: '/src/assets/images/hero_ayurvedic_apothecary_1795844635909.jpg',
      gallery: ['/src/assets/images/hero_ayurvedic_apothecary_1795844635909.jpg'],
      variants: [
        { label: '200ml Amber Bottle', sku: 'DAK-JAT-200', price: 679, mrp: 829, stock: 26, grams: 240, def: 1 }
      ]
    },
    {
      cat: catSkin,
      name: 'Mysore Chandan & Vetiver Mist',
      slug: 'mysore-chandan-vetiver-mist',
      subtitle: 'Copper-deg steam-distilled cooling botanical facial hydrosol',
      description:
        'Pure single-pass copper alembic hydrosol combining heartwood sandalwood and Khus roots to cool sensitized skin, tighten visible pores, and prep skin before Kumkumadi serum.',
      benefits: [
        'Instant hydration and redness relief in humid climates',
        'Balances skin pH after cleansing',
        '100% preservative-free steam distillate'
      ],
      ingredients: 'Santalum album (Sandalwood Heartwood Distillate), Chrysopogon zizanioides (Vetiver Root Hydrosol), Rosa damascena.',
      dosage: 'Mist generously onto clean face morning and evening before applying facial oil.',
      dosha: 'Pitta Pacifying',
      hsn: '33049990',
      gst: 18,
      price: 599,
      mrp: 749,
      featured: 0,
      bestseller: 0,
      newArrival: 1,
      image: '/src/assets/images/product_kumkumadi_serum_1795844636657.jpg',
      gallery: ['/src/assets/images/product_kumkumadi_serum_1795844636657.jpg'],
      variants: [
        { label: '100ml Mist Bottle', sku: 'DAK-CHA-100', price: 599, mrp: 749, stock: 8, grams: 130, def: 1 }
      ]
    }
  ];

  const productIds: number[] = [];
  const variantIds: { productId: number; variantId: number; name: string; label: string; sku: string; price: number; gst: number; hsn: string }[] = [];

  for (const p of productsSeed) {
    const pid = insertProduct.run(
      p.cat,
      p.name,
      p.slug,
      p.subtitle,
      p.description,
      JSON.stringify(p.benefits),
      p.ingredients,
      p.dosage,
      p.dosha,
      p.hsn,
      p.gst,
      p.price,
      p.mrp,
      p.featured,
      p.bestseller,
      p.newArrival,
      `${p.name} | Dakshayurveda`,
      p.subtitle
    ).lastInsertRowid as number;

    productIds.push(pid);

    p.gallery.forEach((imgUrl, idx) => {
      insertImage.run(pid, imgUrl, `${p.name} view ${idx + 1}`, idx);
    });

    p.variants.forEach((v) => {
      const vid = insertVariant.run(pid, v.label, v.sku, v.price, v.mrp, v.stock, v.grams, v.def).lastInsertRowid as number;
      if (v.def === 1) {
        variantIds.push({
          productId: pid,
          variantId: vid,
          name: p.name,
          label: v.label,
          sku: v.sku,
          price: v.price,
          gst: p.gst,
          hsn: p.hsn
        });
      }
    });
  }

  // Coupons
  const insertCoupon = db.prepare(`
    INSERT INTO coupons (code, description, discount_type, discount_value, min_order_inr, max_discount_inr, usage_limit, used_count, expires_at, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  insertCoupon.run('VEDA10', '10% off on orders above ₹799', 'percent', 10, 799, 500, 1000, 14, '2027-12-31');
  insertCoupon.run('AYUR15', '15% off on orders above ₹1,999', 'percent', 15, 1999, 750, 500, 6, '2027-12-31');
  insertCoupon.run('WELCOME150', 'Flat ₹150 off on orders above ₹999', 'flat', 150, 999, 150, 1000, 22, '2027-12-31');

  // Seed 2 realistic customer accounts (standard password hashed)
  const customerPass = bcrypt.hashSync('VedaCare@2026', 10);
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)'
  );
  const cust1 = insertUser.run('Ananya Deshmukh', 'ananya.deshmukh@example.in', '9820411290', customerPass, 'customer').lastInsertRowid as number;
  const cust2 = insertUser.run('Vikramaditya Nair', 'vikram.nair@example.in', '9845023187', customerPass, 'customer').lastInsertRowid as number;

  // Seed Addresses
  const insertAddr = db.prepare(`
    INSERT INTO addresses (user_id, full_name, phone, line1, line2, landmark, city, state, pincode, address_type, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAddr.run(cust1, 'Ananya Deshmukh', '9820411290', '402 Gulmohar Residency, Lane 5', 'Koregaon Park', 'Near Osho Ashram', 'Pune', 'Maharashtra', '411001', 'Home', 1);
  insertAddr.run(cust2, 'Vikramaditya Nair', '9845023187', '18 Indiranagar 100ft Road', 'HAL 2nd Stage', 'Opposite Botanical Garden', 'Bengaluru', 'Karnataka', '560038', 'Work', 1);

  // Seed realistic orders for Analytics & Tracking
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_number, user_id, guest_email, shipping_name, shipping_phone, shipping_state, shipping_pincode,
      shipping_address_json, subtotal_inr, discount_inr, coupon_code, gst_total_inr, cgst_inr, sgst_inr, igst_inr,
      shipping_inr, cod_fee_inr, total_inr, payment_method, payment_status, order_status,
      tracking_number, shipping_provider, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (
      order_id, product_id, variant_id, product_name, variant_label, sku, hsn_code,
      quantity, unit_price_inr, gst_rate, gst_amount_inr, line_total_inr
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertPayment = db.prepare(`
    INSERT INTO payments (order_id, gateway, gateway_order_id, gateway_payment_id, amount_inr, method_detail, status, verified_server_side)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const sampleOrders = [
    {
      num: 'DAK-2026-1041',
      uid: cust1,
      email: 'ananya.deshmukh@example.in',
      name: 'Ananya Deshmukh',
      phone: '9820411290',
      state: 'Maharashtra',
      pin: '411001',
      city: 'Pune',
      line1: '402 Gulmohar Residency, Lane 5, Koregaon Park',
      item: variantIds[2], // Kumkumadi 1299
      qty: 1,
      method: 'upi',
      pStatus: 'paid',
      oStatus: 'delivered',
      awb: 'DLV99284102IN',
      provider: 'Delhivery',
      daysAgo: 5
    },
    {
      num: 'DAK-2026-1042',
      uid: cust2,
      email: 'vikram.nair@example.in',
      name: 'Vikramaditya Nair',
      phone: '9845023187',
      state: 'Karnataka',
      pin: '560038',
      city: 'Bengaluru',
      line1: '18 Indiranagar 100ft Road, HAL 2nd Stage',
      item: variantIds[0], // Ashwagandha 549 x 2
      qty: 2,
      method: 'razorpay',
      pStatus: 'paid',
      oStatus: 'shipped',
      awb: 'BD773419082IN',
      provider: 'BlueDart',
      daysAgo: 2
    },
    {
      num: 'DAK-2026-1043',
      uid: cust1,
      email: 'ananya.deshmukh@example.in',
      name: 'Ananya Deshmukh',
      phone: '9820411290',
      state: 'Maharashtra',
      pin: '411001',
      city: 'Pune',
      line1: '402 Gulmohar Residency, Lane 5, Koregaon Park',
      item: variantIds[3], // Chyawanprash 899
      qty: 1,
      method: 'cod',
      pStatus: 'cod_pending',
      oStatus: 'confirmed',
      awb: 'SR44091283IN',
      provider: 'Shiprocket Surface',
      daysAgo: 1
    },
    {
      num: 'DAK-2026-1044',
      uid: cust2,
      email: 'vikram.nair@example.in',
      name: 'Vikramaditya Nair',
      phone: '9845023187',
      state: 'Uttarakhand',
      pin: '248001',
      city: 'Dehradun',
      line1: '24 Rajpur Road, Jakhan',
      item: variantIds[1], // Brahmi Oil 799 x 2
      qty: 2,
      method: 'card',
      pStatus: 'paid',
      oStatus: 'delivered',
      awb: 'DLV99289001IN',
      provider: 'Delhivery',
      daysAgo: 4
    }
  ];

  for (const so of sampleOrders) {
    const sub = so.item.price * so.qty;
    const gstAmt = Math.round(sub * (so.item.gst / 100) * 100) / 100;
    const isIntra = so.state === 'Uttarakhand';
    const cgst = isIntra ? Math.round((gstAmt / 2) * 100) / 100 : 0;
    const sgst = isIntra ? Math.round((gstAmt / 2) * 100) / 100 : 0;
    const igst = isIntra ? 0 : gstAmt;
    const ship = sub >= 999 ? 0 : 79;
    const codFee = so.method === 'cod' ? 49 : 0;
    const total = Math.round((sub + gstAmt + ship + codFee) * 100) / 100;
    const createdAt = new Date(Date.now() - so.daysAgo * 86400000).toISOString().replace('T', ' ').slice(0, 19);

    const oid = insertOrder.run(
      so.num,
      so.uid,
      so.email,
      so.name,
      so.phone,
      so.state,
      so.pin,
      JSON.stringify({
        full_name: so.name,
        phone: so.phone,
        line1: so.line1,
        city: so.city,
        state: so.state,
        pincode: so.pin
      }),
      sub,
      0,
      '',
      gstAmt,
      cgst,
      sgst,
      igst,
      ship,
      codFee,
      total,
      so.method,
      so.pStatus,
      so.oStatus,
      so.awb,
      so.provider,
      createdAt
    ).lastInsertRowid as number;

    insertOrderItem.run(
      oid,
      so.item.productId,
      so.item.variantId,
      so.item.name,
      so.item.label,
      so.item.sku,
      so.item.hsn,
      so.qty,
      so.item.price,
      so.item.gst,
      gstAmt,
      sub + gstAmt
    );

    insertPayment.run(
      oid,
      so.method === 'cod' ? 'cod' : 'razorpay',
      so.method === 'cod' ? `cod_${so.num}` : `order_test_${so.num}`,
      so.method === 'cod' ? '' : `pay_test_${so.num}`,
      total,
      so.method.toUpperCase(),
      so.pStatus === 'paid' ? 'captured' : 'pending',
      so.pStatus === 'paid' ? 1 : 0
    );
  }

  // Seed Reviews
  const insertReview = db.prepare(`
    INSERT INTO reviews (product_id, user_id, author_name, rating, title, comment, is_verified_purchase, is_approved)
    VALUES (?, ?, ?, ?, ?, ?, 1, 1)
  `);
  insertReview.run(
    productIds[0],
    cust2,
    'Vikramaditya Nair',
    5,
    'Earthy, unbleached, genuinely calming',
    'Unlike capsule blends filled with starch, this Nagori churna smells fresh like raw root. Warm milk with half a spoon at night transformed my sleep within two weeks.'
  );
  insertReview.run(
    productIds[1],
    cust1,
    'Ananya Deshmukh',
    5,
    'Reduced hair fall after monsoon',
    'Warming the oil slightly before application makes a real difference. The sesame and brahmi aroma is deeply grounding and washes out cleanly.'
  );
  insertReview.run(
    productIds[2],
    cust1,
    'Ananya Deshmukh',
    5,
    'Authentic saffron glow without heaviness',
    'Three drops over damp skin at night leaves my complexion noticeably brighter by morning. Packaging and GST invoice arrived cleanly in Pune.'
  );
  insertReview.run(
    productIds[3],
    cust2,
    'Meera Kulkarni',
    4,
    'Traditional taste, zero refined sugar',
    'Rich tangy amla flavor with real ghee finish. My parents immediately recognized the classic Haridwar preparation style.'
  );

  // Seed Blog Posts
  const insertBlog = db.prepare(`
    INSERT INTO blog_posts (title, slug, excerpt, content, category, author_name, read_time_min, image_url, meta_title, meta_description, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  insertBlog.run(
    'Dinacharya: Structuring Your Morning Ritual Around Agni & Prana',
    'dinacharya-morning-ritual-agni-prana',
    'How waking during Brahma Muhurta, tongue scraping, warm water hydration, and Abhyanga anchor circadian balance across Indian seasons.',
    `Ayurveda teaches that health is not merely the absence of disease, but a daily rhythm aligned with solar and seasonal cycles. In classical texts such as the Ashtanga Hridaya, Dinacharya—daily regimen—begins before sunrise.\n\n1. Ushapan & Agni Awakening\nDrinking 250ml of warm water stored overnight in a copper vessel gently stimulates peristalsis and clears accumulated Ama from the digestive tract before breakfast.\n\n2. Abhyanga with Warm Taila\nSelf-massage with warm sesame or Brahmi-infused oil nourishes the seven dhatus, calms aggravated Vata dosha, and improves lymphatic circulation.\n\n3. Rasayana Timing\nAdaptogens like Ashwagandha and Chyawanprash assimilate best when digestive Agni is steady—Chyawanprash on an empty morning stomach with warm milk, and Ashwagandha post-dinner for restorative sleep.`,
    'Daily Rituals',
    'Vaidya Raghavendra Sharma',
    6,
    '/src/assets/images/story_ayurvedic_craft_1795844638769.jpg',
    'Dinacharya Morning Ritual Guide | Dakshayurveda',
    'Learn how classical Ayurvedic morning rituals support digestion, immunity, and circadian vitality.'
  );

  insertBlog.run(
    'Why Copper-Vessel Taila Paka Vidhi Matters for Hair Oils',
    'copper-vessel-taila-paka-vidhi-hair-oils',
    'Cold-infused oils miss fat-soluble alkaloids. Discover why 72-hour decoction simmering unlocks deeper follicular nourishment.',
    `Most commercial hair oils simply add essential fragrances to refined mineral oil. Classical Ayurvedic Taila Paka Vidhi follows a precise three-phase transformation: Kwatha (herbal decoction), Kalka (fine botanical paste), and Sneha (cold-pressed sesame or coconut base).\n\nDuring slow simmering over gentle wood or controlled heat inside heavy vessels, water-soluble phytonutrients from Bhringraj, Brahmi, and Amalaki evaporate their moisture while transferring bio-active alkaloids directly into the lipid matrix.\n\nWhen massaged into the scalp, this micro-emulsified botanical lipid penetrates the stratum corneum without synthetic emulsifiers, cooling excess Pitta heat around hair follicles.`,
    'Formulation Science',
    'Dr. Nandini Joshi, BAMS',
    5,
    '/src/assets/images/product_brahmi_oil_1795844636851.jpg',
    'Taila Paka Vidhi Explained | Dakshayurveda',
    'Explore the classical 72-hour Ayurvedic oil simmering technique behind Brahmi and Bhringraj hair elixirs.'
  );

  insertBlog.run(
    'Understanding Tridoshic Balance During Indian Seasonal Transitions',
    'understanding-tridoshic-balance-ritucharya',
    'Ritucharya guidelines for shifting from humid monsoon Kapha-Pitta aggravation into crisp autumn and winter.',
    `Across India, Ritu Sandhi—the two-week junction between seasons—is when immunity and digestion are most vulnerable. As monsoon moisture gives way to Sharad (autumn) heat and then Hemanta (winter) dryness, our dietary and herbal routines must adapt.\n\nDuring Sharad, accumulated Pitta tends to flare as skin sensitivity or acidity; cooling botanicals such as Mysore Chandan mist, Amla, and evening Kumkumadi help pacify heat.\n\nAs winter arrives, digestive Agni naturally strengthens, making Hemanta the ideal season for nourishing Rasayanas like Vedic Chyawanprash and Nagori Ashwagandha.`,
    'Ritucharya',
    'Vaidya Raghavendra Sharma',
    4,
    '/src/assets/images/product_chyawanprash_jar_1795844636850.jpg',
    'Seasonal Ayurvedic Ritucharya Guide | Dakshayurveda',
    'Adapt your diet, skincare, and immunity tonics across Indian seasons using Ayurvedic Ritucharya principles.'
  );

  insertBlog.run(
    'Decoding Saffron Purity in Authentic Kumkumadi Tailam',
    'decoding-saffron-purity-kumkumadi-tailam',
    'How Pampore Mongra saffron, Red Sandalwood, and Manjistha work synergistically in nocturnal skin repair.',
    `Authentic Kumkumadi Tailam derives its luminous crimson-amber hue from crocin and safranal compounds naturally present in Kashmir Pampore saffron—never synthetic dyes. Combined with Manjistha (a classical Rakta-shodhaka blood-purifying herb) and Rakta Chandana, the formulation targets uneven pigmentation and dullness.\n\nApply 3 drops over freshly misted skin so the residual moisture forms a natural hydro-lipid emulsion for effortless overnight absorption.`,
    'Botanical Skincare',
    'Dr. Nandini Joshi, BAMS',
    5,
    '/src/assets/images/product_kumkumadi_serum_1795844636657.jpg',
    'Authentic Kumkumadi Tailam Guide | Dakshayurveda',
    'Learn how authentic Kashmiri saffron and 26 classical herbs restore skin radiance overnight.'
  );

  // Seed Notifications
  db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
    cust1,
    'Order DAK-2026-1041 Delivered',
    'Your Kumkumadi Tailam Radiance Serum has been delivered via Delhivery.',
    'order'
  );
  db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
    cust2,
    'Order DAK-2026-1042 Shipped',
    'Your Nagori Ashwagandha order has been dispatched via BlueDart (AWB: BD773419082IN).',
    'order'
  );
}
