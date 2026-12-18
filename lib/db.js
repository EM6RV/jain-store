// ===============================================
// قاعدة البيانات
// - على Render: تستخدم Turso عبر واجهة HTTP الرسمية (بدون مكتبات)
// - على جهازك: إذا لم تضع متغيرات Turso تستخدم ملف local.db تلقائياً
// ===============================================
const path = require('node:path');

// ---------- محرك Turso (HTTP) ----------
function tursoDriver(url, token) {
  const base = url.replace(/^libsql:\/\//, 'https://').replace(/\/$/, '');
  const encode = (v) => {
    if (v === null || v === undefined) return { type: 'null' };
    if (typeof v === 'boolean') return { type: 'integer', value: v ? '1' : '0' };
    if (typeof v === 'number') return Number.isInteger(v) ? { type: 'integer', value: String(v) } : { type: 'float', value: v };
    return { type: 'text', value: String(v) };
  };
  const decode = (c) => {
    if (!c || c.type === 'null') return null;
    if (c.type === 'integer') return Number(c.value);
    if (c.type === 'float') return Number(c.value);
    return c.value;
  };
  async function pipeline(stmts) {
    const requests = stmts.map(s => ({ type: 'execute', stmt: { sql: s.sql, args: (s.args || []).map(encode) } }));
    requests.push({ type: 'close' });
    const r = await fetch(base + '/v2/pipeline', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
      signal: AbortSignal.timeout(20000) // ما نعلّق للأبد لو Turso تأخرت
    });
    if (!r.ok) throw new Error('Turso HTTP ' + r.status + ': ' + (await r.text()).slice(0, 300));
    const data = await r.json();
    return data.results.slice(0, stmts.length).map((res) => {
      if (res.type !== 'ok') throw new Error('Turso: ' + (res.error && res.error.message || 'خطأ'));
      const result = res.response.result;
      const cols = result.cols.map(c => c.name);
      const rows = result.rows.map(row => {
        const o = {}; row.forEach((cell, i) => { o[cols[i]] = decode(cell); }); return o;
      });
      return { rows, changes: result.affected_row_count, lastId: result.last_insert_rowid ? Number(result.last_insert_rowid) : null };
    });
  }
  return {
    kind: 'turso',
    async exec(sql, args) { return (await pipeline([{ sql, args }]))[0]; },
    async batch(stmts) {
      const res = await pipeline([{ sql: 'BEGIN' }, ...stmts, { sql: 'COMMIT' }]);
      return res.slice(1, -1);
    }
  };
}

// ---------- المحرك المحلي (node:sqlite) ----------
function localDriver(file) {
  process.removeAllListeners('warning'); // إخفاء تحذير "experimental"
  process.on('warning', (w) => { if (w.name !== 'ExperimentalWarning') console.warn(w); });
  let DatabaseSync;
  try { ({ DatabaseSync } = require('node:sqlite')); }
  catch {
    console.error('\n❌ نسخة Node.js عندك قديمة. ثبّت Node.js 22 LTS أو أحدث من nodejs.org\n   أو ضع متغيرات Turso في ملف .env\n');
    process.exit(1);
  }
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const norm = (args) => (args || []).map(v => v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  const run = (sql, args) => {
    const st = db.prepare(sql);
    if (/^\s*(select|pragma|with)/i.test(sql) || /returning/i.test(sql)) {
      return { rows: st.all(...norm(args)).map(r => ({ ...r })), changes: 0, lastId: null };
    }
    const r = st.run(...norm(args));
    return { rows: [], changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
  };
  return {
    kind: 'local',
    async exec(sql, args) { return run(sql, args); },
    async batch(stmts) {
      db.exec('BEGIN');
      try { const out = stmts.map(s => run(s.sql, s.args)); db.exec('COMMIT'); return out; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  };
}

const driver = process.env.TURSO_DATABASE_URL
  ? tursoDriver(process.env.TURSO_DATABASE_URL, process.env.TURSO_AUTH_TOKEN || '')
  : localDriver(path.join(__dirname, '..', 'local.db'));

const db = {
  kind: driver.kind,
  async all(sql, args) { return (await driver.exec(sql, args)).rows; },
  async get(sql, args) { return (await driver.exec(sql, args)).rows[0] || null; },
  async run(sql, args) { return driver.exec(sql, args); },
  batch: (stmts) => driver.batch(stmts)
};

// ---------- الجداول ----------
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, image TEXT, sort INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, description TEXT,
    price REAL NOT NULL DEFAULT 0, old_price REAL, category_id INTEGER, colors TEXT, sizes TEXT,
    stock INTEGER DEFAULT 10, badge TEXT, images TEXT DEFAULT '[]', video TEXT,
    visible INTEGER DEFAULT 1, pinned INTEGER DEFAULT 0, sold INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS cities (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, fee REAL DEFAULT 0, active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, name TEXT, phone TEXT, city TEXT, address TEXT, notes TEXT,
    subtotal REAL, delivery REAL, discount REAL DEFAULT 0, total REAL, coupon TEXT, status TEXT DEFAULT 'new',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, product_id INTEGER, name TEXT, price REAL, qty INTEGER,
    color TEXT, size TEXT, gift INTEGER DEFAULT 0, gift_msg TEXT, image TEXT)`,
  `CREATE TABLE IF NOT EXISTS testimonials (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, city TEXT, text TEXT, rating INTEGER DEFAULT 5, image TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS customer_photos (id INTEGER PRIMARY KEY AUTOINCREMENT, image TEXT NOT NULL, caption TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS coupons (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT UNIQUE NOT NULL, type TEXT DEFAULT 'percent', value REAL NOT NULL, expires TEXT, max_uses INTEGER, used INTEGER DEFAULT 0, active INTEGER DEFAULT 1)`,
  // الكروت والبوكسات والباكجات الإضافية: kind = card | box | pack — تُضاف وتُعدّل من لوحة التحكم
  `CREATE TABLE IF NOT EXISTS addons (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, name TEXT NOT NULL, price REAL DEFAULT 0, image TEXT, active INTEGER DEFAULT 1, sort INTEGER DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id)`,
  // الصور المرفوعة من لوحة التحكم تُحفظ هنا (بدل خدمة خارجية)
  `CREATE TABLE IF NOT EXISTS media (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, data TEXT NOT NULL, size INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  // مكاتب التوصيل
  `CREATE TABLE IF NOT EXISTS offices (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT, cities TEXT, callmebot_key TEXT, active INTEGER DEFAULT 1)`,
  // المصاريف (إعلانات، تغليف، ...) لحساب صافي الربح
  `CREATE TABLE IF NOT EXISTS expenses (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, amount REAL NOT NULL, day TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`
];

// ---------- النصوص الافتراضية (تُعدّل من لوحة التحكم) ----------
const DEFAULT_SETTINGS = {
  store_name: 'JAIN',
  whatsapp: '218910000000',
  instagram: 'https://instagram.com/jain_store',
  tiktok: 'https://www.tiktok.com/@jain_store',
  announcement: 'توصيل لجميع مدن ليبيا 🇱🇾 • الدفع عند الاستلام • تغليف هدية مجاني 💕',
  hero_kicker: 'متجر jain 💕',
  hero_title: 'لأنكِ تستحقين كل ما هو جميل',
  hero_subtitle: 'خواتم وسلاسل وأساور وأطقم مختارة بعناية، تصلك في بوكس JAIN الوردي جاهزة كهدية — لكِ أو لمن تحبين.',
  hero_image: '/images/hero-banner.jpg',
  hero_sticker: 'قطع تبدأ من 35 د 💕',
  spotlight_product_id: '',
  spotlight_title: 'قطعة الأسبوع',
  spotlight_text: 'تحت الضوء هذا الأسبوع: قطعة تلمع من أول نظرة.',
  prize_enabled: '1',
  prize_title: 'سحب الشهر 🎉',
  prize_text: 'كل طلب هذا الشهر يدخلك السحب على طقم كامل هدية. تابعينا على تيك توك ليوصلك إعلان الفائزة.',
  prize_image: '',
  gift_wrap_price: '0',
  about_text: 'JAIN متجر ليبي صغير بدأ بحب الإكسسوارات الناعمة. نختار كل قطعة بأنفسنا، ونغلّفها كأنها هدية لصديقتنا، ونوصلها لكل مدن ليبيا.\n\nهدفنا بسيط: كل بنت تفتح بوكس JAIN تبتسم.',
  exchange_policy: 'يمكنكِ استبدال القطعة خلال 3 أيام من الاستلام إذا كان فيها عيب مصنعي، بشرط أن تكون بحالتها الأصلية ومع التغليف.\n\nلا يمكن استبدال الأقراط (الحلق) لأسباب صحية.',
  faq: 'كم يستغرق التوصيل؟\nمن يوم إلى 3 أيام حسب المدينة.\n\nكيف أدفع؟\nالدفع نقداً عند الاستلام.\n\nهل التغليف كهدية مجاني؟\nنعم، كل طلب يصلك في بوكس JAIN مع كرت تكتبين فيه رسالتك.\n\nهل القطع تتغير لونها؟\nننصح بإبعادها عن الماء والعطور حتى تحافظ على لمعانها أطول وقت.',
  footer_text: 'إكسسوارات ناعمة تصلك كهدية — توصيل لجميع مدن ليبيا 🇱🇾',
  logo_image: '/images/logo.png',
  // الإشعارات: رقم صاحب المتجر اللي تصله رسائل الطلبات
  owner_whatsapp: '',
  owner_callmebot_key: '',
  notify_new_order: '1',
  // وصف الباكج اللي يظهر للزبونة عند اختيار السعر
  pack_text: 'علبة + كيس هدية + قماشة تلميع',
  // كرت الرسالة: خدمة إضافية مدفوعة
  card_price: '5'
};

const DEFAULT_CITIES = [
  ['بنغازي', 10], ['طرابلس', 20], ['مصراتة', 20], ['البيضاء', 15], ['طبرق', 20], ['درنة', 15], ['المرج', 15],
  ['اجدابيا', 15], ['سرت', 20], ['الزاوية', 20], ['زليتن', 20], ['الخمس', 20], ['غريان', 25], ['صبراتة', 25],
  ['زوارة', 25], ['سبها', 30], ['ترهونة', 25], ['بني وليد', 25], ['شحات', 15], ['القبة', 15], ['الكفرة', 35], ['أوباري', 35]
];
// مدن إضافية: تُضاف "موقوفة" حتى تحددي سعر توصيلها وتفعّليها من صفحة المدن
const EXTRA_CITIES = [
  // الشرق
  ['توكرة', 15], ['سلوق', 15], ['قمينس', 15], ['سوسة', 15], ['الأبيار', 15], ['تاكنس', 15], ['بطة', 15], ['عين مارة', 20],
  ['مرتوبة', 20], ['أم الرزم', 20], ['القيقب', 20], ['البريقة', 20], ['رأس لانوف', 20], ['بن جواد', 20], ['امساعد', 25], ['الجغبوب', 35],
  ['جالو', 30], ['أوجلة', 30], ['اجخرة', 30], ['مراده', 30], ['تازربو', 35],
  // الغرب
  ['جنزور', 20], ['تاجوراء', 20], ['عين زارة', 20], ['السواني', 20], ['قصر بن غشير', 20], ['العزيزية', 25], ['الماية', 20], ['صرمان', 25],
  ['العجيلات', 25], ['الجميل', 25], ['رقدالين', 25], ['الزهراء', 25], ['ككلة', 30], ['يفرن', 30], ['جادو', 30], ['الرجبان', 30],
  ['الزنتان', 30], ['نالوت', 30], ['كاباو', 30], ['غدامس', 40], ['مسلاتة', 25], ['القره بوللي', 25], ['قصر الأخيار', 25], ['الأصابعة', 30],
  ['مزدة', 30], ['الشقيقة', 30], ['تاورغاء', 25], ['أبوقرين', 25], ['الجفرة', 30], ['هون', 30], ['ودان', 30], ['سوكنة', 30], ['الشويرف', 35],
  // الجنوب
  ['براك الشاطئ', 35], ['وادي الشاطئ', 35], ['غات', 40], ['مرزق', 40], ['أم الأرانب', 40], ['القطرون', 45], ['تراغن', 40], ['الغريفة', 40], ['تمنهنت', 35]
];

async function seed() {
  const has = await db.get('SELECT COUNT(*) AS n FROM categories');
  if (has && has.n > 0) return;
  console.log('🌸 أول تشغيل: إضافة بيانات تجريبية...');
  const cats = [
    ['خواتم', 'rings', '/images/products/red-flower-ring.jpg', 1],
    ['سلاسل', 'necklaces', '/images/products/silver-swan-necklace.jpg', 2],
    ['أساور', 'bracelets', '/images/products/white-gold-bracelet.jpg', 3],
    ['أطقم', 'sets', '/images/products/gold-swan-set.jpg', 4]
  ];
  const stmts = cats.map(c => ({ sql: 'INSERT INTO categories (name, slug, image, sort) VALUES (?,?,?,?)', args: c }));
  DEFAULT_CITIES.forEach(([n, f], i) => stmts.push({ sql: 'INSERT INTO cities (name, fee, sort) VALUES (?,?,?)', args: [n, f, i] }));
  await db.batch(stmts);

  const cid = async (slug) => (await db.get('SELECT id FROM categories WHERE slug = ?', [slug])).id;
  const P = [
    // الأسعار مبدئية — عدّليها من لوحة التحكم
    ['خاتم الفيونكة الوردي', 'pink-bow-ring', 'خاتم فضي ناعم بفيونكة من حجرين على شكل قلب باللون الوردي، وحبات لامعة على الطوق. يصلك فل بكج: علبة وكيس وكرت وقماشة تلميع.', 55, 70, 'rings', 'فضي', '6,7,8,9', 12, 'الأكثر طلباً', ['/images/products/bow-ring.jpg', '/images/products/bow-ring-2.jpg'], 1],
    ['خاتم الزهرات الثلاث', 'three-daisy-ring', 'خاتم بلون روز جولد عليه ثلاث زهرات مينا باللون الأحمر والوردي. خفيف ويليق بكل يوم. يصلك فل بكج.', 55, null, 'rings', 'روز جولد', '6,7,8', 8, 'جديد', ['/images/products/daisy-ring.jpg', '/images/products/daisy-ring-2.jpg'], 0],
    ['خاتم الوردة الحمراء', 'red-flower-ring', 'خاتم بزهرة من أحجار حمراء لامعة وفص أبيض في المنتصف، يلمع تحت أي ضوء. يصلك في علبة مضيئة.', 49, 60, 'rings', 'فضي', '6,7,8,9', 10, 'عرض', ['/images/products/red-flower-ring.jpg', '/images/products/red-flower-ring-2.jpg'], 1],
    ['طقم البجعة الذهبي', 'gold-swan-set', 'طقم ذهبي: سلسلة بدلاية بجعة مرصعة بالكامل + أسورة أغصان بأحجار شفافة. يصلك في بوكس هدية.', 80, 95, 'sets', 'ذهبي', '', 6, 'الكمية محدودة', ['/images/products/gold-swan-set.jpg'], 1],
    ['سلسلة البجعة الفضية', 'silver-swan-necklace', 'سلسلة فضية بدلاية بجعة كريستال بأجنحة لامعة. ناعمة جداً على الرقبة.', 45, null, 'necklaces', 'فضي', '', 15, '', ['/images/products/silver-swan-necklace.jpg'], 0],
    ['أسورة قماش مطرزة — أبيض وذهبي', 'embroidered-bracelet-gold', 'أسورة قماش مطرزة بخيوط ذهبية على أرضية بيضاء، تُربط بسهولة وتناسب كل المقاسات.', 35, null, 'bracelets', 'أبيض وذهبي', '', 10, '', ['/images/products/white-gold-bracelet.jpg'], 0],
    ['أسورة قماش مطرزة — أبيض', 'embroidered-bracelet-white', 'أسورة قماش بيضاء بتطريز أبيض وشرّابة ملونة. تصلك مع بوكس JAIN الوردي.', 35, null, 'bracelets', 'أبيض', '', 10, 'جديد', ['/images/products/white-bracelet.jpg'], 0]
  ];
  const pst = [];
  for (const p of P) {
    pst.push({
      sql: `INSERT INTO products (name, slug, description, price, old_price, category_id, colors, sizes, stock, badge, images, pinned, sold)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [p[0], p[1], p[2], p[3], p[4], await cid(p[5]), p[6], p[7], p[8], p[9], JSON.stringify(p[10]), p[11], 0]
    });
  }
  pst.push({ sql: 'INSERT INTO testimonials (name, city, text, rating) VALUES (?,?,?,?)', args: ['مروة', 'بنغازي', 'التغليف يجنن والخاتم أحلى من الصور، شكراً JAIN 💕', 5] });
  pst.push({ sql: 'INSERT INTO testimonials (name, city, text, rating) VALUES (?,?,?,?)', args: ['سارة', 'طرابلس', 'وصلني الطقم في يومين، هدية لأختي وانبسطت عليه واجد.', 5] });
  pst.push({ sql: 'INSERT INTO testimonials (name, city, text, rating) VALUES (?,?,?,?)', args: ['هديل', 'مصراتة', 'ثاني طلب ليا من عندكم وكل مرة أحلى من اللي قبلها 😍', 5] });
  for (const img of ['/images/products/bow-ring.jpg', '/images/products/gold-swan-set.jpg', '/images/products/silver-swan-necklace.jpg', '/images/products/red-flower-ring-2.jpg']) {
    pst.push({ sql: 'INSERT INTO customer_photos (image, caption) VALUES (?,?)', args: [img, 'من تصوير زبوناتنا'] });
  }
  pst.push({ sql: `INSERT INTO coupons (code, type, value) VALUES ('JAIN10', 'percent', 10)` });
  await db.batch(pst);
  const spot = await db.get(`SELECT id FROM products WHERE slug = 'red-flower-ring'`);
  await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)', ['spotlight_product_id', String(spot.id)]);
}

// أعمدة جديدة تُضاف لقاعدة البيانات الموجودة بدون مسح أي بيانات
const COLUMNS = [
  ['products', 'cost', 'REAL DEFAULT 0'],          // سعر الشراء (التكلفة)
  ['order_items', 'cost', 'REAL DEFAULT 0'],       // التكلفة وقت الطلب
  ['orders', 'office_id', 'INTEGER'],              // مكتب التوصيل
  ['orders', 'office_name', 'TEXT'],
  ['orders', 'shipped_at', 'TEXT'],
  ['orders', 'delivered_at', 'TEXT'],
  ['products', 'price_nopack', 'REAL'],            // السعر بدون الباكج (اختياري)
  ['order_items', 'pack', 'TEXT'],                 // with = مع الباكج، without = بدون
  ['order_items', 'card_fee', 'REAL DEFAULT 0'],   // سعر كرت الرسالة (إذا طلبته الزبونة)
  ['products', 'pack_items', "TEXT DEFAULT ''"],   // محتويات الباكج لهذا المنتج (فارغ = الباكج الافتراضي)
  ['order_items', 'card_name', 'TEXT'],            // اسم الكرت المختار
  ['order_items', 'box_name', 'TEXT'],             // اسم البوكس المختار
  ['order_items', 'box_fee', 'REAL DEFAULT 0'],    // سعر البوكس (للسطر كله)
  ['order_items', 'pack_name', 'TEXT'],            // اسم الباكج الإضافي المختار
  ['order_items', 'pack_fee', 'REAL DEFAULT 0'],   // سعر الباكج الإضافي (للسطر كله)
  ['addons', 'images', "TEXT DEFAULT '[]'"],       // صور الباقة (القطع اللي فيها)
  ['addons', 'items', "TEXT DEFAULT ''"],          // محتويات الباكج (للباكجات الإضافية)
  ['media', 'thumb', 'TEXT'],                      // نسخة مصغّرة للبطاقات والقوائم (أخف بكثير)
  ['media', 'thumb_type', 'TEXT']
];
async function migrate() {
  for (const [table, col, type] of COLUMNS) {
    const cols = (await db.all(`PRAGMA table_info(${table})`)).map(c => c.name);
    if (!cols.includes(col)) await db.run(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  }
}

async function addMissingCities() {
  const have = new Set((await db.all('SELECT name FROM cities')).map(c => c.name));
  const missing = EXTRA_CITIES.filter(([n]) => !have.has(n));
  if (missing.length) await db.batch(missing.map(([n, f], i) => ({ sql: 'INSERT INTO cities (name, fee, active, sort) VALUES (?,?,0,?)', args: [n, f, 100 + i] })));
}

async function init() {
  for (const s of SCHEMA) await db.run(s);
  await migrate();
  // إضافة أي إعداد جديد غير موجود (بدون مسح تعديلاتك)
  const existing = new Set((await db.all('SELECT key FROM settings')).map(r => r.key));
  const missing = Object.entries(DEFAULT_SETTINGS).filter(([k]) => !existing.has(k));
  if (missing.length) await db.batch(missing.map(([k, v]) => ({ sql: 'INSERT INTO settings (key, value) VALUES (?,?)', args: [k, v] })));
  await seed();
  await addMissingCities();
  // الكرت صار خدمة مدفوعة منفصلة، فنشيله من وصف الباكج القديم
  await db.run(`UPDATE settings SET value = ? WHERE key = 'pack_text' AND value = ?`, ['علبة + كيس هدية + قماشة تلميع', 'علبة + كيس هدية + كرت + قماشة تلميع']);
  // نسيت كلمة السر؟ ضع RESET_ADMIN_PASSWORD=1 في Render مرة واحدة: ترجع كلمة السر لقيمة ADMIN_PASSWORD
  if (process.env.RESET_ADMIN_PASSWORD === '1') {
    await db.run(`DELETE FROM settings WHERE key = 'admin_password_hash'`);
    await db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_pw_ver', ?)`, [Date.now().toString(36)]);
    console.log('🔑 تمت إعادة كلمة سر اللوحة إلى ADMIN_PASSWORD — احذف RESET_ADMIN_PASSWORD من Render الآن');
  }
  console.log(`🗄️  قاعدة البيانات: ${db.kind === 'turso' ? 'Turso (سحابية)' : 'ملف محلي local.db'}`);
}

// ---------- الإعدادات مع ذاكرة مؤقتة ----------
let settingsCache = null;
async function getSettings() {
  if (!settingsCache) {
    const rows = await db.all('SELECT key, value FROM settings');
    settingsCache = { ...DEFAULT_SETTINGS };
    rows.forEach(r => { settingsCache[r.key] = r.value; });
  }
  return settingsCache;
}
async function saveSettings(obj) {
  const stmts = Object.entries(obj).map(([k, v]) => ({ sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?,?)', args: [k, v == null ? '' : String(v)] }));
  if (stmts.length) await db.batch(stmts);
  settingsCache = null;
}

// ---------- الكروت والبوكسات (مع ذاكرة مؤقتة) ----------
// الأنواع المفعّلة في المتجر: كروت وبوكسات وباقات (لإخفاء نوع احذفيه من هنا، بياناته تبقى محفوظة)
const ENABLED_ADDON_KINDS = ['card', 'box', 'pack'];
let addonsCache = null;
async function getAddons() {
  if (!addonsCache) addonsCache = (await db.all('SELECT * FROM addons ORDER BY sort, id')).filter(a => ENABLED_ADDON_KINDS.includes(a.kind));
  return addonsCache;
}
const clearAddons = () => { addonsCache = null; };

module.exports = { db, init, getSettings, saveSettings, getAddons, clearAddons, DEFAULT_SETTINGS };
