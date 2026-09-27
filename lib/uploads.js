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
  const r = await db.run('INSERT INTO media (type, data, size) VALUES (?,?,?)', [file.type, file.data.toString('base64'), file.data.length]);
  return `/media/${r.lastId}.${ALLOWED[file.type]}`;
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

async function getMedia(id) {
  if (cache.has(id)) { const m = cache.get(id); cache.delete(id); cache.set(id, m); return m; }
  const row = await db.get('SELECT type, data FROM media WHERE id = ?', [id]);
  if (!row) return null;
  const m = { type: row.type, buf: Buffer.from(row.data, 'base64') };
  cache.set(id, m); cacheBytes += m.buf.length;
  while (cacheBytes > CACHE_LIMIT && cache.size > 1) {
    const [k, v] = cache.entries().next().value; cache.delete(k); cacheBytes -= v.buf.length;
  }
  return m;
}

async function serveMedia(req, res) {
  const id = Number(String(req.path.split('/').pop()).split('.')[0]);
  const m = id > 0 ? await getMedia(id) : null;
  if (!m) { res.writeHead(404); return res.end(); }
  const etag = `"m${id}"`;
  if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
  const headers = { 'Content-Type': m.type, 'Cache-Control': 'public, max-age=31536000, immutable', ETag: etag, 'Accept-Ranges': 'bytes' };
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

module.exports = { upload, uploadMany, serveMedia, MAX_VIDEO_MB };
