// ===============================================
// متجر JAIN — نقطة التشغيل
// التشغيل: npm start   ثم افتح http://localhost:3000
// لوحة التحكم: http://localhost:3000/admin
// ===============================================
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

// قراءة ملف .env بدون مكتبات
(function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();

const { Router, readSession, writeSession, parseBody, serveStatic, decorate } = require('./lib/http');
const { db, init, getSettings, getAddons } = require('./lib/db');
const { layout } = require('./views/layout');
const V = require('./views/store');
const { money, normalizePhone, waLink, orderCode, orderToken, parseImages, list } = require('./lib/util');
const { serveMedia, warmThumbs } = require('./lib/uploads');
const { sendAuto, ownerNewOrderMessage } = require('./lib/notify');

const PUBLIC = path.join(__dirname, 'public');
const router = new Router();

const baseUrl = (req) => `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
async function page(req, res, opts, status = 200) {
  const s = await getSettings();
  const cats = await db.all('SELECT * FROM categories ORDER BY sort, id');
  const addons = (await getAddons()).filter(a => a.active);
  res.html(layout({ s, cats, addons, path: req.path, base: baseUrl(req), ...opts, body: typeof opts.body === 'function' ? opts.body({ s, cats }) : opts.body }), status);
}

// ================== صفحات المتجر ==================
router.get('/', async (req, res) => {
  const s = await getSettings();
  const cats = await db.all('SELECT * FROM categories ORDER BY sort, id');
  const pinned = await db.all('SELECT * FROM products WHERE visible = 1 AND pinned = 1 ORDER BY id DESC LIMIT 3');
  const best = await db.all('SELECT * FROM products WHERE visible = 1 ORDER BY (stock > 0) DESC, sold DESC, id DESC LIMIT 8');
  const spotlight = s.spotlight_product_id ? await db.get('SELECT * FROM products WHERE id = ? AND visible = 1', [Number(s.spotlight_product_id)]) : null;
  const photos = await db.all('SELECT * FROM customer_photos ORDER BY id DESC LIMIT 8');
  const reviews = await db.all('SELECT * FROM testimonials ORDER BY id DESC LIMIT 12');
  await page(req, res, { body: V.home({ s, cats, pinned, best, spotlight, photos, reviews }) });
});

router.get('/shop', async (req, res) => {
  const q = req.query;
  const where = ['p.visible = 1']; const args = [];
  if (q.cat) { where.push('c.slug = ?'); args.push(q.cat); }
  if (q.q) { where.push('(p.name LIKE ? OR p.description LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`); }
  if (q.color) { where.push("(',' || REPLACE(p.colors, ', ', ',') || ',') LIKE ?"); args.push(`%,${q.color},%`); }
  if (q.min) { where.push('p.price >= ?'); args.push(Number(q.min) || 0); }
  if (q.max) { where.push('p.price <= ?'); args.push(Number(q.max) || 0); }
  if (q.instock) where.push('p.stock > 0');
  if (q.sort === 'offers') where.push('p.old_price > p.price');
  const order = { low: 'p.price ASC', high: 'p.price DESC', best: 'p.sold DESC', offers: '(p.old_price - p.price) DESC' }[q.sort] || 'p.id DESC';
  const products = await db.all(`SELECT p.* FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE ${where.join(' AND ')} ORDER BY (p.stock > 0) DESC, ${order}`, args);
  const colors = [...new Set((await db.all('SELECT colors FROM products WHERE visible = 1')).flatMap(r => list(r.colors)))];
  await page(req, res, { title: 'المتجر', body: ({ cats }) => V.shop({ products, cats, colors, q }) });
});

router.get('/p/:slug', async (req, res) => {
  const p = await db.get('SELECT * FROM products WHERE slug = ? AND visible = 1', [req.params.slug]);
  if (!p) return notFound(req, res);
  const s = await getSettings();
  const cat = p.category_id ? await db.get('SELECT * FROM categories WHERE id = ?', [p.category_id]) : null;
  let related = await db.all('SELECT * FROM products WHERE visible = 1 AND id != ? AND category_id = ? AND stock > 0 ORDER BY sold DESC LIMIT 4', [p.id, p.category_id]);
  if (related.length < 4) {
    const more = await db.all(`SELECT * FROM products WHERE visible = 1 AND id != ? AND stock > 0 ${related.length ? `AND id NOT IN (${related.map(r => r.id).join(',')})` : ''} ORDER BY sold DESC LIMIT ?`, [p.id, 4 - related.length]);
    related = related.concat(more);
  }
  const url = baseUrl(req) + '/p/' + encodeURIComponent(p.slug);
  await page(req, res, { title: p.name, desc: (p.description || '').slice(0, 150), og: { image: parseImages(p)[0], type: 'product' }, body: V.product({ p, cat, related, s, url, addons: (await getAddons()).filter(a => a.active) }) });
});

router.get('/cart', async (req, res) => {
  const s = await getSettings();
  const cities = await db.all('SELECT * FROM cities WHERE active = 1 ORDER BY sort, name');
  await page(req, res, { title: 'السلة', body: V.cart({ cities, s }) });
});

function orderWhatsApp(order, items, s, base) {
  const lines = items.map(i => `• ${i.name}${i.color ? ' - ' + i.color : ''}${i.size ? ' - مقاس ' + i.size : ''} × ${i.qty} = ${money(i.price * i.qty)}${i.pack === 'without' ? ' (بدون باكج)' : i.pack === 'with' ? ' (مع الباكج)' : i.gift ? ' 🎁' : ''}${i.pack_name ? `\n   📦 باقة ${i.pack_name}${i.pack_fee ? ` (+${money(i.pack_fee)})` : ''}` : ''}${i.box_name ? `\n   🎁 بوكس ${i.box_name}${i.box_fee ? ` (+${money(i.box_fee)})` : ''}` : ''}${i.gift_msg ? `\n   💌 كرت${i.card_name ? ' ' + i.card_name : ''}${i.card_fee ? ` (+${money(i.card_fee)})` : ''}: ${i.gift_msg}` : ''}`);
  const text = `طلب جديد من موقع JAIN 💕\nرقم الطلب: ${order.code}\nالاسم: ${order.name}\nالهاتف: ${order.phone}\nالمدينة: ${order.city}\nالعنوان: ${order.address}\n\n${lines.join('\n')}\n\nالتوصيل: ${money(order.delivery)}${order.discount ? `\nالخصم: -${money(order.discount)}` : ''}\nالإجمالي: ${money(order.total)}${order.notes ? `\nملاحظات: ${order.notes}` : ''}\n\nتتبع الطلب: ${base}/track?code=${order.code}`;
  return s.whatsapp ? waLink(s.whatsapp, text) : '';
}

router.get('/order/:code', async (req, res) => {
  const order = await db.get('SELECT * FROM orders WHERE code = ?', [req.params.code]);
  if (!order || req.query.t !== orderToken(order.code)) return notFound(req, res);
  const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
  const s = await getSettings();
  await page(req, res, { title: 'تم استلام طلبك', body: V.thanks({ order, items, s, wa: orderWhatsApp(order, items, s, baseUrl(req)) }) });
});

router.get('/track', async (req, res) => {
  const q = req.query; let order = null, items = [], error = '';
  if (q.code) {
    const phone = normalizePhone(q.phone);
    order = await db.get('SELECT * FROM orders WHERE code = ?', [String(q.code).trim().toUpperCase()]);
    if (!order || !phone || order.phone !== phone) { error = q.phone ? 'ما لقينا طلب بهذا الرقم. تأكدي من رقم الطلب ورقم الهاتف.' : ''; order = null; }
    else items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
  }
  await page(req, res, { title: 'تتبع طلبك', body: V.track({ order, items, error, q }) });
});

router.get('/about', (req, res) => page(req, res, { title: 'من نحن', body: ({ s }) => V.about({ s }) }));
router.get('/faq', (req, res) => page(req, res, { title: 'الأسئلة الشائعة', body: ({ s }) => V.faq({ s }) }));

router.get('/robots.txt', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end(`User-agent: *\nDisallow: /admin\nDisallow: /api\nSitemap: ${baseUrl(req)}/sitemap.xml\n`);
});
router.get('/sitemap.xml', async (req, res) => {
  const b = baseUrl(req);
  const prods = await db.all('SELECT slug FROM products WHERE visible = 1');
  const urls = ['/', '/shop', '/about', '/faq', ...prods.map(p => '/p/' + encodeURIComponent(p.slug))];
  res.writeHead(200, { 'Content-Type': 'application/xml' });
  res.end(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${b}${u}</loc></url>`).join('')}</urlset>`);
});
// هدف برنامج التنشيط: يلمس قاعدة البيانات (SELECT 1) باش Turso يقعد نشط، ويرجع 200 دايماً
// يرد فوراً (فحص Render مهلته 5 ثواني) ويلمس القاعدة في الخلفية — لو Turso تأخرت ما تنفصل النسخة
let dbOk = null, touching = false;
router.get('/healthz', (req, res) => {
  if (!touching) {
    touching = true;
    db.get('SELECT 1 AS ok').then(() => { dbOk = true; }).catch((e) => { dbOk = false; console.error('healthz: db', e.message); }).finally(() => { touching = false; });
  }
  res.json({ ok: true, db: dbOk });
});

// ================== API ==================
router.get('/api/products', async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map(Number).filter(n => n > 0).slice(0, 50);
  if (!ids.length) return res.json([]);
  const rows = await db.all(`SELECT id, name, slug, price, price_nopack, stock, images, visible FROM products WHERE id IN (${ids.map(() => '?').join(',')})`, ids);
  res.json(rows.filter(r => r.visible).map(r => ({ id: r.id, name: r.name, slug: r.slug, price: r.price, price_nopack: r.price_nopack > 0 && r.price_nopack < r.price ? r.price_nopack : null, stock: r.stock, image: parseImages(r)[0] || '/images/hero-box.jpg' })));
});

async function findCoupon(code, subtotal) {
  if (!code) return { discount: 0 };
  const c = await db.get('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND active = 1', [String(code).trim()]);
  if (!c) return { error: 'الكود غير صحيح' };
  if (c.expires && new Date(c.expires + 'T23:59:59+02:00') < new Date()) return { error: 'انتهت صلاحية الكود' };
  if (c.max_uses && c.used >= c.max_uses) return { error: 'الكود استُخدم بالكامل' };
  const discount = c.type === 'percent' ? Math.round(subtotal * c.value) / 100 : Math.min(subtotal, c.value);
  return { coupon: c, discount, label: c.type === 'percent' ? `خصم ${c.value}%` : `خصم ${money(c.value)}` };
}

router.post('/api/coupon', async (req, res) => {
  const r = await findCoupon(req.body.code, Number(req.body.subtotal) || 0);
  if (r.error) return res.json({ ok: false, error: r.error });
  res.json({ ok: true, discount: r.discount, label: r.label, code: r.coupon ? r.coupon.code : '' });
});

router.post('/api/orders', async (req, res) => {
  const b = req.body || {};
  const s = await getSettings();
  const name = String(b.name || '').trim().slice(0, 80);
  const phone = normalizePhone(b.phone);
  const address = String(b.address || '').trim().slice(0, 200);
  const notes = String(b.notes || '').trim().slice(0, 500);
  if (name.length < 2) return res.json({ ok: false, error: 'اكتبي اسمك من فضلك' }, 400);
  if (!phone) return res.json({ ok: false, error: 'رقم الهاتف غير صحيح — اكتبيه هكذا: 09XXXXXXXX' }, 400);
  const city = await db.get('SELECT * FROM cities WHERE name = ? AND active = 1', [String(b.city || '')]);
  if (!city) return res.json({ ok: false, error: 'اختاري المدينة' }, 400);
  if (address.length < 3) return res.json({ ok: false, error: 'اكتبي العنوان أو المنطقة' }, 400);

  const raw = Array.isArray(b.items) ? b.items.slice(0, 30) : [];
  if (!raw.length) return res.json({ ok: false, error: 'السلة فاضية' }, 400);
  const ids = [...new Set(raw.map(i => Number(i.id)).filter(n => n > 0))];
  const prods = ids.length ? await db.all(`SELECT * FROM products WHERE visible = 1 AND id IN (${ids.map(() => '?').join(',')})`, ids) : [];
  const byId = Object.fromEntries(prods.map(p => [p.id, p]));
  const giftPrice = Number(s.gift_wrap_price) || 0;
  const cardPrice = Number(s.card_price) || 0;
  const addons = (await getAddons()).filter(a => a.active);
  const cards = addons.filter(a => a.kind === 'card'), boxes = addons.filter(a => a.kind === 'box'), packs = addons.filter(a => a.kind === 'pack');
  const items = []; const need = {};
  for (const i of raw) {
    const p = byId[Number(i.id)];
    const qty = Math.max(1, Math.min(20, parseInt(i.qty, 10) || 1));
    if (!p) return res.json({ ok: false, error: 'إحدى القطع لم تعد متوفرة، حدّثي السلة' }, 400);
    need[p.id] = (need[p.id] || 0) + qty;
    const colors = list(p.colors), sizes = list(p.sizes);
    // المنتج له سعر بدون باكج؟ السعر الأساسي = مع الباكج، و"gift" = الزبونة اختارت الباكج
    const hasNopack = p.price_nopack > 0 && p.price_nopack < p.price;
    const withPack = !!i.gift;
    // كرت الرسالة: مدفوع، ولازم تكون فيه رسالة
    const msg = String(i.gift_msg || '').trim().slice(0, 200);
    const card = !!i.card && msg.length > 0;
    if (i.card && !msg) return res.json({ ok: false, error: 'اكتبي رسالة الكرت أو ألغي الكرت' }, 400);
    // لو في كروت معرّفة من اللوحة لازم تختار واحد منها، وإلا نستخدم سعر الكرت الواحد القديم
    const cardOpt = card && cards.length ? cards.find(c => c.id === Number(i.card_id)) : null;
    if (card && cards.length && !cardOpt) return res.json({ ok: false, error: 'الكرت المختار لم يعد متوفراً، حدّثي السلة' }, 400);
    // الباكج الإضافي يُحسب فقط لو الزبونة اختارت الباكج/التغليف
    const packOpt = i.pack_id && withPack ? packs.find(k => k.id === Number(i.pack_id)) : null;
    if (i.pack_id && withPack && !packOpt) return res.json({ ok: false, error: 'الباقة المختارة لم تعد متوفرة، حدّثي السلة' }, 400);
    const boxOpt = i.box_id ? boxes.find(b => b.id === Number(i.box_id)) : null;
    if (i.box_id && !boxOpt) return res.json({ ok: false, error: 'البوكس المختار لم يعد متوفراً، حدّثي السلة' }, 400);
    items.push({
      product_id: p.id, name: p.name, price: hasNopack && !withPack ? p.price_nopack : p.price, qty,
      pack: hasNopack ? (withPack ? 'with' : 'without') : null, extra: !hasNopack && withPack ? giftPrice : 0,
      color: colors.includes(i.color) ? i.color : (colors[0] || ''),
      size: sizes.includes(String(i.size)) ? String(i.size) : (sizes[0] || ''),
      gift: i.gift ? 1 : 0, gift_msg: card ? msg : '', card_fee: card ? (cardOpt ? Number(cardOpt.price) || 0 : cardPrice) : 0, card_name: cardOpt ? cardOpt.name : '',
      pack_name: packOpt ? packOpt.name : '', pack_fee: packOpt ? (Number(packOpt.price) || 0) * qty : 0,
      box_name: boxOpt ? boxOpt.name : '', box_fee: boxOpt ? (Number(boxOpt.price) || 0) * qty : 0,
      image: parseImages(p)[0] || '', cost: Number(p.cost) || 0
    });
  }
  for (const [id, q] of Object.entries(need)) {
    if (byId[id].stock < q) return res.json({ ok: false, error: `الكمية المتوفرة من "${byId[id].name}" هي ${byId[id].stock} فقط` }, 400);
  }
  const subtotal = items.reduce((a, i) => a + i.price * i.qty + i.extra + i.card_fee + i.box_fee + i.pack_fee, 0);
  const cp = await findCoupon(b.coupon, subtotal);
  const discount = cp.error ? 0 : cp.discount;
  const delivery = Number(city.fee) || 0;
  const total = Math.max(0, subtotal - discount) + delivery;
  const code = orderCode();

  const stmts = [{
    sql: 'INSERT INTO orders (code, name, phone, city, address, notes, subtotal, delivery, discount, total, coupon) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    args: [code, name, phone, city.name, address, notes, subtotal, delivery, discount, total, cp.coupon ? cp.coupon.code : null]
  }];
  for (const i of items) {
    stmts.push({
      sql: 'INSERT INTO order_items (order_id, product_id, name, price, qty, color, size, gift, gift_msg, image, cost, pack, card_fee, card_name, box_name, box_fee, pack_name, pack_fee) VALUES ((SELECT id FROM orders WHERE code = ?),?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      args: [code, i.product_id, i.name, i.price, i.qty, i.color, i.size, i.gift, i.gift_msg, i.image, i.cost, i.pack, i.card_fee, i.card_name, i.box_name, i.box_fee, i.pack_name, i.pack_fee]
    });
  }
  for (const [id, q] of Object.entries(need)) stmts.push({ sql: 'UPDATE products SET stock = MAX(0, stock - ?), sold = sold + ? WHERE id = ?', args: [q, q, Number(id)] });
  if (cp.coupon) stmts.push({ sql: 'UPDATE coupons SET used = used + 1 WHERE id = ?', args: [cp.coupon.id] });
  await db.batch(stmts);
  console.log(`🛍️  طلب جديد ${code} — ${name} — ${money(total)}`);
  // إشعار تلقائي لصاحب المتجر (إذا فعّلت CallMeBot) — بدون ما نأخّر الزبونة
  if (s.notify_new_order === '1' && s.owner_whatsapp && s.owner_callmebot_key) {
    const saved = await db.get('SELECT * FROM orders WHERE code = ?', [code]);
    sendAuto(s.owner_whatsapp, s.owner_callmebot_key, ownerNewOrderMessage(saved, items, baseUrl(req))).catch(() => {});
  }
  res.json({ ok: true, code, url: `/order/${code}?t=${orderToken(code)}` });
});

// ================== لوحة التحكم ==================
require('./routes/admin')(router);

// ================== التشغيل ==================
async function notFound(req, res) { await page(req, res, { title: 'غير موجودة', body: V.notFound() }, 404); }

const server = http.createServer(async (req, res) => {
  decorate(req, res);
  const url = new URL(req.url, 'http://x');
  req.path = url.pathname;
  req.query = Object.fromEntries(url.searchParams);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  try {
    if (req.method === 'GET' && req.path.startsWith('/media/')) return await serveMedia(req, res);
    if (req.method === 'GET' && /\.[a-z0-9]{2,5}$/i.test(req.path) && !req.path.endsWith('.xml') && !req.path.endsWith('.txt')) {
      if (serveStatic(PUBLIC, req, res, req.path)) return;
      res.writeHead(404); return res.end();
    }
    const m = router.match(req.method, req.path);
    if (!m) return notFound(req, res);
    req.params = m.params;
    req.session = readSession(req);
    const before = JSON.stringify(req.session);
    req.saveSession = () => writeSession(res, req.session, req.headers['x-forwarded-proto'] === 'https');
    if (req.method === 'POST') await parseBody(req);
    for (const fn of m.route.handlers) {
      let nextCalled = false;
      await fn(req, res, () => { nextCalled = true; });
      if (!nextCalled) break;
    }
    if (!res.headersSent && JSON.stringify(req.session) !== before) req.saveSession();
  } catch (e) {
    console.error('خطأ:', e);
    if (res.headersSent) return res.end();
    if (e.status === 413) return res.json({ ok: false, error: e.message }, 413);
    if (req.path.startsWith('/api/')) return res.json({ ok: false, error: 'صار خطأ، حاولي مرة ثانية' }, 500);
    try { await page(req, res, { title: 'خطأ', body: V.errorPage() }, 500); } catch { res.writeHead(500); res.end('Error'); }
  }
});

const PORT = Number(process.env.PORT) || 3000;
init().then(() => {
  server.listen(PORT, () => {
    warmThumbs().catch(e => console.warn('تحميل الصور المصغّرة للذاكرة فشل:', e.message));
    console.log(`\n💕 متجر JAIN يعمل الآن: http://localhost:${PORT}`);
    console.log(`🔐 لوحة التحكم:        http://localhost:${PORT}/admin`);
    if (!process.env.ADMIN_PASSWORD) console.log('⚠️  كلمة سر اللوحة الافتراضية: jain2026 — غيّرها بمتغير ADMIN_PASSWORD قبل النشر');
  });
}).catch(e => { console.error('❌ فشل تجهيز قاعدة البيانات:', e.message); process.exit(1); });
