// ===============================================
// مسارات لوحة التحكم /admin
// ===============================================
const crypto = require('node:crypto');
const { db, getSettings, saveSettings, clearAddons, DEFAULT_SETTINGS } = require('../lib/db');
const { upload, uploadMany, optimize } = require('../lib/uploads');
const { slugify, parseImages, packItems, STATUSES } = require('../lib/util');
const A = require('../views/admin');
const N = require('../lib/notify');

const ADMIN_PASSWORD = () => process.env.ADMIN_PASSWORD || 'jain2026';
const attempts = new Map(); // حماية بسيطة من تخمين كلمة السر

module.exports = function (router) {
  const flash = (req, msg, type = 'ok') => { req.session.flash = { msg, type }; req.saveSession(); };
  const takeFlash = (req) => { const f = req.session.flash; if (f) { delete req.session.flash; req.saveSession(); } return f; };

  // ---------- كلمة السر ----------
  // أول مرة: كلمة السر من متغير ADMIN_PASSWORD في Render.
  // بعد تغييرها من اللوحة: تُحفظ مشفّرة في قاعدة البيانات وتصبح هي المعتمدة.
  const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(String(pw), salt, 64).toString('hex');
  const samePw = (pw, stored) => {
    const [salt, hex] = String(stored).split(':');
    if (!salt || !hex) return false;
    const a = Buffer.from(hex, 'hex'), b = crypto.scryptSync(String(pw), salt, 64);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };
  async function checkPassword(pw) {
    const s = await getSettings();
    if (s.admin_password_hash) return samePw(pw, s.admin_password_hash);
    const given = Buffer.from(String(pw)), real = Buffer.from(ADMIN_PASSWORD());
    return given.length === real.length && crypto.timingSafeEqual(given, real);
  }
  const pwVersion = async () => (await getSettings()).admin_pw_ver || '0';

  // حماية كل صفحات اللوحة
  const auth = async (req, res, next) => {
    if (!req.session.admin) return res.redirect('/admin/login');
    // بعد تغيير كلمة السر، أي جهاز مسجّل بالكلمة القديمة يخرج تلقائياً
    if ((req.session.pv || '0') !== await pwVersion()) { req.session = {}; req.saveSession(); return res.redirect('/admin/login'); }
    if (req.method === 'POST') {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      if (origin && new URL(origin).host !== host) { res.writeHead(403); return res.end('Forbidden'); }
    }
    next();
  };
  const render = async (req, res, title, active, body) => {
    const newOrders = (await db.get(`SELECT COUNT(*) AS n FROM orders WHERE status = 'new'`)).n;
    res.html(A.layout({ title, active, body, flash: takeFlash(req), newOrders }));
  };

  // ---------- الدخول ----------
  router.get('/admin/login', (req, res) => {
    if (req.session.admin) return res.redirect('/admin');
    res.html(A.login({ error: req.query.e ? 'كلمة السر غير صحيحة' : req.query.w ? 'محاولات كثيرة — انتظري 10 دقائق' : '' }));
  });
  router.post('/admin/login', async (req, res) => {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const a = attempts.get(ip) || { n: 0, t: Date.now() };
    if (Date.now() - a.t > 10 * 60 * 1000) { a.n = 0; a.t = Date.now(); }
    if (a.n >= 8) return res.redirect('/admin/login?w=1');
    if (!(await checkPassword(req.body.password || ''))) { a.n++; attempts.set(ip, a); return res.redirect('/admin/login?e=1'); }
    attempts.delete(ip);
    req.session = { admin: true, pv: await pwVersion() }; req.saveSession();
    res.redirect('/admin');
  });
  router.post('/admin/logout', (req, res) => { req.session = {}; req.saveSession(); res.redirect('/admin/login'); });

  // ---------- تغيير كلمة السر ----------
  router.get('/admin/password', auth, async (req, res) => {
    await render(req, res, 'تغيير كلمة السر', 'password', A.password());
  });
  router.post('/admin/password', auth, async (req, res) => {
    const b = req.body;
    if (!(await checkPassword(b.current || ''))) { flash(req, 'كلمة السر الحالية غير صحيحة', 'err'); return res.redirect('/admin/password'); }
    const pw = String(b.new_password || '');
    if (pw.length < 8) { flash(req, 'كلمة السر الجديدة لازم تكون 8 حروف أو أرقام على الأقل', 'err'); return res.redirect('/admin/password'); }
    if (pw !== String(b.confirm || '')) { flash(req, 'كلمتا السر الجديدتان غير متطابقتين', 'err'); return res.redirect('/admin/password'); }
    const ver = Date.now().toString(36);
    await saveSettings({ admin_password_hash: hashPw(pw), admin_pw_ver: ver });
    req.session = { admin: true, pv: ver, flash: { msg: 'تم تغيير كلمة السر ✓ — أي جهاز ثاني مسجّل دخول بيطلع تلقائياً', type: 'ok' } };
    req.saveSession();
    res.redirect('/admin/password');
  });

  // ---------- الرئيسية / الإحصائيات ----------
  router.get('/admin', auth, async (req, res) => {
    const today = await db.get(`SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM orders WHERE date(created_at, '+2 hours') = date('now', '+2 hours') AND status != 'cancelled'`);
    const pending = await db.get(`SELECT COUNT(*) AS n FROM orders WHERE status = 'new'`);
    const sales = await db.get(`SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM orders WHERE status != 'cancelled'`);
    const delivered = await db.get(`SELECT COALESCE(SUM(total),0) AS t FROM orders WHERE status = 'delivered'`);
    const days = await db.all(`SELECT date(created_at, '+2 hours') AS d, COUNT(*) AS n, COALESCE(SUM(total),0) AS t FROM orders
      WHERE status != 'cancelled' AND date(created_at, '+2 hours') >= date('now', '+2 hours', '-13 days') GROUP BY d ORDER BY d`);
    const top = await db.all(`SELECT oi.name, SUM(oi.qty) AS q, SUM(oi.qty * oi.price) AS t FROM order_items oi JOIN orders o ON o.id = oi.order_id
      WHERE o.status != 'cancelled' GROUP BY oi.product_id, oi.name ORDER BY q DESC LIMIT 5`);
    const recent = await db.all('SELECT * FROM orders ORDER BY id DESC LIMIT 6');
    const low = await db.all('SELECT id, name, stock FROM products WHERE visible = 1 AND stock <= 3 ORDER BY stock LIMIT 6');
    const imgPending = (await db.get(PENDING_SQL.replace('SELECT id, size', 'SELECT COUNT(*) AS n'))).n;
    await render(req, res, 'الرئيسية', 'dash', A.dashboard({ today, pending, sales, delivered, days, top, recent, low, imgPending }));
  });

  // ---------- تحسين الصور القديمة ----------
  // الصور اللي ما عندهاش نسخة مصغّرة (اترفعت قبل التحديث)
  const PENDING_SQL = `SELECT id, size FROM media WHERE thumb IS NULL AND type LIKE 'image/%' AND type != 'image/gif'`;
  router.get('/admin/media/pending', auth, async (req, res) => {
    res.json(await db.all(PENDING_SQL + ' ORDER BY id'));
  });
  router.post('/admin/media/:id/optimize', auth, async (req, res) => {
    try {
      const full = req.files.find(f => f.field === 'full'), small = req.files.find(f => f.field === 'thumb');
      await optimize(Number(req.params.id), full, small);
      res.json({ ok: true });
    } catch (e) { res.json({ ok: false, error: e.message }, 400); }
  });

  // ---------- المنتجات ----------
  router.get('/admin/products', auth, async (req, res) => {
    const q = req.query.q || '';
    const products = await db.all(`SELECT p.*, c.name AS cat FROM products p LEFT JOIN categories c ON c.id = p.category_id
      ${q ? 'WHERE p.name LIKE ?' : ''} ORDER BY p.id DESC`, q ? [`%${q}%`] : []);
    await render(req, res, 'المنتجات', 'products', A.products({ products, q }));
  });
  router.get('/admin/products/new', auth, async (req, res) => {
    const cats = await db.all('SELECT * FROM categories ORDER BY sort');
    await render(req, res, 'منتج جديد', 'products', A.productForm({ p: { stock: 10, visible: 1, images: '[]' }, cats }));
  });
  router.get('/admin/products/:id', auth, async (req, res) => {
    const p = await db.get('SELECT * FROM products WHERE id = ?', [Number(req.params.id)]);
    if (!p) return res.redirect('/admin/products');
    const cats = await db.all('SELECT * FROM categories ORDER BY sort');
    await render(req, res, 'تعديل: ' + p.name, 'products', A.productForm({ p, cats }));
  });

  async function uniqueSlug(base, id) {
    let slug = slugify(base); let n = 1;
    while (await db.get('SELECT id FROM products WHERE slug = ? AND id != ?', [slug, id || 0])) slug = slugify(base) + '-' + (++n);
    return slug;
  }
  async function saveProduct(req, id) {
    const b = req.body;
    const keep = [].concat(b.keep_images || []).filter(Boolean);
    const added = await uploadMany(req.files, 'images');
    const images = keep.concat(added);
    let video = b.keep_video || '';
    const vfile = req.files.find(f => f.field === 'video');
    if (vfile) video = await upload(vfile);
    if (b.remove_video) video = '';
    const row = [
      String(b.name || '').trim(), await uniqueSlug(b.slug || b.name, id), b.description || '',
      Number(b.price) || 0, b.old_price ? Number(b.old_price) : null, b.category_id ? Number(b.category_id) : null,
      b.colors || '', b.sizes || '', parseInt(b.stock, 10) || 0, b.badge || '', JSON.stringify(images), video,
      b.visible ? 1 : 0, b.pinned ? 1 : 0, Number(b.cost) || 0,
      Number(b.price_nopack) > 0 && Number(b.price_nopack) < Number(b.price) ? Number(b.price_nopack) : null,
      packItems(b.pack_items).join(' + ')
    ];
    if (id) {
      await db.run(`UPDATE products SET name=?, slug=?, description=?, price=?, old_price=?, category_id=?, colors=?, sizes=?, stock=?, badge=?, images=?, video=?, visible=?, pinned=?, cost=?, price_nopack=?, pack_items=? WHERE id=?`, [...row, id]);
      return id;
    }
    const r = await db.run(`INSERT INTO products (name, slug, description, price, old_price, category_id, colors, sizes, stock, badge, images, video, visible, pinned, cost, price_nopack, pack_items) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, row);
    return r.lastId;
  }
  router.post('/admin/products/new', auth, async (req, res) => {
    if (!String(req.body.name || '').trim()) { flash(req, 'اكتبي اسم المنتج', 'err'); return res.redirect('/admin/products/new'); }
    try { await saveProduct(req); flash(req, 'تمت إضافة المنتج ✓'); }
    catch (e) { flash(req, e.message, 'err'); }
    res.redirect('/admin/products');
  });
  router.post('/admin/products/:id', auth, async (req, res) => {
    const id = Number(req.params.id);
    try { await saveProduct(req, id); flash(req, 'تم حفظ التعديلات ✓'); }
    catch (e) { flash(req, e.message, 'err'); }
    res.redirect('/admin/products/' + id);
  });
  router.post('/admin/products/:id/toggle', auth, async (req, res) => {
    await db.run('UPDATE products SET visible = 1 - visible WHERE id = ?', [Number(req.params.id)]);
    res.redirect('/admin/products');
  });
  router.post('/admin/products/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM products WHERE id = ?', [Number(req.params.id)]);
    flash(req, 'تم حذف المنتج'); res.redirect('/admin/products');
  });

  // ---------- التصنيفات ----------
  router.get('/admin/categories', auth, async (req, res) => {
    const cats = await db.all('SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS n FROM categories c ORDER BY sort, id');
    await render(req, res, 'التصنيفات', 'categories', A.categories({ cats }));
  });
  router.post('/admin/categories', auth, async (req, res) => {
    const b = req.body; if (!b.name) return res.redirect('/admin/categories');
    const img = req.files.length ? await upload(req.files[0]) : '';
    let slug = slugify(b.slug || b.name);
    if (await db.get('SELECT id FROM categories WHERE slug = ?', [slug])) slug += '-' + Date.now().toString(36).slice(-3);
    await db.run('INSERT INTO categories (name, slug, image, sort) VALUES (?,?,?,?)', [b.name, slug, img, Number(b.sort) || 0]);
    flash(req, 'تمت إضافة التصنيف ✓'); res.redirect('/admin/categories');
  });
  router.post('/admin/categories/:id', auth, async (req, res) => {
    const b = req.body; const id = Number(req.params.id);
    const cur = await db.get('SELECT * FROM categories WHERE id = ?', [id]);
    const img = req.files.length ? await upload(req.files[0]) : cur.image;
    await db.run('UPDATE categories SET name = ?, image = ?, sort = ? WHERE id = ?', [b.name || cur.name, img, Number(b.sort) || 0, id]);
    flash(req, 'تم الحفظ ✓'); res.redirect('/admin/categories');
  });
  router.post('/admin/categories/:id/delete', auth, async (req, res) => {
    const id = Number(req.params.id);
    await db.batch([{ sql: 'UPDATE products SET category_id = NULL WHERE category_id = ?', args: [id] }, { sql: 'DELETE FROM categories WHERE id = ?', args: [id] }]);
    flash(req, 'تم حذف التصنيف'); res.redirect('/admin/categories');
  });

  // ---------- الكروت والبوكسات ----------
  router.get('/admin/addons', auth, async (req, res) => {
    const items = await db.all('SELECT * FROM addons ORDER BY sort, id');
    await render(req, res, 'الكروت والبوكسات والباقات', 'addons', A.addons({ items }));
  });
  router.post('/admin/addons', auth, async (req, res) => {
    const b = req.body;
    if (!['card', 'box', 'pack'].includes(b.kind) || !String(b.name || '').trim()) return res.redirect('/admin/addons');
    try {
      // الباقات: عدة صور ومحتويات — الكروت والبوكسات: صورة واحدة
      const imgs = await uploadMany(req.files, b.kind === 'pack' ? 'images' : 'image');
      await db.run('INSERT INTO addons (kind, name, price, image, images, sort, items) VALUES (?,?,?,?,?,?,?)',
        [b.kind, String(b.name).trim().slice(0, 60), Math.max(0, Number(b.price) || 0), imgs[0] || '', JSON.stringify(b.kind === 'pack' ? imgs : []), Date.now() % 1000000, b.kind === 'pack' ? packItems(b.items).join(' + ') : '']);
      clearAddons(); flash(req, 'تمت الإضافة ✓');
    } catch (e) { flash(req, e.message, 'err'); }
    res.redirect('/admin/addons');
  });
  router.post('/admin/addons/:id', auth, async (req, res) => {
    const b = req.body; const id = Number(req.params.id);
    const cur = await db.get('SELECT * FROM addons WHERE id = ?', [id]);
    if (!cur) return res.redirect('/admin/addons');
    try {
      const isPack = cur.kind === 'pack';
      const imgs = isPack ? [].concat(b.keep_images || []).filter(Boolean).concat(await uploadMany(req.files, 'images')) : [];
      const img = isPack ? (imgs[0] || '') : (req.files.length ? await upload(req.files[0]) : cur.image);
      await db.run('UPDATE addons SET name = ?, price = ?, image = ?, images = ?, sort = ?, active = ?, items = ? WHERE id = ?',
        [String(b.name || cur.name).trim().slice(0, 60), Math.max(0, Number(b.price) || 0), img, JSON.stringify(imgs), Number(b.sort) || 0, b.active ? 1 : 0, isPack ? packItems(b.items).join(' + ') : '', id]);
      clearAddons(); flash(req, 'تم الحفظ ✓');
    } catch (e) { flash(req, e.message, 'err'); }
    res.redirect('/admin/addons');
  });
  router.post('/admin/addons/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM addons WHERE id = ?', [Number(req.params.id)]);
    clearAddons(); flash(req, 'تم الحذف'); res.redirect('/admin/addons');
  });

  // ---------- الطلبات ----------
  router.get('/admin/orders', auth, async (req, res) => {
    const st = req.query.status || ''; const q = req.query.q || '';
    const where = []; const args = [];
    if (st) { where.push('status = ?'); args.push(st); }
    if (q) { where.push('(code LIKE ? OR name LIKE ? OR phone LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    const office = req.query.office ? await db.get('SELECT * FROM offices WHERE id = ?', [Number(req.query.office)]) : null;
    if (office) { where.push('office_id = ?'); args.push(office.id); }
    const orders = await db.all(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) AS items FROM orders o ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 300`, args);
    const counts = Object.fromEntries((await db.all('SELECT status, COUNT(*) AS n FROM orders GROUP BY status')).map(r => [r.status, r.n]));
    await render(req, res, 'الطلبات', 'orders', A.orders({ orders, st, q, counts, office }));
  });
  router.get('/admin/orders/:id', auth, async (req, res) => {
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
    if (!order) return res.redirect('/admin/orders');
    const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    const offices = await db.all('SELECT * FROM offices WHERE active = 1 ORDER BY name');
    const s = await getSettings();
    // اقتراح المكتب حسب مدينة الزبونة
    const suggested = offices.find(o => String(o.cities || '').split(',').map(x => x.trim()).includes(order.city)) || offices[0];
    let links = null;
    if (order.office_id) {
      const office = await db.get('SELECT * FROM offices WHERE id = ?', [order.office_id]) || { name: order.office_name, phone: '' };
      links = {
        office: office.phone ? N.waLink(office.phone, N.officeMessage(order, items, s)) : '',
        owner: s.owner_whatsapp ? N.waLink(s.owner_whatsapp, N.ownerShippedMessage(order, items, s, office)) : '',
        officeName: office.name, auto: req.query.auto || ''
      };
    }
    await render(req, res, 'طلب ' + order.code, 'orders', A.order({ order, items, offices, suggested, links, ownerSet: !!s.owner_whatsapp }));
  });
  router.get('/admin/orders/:id/invoice', auth, async (req, res) => {
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
    if (!order) return res.redirect('/admin/orders');
    const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    res.html(A.invoice({ order, items, s: await getSettings() }));
  });
  router.post('/admin/orders/:id/status', auth, async (req, res) => {
    const id = Number(req.params.id); const to = req.body.status;
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [id]);
    if (order && STATUSES[to] && order.status !== to) {
      const items = await db.all('SELECT product_id, qty FROM order_items WHERE order_id = ?', [id]);
      const stmts = [{ sql: 'UPDATE orders SET status = ? WHERE id = ?', args: [to, id] }];
      if (to === 'delivered') stmts.push({ sql: "UPDATE orders SET delivered_at = CURRENT_TIMESTAMP WHERE id = ?", args: [id] });
      if (to === 'shipped' && !order.shipped_at) stmts.push({ sql: "UPDATE orders SET shipped_at = CURRENT_TIMESTAMP WHERE id = ?", args: [id] });
      // إرجاع الكمية للمخزون عند الإلغاء، وخصمها إذا رجع الطلب من الإلغاء
      if (to === 'cancelled') items.forEach(i => stmts.push({ sql: 'UPDATE products SET stock = stock + ?, sold = MAX(0, sold - ?) WHERE id = ?', args: [i.qty, i.qty, i.product_id] }));
      if (order.status === 'cancelled') items.forEach(i => stmts.push({ sql: 'UPDATE products SET stock = MAX(0, stock - ?), sold = sold + ? WHERE id = ?', args: [i.qty, i.qty, i.product_id] }));
      await db.batch(stmts);
      flash(req, 'تم تحديث الحالة: ' + STATUSES[to].label);
    }
    res.redirect(req.body.back || '/admin/orders/' + id);
  });
  router.post('/admin/orders/:id/delete', auth, async (req, res) => {
    const id = Number(req.params.id);
    await db.batch([{ sql: 'DELETE FROM order_items WHERE order_id = ?', args: [id] }, { sql: 'DELETE FROM orders WHERE id = ?', args: [id] }]);
    flash(req, 'تم حذف الطلب'); res.redirect('/admin/orders');
  });

  // ---------- تسليم الطلب لمكتب التوصيل ----------
  router.post('/admin/orders/:id/ship', auth, async (req, res) => {
    const id = Number(req.params.id);
    const order = await db.get('SELECT * FROM orders WHERE id = ?', [id]);
    const office = await db.get('SELECT * FROM offices WHERE id = ?', [Number(req.body.office_id)]);
    if (!order || !office) { flash(req, 'اختاري مكتب التوصيل أولاً', 'err'); return res.redirect('/admin/orders/' + id); }
    if (order.status === 'cancelled') { flash(req, 'هذا الطلب ملغي', 'err'); return res.redirect('/admin/orders/' + id); }
    await db.run(`UPDATE orders SET status = CASE WHEN status = 'delivered' THEN status ELSE 'shipped' END, office_id = ?, office_name = ?, shipped_at = COALESCE(shipped_at, CURRENT_TIMESTAMP) WHERE id = ?`, [office.id, office.name, id]);
    const fresh = await db.get('SELECT * FROM orders WHERE id = ?', [id]);
    const items = await db.all('SELECT * FROM order_items WHERE order_id = ?', [id]);
    const s = await getSettings();
    // إرسال تلقائي إذا كانت المفاتيح موجودة
    const [a, b] = await Promise.all([
      N.sendAuto(office.phone, office.callmebot_key, N.officeMessage(fresh, items, s)),
      N.sendAuto(s.owner_whatsapp, s.owner_callmebot_key, N.ownerShippedMessage(fresh, items, s, office))
    ]);
    const auto = (a.sent ? 'o' : '') + (b.sent ? 'm' : '');
    flash(req, `تم تسليم الطلب إلى: ${office.name} ✓`);
    res.redirect(`/admin/orders/${id}?auto=${auto}`);
  });

  // ---------- مكاتب التوصيل والإشعارات ----------
  router.get('/admin/offices', auth, async (req, res) => {
    const offices = await db.all(`SELECT f.*, (SELECT COUNT(*) FROM orders o WHERE o.office_id = f.id) AS n,
      (SELECT COUNT(*) FROM orders o WHERE o.office_id = f.id AND o.status = 'shipped') AS pending_n,
      (SELECT COALESCE(SUM(total),0) FROM orders o WHERE o.office_id = f.id AND o.status = 'shipped') AS pending_t
      FROM offices f ORDER BY f.active DESC, f.name`);
    const cities = await db.all('SELECT name, fee, active FROM cities ORDER BY active DESC, sort, name');
    await render(req, res, 'مكاتب التوصيل والإشعارات', 'offices', A.offices({ offices, cities, s: await getSettings() }));
  });
  // المدن المختارة + أي مدن جديدة مكتوبة في خانة "مدن أخرى" (تُضاف لقائمة التوصيل تلقائياً)
  async function officeCities(req) {
    const b = req.body;
    const picked = [].concat(b.cities || []).map(x => String(x).trim()).filter(Boolean);
    const typed = String(b.new_cities || '').split(/[,،\n]+/).map(x => x.trim()).filter(x => x.length > 1 && x.length < 40);
    const fee = Number(b.new_fee);
    const existing = new Map((await db.all('SELECT id, name, active FROM cities')).map(c => [c.name, c]));
    const stmts = []; let added = 0, activated = 0;
    for (const name of typed) {
      if (existing.has(name)) { picked.push(name); continue; }
      stmts.push({ sql: 'INSERT INTO cities (name, fee, active, sort) VALUES (?,?,?,?)', args: [name, fee > 0 ? fee : 0, fee > 0 ? 1 : 0, 500] });
      existing.set(name, { active: fee > 0 ? 1 : 0 }); picked.push(name); added++;
    }
    // أي مدينة موقوفة تختاريها للمكتب تتفعّل (بسعرها الحالي)
    for (const name of picked) {
      const c = existing.get(name);
      if (c && c.id && !c.active) { stmts.push({ sql: 'UPDATE cities SET active = 1 WHERE id = ?', args: [c.id] }); activated++; }
    }
    if (stmts.length) await db.batch(stmts);
    const notes = [];
    if (added) notes.push(fee > 0 ? `أُضيفت ${added} مدينة جديدة بسعر توصيل ${fee} د.ل` : `أُضيفت ${added} مدينة جديدة لكنها موقوفة — حطي سعر التوصيل وفعّليها من صفحة المدن`);
    if (activated) notes.push(`تفعّلت ${activated} مدينة بأسعار مبدئية — راجعي أسعارها في صفحة المدن`);
    return { list: [...new Set(picked)].join(','), notes };
  }
  const officeRow = (b, cities) => [String(b.name || '').trim(), String(b.phone || '').trim(), cities, String(b.callmebot_key || '').trim()];
  router.post('/admin/offices', auth, async (req, res) => {
    if (!String(req.body.name || '').trim()) { flash(req, 'اكتبي اسم المكتب', 'err'); return res.redirect('/admin/offices'); }
    const c = await officeCities(req);
    await db.run('INSERT INTO offices (name, phone, cities, callmebot_key) VALUES (?,?,?,?)', officeRow(req.body, c.list));
    flash(req, ['تمت إضافة المكتب ✓', ...c.notes].join(' — ')); res.redirect('/admin/offices');
  });
  router.post('/admin/offices/:id', auth, async (req, res) => {
    const c = await officeCities(req);
    await db.run('UPDATE offices SET name = ?, phone = ?, cities = ?, callmebot_key = ?, active = ? WHERE id = ?', [...officeRow(req.body, c.list), req.body.active ? 1 : 0, Number(req.params.id)]);
    flash(req, ['تم حفظ المكتب ✓', ...c.notes].join(' — ')); res.redirect('/admin/offices');
  });
  router.post('/admin/offices/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM offices WHERE id = ?', [Number(req.params.id)]);
    flash(req, 'تم حذف المكتب'); res.redirect('/admin/offices');
  });
  router.post('/admin/offices/:id/test', auth, async (req, res) => {
    const o = await db.get('SELECT * FROM offices WHERE id = ?', [Number(req.params.id)]);
    const r = o ? await N.sendAuto(o.phone, o.callmebot_key, `رسالة تجربة من متجر ${(await getSettings()).store_name} ✅`) : { sent: false };
    flash(req, r.sent ? 'وصلت رسالة التجربة للمكتب ✓' : 'ما وصلت الرسالة — تأكدي من الرقم والمفتاح', r.sent ? 'ok' : 'err');
    res.redirect('/admin/offices');
  });
  router.post('/admin/notify', auth, async (req, res) => {
    const b = req.body;
    await saveSettings({ owner_whatsapp: String(b.owner_whatsapp || '').trim(), owner_callmebot_key: String(b.owner_callmebot_key || '').trim(), notify_new_order: b.notify_new_order ? '1' : '0' });
    if (b.test) {
      const s = await getSettings();
      const r = await N.sendAuto(s.owner_whatsapp, s.owner_callmebot_key, `رسالة تجربة من متجر ${s.store_name} ✅ الإشعارات شغالة`);
      flash(req, r.sent ? 'تم الحفظ ووصلتك رسالة التجربة ✓' : 'تم الحفظ، لكن ما وصلت رسالة التجربة — تأكدي من الرقم والمفتاح', r.sent ? 'ok' : 'err');
    } else flash(req, 'تم حفظ الإشعارات ✓');
    res.redirect('/admin/offices');
  });

  // ---------- الأرباح ----------
  function periodRange(q) {
    const today = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10); // توقيت ليبيا
    const addDays = (d, n) => new Date(Date.parse(d) + n * 86400e3).toISOString().slice(0, 10);
    const p = q.period || 'month';
    if (p === 'today') return { p, from: today, to: today };
    if (p === 'week') return { p, from: addDays(today, -6), to: today };
    if (p === 'last') { const f = new Date(today); f.setUTCDate(1); const to = addDays(f.toISOString().slice(0, 10), -1); return { p, from: to.slice(0, 8) + '01', to }; }
    if (p === 'all') return { p, from: '2000-01-01', to: today };
    if (p === 'custom' && /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') && /^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) return { p, from: q.from, to: q.to };
    return { p: 'month', from: today.slice(0, 8) + '01', to: today };
  }
  router.get('/admin/profits', auth, async (req, res) => {
    const r = periodRange(req.query);
    // المحقق = طلبات تم توصيلها. المتوقع = طلبات مؤكدة/قيد التجهيز/مشحونة لم تُحصّل بعد
    const sumFor = async (statuses) => {
      const ph = statuses.map(() => '?').join(',');
      const row = await db.get(`SELECT COUNT(DISTINCT o.id) AS n,
          COALESCE(SUM(oi.price * oi.qty), 0) AS items,
          COALESCE(SUM(oi.qty * COALESCE(NULLIF(oi.cost, 0), p.cost, 0)), 0) AS cost
        FROM orders o JOIN order_items oi ON oi.order_id = o.id LEFT JOIN products p ON p.id = oi.product_id
        WHERE o.status IN (${ph}) AND date(o.created_at, '+2 hours') BETWEEN ? AND ?`, [...statuses, r.from, r.to]);
      const extra = await db.get(`SELECT COALESCE(SUM(subtotal),0) AS sub, COALESCE(SUM(discount),0) AS disc, COALESCE(SUM(delivery),0) AS del, COALESCE(SUM(total),0) AS total
        FROM orders WHERE status IN (${ph}) AND date(created_at, '+2 hours') BETWEEN ? AND ?`, [...statuses, r.from, r.to]);
      const revenue = extra.sub - extra.disc; // بدون التوصيل لأنه للمكتب
      return { n: row.n, revenue, cost: row.cost, gross: revenue - row.cost, discount: extra.disc, delivery: extra.del, collected: extra.total };
    };
    const done = await sumFor(['delivered']);
    const expected = await sumFor(['confirmed', 'preparing', 'shipped']);
    const expenses = await db.all('SELECT * FROM expenses WHERE day BETWEEN ? AND ? ORDER BY day DESC, id DESC', [r.from, r.to]);
    const expTotal = expenses.reduce((a, e) => a + e.amount, 0);
    const perProduct = await db.all(`SELECT oi.name, SUM(oi.qty) AS q, SUM(oi.price * oi.qty) AS rev,
        SUM(oi.qty * COALESCE(NULLIF(oi.cost, 0), p.cost, 0)) AS cost,
        SUM(CASE WHEN COALESCE(NULLIF(oi.cost, 0), p.cost, 0) = 0 THEN 1 ELSE 0 END) AS nocost
      FROM orders o JOIN order_items oi ON oi.order_id = o.id LEFT JOIN products p ON p.id = oi.product_id
      WHERE o.status = 'delivered' AND date(o.created_at, '+2 hours') BETWEEN ? AND ?
      GROUP BY oi.product_id, oi.name ORDER BY (SUM(oi.price * oi.qty) - SUM(oi.qty * COALESCE(NULLIF(oi.cost, 0), p.cost, 0))) DESC`, [r.from, r.to]);
    const days = await db.all(`SELECT date(o.created_at, '+2 hours') AS d,
        SUM(oi.price * oi.qty) - SUM(oi.qty * COALESCE(NULLIF(oi.cost, 0), p.cost, 0)) AS g
      FROM orders o JOIN order_items oi ON oi.order_id = o.id LEFT JOIN products p ON p.id = oi.product_id
      WHERE o.status = 'delivered' AND date(o.created_at, '+2 hours') BETWEEN ? AND ? GROUP BY d ORDER BY d`, [r.from, r.to]);
    const noCost = await db.all('SELECT id, name FROM products WHERE COALESCE(cost, 0) = 0 ORDER BY name');
    await render(req, res, 'الأرباح', 'profits', A.profits({ r, done, expected, expenses, expTotal, perProduct, days, noCost }));
  });
  router.post('/admin/expenses', auth, async (req, res) => {
    const b = req.body; const amount = Number(b.amount);
    const back = '/admin/profits' + (b.back || '');
    if (!String(b.title || '').trim() || !(amount > 0)) { flash(req, 'اكتبي وصف المصروف والمبلغ', 'err'); return res.redirect(back); }
    const day = /^\d{4}-\d{2}-\d{2}$/.test(b.day || '') ? b.day : new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
    await db.run('INSERT INTO expenses (title, amount, day) VALUES (?,?,?)', [b.title.trim(), amount, day]);
    flash(req, 'تمت إضافة المصروف ✓'); res.redirect(back);
  });
  router.post('/admin/expenses/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM expenses WHERE id = ?', [Number(req.params.id)]);
    flash(req, 'تم حذف المصروف'); res.redirect('/admin/profits' + (req.body.back || ''));
  });

  // ---------- المدن والتوصيل ----------
  router.get('/admin/cities', auth, async (req, res) => {
    const cities = await db.all('SELECT * FROM cities ORDER BY active DESC, sort, name');
    await render(req, res, 'المدن والتوصيل', 'cities', A.cities({ cities }));
  });
  router.post('/admin/cities', auth, async (req, res) => {
    const b = req.body;
    if (b.name) await db.run('INSERT INTO cities (name, fee, sort) VALUES (?,?,?)', [b.name.trim(), Number(b.fee) || 0, 999]);
    flash(req, 'تمت إضافة المدينة ✓'); res.redirect('/admin/cities');
  });
  router.post('/admin/cities/save', auth, async (req, res) => {
    const ids = [].concat(req.body.id || []);
    const stmts = ids.map((id, i) => ({
      sql: 'UPDATE cities SET fee = ?, active = ?, sort = ? WHERE id = ?',
      args: [Number([].concat(req.body.fee)[i]) || 0, [].concat(req.body.active || []).includes(String(id)) ? 1 : 0, i, Number(id)]
    }));
    if (stmts.length) await db.batch(stmts);
    flash(req, 'تم حفظ أسعار التوصيل ✓'); res.redirect('/admin/cities');
  });
  router.post('/admin/cities/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM cities WHERE id = ?', [Number(req.params.id)]);
    flash(req, 'تم حذف المدينة'); res.redirect('/admin/cities');
  });

  // ---------- محتوى الموقع ----------
  router.get('/admin/content', auth, async (req, res) => {
    const s = await getSettings();
    const products = await db.all('SELECT id, name FROM products ORDER BY name');
    await render(req, res, 'محتوى الموقع', 'content', A.content({ s, products }));
  });
  router.post('/admin/content', auth, async (req, res) => {
    const b = req.body; const out = {};
    for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in b) out[k] = String(b[k]);
    if ('pack_text' in b) out.pack_text = packItems(b.pack_text).join(' + ');
    out.prize_enabled = b.prize_enabled ? '1' : '0';
    try {
      for (const f of req.files) if (['hero_image', 'prize_image', 'logo_image'].includes(f.field)) out[f.field] = await upload(f);
      for (const k of ['prize_image']) if (b['remove_' + k]) out[k] = '';
      await saveSettings(out); flash(req, 'تم حفظ المحتوى ✓');
    } catch (e) { flash(req, e.message, 'err'); }
    res.redirect('/admin/content');
  });

  // ---------- تصوير الزبائن ----------
  router.get('/admin/photos', auth, async (req, res) => {
    await render(req, res, 'تصوير زبائن', 'photos', A.photos({ photos: await db.all('SELECT * FROM customer_photos ORDER BY id DESC') }));
  });
  router.post('/admin/photos', auth, async (req, res) => {
    try {
      const urls = await uploadMany(req.files);
      if (urls.length) await db.batch(urls.map(u => ({ sql: 'INSERT INTO customer_photos (image, caption) VALUES (?,?)', args: [u, req.body.caption || ''] })));
      flash(req, `تمت إضافة ${urls.length} صورة ✓`);
    } catch (e) { flash(req, e.message, 'err'); }
    res.redirect('/admin/photos');
  });
  router.post('/admin/photos/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM customer_photos WHERE id = ?', [Number(req.params.id)]);
    flash(req, 'تم الحذف'); res.redirect('/admin/photos');
  });

  // ---------- آراء الزبونات ----------
  router.get('/admin/reviews', auth, async (req, res) => {
    await render(req, res, 'آراء الزبونات', 'reviews', A.reviews({ reviews: await db.all('SELECT * FROM testimonials ORDER BY id DESC') }));
  });
  router.post('/admin/reviews', auth, async (req, res) => {
    const b = req.body;
    try {
      const img = req.files.length ? await upload(req.files[0]) : '';
      if (b.text || img) await db.run('INSERT INTO testimonials (name, city, text, rating, image) VALUES (?,?,?,?,?)', [b.name || 'زبونة', b.city || '', b.text || '', Number(b.rating) || 5, img]);
      flash(req, 'تمت إضافة الرأي ✓');
    } catch (e) { flash(req, e.message, 'err'); }
    res.redirect('/admin/reviews');
  });
  router.post('/admin/reviews/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM testimonials WHERE id = ?', [Number(req.params.id)]);
    flash(req, 'تم الحذف'); res.redirect('/admin/reviews');
  });

  // ---------- أكواد الخصم ----------
  router.get('/admin/coupons', auth, async (req, res) => {
    await render(req, res, 'أكواد الخصم', 'coupons', A.coupons({ coupons: await db.all('SELECT * FROM coupons ORDER BY id DESC') }));
  });
  router.post('/admin/coupons', auth, async (req, res) => {
    const b = req.body; const code = String(b.code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!code || !(Number(b.value) > 0)) { flash(req, 'اكتبي الكود وقيمة الخصم', 'err'); return res.redirect('/admin/coupons'); }
    if (await db.get('SELECT id FROM coupons WHERE code = ?', [code])) { flash(req, 'هذا الكود موجود مسبقاً', 'err'); return res.redirect('/admin/coupons'); }
    await db.run('INSERT INTO coupons (code, type, value, expires, max_uses) VALUES (?,?,?,?,?)', [code, b.type === 'fixed' ? 'fixed' : 'percent', Number(b.value), b.expires || null, b.max_uses ? Number(b.max_uses) : null]);
    flash(req, 'تمت إضافة الكود ✓'); res.redirect('/admin/coupons');
  });
  router.post('/admin/coupons/:id/toggle', auth, async (req, res) => {
    await db.run('UPDATE coupons SET active = 1 - active WHERE id = ?', [Number(req.params.id)]); res.redirect('/admin/coupons');
  });
  router.post('/admin/coupons/:id/delete', auth, async (req, res) => {
    await db.run('DELETE FROM coupons WHERE id = ?', [Number(req.params.id)]);
    flash(req, 'تم حذف الكود'); res.redirect('/admin/coupons');
  });
};
