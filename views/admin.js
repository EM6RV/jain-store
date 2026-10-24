// صفحات لوحة التحكم
const { thumb, h, money, parseImages, packItems, STATUSES, fmtDate, waLink } = require('../lib/util');

// محرّر محتويات الباكج: تضيفي وتشيلي العناصر بنفسك
const PACK_SUGGEST = ['علبة', 'كيس هدية', 'كرت', 'بلونة', 'ستيكر', 'قماشة تلميع', 'وردة', 'شوكولاتة', 'شمعة', 'عطر صغير', 'شريطة'];
function packEditor(name, value, placeholder) {
  const items = packItems(value);
  return `<div class="pack-editor" data-pack-editor>
    <input type="hidden" name="${name}" value="${h(items.join(' + '))}">
    <div class="pack-chips" data-chips>${items.map(i => `<span class="pack-chip">${h(i)}<button type="button" data-chip-del aria-label="حذف">✕</button></span>`).join('')}</div>
    <p class="muted pack-empty" data-chips-empty ${items.length ? 'hidden' : ''}>${h(placeholder)}</p>
    <div class="pack-add"><input type="text" placeholder="اكتبي عنصر، مثلاً: بلونة" list="pack-suggest" data-pack-input maxlength="40"><button type="button" class="btn sm" data-pack-add>+ إضافة</button></div>
    <div class="pack-quick">${PACK_SUGGEST.map(x => `<button type="button" data-pack-quick="${h(x)}">+ ${h(x)}</button>`).join('')}</div>
  </div>`;
}

const NAV = [
  ['dash', '/admin', '📊', 'الرئيسية'], ['orders', '/admin/orders', '🧾', 'الطلبات'], ['profits', '/admin/profits', '💰', 'الأرباح'], ['products', '/admin/products', '💍', 'المنتجات'],
  ['categories', '/admin/categories', '🗂️', 'التصنيفات'], ['addons', '/admin/addons', '💌', 'الكروت والبوكسات والباقات'], ['cities', '/admin/cities', '🚚', 'المدن والتوصيل'], ['content', '/admin/content', '✏️', 'محتوى الموقع'],
  ['photos', '/admin/photos', '📸', 'تصوير زبائن'], ['reviews', '/admin/reviews', '💬', 'آراء الزبونات'], ['coupons', '/admin/coupons', '🏷️', 'أكواد الخصم'],
  ['offices', '/admin/offices', '📦', 'مكاتب التوصيل والإشعارات'], ['password', '/admin/password', '🔑', 'تغيير كلمة السر']
];

const head = (title) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(title)} | لوحة JAIN</title><meta name="robots" content="noindex">
<link rel="icon" href="/images/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/admin.css?v=6"></head>`;

const statusBadge = (st) => `<span class="status" style="--c:${(STATUSES[st] || {}).color || '#999'}">${(STATUSES[st] || {}).label || h(st)}</span>`;

function layout({ title, active, body, flash, newOrders }) {
  return `${head(title)}<body>
<aside class="side" id="side">
  <a href="/admin" class="side-logo"><img src="/images/logo.png" alt="JAIN" height="44"><span>لوحة التحكم</span></a>
  <nav>${NAV.map(([k, u, i, t]) => `<a href="${u}" class="${active === k ? 'on' : ''}"><span>${i}</span>${t}${k === 'orders' && newOrders ? `<b class="pill">${newOrders}</b>` : ''}</a>`).join('')}</nav>
  <div class="side-foot">
    <a href="/" target="_blank">🛍️ عرض المتجر</a>
    <form method="post" action="/admin/logout"><button>🚪 تسجيل الخروج</button></form>
  </div>
</aside>
<div class="main">
  <header class="top"><button class="menu-btn" data-toggle-side aria-label="القائمة">☰</button><h1>${h(title)}</h1></header>
  ${flash ? `<div class="flash ${flash.type === 'err' ? 'err' : ''}">${h(flash.msg)}</div>` : ''}
  <div class="content">${body}</div>
</div>
<div class="side-overlay" data-toggle-side></div>
<script src="/js/admin.js?v=6" defer></script>
</body></html>`;
}

function login({ error }) {
  return `${head('تسجيل الدخول')}<body class="login-body">
<form class="login" method="post" action="/admin/login">
  <img src="/images/logo.png" alt="JAIN" width="180">
  <h1>لوحة التحكم</h1>
  ${error ? `<p class="flash err">${h(error)}</p>` : ''}
  <label>كلمة السر<input type="password" name="password" required autofocus autocomplete="current-password"></label>
  <button class="btn">دخول</button>
  <a href="/" class="muted">← الرجوع للمتجر</a>
</form></body></html>`;
}

// ---------- الإحصائيات ----------
function dashboard({ today, pending, sales, delivered, days, top, recent, low, imgPending }) {
  // تعبئة آخر 14 يوم
  const map = Object.fromEntries(days.map(d => [d.d, d]));
  const series = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() + 2 * 3600e3 - i * 86400e3).toISOString().slice(0, 10);
    series.push({ d, n: map[d] ? map[d].n : 0, t: map[d] ? map[d].t : 0 });
  }
  const max = Math.max(1, ...series.map(x => x.t));
  return `
${imgPending ? `<div data-optimize="auto" style="background:#fff;border:1px solid #f3d6e0;border-radius:14px;padding:14px 16px;margin-bottom:16px">
  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">
    <div><b>⚡ تحسين صور المتجر</b><div class="muted" data-opt-msg style="font-size:13px;margin-top:4px">فيه ${imgPending} صورة قديمة نجهزولها نسخ مصغّرة باش الموقع يولّي أسرع ويستهلك أقل — خلّي الصفحة مفتوحة لين يكمل</div></div>
    <button type="button" class="btn btn-sm">ابدئي التحسين</button>
  </div>
  <div style="height:6px;background:#f6e6ec;border-radius:9px;margin-top:10px;overflow:hidden"><i data-opt-bar style="display:block;height:100%;width:0;background:#d6457a;transition:width .3s"></i></div>
</div>` : ''}
<div class="stats">
  <div class="stat"><span>طلبات اليوم</span><b>${today.n}</b><small>${money(today.t)}</small></div>
  <div class="stat hi"><span>طلبات جديدة تنتظرك</span><b>${pending.n}</b><a href="/admin/orders?status=new">عرضها ←</a></div>
  <div class="stat"><span>إجمالي المبيعات</span><b>${money(sales.t)}</b><small>${sales.n} طلب (بدون الملغي)</small></div>
  <div class="stat"><span>تم توصيله فعلاً</span><b>${money(delivered.t)}</b><small>مبالغ مستلمة</small></div>
</div>
<div class="grid2">
  <section class="card">
    <h2>المبيعات آخر 14 يوم</h2>
    <div class="bars" role="img" aria-label="مخطط المبيعات اليومية">
      ${series.map(x => `<div class="bar" title="${x.d}: ${money(x.t)} (${x.n} طلب)"><i style="height:${Math.round(x.t / max * 100)}%"></i><span>${x.d.slice(8)}</span></div>`).join('')}
    </div>
  </section>
  <section class="card">
    <h2>الأكثر طلباً</h2>
    ${top.length ? `<table class="tbl"><tbody>${top.map(t => `<tr><td>${h(t.name)}</td><td>${t.q} قطعة</td><td>${money(t.t)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">لا توجد طلبات بعد.</p>'}
    ${low.length ? `<h3 class="warn">⚠️ كمية قليلة</h3><ul class="low">${low.map(p => `<li><a href="/admin/products/${p.id}">${h(p.name)}</a> <b>${p.stock}</b></li>`).join('')}</ul>` : ''}
  </section>
</div>
<section class="card">
  <div class="row-between"><h2>آخر الطلبات</h2><a href="/admin/orders">كل الطلبات ←</a></div>
  ${ordersTable(recent)}
</section>`;
}

const ordersTable = (orders) => orders.length ? `<div class="tbl-wrap"><table class="tbl">
<thead><tr><th>رقم الطلب</th><th>الزبونة</th><th>المدينة</th><th>الإجمالي</th><th>الحالة</th><th>المكتب</th><th>التاريخ</th></tr></thead>
<tbody>${orders.map(o => `<tr class="click" data-href="/admin/orders/${o.id}"><td><a href="/admin/orders/${o.id}" dir="ltr">${h(o.code)}</a></td><td>${h(o.name)}<br><small dir="ltr">${h(o.phone)}</small></td><td>${h(o.city)}</td><td><b>${money(o.total)}</b></td><td>${statusBadge(o.status)}</td><td><small>${h(o.office_name || '—')}</small></td><td><small>${fmtDate(o.created_at)}</small></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا توجد طلبات.</p>';

// ---------- الطلبات ----------
function orders({ orders, st, q, counts, office }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return `
<div class="tabs">
  <a href="/admin/orders" class="${!st ? 'on' : ''}">الكل <b>${total}</b></a>
  ${Object.entries(STATUSES).map(([k, v]) => `<a href="/admin/orders?status=${k}" class="${st === k ? 'on' : ''}">${v.label} <b>${counts[k] || 0}</b></a>`).join('')}
</div>
${office ? `<p class="flash">طلبات مكتب <b>${h(office.name)}</b> — <a href="/admin/orders">عرض كل الطلبات</a></p>` : ''}
<form class="search" method="get">${st ? `<input type="hidden" name="status" value="${h(st)}">` : ''}${office ? `<input type="hidden" name="office" value="${office.id}">` : ''}<input name="q" value="${h(q)}" placeholder="ابحثي برقم الطلب أو الاسم أو الهاتف"><button class="btn sm">بحث</button></form>
<section class="card">${ordersTable(orders)}</section>`;
}

function order({ order: o, items, offices = [], suggested, links, ownerSet }) {
  const wa = waLink(o.phone, `مرحبا ${o.name} 💕 معك متجر JAIN بخصوص طلبك ${o.code}`);
  return `
<div class="row-between wrap">
  <div>${statusBadge(o.status)} <small class="muted">${fmtDate(o.created_at)}</small></div>
  <div class="actions">
    <a class="btn wa" href="${h(wa)}" target="_blank" rel="noopener">واتساب الزبونة</a>
    <a class="btn ghost" href="/admin/orders/${o.id}/invoice" target="_blank">🖨️ طباعة فاتورة</a>
  </div>
</div>
<div class="grid2">
  <section class="card">
    <h2>الزبونة</h2>
    <dl class="dl"><dt>الاسم</dt><dd>${h(o.name)}</dd><dt>الهاتف</dt><dd><a href="tel:${h(o.phone)}" dir="ltr">${h(o.phone)}</a></dd>
    <dt>المدينة</dt><dd>${h(o.city)}</dd><dt>العنوان</dt><dd>${h(o.address)}</dd>${o.notes ? `<dt>ملاحظات</dt><dd>${h(o.notes)}</dd>` : ''}</dl>
  </section>
  <section class="card">
    <h2>تغيير الحالة</h2>
    <form method="post" action="/admin/orders/${o.id}/status" class="status-form">
      ${Object.entries(STATUSES).map(([k, v]) => `<label class="st-opt" style="--c:${v.color}"><input type="radio" name="status" value="${k}" ${o.status === k ? 'checked' : ''}><span>${v.label}</span></label>`).join('')}
      <button class="btn">حفظ الحالة</button>
    </form>
    <p class="muted small">عند الإلغاء ترجع الكميات للمخزون تلقائياً.</p>
  </section>
</div>
${shipCard({ o, offices, suggested, links, ownerSet })}
<section class="card">
  <h2>القطع</h2>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>القطعة</th><th>التفاصيل</th><th>السعر</th><th>الكمية</th><th>المجموع</th></tr></thead><tbody>
  ${items.map(i => `<tr><td><img class="thumb" src="${h(thumb(i.image) || '/images/hero-box.jpg')}" alt=""></td><td>${h(i.name)}</td>
    <td><small>${[i.color, i.size ? 'مقاس ' + i.size : ''].filter(Boolean).map(h).join(' · ')}${i.pack === 'without' ? '<br>بدون باكج' : i.pack === 'with' ? '<br>📦 مع الباكج' : i.gift ? '<br>🎁 تغليف هدية' : ''}${i.pack_name ? `<br>📦 باقة ${h(i.pack_name)}${i.pack_fee ? ` (+${money(i.pack_fee)})` : ''}` : ''}${i.box_name ? `<br>🎁 بوكس ${h(i.box_name)}${i.box_fee ? ` (+${money(i.box_fee)})` : ''}` : ''}${i.gift_msg ? `<br>💌 كرت${i.card_name ? ' ' + h(i.card_name) : ''}${i.card_fee ? ` (+${money(i.card_fee)})` : ''}: <i>"${h(i.gift_msg)}"</i>` : ''}</small></td>
    <td>${money(i.price)}</td><td>${i.qty}</td><td><b>${money(i.price * i.qty + (i.card_fee || 0) + (i.box_fee || 0) + (i.pack_fee || 0))}</b></td></tr>`).join('')}
  </tbody></table></div>
  <div class="totals"><div><span>المجموع</span><b>${money(o.subtotal)}</b></div><div><span>التوصيل</span><b>${money(o.delivery)}</b></div>
  ${o.discount ? `<div><span>الخصم ${o.coupon ? `(${h(o.coupon)})` : ''}</span><b>-${money(o.discount)}</b></div>` : ''}<div class="grand"><span>الإجمالي</span><b>${money(o.total)}</b></div></div>
</section>
<form method="post" action="/admin/orders/${o.id}/delete" data-confirm="حذف الطلب نهائياً؟"><button class="btn danger ghost">حذف الطلب</button></form>`;
}

function invoice({ order: o, items, s }) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>فاتورة ${h(o.code)}</title>
<link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap" rel="stylesheet">
<style>body{font-family:Alexandria,sans-serif;color:#2B1B24;max-width:720px;margin:24px auto;padding:0 16px}header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #D14D9B;padding-bottom:12px}
h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin:18px 0}th,td{padding:8px;border-bottom:1px solid #f1d5e2;text-align:right;font-size:14px}th{background:#FEE2EE}
.tot{margin-inline-start:auto;width:260px}.tot div{display:flex;justify-content:space-between;padding:4px 0}.g{font-weight:700;font-size:18px;border-top:2px solid #D14D9B;margin-top:6px;padding-top:8px}
.box{background:#FFF6F9;border:1px solid #f1d5e2;border-radius:12px;padding:12px 16px;margin-top:16px;font-size:14px;line-height:1.9}footer{text-align:center;margin-top:28px;color:#8a6b7c;font-size:13px}@media print{button{display:none}}</style></head>
<body><header><img src="/images/logo.png" height="56" alt="JAIN"><div><h1>فاتورة <span dir="ltr">${h(o.code)}</span></h1><small>${fmtDate(o.created_at)}</small></div></header>
<div class="box"><b>${h(o.name)}</b> — <span dir="ltr">${h(o.phone)}</span><br>${h(o.city)} — ${h(o.address)}${o.notes ? `<br>ملاحظات: ${h(o.notes)}` : ''}</div>
<table><thead><tr><th>القطعة</th><th>الكمية</th><th>السعر</th><th>المجموع</th></tr></thead><tbody>
${items.map(i => `<tr><td>${h(i.name)}${i.color ? ' — ' + h(i.color) : ''}${i.size ? ' — مقاس ' + h(i.size) : ''}${i.pack === 'without' ? ' — بدون باكج' : i.pack === 'with' ? ' — مع الباكج' : i.gift ? ' 🎁' : ''}${i.pack_name ? ` + باقة ${h(i.pack_name)} 📦${i.pack_fee ? ` (${money(i.pack_fee)})` : ''}` : ''}${i.box_name ? ` + بوكس ${h(i.box_name)} 🎁${i.box_fee ? ` (${money(i.box_fee)})` : ''}` : ''}${i.gift_msg ? ` + كرت${i.card_name ? ' ' + h(i.card_name) : ''} 💌${i.card_fee ? ` (${money(i.card_fee)})` : ''}` : ''}</td><td>${i.qty}</td><td>${money(i.price)}</td><td>${money(i.price * i.qty + (i.card_fee || 0) + (i.box_fee || 0) + (i.pack_fee || 0))}</td></tr>`).join('')}
</tbody></table>
<div class="tot"><div><span>المجموع</span><span>${money(o.subtotal)}</span></div><div><span>التوصيل</span><span>${money(o.delivery)}</span></div>${o.discount ? `<div><span>الخصم</span><span>-${money(o.discount)}</span></div>` : ''}<div class="g"><span>المطلوب عند الاستلام</span><span>${money(o.total)}</span></div></div>
<footer>شكراً لثقتك بـ ${h(s.store_name)} 💕 — لأنكِ تستحقين كل ما هو جميل</footer>
<p style="text-align:center"><button onclick="print()" style="font:inherit;padding:10px 24px;border:0;border-radius:99px;background:#D14D9B;color:#fff;cursor:pointer">طباعة</button></p>
</body></html>`;
}

// ---------- المنتجات ----------
function products({ products, q }) {
  return `
<div class="row-between wrap">
  <form class="search" method="get"><input name="q" value="${h(q)}" placeholder="ابحثي عن منتج"><button class="btn sm">بحث</button></form>
  <a class="btn" href="/admin/products/new">+ منتج جديد</a>
</div>
<section class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>المنتج</th><th>التصنيف</th><th>السعر</th><th>الربح</th><th>الكمية</th><th>مبيع</th><th>الحالة</th><th></th></tr></thead><tbody>
${products.map(p => `<tr>
  <td><img class="thumb" src="${h(thumb(parseImages(p)[0]) || '/images/hero-box.jpg')}" alt=""></td>
  <td><a href="/admin/products/${p.id}"><b>${h(p.name)}</b></a>${p.pinned ? ' 📌' : ''}${p.badge ? `<br><small class="tag">${h(p.badge)}</small>` : ''}</td>
  <td>${h(p.cat || '—')}</td><td>${money(p.price)}${p.old_price ? `<br><s class="muted">${money(p.old_price)}</s>` : ''}${p.price_nopack ? `<br><small class="muted">بدون باكج: ${money(p.price_nopack)}</small>` : ''}</td>
  <td>${p.cost ? `<b class="pos">${money(p.price - p.cost)}</b>` : '<small class="muted">حطي التكلفة</small>'}</td>
  <td class="${p.stock <= 0 ? 'neg' : p.stock <= 3 ? 'warn' : ''}">${p.stock}</td><td>${p.sold}</td>
  <td><form method="post" action="/admin/products/${p.id}/toggle"><button class="switch ${p.visible ? 'on' : ''}" title="إظهار/إخفاء">${p.visible ? 'ظاهر' : 'مخفي'}</button></form></td>
  <td class="nowrap"><a class="btn sm ghost" href="/admin/products/${p.id}">تعديل</a> <a class="btn sm ghost" href="/p/${encodeURIComponent(p.slug)}" target="_blank">عرض</a></td>
</tr>`).join('')}
</tbody></table></div>${products.length ? '' : '<p class="muted">لا توجد منتجات.</p>'}</section>`;
}

function productForm({ p, cats }) {
  const imgs = parseImages(p);
  const action = p.id ? `/admin/products/${p.id}` : '/admin/products/new';
  return `
<form class="card form" method="post" action="${action}" enctype="multipart/form-data">
  <div class="grid2">
    <div>
      <label>اسم المنتج *<input name="name" required value="${h(p.name)}"></label>
      <label>الوصف<textarea name="description" rows="5">${h(p.description)}</textarea></label>
      <div class="grid2 tight">
        <label>السعر مع الباكج (د.ل) *<input type="number" step="0.5" min="0" name="price" required value="${h(p.price ?? '')}"></label>
        <label>السعر قبل الخصم<input type="number" step="0.5" min="0" name="old_price" value="${h(p.old_price ?? '')}" placeholder="اختياري"></label>
        <label>السعر بدون باكج 📦 <small>(اختياري — السعر فوق هو مع الباكج)</small><input type="number" step="0.5" min="0" name="price_nopack" value="${h(p.price_nopack ?? '')}" placeholder="اتركيه فارغ إذا ما في خيار بدون باكج"></label>
        <label>سعر الشراء (التكلفة) 💰<input type="number" step="0.5" min="0" name="cost" value="${h(p.cost || '')}" placeholder="لحساب الأرباح — لا يظهر للزبائن" data-cost></label>
        <label>ربحك من القطعة<output class="profit-out" data-profit-out>—</output></label>
        <label>الكمية المتوفرة<input type="number" min="0" name="stock" value="${h(p.stock ?? 0)}"></label>
        <label>التصنيف<select name="category_id"><option value="">بدون</option>${cats.map(c => `<option value="${c.id}" ${p.category_id === c.id ? 'selected' : ''}>${h(c.name)}</option>`).join('')}</select></label>
      </div>
      <div class="field-block"><span class="field-title">📦 محتويات الباكج لهذا المنتج <small>(اتركيها فارغة = يظهر الباكج الافتراضي من "محتوى الموقع")</small></span>
        ${packEditor('pack_items', p.pack_items, 'ما في عناصر خاصة — يظهر الباكج الافتراضي')}</div>
      <label>الألوان <small>(افصلي بفاصلة: فضي, ذهبي, روز جولد)</small><input name="colors" value="${h(p.colors)}"></label>
      <label>المقاسات <small>(للخواتم: 6, 7, 8 — اتركيها فارغة إذا لا يوجد)</small><input name="sizes" value="${h(p.sizes)}"></label>
      <label>شارة <small>(جديد، عرض، الأكثر طلباً، الكمية محدودة...)</small><input name="badge" value="${h(p.badge)}" list="badges"></label>
      <datalist id="badges"><option value="جديد"><option value="عرض"><option value="الأكثر طلباً"><option value="الكمية محدودة"><option value="هدية"></datalist>
      <label>رابط المنتج <small>(يتولد تلقائياً من الاسم)</small><input name="slug" value="${h(p.slug)}" dir="ltr"></label>
      <div class="checks">
        <label class="check"><input type="checkbox" name="visible" value="1" ${p.visible ? 'checked' : ''}> ظاهر في المتجر</label>
        <label class="check"><input type="checkbox" name="pinned" value="1" ${p.pinned ? 'checked' : ''}> 📌 مثبّت في "عروض لا تفوتك"</label>
      </div>
    </div>
    <div>
      <h3>الصور <small class="muted">— الأولى هي الرئيسية، استعملي الأسهم للترتيب</small></h3>
      <div class="img-list" data-img-list>
        ${imgs.map(src => `<div class="img-item"><img src="${h(src)}" alt=""><input type="hidden" name="keep_images" value="${h(src)}">
          <div class="img-tools"><button type="button" data-move="-1" title="قبل">→</button><button type="button" data-move="1" title="بعد">←</button><button type="button" data-remove title="حذف">✕</button></div></div>`).join('')}
      </div>
      <label class="drop">📷 أضيفي صور (يمكن اختيار أكثر من صورة — تُصغَّر تلقائياً)<input type="file" name="images" accept="image/*" multiple data-preview></label>
      <div class="img-list preview" data-preview-list></div>
      <h3>فيديو قصير <small class="muted">(اختياري)</small></h3>
      ${p.video ? `<video src="${h(p.video)}" controls class="vid"></video><input type="hidden" name="keep_video" value="${h(p.video)}"><label class="check"><input type="checkbox" name="remove_video" value="1"> حذف الفيديو</label>` : ''}
      <label class="drop">🎬 رفع فيديو mp4 (حتى 8 ميغا — مقطع قصير)<input type="file" name="video" accept="video/mp4,video/webm,video/quicktime"></label>
    </div>
  </div>
  <div class="form-actions">
    <button class="btn">${p.id ? 'حفظ التعديلات' : 'إضافة المنتج'}</button>
    <a class="btn ghost" href="/admin/products">رجوع</a>
  </div>
</form>
${p.id ? `<form method="post" action="/admin/products/${p.id}/delete" data-confirm="حذف المنتج نهائياً؟"><button class="btn danger ghost">حذف المنتج</button></form>` : ''}`;
}

// ---------- التصنيفات ----------
function categories({ cats }) {
  return `
<section class="card">
  <h2>إضافة تصنيف</h2>
  <form class="inline-form" method="post" action="/admin/categories" enctype="multipart/form-data">
    <input name="name" placeholder="اسم التصنيف" required><input name="sort" type="number" placeholder="الترتيب" style="width:90px">
    <label class="file-btn">صورة الدائرة<input type="file" name="image" accept="image/*"></label><button class="btn">إضافة</button>
  </form>
</section>
<section class="card"><div class="cat-list">
${cats.map(c => `<form class="cat-item" method="post" action="/admin/categories/${c.id}" enctype="multipart/form-data">
  <img src="${h(c.image || '/images/hero-box.jpg')}" alt="">
  <input name="name" value="${h(c.name)}"><input name="sort" type="number" value="${c.sort}" title="الترتيب" style="width:70px">
  <small class="muted">${c.n} منتج · /shop?cat=${h(c.slug)}</small>
  <label class="file-btn sm">تغيير الصورة<input type="file" name="image" accept="image/*"></label>
  <button class="btn sm">حفظ</button>
  <button class="btn sm danger ghost" formaction="/admin/categories/${c.id}/delete" data-confirm="حذف التصنيف؟ (المنتجات لن تُحذف)">حذف</button>
</form>`).join('')}
</div></section>`;
}

// ---------- الكروت والبوكسات والباقات ----------
// كروت وبوكسات: صورة واحدة وسعر. الباقات: محتويات وصور متعددة (تحت).
function simpleAddons(items, kind, title, icon, hint) {
  const rows = items.filter(a => a.kind === kind);
  return `
<section class="card">
  <h2>${icon} ${title}</h2>
  <p class="muted small">${hint}</p>
  <form class="inline-form" method="post" action="/admin/addons" enctype="multipart/form-data">
    <input type="hidden" name="kind" value="${kind}">
    <input name="name" placeholder="الاسم" required><input name="price" type="number" step="0.5" min="0" placeholder="السعر (د.ل)" style="width:120px" required>
    <label class="file-btn">الصورة<input type="file" name="image" accept="image/*"></label><button class="btn">+ إضافة</button>
  </form>
  <div class="cat-list" style="margin-top:14px">
  ${rows.map(a => `<form class="cat-item ${a.active ? '' : 'off'}" method="post" action="/admin/addons/${a.id}" enctype="multipart/form-data">
    <img src="${h(thumb(a.image) || '/images/hero-box.jpg')}" alt="">
    <input name="name" value="${h(a.name)}"><input name="price" type="number" step="0.5" min="0" value="${a.price}" title="السعر" style="width:90px">
    <input name="sort" type="number" value="${a.sort}" title="الترتيب" style="width:70px">
    <label class="file-btn sm">تغيير الصورة<input type="file" name="image" accept="image/*"></label>
    <label class="check"><input type="checkbox" name="active" value="1" ${a.active ? 'checked' : ''}> ظاهر</label>
    <button class="btn sm">حفظ</button>
    <button class="btn sm danger ghost" formaction="/admin/addons/${a.id}/delete" data-confirm="حذف ${h(a.name)}؟">حذف</button>
  </form>`).join('') || '<p class="muted">ما أضفتِ شي بعد.</p>'}
  </div>
</section>`;
}

function addons({ items }) {
  const packs = items.filter(a => a.kind === 'pack');
  const imgsOf = (a) => { try { const v = JSON.parse(a.images || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  return simpleAddons(items, 'card', 'الكروت', '💌', 'كل كرت له صورة وسعر. الزبونة تضغط على الكرت اللي تبيه وتكتب رسالتها. لو ما أضفتِ أي كرت يرجع الموقع يستخدم سعر الكرت الواحد من «محتوى الموقع».')
    + simpleAddons(items, 'box', 'البوكسات', '🎁', 'كل بوكس له صورة وسعر (يُحسب لكل قطعة). الزبونة تختار البوكس من صفحة المنتج، أو تكمّل بالبوكس الاعتيادي.') + `
<section class="card">
  <h2>📦 إضافة باقة جديدة</h2>
  <p class="muted small">غير الباقة الاعتيادية (من «محتوى الموقع») تقدرين تضيفين باقات ثانية: تختارين محتوياتها بنفسك، وسعرها الإضافي، وتضيفين صور للقطع اللي فيها. الزبونة تختار الباقة من صفحة المنتج (السعر يُحسب لكل قطعة).</p>
  <form class="form" method="post" action="/admin/addons" enctype="multipart/form-data">
    <input type="hidden" name="kind" value="pack">
    <div class="grid2 tight"><label>اسم الباقة<input name="name" placeholder="مثلاً: باقة الحب" required></label>
    <label>السعر الإضافي (د.ل)<input name="price" type="number" step="0.5" min="0" value="0" required></label></div>
    <div class="field-block"><span class="field-title">محتويات الباقة</span>${packEditor('items', '', 'أضيفي محتويات الباقة')}</div>
    <label>صور القطع اللي في الباقة (تقدرين تختارين أكثر من صورة)<input type="file" name="images" accept="image/*" multiple></label>
    <button class="btn">+ إضافة الباقة</button>
  </form>
</section>
${packs.map(a => `<section class="card ${a.active ? '' : 'off'}">
  <form class="form" method="post" action="/admin/addons/${a.id}" enctype="multipart/form-data">
    <div class="grid2 tight"><label>اسم الباقة<input name="name" value="${h(a.name)}" required></label>
    <label>السعر الإضافي (د.ل)<input name="price" type="number" step="0.5" min="0" value="${a.price}"></label></div>
    <div class="field-block"><span class="field-title">محتويات الباقة</span>${packEditor('items', a.items, 'الباقة فاضية — أضيفي عناصر')}</div>
    <div class="field-block"><span class="field-title">صور الباقة</span>
      <div class="gallery">${imgsOf(a).map(src => `<figure><img src="${h(thumb(src) || src)}" alt=""><label class="check"><input type="checkbox" name="keep_images" value="${h(src)}" checked> إبقاء</label></figure>`).join('') || '<p class="muted">ما في صور بعد.</p>'}</div>
      <label>إضافة صور<input type="file" name="images" accept="image/*" multiple></label>
    </div>
    <div class="grid2 tight"><label>الترتيب<input name="sort" type="number" value="${a.sort}"></label>
    <label class="check"><input type="checkbox" name="active" value="1" ${a.active ? 'checked' : ''}> ظاهرة في المتجر</label></div>
    <div class="row-between"><button class="btn">💾 حفظ</button>
    <button class="btn danger ghost" formaction="/admin/addons/${a.id}/delete" data-confirm="حذف ${h(a.name)}؟">حذف</button></div>
  </form>
</section>`).join('') || '<section class="card"><p class="muted">ما أضفتِ باقات إضافية بعد.</p></section>'}`;
}

// ---------- المدن ----------
function cities({ cities }) {
  const on = cities.filter(c => c.active).length;
  return `
<section class="card">
  <h2>إضافة مدينة</h2>
  <form class="inline-form" method="post" action="/admin/cities"><input name="name" placeholder="اسم المدينة" required><input name="fee" type="number" step="0.5" min="0" placeholder="سعر التوصيل"><button class="btn">إضافة</button></form>
</section>
<form class="card" method="post" action="/admin/cities/save">
  <div class="row-between wrap"><h2>أسعار التوصيل <small class="muted">(${on} مفعّلة من ${cities.length})</small></h2></div>
  <p class="muted small">✅ المفعّلة تظهر للزبائن في صفحة الطلب. ⏸️ الموقوفة ما تظهر. غيّري السعر أو اضغطي الزر جنب المدينة لتفعيلها، ثم اضغطي <b>حفظ الكل</b> تحت.</p>
  <div class="city-tools">
    <input class="city-filter" type="search" placeholder="🔍 ابحثي عن مدينة..." data-row-filter>
    <label class="check"><input type="checkbox" data-check-all> تفعيل كل الظاهرة</label>
  </div>
  <div class="city-list">
  ${cities.map(c => `<div class="city-row ${c.active ? 'is-on' : ''}" data-city-row>
    <input type="hidden" name="id" value="${c.id}">
    <span class="city-name">${h(c.name)}</span>
    <label class="fee"><input type="number" name="fee" step="0.5" min="0" value="${c.fee}" inputmode="decimal" aria-label="سعر التوصيل إلى ${h(c.name)}"><span>د.ل</span></label>
    <label class="toggle" title="تفعيل/إيقاف"><input type="checkbox" name="active" value="${c.id}" ${c.active ? 'checked' : ''}><span class="toggle-ui"></span><span class="toggle-txt"></span></label>
    <button class="del" formaction="/admin/cities/${c.id}/delete" data-confirm="حذف ${h(c.name)}؟" aria-label="حذف ${h(c.name)}">✕</button>
  </div>`).join('')}
  </div>
  <div class="form-actions sticky"><button class="btn">💾 حفظ الكل</button></div>
</form>`;
}

// ---------- المحتوى ----------
function content({ s, products }) {
  const f = (k, label, rows) => rows
    ? `<label>${label}<textarea name="${k}" rows="${rows}">${h(s[k])}</textarea></label>`
    : `<label>${label}<input name="${k}" value="${h(s[k])}"></label>`;
  return `
<form class="form" method="post" action="/admin/content" enctype="multipart/form-data">
  <section class="card"><h2>معلومات التواصل</h2><div class="grid2 tight">
    ${f('store_name', 'اسم المتجر')}${f('whatsapp', 'رقم واتساب (مثال: 0912345678)')}${f('instagram', 'رابط انستغرام')}${f('tiktok', 'رابط تيك توك')}
  </div>
  <label>الشعار (PNG بخلفية شفافة)<span class="img-row"><img src="${h(s.logo_image || '/images/logo.png')}" alt="" class="prev-logo"><input type="file" name="logo_image" accept="image/*"></span></label>
  </section>
  <section class="card"><h2>الواجهة الرئيسية</h2>
    ${f('announcement', 'الشريط العلوي المتحرك')}
    <div class="grid2 tight">${f('hero_kicker', 'النص الصغير فوق العنوان')}${f('hero_sticker', 'ملصق السعر على الصورة')}</div>
    ${f('hero_title', 'العنوان الكبير')}${f('hero_subtitle', 'الوصف تحت العنوان', 3)}
    <label>صورة الواجهة<span class="img-row"><img src="${h(s.hero_image)}" alt="" class="prev"><input type="file" name="hero_image" accept="image/*"></span></label>
  </section>
  <section class="card"><h2>قطعة الأسبوع (القسم الداكن)</h2>
    <label>المنتج<select name="spotlight_product_id"><option value="">— إخفاء القسم —</option>${products.map(p => `<option value="${p.id}" ${String(p.id) === String(s.spotlight_product_id) ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>
    ${f('spotlight_title', 'العنوان الصغير')}${f('spotlight_text', 'النص', 2)}
  </section>
  <section class="card"><h2>🎉 الجوائز والمسابقات</h2>
    <label class="check"><input type="checkbox" name="prize_enabled" value="1" ${s.prize_enabled === '1' ? 'checked' : ''}> إظهار بانر الجوائز</label>
    ${f('prize_title', 'العنوان')}${f('prize_text', 'التفاصيل', 3)}
    <label>صورة البانر (اختياري)<span class="img-row">${s.prize_image ? `<img src="${h(s.prize_image)}" alt="" class="prev">` : ''}<input type="file" name="prize_image" accept="image/*"></span></label>
    ${s.prize_image ? '<label class="check"><input type="checkbox" name="remove_prize_image" value="1"> حذف الصورة</label>' : ''}
  </section>
  <section class="card"><h2>الصفحات والنصوص</h2>
    <div class="field-block"><span class="field-title">📦 الباكج الافتراضي <small>(يظهر لكل المنتجات اللي ما حطيتي لها محتويات خاصة)</small></span>
      ${packEditor('pack_text', s.pack_text, 'الباكج فاضي — أضيفي عناصر')}</div>
    ${f('card_price', 'سعر كرت الرسالة (د.ل) — 0 = مجاني')}
    ${f('gift_wrap_price', 'سعر تغليف الهدية للمنتجات اللي ما لها سعر بدون باكج (0 = مجاني)')}
    ${f('about_text', 'من نحن', 6)}${f('exchange_policy', 'سياسة الاستبدال', 4)}
    ${f('faq', 'الأسئلة الشائعة — السطر الأول سؤال والباقي جواب، واتركي سطراً فارغاً بين كل سؤال', 10)}
    ${f('footer_text', 'نص الفوتر')}
  </section>
  <div class="form-actions sticky"><button class="btn">حفظ كل التغييرات</button></div>
</form>`;
}

// ---------- تصوير زبائن ----------
function photos({ photos }) {
  return `
<section class="card"><h2>إضافة صور</h2>
  <form class="inline-form" method="post" action="/admin/photos" enctype="multipart/form-data">
    <label class="file-btn">اختاري الصور<input type="file" name="photos" accept="image/*" multiple required></label>
    <input name="caption" placeholder="وصف (اختياري)"><button class="btn">رفع</button>
  </form></section>
<section class="card"><div class="gallery">
${photos.map(p => `<figure><img src="${h(p.image)}" alt=""><form method="post" action="/admin/photos/${p.id}/delete" data-confirm="حذف الصورة؟"><button class="btn sm danger">حذف</button></form></figure>`).join('') || '<p class="muted">لا توجد صور بعد.</p>'}
</div></section>`;
}

// ---------- آراء ----------
function reviews({ reviews }) {
  return `
<section class="card"><h2>إضافة رأي</h2>
  <form class="form" method="post" action="/admin/reviews" enctype="multipart/form-data">
    <div class="grid2 tight"><label>اسم الزبونة<input name="name"></label><label>المدينة<input name="city"></label></div>
    <label>الرأي<textarea name="text" rows="2"></textarea></label>
    <div class="grid2 tight"><label>التقييم<select name="rating">${[5, 4, 3].map(n => `<option>${n}</option>`).join('')}</select></label>
    <label>لقطة شاشة من المحادثة (اختياري)<input type="file" name="image" accept="image/*"></label></div>
    <button class="btn">إضافة</button>
  </form></section>
<section class="card"><div class="review-list">
${reviews.map(r => `<div class="review">${r.image ? `<img src="${h(r.image)}" alt="">` : ''}<p>${h(r.text)}</p><small>${'★'.repeat(r.rating)} — ${h(r.name)}${r.city ? ' · ' + h(r.city) : ''}</small>
  <form method="post" action="/admin/reviews/${r.id}/delete" data-confirm="حذف الرأي؟"><button class="btn sm danger ghost">حذف</button></form></div>`).join('') || '<p class="muted">لا توجد آراء.</p>'}
</div></section>`;
}

// ---------- أكواد الخصم ----------
function coupons({ coupons }) {
  return `
<section class="card"><h2>كود جديد</h2>
  <form class="inline-form" method="post" action="/admin/coupons">
    <input name="code" placeholder="الكود مثل EID20" required dir="ltr">
    <select name="type"><option value="percent">نسبة %</option><option value="fixed">مبلغ ثابت د.ل</option></select>
    <input name="value" type="number" step="0.5" min="0" placeholder="القيمة" required style="width:100px">
    <label class="lbl-inline">ينتهي<input name="expires" type="date"></label>
    <input name="max_uses" type="number" min="1" placeholder="حد الاستخدام" style="width:130px">
    <button class="btn">إضافة</button>
  </form></section>
<section class="card"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الكود</th><th>الخصم</th><th>ينتهي</th><th>الاستخدام</th><th>الحالة</th><th></th></tr></thead><tbody>
${coupons.map(c => `<tr><td dir="ltr"><b>${h(c.code)}</b></td><td>${c.type === 'percent' ? c.value + '%' : money(c.value)}</td><td>${h(c.expires || '—')}</td><td>${c.used}${c.max_uses ? ' / ' + c.max_uses : ''}</td>
<td><form method="post" action="/admin/coupons/${c.id}/toggle"><button class="switch ${c.active ? 'on' : ''}">${c.active ? 'فعّال' : 'موقوف'}</button></form></td>
<td><form method="post" action="/admin/coupons/${c.id}/delete" data-confirm="حذف الكود؟"><button class="btn sm danger ghost">حذف</button></form></td></tr>`).join('')}
</tbody></table></div>${coupons.length ? '' : '<p class="muted">لا توجد أكواد.</p>'}</section>`;
}


// ---------- بطاقة التسليم لمكتب التوصيل ----------
function shipCard({ o, offices, suggested, links, ownerSet }) {
  if (o.status === 'cancelled') return '';
  const autoNote = links && links.auto
    ? `<p class="flash">📲 وصلت الرسالة تلقائياً ${links.auto.includes('o') ? 'للمكتب' : ''}${links.auto === 'om' ? ' و' : ''}${links.auto.includes('m') ? 'لك' : ''}.</p>` : '';
  const sendBtns = links ? `
    <div class="ship-done">
      <p>🚚 الطلب عند: <b>${h(links.officeName || o.office_name)}</b>${o.shipped_at ? ` — ${fmtDate(o.shipped_at)}` : ''}</p>
      ${autoNote}
      <div class="actions">
        ${links.office ? `<a class="btn wa" href="${h(links.office)}" target="_blank" rel="noopener">📦 إرسال التفاصيل للمكتب</a>` : '<span class="muted small">أضيفي رقم واتساب للمكتب من صفحة المكاتب</span>'}
        ${links.owner ? `<a class="btn wa ghost-wa" href="${h(links.owner)}" target="_blank" rel="noopener">📲 إرسال نسخة لي</a>` : `<a class="small" href="/admin/offices">+ أضيفي رقمك لتصلك نسخة</a>`}
      </div>
    </div>` : '';
  if (!offices.length) return `<section class="card ship"><h2>🚚 التسليم لمكتب التوصيل</h2>${sendBtns}<p class="muted">ما في مكاتب توصيل بعد. <a href="/admin/offices">أضيفي مكتب</a> حتى ترسلي له الطلبات برسالة جاهزة.</p></section>`;
  return `<section class="card ship">
  <h2>🚚 التسليم لمكتب التوصيل</h2>
  ${sendBtns}
  ${o.status === 'delivered' ? '' : `<form method="post" action="/admin/orders/${o.id}/ship" class="inline-form">
    <select name="office_id" required>${offices.map(f => `<option value="${f.id}" ${(o.office_id ? o.office_id === f.id : suggested && suggested.id === f.id) ? 'selected' : ''}>${h(f.name)}${f.cities ? ' — ' + h(f.cities.split(',').slice(0, 3).join('، ')) : ''}</option>`).join('')}</select>
    <button class="btn">${o.office_id ? 'تغيير المكتب وإعادة الإرسال' : 'تسليم الطلب للمكتب'}</button>
  </form>`}
  <p class="muted small">عند التسليم تتغير الحالة إلى "تم الشحن"، وتطلع لك أزرار ترسل تفاصيل الطلب للمكتب ونسخة لك على واتساب${ownerSet ? '' : ''}.</p>
</section>`;
}

// ---------- مكاتب التوصيل والإشعارات ----------
function offices({ offices, cities, s }) {
  const cityChecks = (sel) => `<input class="city-filter" type="search" placeholder="🔍 ابحثي عن مدينة..." data-city-filter>
  <div class="city-checks">${cities.map(c => `<label class="check ${c.active ? '' : 'inactive'}" title="${c.active ? 'توصيل ' + c.fee + ' د.ل' : 'موقوفة — تتفعّل إذا اخترتيها'}"><input type="checkbox" name="cities" value="${h(c.name)}" ${sel.includes(c.name) ? 'checked' : ''}> ${h(c.name)}</label>`).join('')}</div>
  <div class="grid2 tight new-cities">
    <label>مدن أخرى غير موجودة <small>(اكتبيها وافصلي بفاصلة: مدينة1، مدينة2)</small><input name="new_cities" placeholder="مثل: الهواري، سيدي حسين"></label>
    <label>سعر التوصيل للمدن الجديدة (د.ل)<input name="new_fee" type="number" step="0.5" min="0" placeholder="مثل 20"></label>
  </div>`;
  return `
<section class="card">
  <h2>📲 رقمك لاستلام الإشعارات</h2>
  <form class="form" method="post" action="/admin/notify">
    <div class="grid2 tight">
      <label>رقم واتساب صاحب المتجر<input name="owner_whatsapp" value="${h(s.owner_whatsapp)}" placeholder="09XXXXXXXX" dir="ltr"></label>
      <label>مفتاح CallMeBot <small>(اختياري — للإرسال التلقائي)</small><input name="owner_callmebot_key" value="${h(s.owner_callmebot_key)}" placeholder="مثل 123456" dir="ltr"></label>
    </div>
    <label class="check"><input type="checkbox" name="notify_new_order" value="1" ${s.notify_new_order === '1' ? 'checked' : ''}> وصّلني رسالة تلقائية مع كل طلب جديد من الموقع (يحتاج المفتاح)</label>
    <div class="form-actions"><button class="btn">حفظ</button>${s.owner_callmebot_key ? '<button class="btn ghost" name="test" value="1">حفظ وإرسال رسالة تجربة</button>' : ''}</div>
  </form>
  <details class="help"><summary>كيف أجيب مفتاح CallMeBot؟ (مجاني، مرة وحدة لكل رقم)</summary>
    <ol>
      <li>افتح موقع <b dir="ltr">callmebot.com</b> ← قسم <b>WhatsApp</b>، وخذ رقم البوت المكتوب هناك واحفظه في جهات الاتصال على الجوال اللي بيستقبل الرسائل.</li>
      <li>أرسل له على واتساب هذه الرسالة بالضبط: <code dir="ltr">I allow callmebot to send me messages</code></li>
      <li>بيرد عليك برسالة فيها <b>apikey</b> (أرقام). انسخها وحطها هنا.</li>
    </ol>
    <p class="muted small">بدون مفتاح كل شي يشتغل عادي: تضغط زر وينفتح واتساب برسالة جاهزة، وأنت تضغط إرسال.</p>
  </details>
</section>

<section class="card">
  <h2>➕ إضافة مكتب توصيل</h2>
  <form class="form" method="post" action="/admin/offices">
    <div class="grid2 tight">
      <label>اسم المكتب<input name="name" required placeholder="مثل: مكتب الأمين للتوصيل"></label>
      <label>رقم واتساب المكتب<input name="phone" placeholder="09XXXXXXXX" dir="ltr"></label>
    </div>
    <label>المدن اللي يغطيها <small>(حتى يقترحه النظام تلقائياً حسب مدينة الزبونة — الرمادية موقوفة وتتفعّل إذا اخترتيها)</small></label>${cityChecks([])}
    <label>مفتاح CallMeBot للمكتب <small>(اختياري — إذا المكتب فعّله تصله الرسائل تلقائياً)</small><input name="callmebot_key" dir="ltr"></label>
    <button class="btn">إضافة المكتب</button>
  </form>
</section>

${offices.map(f => {
  const sel = String(f.cities || '').split(',').map(x => x.trim()).filter(Boolean);
  return `<section class="card office ${f.active ? '' : 'off'}">
  <form class="form" method="post" action="/admin/offices/${f.id}">
    <div class="row-between wrap"><h2>🏢 ${h(f.name)}</h2>
      <div class="office-stats"><span>${f.n} طلب</span>${f.pending_n ? `<span class="warn-pill">عنده ${f.pending_n} طلب لم يُسلّم — ${money(f.pending_t)}</span>` : ''}</div></div>
    <div class="grid2 tight">
      <label>اسم المكتب<input name="name" value="${h(f.name)}" required></label>
      <label>رقم واتساب<input name="phone" value="${h(f.phone)}" dir="ltr"></label>
    </div>
    <label>المدن</label>${cityChecks(sel)}
    <label>مفتاح CallMeBot<input name="callmebot_key" value="${h(f.callmebot_key)}" dir="ltr"></label>
    <label class="check"><input type="checkbox" name="active" value="1" ${f.active ? 'checked' : ''}> مفعّل</label>
    <div class="form-actions">
      <button class="btn">حفظ</button>
      ${f.callmebot_key && f.phone ? `<button class="btn ghost" formaction="/admin/offices/${f.id}/test">إرسال رسالة تجربة</button>` : ''}
      <a class="btn ghost" href="/admin/orders?office=${f.id}">طلباته</a>
      <button class="btn danger ghost" formaction="/admin/offices/${f.id}/delete" data-confirm="حذف المكتب؟ (الطلبات القديمة ما تنحذف)">حذف</button>
    </div>
  </form>
</section>`;
}).join('')}`;
}

// ---------- الأرباح ----------
function profits({ r, done, expected, expenses, expTotal, perProduct, days, noCost }) {
  const tabs = [['today', 'اليوم'], ['week', 'آخر 7 أيام'], ['month', 'هذا الشهر'], ['last', 'الشهر الماضي'], ['all', 'الكل']];
  const back = `?period=${r.p}${r.p === 'custom' ? `&from=${r.from}&to=${r.to}` : ''}`;
  const net = done.gross - expTotal;
  const max = Math.max(1, ...days.map(d => Math.abs(d.g)));
  const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
  return `
<div class="tabs">
  ${tabs.map(([k, t]) => `<a href="/admin/profits?period=${k}" class="${r.p === k ? 'on' : ''}">${t}</a>`).join('')}
  <form class="custom-range" method="get"><input type="hidden" name="period" value="custom">
    <input type="date" name="from" value="${h(r.from)}"><span>إلى</span><input type="date" name="to" value="${h(r.to)}"><button class="btn sm ${r.p === 'custom' ? '' : 'ghost'}">عرض</button></form>
</div>
${noCost.length ? `<div class="flash warn">⚠️ ${noCost.length} منتج بدون سعر شراء، فربحها يُحسب كأنها مجانية: ${noCost.slice(0, 5).map(p => `<a href="/admin/products/${p.id}">${h(p.name)}</a>`).join('، ')}${noCost.length > 5 ? '...' : ''}</div>` : ''}

<div class="stats">
  <div class="stat hi"><span>صافي الربح</span><b>${money(net)}</b><small>بعد التكلفة والمصاريف</small></div>
  <div class="stat"><span>الربح من المبيعات</span><b>${money(done.gross)}</b><small>هامش ${pct(done.gross, done.revenue)}</small></div>
  <div class="stat"><span>المبيعات (بدون التوصيل)</span><b>${money(done.revenue)}</b><small>${done.n} طلب تم توصيله</small></div>
  <div class="stat"><span>المصاريف</span><b>${money(expTotal)}</b><small>${expenses.length} مصروف</small></div>
</div>

<div class="grid2">
  <section class="card">
    <h2>تفصيل الحساب</h2>
    <table class="tbl calc"><tbody>
      <tr><td>مبيعات القطع</td><td>${money(done.revenue + done.discount)}</td></tr>
      ${done.discount ? `<tr><td>− خصومات الأكواد</td><td>${money(done.discount)}</td></tr>` : ''}
      <tr><td>− تكلفة القطع (سعر الشراء)</td><td>${money(done.cost)}</td></tr>
      <tr class="sub"><td>= الربح من المبيعات</td><td>${money(done.gross)}</td></tr>
      <tr><td>− المصاريف</td><td>${money(expTotal)}</td></tr>
      <tr class="grand"><td>= صافي الربح</td><td>${money(net)}</td></tr>
    </tbody></table>
    <p class="muted small">يُحسب فقط من الطلبات "تم التوصيل". رسوم التوصيل (${money(done.delivery)}) لا تدخل في الربح لأنها للمكتب.</p>
  </section>
  <section class="card">
    <h2>⏳ أرباح متوقعة (لم تُحصّل بعد)</h2>
    <p class="big">${money(expected.gross)}</p>
    <p class="muted">${expected.n} طلب مؤكد / قيد التجهيز / عند المكتب — مبيعاتها ${money(expected.revenue)}، والمطلوب تحصيله من الزبائن ${money(expected.collected)}.</p>
    ${days.length > 1 ? `<h3>الربح اليومي</h3><div class="bars">${days.slice(-31).map(d => `<div class="bar" title="${d.d}: ${money(d.g)}"><i style="height:${Math.max(2, Math.round(Math.abs(d.g) / max * 100))}%${d.g < 0 ? ';background:#C23B5A' : ''}"></i><span>${d.d.slice(8)}</span></div>`).join('')}</div>` : ''}
  </section>
</div>

<section class="card">
  <h2>ربح كل منتج</h2>
  ${perProduct.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>المنتج</th><th>مباع</th><th>المبيعات</th><th>التكلفة</th><th>الربح</th><th>الهامش</th></tr></thead><tbody>
  ${perProduct.map(p => `<tr><td>${h(p.name)}${p.nocost ? ' <small class="tag">بدون تكلفة</small>' : ''}</td><td>${p.q}</td><td>${money(p.rev)}</td><td>${money(p.cost)}</td><td><b class="${p.rev - p.cost < 0 ? 'neg' : 'pos'}">${money(p.rev - p.cost)}</b></td><td>${pct(p.rev - p.cost, p.rev)}</td></tr>`).join('')}
  </tbody></table></div>` : '<p class="muted">ما في طلبات تم توصيلها في هذه الفترة.</p>'}
</section>

<section class="card">
  <h2>المصاريف</h2>
  <form class="inline-form" method="post" action="/admin/expenses">
    <input type="hidden" name="back" value="${h(back)}">
    <input name="title" placeholder="مثل: إعلان تيك توك، علب تغليف، بالونات" required>
    <input name="amount" type="number" step="0.5" min="0" placeholder="المبلغ د.ل" required style="max-width:140px">
    <input name="day" type="date" value="${h(r.to)}" style="max-width:170px">
    <button class="btn">إضافة</button>
  </form>
  ${expenses.length ? `<div class="tbl-wrap"><table class="tbl"><tbody>${expenses.map(e => `<tr><td>${h(e.title)}</td><td>${h(e.day)}</td><td><b>${money(e.amount)}</b></td>
    <td><form method="post" action="/admin/expenses/${e.id}/delete" data-confirm="حذف المصروف؟"><input type="hidden" name="back" value="${h(back)}"><button class="btn sm danger ghost">حذف</button></form></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">ما في مصاريف في هذه الفترة.</p>'}
</section>`;
}

// ---------- تغيير كلمة السر ----------
function password() {
  return `
<section class="card narrow-card">
  <form class="form" method="post" action="/admin/password" autocomplete="off">
    <label>كلمة السر الحالية<input type="password" name="current" required autocomplete="current-password"></label>
    <label>كلمة السر الجديدة <small>(8 حروف أو أرقام على الأقل)</small><input type="password" name="new_password" required minlength="8" autocomplete="new-password"></label>
    <label>أعيدي كتابة كلمة السر الجديدة<input type="password" name="confirm" required minlength="8" autocomplete="new-password"></label>
    <button class="btn">تغيير كلمة السر</button>
  </form>
  <p class="muted small">بعد التغيير، أي جهاز ثاني مسجّل دخول للوحة بيطلع تلقائياً.<br>
  نسيت كلمة السر؟ في Render أضف متغير <code dir="ltr">RESET_ADMIN_PASSWORD</code> بقيمة <code>1</code>، فترجع كلمة السر إلى قيمة <code dir="ltr">ADMIN_PASSWORD</code>. بعد الدخول احذف المتغير.</p>
</section>`;
}

module.exports = { layout, login, dashboard, orders, order, invoice, products, productForm, categories, addons, cities, content, photos, reviews, coupons, offices, profits, password };
