// ===============================================
// رفع الصور
// الصور تُحفظ داخل قاعدة البيانات نفسها (Turso على Render، أو local.db على جهازك)
// لذلك لا تنمسح أبداً عند إعادة تشغيل Render، ولا تحتاج أي خدمة خارجية.
// لوحة التحكم تصغّر الصور تلقائياً قبل الرفع حتى تبقى خفيفة وسريعة.
// ===============================================
const { db } = require('./db');

const ALLOWED = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const MAX_IMAGE_MB = 4;
const MAX_VIDEO_MB = 8;

// يرفع ملفاً واحداً ويرجع رابطه
async function upload(file) {
  if (!ALLOWED[file.type]) throw new Error('نوع الملف غير مدعوم: ' + file.filename);
  const isVideo = file.type.startsWith('video/');
  const max = isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB;
  if (file.data.length > max * 1024 * 1024) {
    throw new Error(isVideo
      ? `الفيديو ${file.filename} أكبر من ${max} ميغا — قصّريه أو اضغطيه قبل الرفع`
      : `الصورة ${file.filename} أكبر من ${max} ميغا`);
  }
  const t = validThumb(file.thumb);
  const r = await db.run('INSERT INTO media (type, data, size, thumb, thumb_type) VALUES (?,?,?,?,?)',
    [file.type, file.data.toString('base64'), file.data.length, t ? t.data.toString('base64') : null, t ? t.type : null]);
  return `/media/${r.lastId}.${ALLOWED[file.type]}`;
}

// النسخة المصغّرة لازم تكون صورة وخفيفة
function validThumb(t) {
  return t && /^image\/(jpeg|webp|png)$/.test(t.type) && t.data.length <= 400 * 1024 ? t : null;
}

// تحسين صورة قديمة: نسخة مصغّرة + (اختياري) نسخة كبيرة أخف من الحالية
async function optimize(id, full, small) {
  const t = validThumb(small);
  if (!t) throw new Error('الصورة المصغّرة غير صالحة');
  const row = await db.get('SELECT size FROM media WHERE id = ?', [id]);
  if (!row) throw new Error('الصورة غير موجودة');
  if (full && /^image\/(jpeg|webp|png)$/.test(full.type) && full.data.length < (row.size || Infinity)) {
    await db.run('UPDATE media SET data = ?, type = ?, size = ?, thumb = ?, thumb_type = ? WHERE id = ?',
      [full.data.toString('base64'), full.type, full.data.length, t.data.toString('base64'), t.type, id]);
  } else {
    await db.run('UPDATE media SET thumb = ?, thumb_type = ? WHERE id = ?', [t.data.toString('base64'), t.type, id]);
  }
  noThumb.delete(id);
  for (const k of [id + 'f', id + 't']) dropCache(k);
}

async function uploadMany(files, field) {
  const out = [];
  for (const f of files.filter(f => !field || f.field === field)) out.push(await upload(f));
  return out;
}

// ---------- عرض الصور ----------
// ذاكرة مؤقتة حتى لا نطلب نفس الصورة من قاعدة البيانات كل مرة
const cache = new Map(); let cacheBytes = 0;
const CACHE_LIMIT = 60 * 1024 * 1024;

function dropCache(k) { const v = cache.get(k); if (v) { cache.delete(k); cacheBytes -= v.buf.length; } }

// small = true: يرجع النسخة المصغّرة إذا موجودة، وإلا الأصلية
const noThumb = new Set(); // صور قديمة ما تجهزتلهاش مصغّرة لسه
function hit(k) { const m = cache.get(k); if (m) { cache.delete(k); cache.set(k, m); } return m; }
async function getMedia(id, small) {
  const m0 = small ? (hit(id + 't') || (noThumb.has(id) && hit(id + 'f'))) : hit(id + 'f');
  if (m0) return m0;
  const row = small
    ? await db.get('SELECT CASE WHEN thumb IS NOT NULL THEN thumb_type ELSE type END AS type, COALESCE(thumb, data) AS data, thumb IS NOT NULL AS small FROM media WHERE id = ?', [id])
    : await db.get('SELECT type, data, 0 AS small FROM media WHERE id = ?', [id]);
  if (!row) return null;
  const m = { type: row.type, buf: Buffer.from(row.data, 'base64'), small: !!row.small };
  if (small && !m.small) noThumb.add(id);
  remember(id + (m.small ? 't' : 'f'), m);
  return m;
}

function remember(key, m) {
  if (cache.has(key)) return;
  cache.set(key, m); cacheBytes += m.buf.length;
  while (cacheBytes > CACHE_LIMIT && cache.size > 1) {
    const [k, v] = cache.entries().next().value; cache.delete(k); cacheBytes -= v.buf.length;
  }
}

// بعد تشغيل السيرفر: نحمّلو كل الصور المصغّرة للذاكرة مرة وحدة،
// حتى أول زبون بعد إعادة التشغيل ما يستناش الصور من قاعدة البيانات وحدة وحدة
async function warmThumbs() {
  let last = 0;
  for (;;) {
    const rows = await db.all('SELECT id, thumb_type AS type, thumb AS data FROM media WHERE thumb IS NOT NULL AND id > ? ORDER BY id LIMIT 40', [last]);
    if (!rows.length) break;
    for (const r of rows) { remember(r.id + 't', { type: r.type, buf: Buffer.from(r.data, 'base64'), small: true }); last = r.id; }
    if (cacheBytes > CACHE_LIMIT * 0.6) break;
  }
}

async function serveMedia(req, res) {
  const id = Number(String(req.path.split('/').pop()).split('.')[0]);
  const wantSmall = req.query && 't' in req.query;
  const m = id > 0 ? await getMedia(id, wantSmall) : null;
  if (!m) { res.writeHead(404); return res.end(); }
  const etag = `"m${id}${m.small ? 't' : ''}-${m.buf.length}"`;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
  // المصغّرة اللي ما تجهزتش لسه نخزنها يوم واحد بس، حتى تتبدل بعد التحسين
  const cc = wantSmall && !m.small ? 'public, max-age=86400' : 'public, max-age=31536000, immutable';
  const headers = { 'Content-Type': m.type, 'Cache-Control': cc, ETag: etag, 'Accept-Ranges': 'bytes' };
  // دعم تشغيل الفيديو على الآيفون (طلبات Range)
  const range = req.headers.range && req.headers.range.match(/bytes=(\d*)-(\d*)/);
  if (range) {
    const size = m.buf.length;
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    return res.end(m.buf.subarray(start, end + 1));
  }
  res.writeHead(200, { ...headers, 'Content-Length': m.buf.length });
  res.end(m.buf);
}

module.exports = { upload, uploadMany, serveMedia, optimize, warmThumbs, MAX_VIDEO_MB };
