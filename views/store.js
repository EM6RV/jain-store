// صفحات المتجر (الواجهة)
const { thumb, h, money, parseImages, packItems, list, STATUSES, fmtDate, waLink } = require('../lib/util');
const { icon } = require('./layout');

const img0 = (p) => parseImages(p)[0] || '/images/hero-box.jpg';
const hasNopack = (p) => p.price_nopack > 0 && p.price_nopack < p.price;

function priceTag(p) {
  return `<span class="price">${money(p.price)}</span>${p.old_price && p.old_price > p.price ? `<s class="old-price">${money(p.old_price)}</s>` : ''}`;
}

function productCard(p) {
  const imgs = parseImages(p);
  const out = p.stock <= 0;
  const off = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  return `<article class="card reveal">
  <a href="/p/${encodeURIComponent(p.slug)}" class="card-media">
    <img src="${h(thumb(imgs[0]) || '/images/hero-box.jpg')}" alt="${h(p.name)}" loading="lazy" width="400" height="500">
    ${imgs[1] ? `<img class="alt" src="${h(thumb(imgs[1]))}" alt="" loading="lazy" width="400" height="500">` : ''}
    ${out ? '<span class="badge badge-muted">نفدت الكمية</span>' : p.badge ? `<span class="badge">${h(p.badge)}</span>` : ''}
    ${off && !out ? `<span class="badge badge-off">-${off}%</span>` : ''}
  </a>
  <div class="card-body">
    <h3><a href="/p/${encodeURIComponent(p.slug)}">${h(p.name)}</a></h3>
    <div class="card-foot">
      <div class="prices">${priceTag(p)}${hasNopack(p) ? `<small class="nopack-line">بدون باكج ${money(p.price_nopack)}</small>` : ''}</div>
      ${out ? '' : `<button class="add-btn" data-quick-add="${p.id}" data-needs-options="${list(p.colors).length > 1 || list(p.sizes).length || hasNopack(p) ? 1 : 0}" data-slug="${h(p.slug)}" aria-label="أضيفي ${h(p.name)} للسلة">+</button>`}
    </div>
  </div>
</article>`;
}

const sectionHead = (kicker, title, link) => `<div class="section-head reveal">
  <div><span class="kicker">${kicker}</span><h2>${title}</h2></div>
  ${link ? `<a href="${link}" class="link-more">عرض الكل ←</a>` : ''}
</div>`;

const stars = (n) => '★'.repeat(Math.max(0, Math.min(5, n || 5))) + '<span class="dim">' + '★'.repeat(5 - Math.max(0, Math.min(5, n || 5))) + '</span>';

// ---------------- الرئيسية ----------------
function home({ s, cats, pinned, best, spotlight, photos, reviews }) {
  return `
<section class="hero">
  <div class="container hero-grid">
    <div class="hero-text">
      <span class="kicker hero-kicker">${h(s.hero_kicker)}</span>
      <h1>${h(s.hero_title)}</h1>
      <p>${h(s.hero_subtitle)}</p>
      <div class="hero-cta">
        <a href="/shop" class="btn btn-primary btn-lg">تسوّقي الآن</a>
        <a href="/shop?cat=sets" class="btn btn-outline btn-lg">جهّزي هدية 🎁</a>
      </div>
      <ul class="hero-perks">
        <li><span>🚚</span>لكل مدن ليبيا</li>
        <li><span>💵</span>الدفع عند الاستلام</li>
        <li><span>🎀</span>تغليف هدية</li>
      </ul>
    </div>
    <div class="hero-visual">
      <img src="${h(s.hero_image)}" alt="${h(s.store_name)}" width="1000" height="1250" fetchpriority="high">
      ${s.hero_sticker ? `<div class="hero-sticker">${h(s.hero_sticker)}</div>` : ''}
    </div>
  </div>
</section>

<section class="section cats-section">
  <div class="container">
    <div class="cats-row">
      ${cats.map(c => `<a class="cat-bubble reveal" href="/shop?cat=${h(c.slug)}">
        <span class="ring"><img src="${h(thumb(c.image) || '/images/hero-box.jpg')}" alt="" loading="lazy" width="120" height="120"></span>
        <span>${h(c.name)}</span></a>`).join('')}
    </div>
  </div>
</section>

${pinned.length ? `<section class="section">
  <div class="container">
    ${sectionHead('📌 مثبّت', 'عروض لا تفوتك', '/shop?sort=offers')}
    <div class="pinned-grid">
      ${pinned.map(p => `<a class="pinned reveal" href="/p/${encodeURIComponent(p.slug)}">
        <img src="${h(thumb(img0(p)))}" alt="${h(p.name)}" loading="lazy" width="400" height="500">
        <span class="pin-tag">Pinned</span>
        <span class="pin-price">بس بـ ${h(String(p.price))} د 💕</span>
        <span class="pin-name">${h(p.name)}</span>
      </a>`).join('')}
    </div>
  </div>
</section>` : ''}

${spotlight ? `<section class="spotlight">
  <div class="container spot-grid">
    <div class="spot-frame reveal">
      <div class="spot-light"></div>
      <div class="octagon"><img src="${h(thumb(img0(spotlight)))}" alt="${h(spotlight.name)}" loading="lazy" width="600" height="600"></div>
    </div>
    <div class="spot-text reveal">
      <span class="kicker gold">✦ ${h(s.spotlight_title)}</span>
      <h2>${h(spotlight.name)}</h2>
      <p>${h(s.spotlight_text)}</p>
      <div class="spot-price">${priceTag(spotlight)}</div>
      <a href="/p/${encodeURIComponent(spotlight.slug)}" class="btn btn-gold btn-lg">شوفيها عن قرب</a>
    </div>
  </div>
</section>` : ''}

<section class="section">
  <div class="container">
    ${sectionHead('💗 حبّوها زبوناتنا', 'الأكثر طلباً', '/shop?sort=best')}
    <div class="grid products-grid">${best.map(productCard).join('')}</div>
  </div>
</section>

<section class="section steps-section scallop-top">
  <div class="container">
    <div class="section-head center reveal"><div><span class="kicker">بكل بساطة</span><h2>كيف يوصلك طلبك</h2></div></div>
    <div class="steps">
      <div class="step reveal"><span class="step-icon">💍</span><b>1. اختاري قطعتك</b><p>تصفحي واختاري اللي يعجبك وضيفيه للسلة.</p></div>
      <div class="step reveal"><span class="step-icon">🎀</span><b>2. نغلّفها كهدية</b><p>تجي في بوكس JAIN الوردي مع كرت برسالتك.</p></div>
      <div class="step reveal"><span class="step-icon">🚚</span><b>3. توصلك لباب بيتك</b><p>لكل مدن ليبيا، وتدفعي عند الاستلام.</p></div>
    </div>
  </div>
</section>

${s.prize_enabled === '1' ? `<section class="section">
  <div class="container">
    <div class="prize reveal">
      <div class="prize-text"><span class="kicker">🎉 جوائز</span><h2>${h(s.prize_title)}</h2><p>${h(s.prize_text)}</p>
        ${s.tiktok ? `<a href="${h(s.tiktok)}" target="_blank" rel="noopener" class="btn btn-light">${icon.tt} تابعينا على تيك توك</a>` : ''}</div>
      ${s.prize_image ? `<img src="${h(s.prize_image)}" alt="" loading="lazy">` : '<div class="prize-confetti" aria-hidden="true">🎁</div>'}
    </div>
  </div>
</section>` : ''}

${photos.length ? `<section class="section">
  <div class="container">
    ${sectionHead('📸 تصوير زبائن', 'من عندكم لعندنا', '')}
    <div class="photo-grid">
      ${photos.map(p => `<figure class="reveal" data-lightbox="${h(p.image)}"><img src="${h(thumb(p.image))}" alt="${h(p.caption || 'صورة من زبونة')}" loading="lazy"></figure>`).join('')}
    </div>
  </div>
</section>` : ''}

${reviews.length ? `<section class="section reviews-section" id="reviews">
  <div class="container">
    ${sectionHead('💬 زبوناتي الحلوين', 'شن قالوا علينا', '')}
    <div class="reviews-track">
      ${reviews.map(r => `<figure class="review reveal">
        ${r.image ? `<img src="${h(thumb(r.image))}" alt="لقطة رأي زبونة" loading="lazy">` : ''}
        <div class="bubble"><p>${h(r.text)}</p></div>
        <figcaption><span class="stars">${stars(r.rating)}</span><b>${h(r.name)}</b>${r.city ? ` · ${h(r.city)}` : ''}</figcaption>
      </figure>`).join('')}
    </div>
  </div>
</section>` : ''}
`;
}

// ---------------- المتجر ----------------
function shop({ products, cats, colors, q }) {
  const opt = (v, label, cur) => `<option value="${h(v)}" ${String(cur || '') === String(v) ? 'selected' : ''}>${label}</option>`;
  const curCat = cats.find(c => c.slug === q.cat);
  return `
<section class="page-head">
  <div class="container">
    <nav class="crumbs"><a href="/">الرئيسية</a> / <span>${curCat ? h(curCat.name) : 'المتجر'}</span></nav>
    <h1>${curCat ? h(curCat.name) : q.q ? `نتائج البحث عن "${h(q.q)}"` : 'كل القطع'}</h1>
    <div class="chips">
      <a class="chip ${!q.cat ? 'on' : ''}" href="/shop">الكل</a>
      ${cats.map(c => `<a class="chip ${q.cat === c.slug ? 'on' : ''}" href="/shop?cat=${h(c.slug)}">${h(c.name)}</a>`).join('')}
    </div>
  </div>
</section>
<section class="section section-tight">
  <div class="container">
    <form class="filters" method="get" action="/shop" data-autosubmit>
      ${q.cat ? `<input type="hidden" name="cat" value="${h(q.cat)}">` : ''}
      ${q.q ? `<input type="hidden" name="q" value="${h(q.q)}">` : ''}
      <label>اللون<select name="color">${opt('', 'كل الألوان', q.color)}${colors.map(c => opt(c, h(c), q.color)).join('')}</select></label>
      <label>السعر من<input type="number" name="min" min="0" value="${h(q.min || '')}" placeholder="0" inputmode="numeric"></label>
      <label>إلى<input type="number" name="max" min="0" value="${h(q.max || '')}" placeholder="∞" inputmode="numeric"></label>
      <label>الترتيب<select name="sort">${opt('new', 'الأحدث', q.sort)}${opt('best', 'الأكثر طلباً', q.sort)}${opt('low', 'الأقل سعراً', q.sort)}${opt('high', 'الأعلى سعراً', q.sort)}${opt('offers', 'العروض', q.sort)}</select></label>
      <label class="check"><input type="checkbox" name="instock" value="1" ${q.instock ? 'checked' : ''}> المتوفر فقط</label>
      <noscript><button class="btn btn-primary btn-sm">تطبيق</button></noscript>
    </form>
    <p class="muted count">${products.length} قطعة</p>
    ${products.length ? `<div class="grid products-grid">${products.map(productCard).join('')}</div>`
      : `<div class="empty"><span>🔍</span><p>ما لقينا قطع بهذه المواصفات.</p><a href="/shop" class="btn btn-outline">عرض كل القطع</a></div>`}
  </div>
</section>`;
}

// صور القطع اللي في الباقة: الصورة الأولى كبيرة والباقي مصغّرات (تكبير بالضغط)
const packImgs = (k) => {
  let imgs = []; try { imgs = JSON.parse(k.images || '[]'); } catch { }
  if (!imgs.length && k.image) imgs = [k.image];
  if (!imgs.length) return '';
  return `<span class="pack-imgs"><span class="addon-img" data-lightbox="${h(imgs[0])}"><img src="${h(thumb(imgs[0]))}" alt="" loading="lazy"></span>${imgs.length > 1 ? `<span class="pack-thumbs">${imgs.slice(1, 5).map(u => `<img src="${h(thumb(u))}" alt="" loading="lazy" data-lightbox="${h(u)}">`).join('')}</span>` : ''}</span>`;
};
const packChips = (items) => items.length ? `<small class="pack-items">${items.map(x => `<i>${h(x)}</i>`).join('')}</small>` : '';

// بطاقة اختيار كرت أو بوكس (صورة + اسم + سعر)
function addonOpt(name, a, checked) {
  const price = Number(a.price) > 0 ? '+' + money(a.price) : 'مجاناً';
  return `<label class="addon-opt ${checked ? 'on' : ''}"><input type="radio" name="${name}" value="${a.id}" ${checked ? 'checked' : ''}>
    <span class="addon-img">${a.image ? `<img src="${h(thumb(a.image))}" alt="" loading="lazy">` : '🎀'}</span><b>${h(a.name)}</b><em>${price}</em></label>`;
}

// ---------------- صفحة المنتج ----------------
function product({ p, cat, related, s, url, addons = [] }) {
  const cards = addons.filter(a => a.kind === 'card'), boxes = addons.filter(a => a.kind === 'box'), packs = addons.filter(a => a.kind === 'pack');
  const defPack = packItems(p.pack_items).length ? packItems(p.pack_items) : packItems(s.pack_text);
  const imgs = parseImages(p); if (!imgs.length) imgs.push('/images/hero-box.jpg');
  const colors = list(p.colors); const sizes = list(p.sizes);
  const out = p.stock <= 0;
  const waText = `مرحبا JAIN 💕 نبي نطلب: ${p.name} (${money(p.price)})\n${url}`;
  return `
<section class="section section-tight">
  <div class="container">
    <nav class="crumbs"><a href="/">الرئيسية</a> / <a href="/shop">المتجر</a>${cat ? ` / <a href="/shop?cat=${h(cat.slug)}">${h(cat.name)}</a>` : ''} / <span>${h(p.name)}</span></nav>
    <div class="product-grid">
      <div class="gallery">
        <div class="gallery-main" data-lightbox="${h(imgs[0])}">
          <img src="${h(imgs[0])}" alt="${h(p.name)}" id="mainImg" width="800" height="1000">
          ${p.badge && !out ? `<span class="badge">${h(p.badge)}</span>` : ''}
          <span class="zoom-hint">🔍 اضغطي للتكبير</span>
        </div>
        ${imgs.length > 1 || p.video ? `<div class="thumbs">
          ${imgs.map((src, i) => `<button type="button" class="thumb ${i === 0 ? 'on' : ''}" data-src="${h(src)}"><img src="${h(thumb(src))}" alt="" loading="lazy"></button>`).join('')}
          ${p.video ? `<button type="button" class="thumb thumb-video" data-video="${h(p.video)}">▶</button>` : ''}
        </div>` : ''}
      </div>
      <div class="product-info">
        ${cat ? `<a class="kicker" href="/shop?cat=${h(cat.slug)}">${h(cat.name)}</a>` : ''}
        <h1>${h(p.name)}</h1>
        <div class="product-price" data-live-price>${priceTag(p)}</div>
        ${hasNopack(p) ? `<p class="nopack-note">السعر مع الباكج الكامل — وتقدري تختاري القطعة فقط بـ ${money(p.price_nopack)}</p>` : ''}
        <p class="stock ${out ? 'out' : p.stock <= 3 ? 'low' : ''}">${out ? 'نفدت الكمية حالياً' : p.stock <= 3 ? `باقي ${p.stock} قطع فقط!` : '✓ متوفر'}</p>
        <form class="buy-form" data-product='${h(JSON.stringify({ id: p.id, name: p.name, price: p.price, price_nopack: hasNopack(p) ? p.price_nopack : null, image: imgs[0], slug: p.slug, stock: p.stock }))}'>
          ${colors.length ? `<fieldset><legend>اللون</legend><div class="opt-row">${colors.map((c, i) => `<label class="opt"><input type="radio" name="color" value="${h(c)}" ${i === 0 ? 'checked' : ''}><span>${h(c)}</span></label>`).join('')}</div></fieldset>` : ''}
          ${sizes.length ? `<fieldset><legend>المقاس</legend><div class="opt-row">${sizes.map((c, i) => `<label class="opt"><input type="radio" name="size" value="${h(c)}" ${i === 0 ? 'checked' : ''}><span>${h(c)}</span></label>`).join('')}</div></fieldset>` : ''}
          <fieldset><legend>الكمية</legend>
            <div class="qty"><button type="button" data-step="-1" aria-label="أقل">−</button><input type="number" name="qty" value="1" min="1" max="${Math.max(1, p.stock)}" inputmode="numeric" aria-label="الكمية"><button type="button" data-step="1" aria-label="أكثر">+</button></div>
          </fieldset>
          <div class="gift-box">
            ${hasNopack(p) ? `<fieldset class="pack-choice"><legend>الباكج</legend>
              <label class="pack-opt"><input type="radio" name="gift" value="1" checked data-price="${p.price}"><span><b>📦 مع الباكج الكامل</b>${(() => { const it = packItems(p.pack_items).length ? packItems(p.pack_items) : packItems(s.pack_text); return it.length ? `<small class="pack-items">${it.map(x => `<i>${h(x)}</i>`).join('')}</small>` : ''; })()}</span><em>${money(p.price)}</em></label>
              <label class="pack-opt"><input type="radio" name="gift" value="" data-price="${p.price_nopack}"><span><b>القطعة فقط</b><small>بدون باكج</small></span><em>${money(p.price_nopack)}</em></label>
            </fieldset>`
            : `<label class="check"><input type="checkbox" name="gift" value="1" checked> 🎁 تغليف هدية ${Number(s.gift_wrap_price) > 0 ? `(+${money(s.gift_wrap_price)})` : '(مجاناً)'}</label>`}
          </div>
          ${packs.length ? `<fieldset class="addon-box pack-pick"><legend>📦 اختاري الباقة</legend>
            <div class="addon-grid addon-grid-wide">
              <label class="addon-opt on"><input type="radio" name="pack_id" value="" checked><b>الباقة الاعتيادية</b>${packChips(defPack)}<em>مشمول</em></label>
              ${packs.map(k => `<label class="addon-opt"><input type="radio" name="pack_id" value="${k.id}">${packImgs(k)}<b>${h(k.name)}</b>${packChips(packItems(k.items))}<em>${Number(k.price) > 0 ? '+' + money(k.price) : 'مجاناً'}</em></label>`).join('')}
            </div>
          </fieldset>` : ''}
          ${boxes.length ? `<fieldset class="addon-box"><legend>🎁 اختاري البوكس</legend>
            <div class="addon-grid">
              <label class="addon-opt on"><input type="radio" name="box_id" value="" checked><span class="addon-none">🎁</span><b>البوكس الاعتيادي</b><em>مشمول</em></label>
              ${boxes.map(b => addonOpt('box_id', b)).join('')}
            </div>
          </fieldset>` : ''}
          <div class="card-box">
            <label class="check"><input type="checkbox" name="card" value="1"> 💌 أضيفي كرت برسالة ${cards.length ? '' : Number(s.card_price) > 0 ? `<b>(+${money(s.card_price)})</b>` : '(مجاناً)'}</label>
            <div class="card-fields" hidden>
              ${cards.length ? `<div class="addon-grid">${cards.map((c, i) => addonOpt('card_id', c, i === 0)).join('')}</div>` : ''}
              <textarea name="gift_msg" rows="2" maxlength="200" placeholder="اكتبي رسالتك — مثلاً: كل عام وأنتِ بخير يا أحلى أخت 💕"></textarea>
            </div>
          </div>
          <div class="buy-actions">
            <button type="submit" class="btn btn-primary btn-lg btn-block" ${out ? 'disabled' : ''}>${out ? 'نفدت الكمية' : 'أضيفي للسلة 🛍️'}</button>
            ${s.whatsapp ? `<a class="btn btn-wa btn-lg btn-block" href="${h(waLink(s.whatsapp, waText))}" target="_blank" rel="noopener">${icon.wa} اطلبي عبر واتساب</a>` : ''}
          </div>
        </form>
        <div class="desc"><h2>عن القطعة</h2><p>${h(p.description || '').replace(/\n/g, '<br>')}</p></div>
        <ul class="assure">
          <li>🚚 توصيل لجميع مدن ليبيا</li><li>💵 الدفع عند الاستلام</li><li>🔁 استبدال خلال 3 أيام للعيوب المصنعية</li>
        </ul>
      </div>
    </div>
  </div>
</section>
${related.length ? `<section class="section">
  <div class="container">
    ${sectionHead('✨ كمّلي إطلالتك', 'قطع تليق معاها', '')}
    <div class="grid products-grid">${related.map(productCard).join('')}</div>
  </div>
</section>` : ''}
<div class="sticky-buy only-mobile" ${out ? 'hidden' : ''}>
  <div><b>${h(p.name)}</b><span data-sticky-price>${money(p.price)}</span></div>
  <button class="btn btn-primary" data-sticky-add>أضيفي للسلة</button>
</div>`;
}

// ---------------- السلة وإتمام الطلب ----------------
function cart({ cities, s }) {
  return `
<section class="page-head"><div class="container"><nav class="crumbs"><a href="/">الرئيسية</a> / <span>السلة</span></nav><h1>سلتك وإتمام الطلب</h1></div></section>
<section class="section section-tight">
  <div class="container checkout-grid">
    <div>
      <div class="panel"><h2>القطع</h2><div data-cart-list><p class="muted">جاري التحميل...</p></div></div>
    </div>
    <form class="panel checkout-form" id="checkout" novalidate>
      <h2>بيانات التوصيل</h2>
      <label>الاسم<input name="name" required autocomplete="name" placeholder="اسمك الكامل"></label>
      <label>رقم الهاتف<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="09XXXXXXXX" dir="ltr"></label>
      <label>المدينة<select name="city" required><option value="">اختاري مدينتك</option>${cities.map(c => `<option value="${h(c.name)}" data-fee="${c.fee}">${h(c.name)} — توصيل ${money(c.fee)}</option>`).join('')}</select></label>
      <label>العنوان / المنطقة<input name="address" required placeholder="المنطقة، أقرب معلم"></label>
      <label>ملاحظات (اختياري)<textarea name="notes" rows="2" placeholder="أي تفاصيل تساعدنا"></textarea></label>
      <div class="coupon"><input name="coupon" placeholder="كود الخصم" dir="ltr"><button type="button" class="btn btn-outline btn-sm" data-apply-coupon>تطبيق</button></div>
      <p class="coupon-msg muted" data-coupon-msg></p>
      <div class="summary">
        <div class="row-between"><span>المجموع</span><span data-sum-sub>0</span></div>
        <div class="row-between"><span>التوصيل</span><span data-sum-del>اختاري المدينة</span></div>
        <div class="row-between discount" data-sum-disc-row hidden><span>الخصم</span><span data-sum-disc>0</span></div>
        <div class="row-between total"><span>الإجمالي</span><strong data-sum-total>0</strong></div>
      </div>
      <p class="pay-note">💵 الدفع نقداً عند الاستلام</p>
      <p class="form-error" data-form-error hidden></p>
      <button class="btn btn-primary btn-lg btn-block" type="submit">تأكيد الطلب 💕</button>
    </form>
  </div>
</section>
`;
}

function thanks({ order, items, s, wa }) {
  return `
<section class="section">
  <div class="container narrow">
    <div class="panel thanks">
      <div class="thanks-icon">💕</div>
      <h1>شكراً ${h(String(order.name || '').split(' ')[0])}! وصلنا طلبك</h1>
      <p>رقم طلبك: <b class="code" dir="ltr">${h(order.code)}</b> — احتفظي به لتتبع الطلب.</p>
      <p class="muted">بنتواصل معك قريباً على ${h(order.phone)} لتأكيد الطلب.</p>
      <ul class="thanks-items">${items.map(i => `<li><img src="${h(thumb(i.image) || '/images/hero-box.jpg')}" alt=""><span>${h(i.name)} × ${i.qty}${i.gift ? ' 🎁' : ''}</span><b>${money(i.price * i.qty + (i.card_fee || 0) + (i.box_fee || 0) + (i.pack_fee || 0))}</b></li>`).join('')}</ul>
      <div class="row-between total"><span>الإجمالي (مع التوصيل)</span><strong>${money(order.total)}</strong></div>
      ${wa ? `<a class="btn btn-wa btn-lg btn-block" href="${h(wa)}" target="_blank" rel="noopener">${icon.wa} أرسلي الطلب على واتساب لتأكيد أسرع</a>` : ''}
      <a class="btn btn-ghost btn-block" href="/">الرجوع للمتجر</a>
    </div>
  </div>
</section>
<script>try{localStorage.removeItem('jain_cart')}catch(e){}</script>`;
}

function track({ order, items, error, q }) {
  const steps = ['new', 'confirmed', 'preparing', 'shipped', 'delivered'];
  const idx = order ? steps.indexOf(order.status) : -1;
  return `
<section class="page-head"><div class="container"><h1>تتبع طلبك 📦</h1></div></section>
<section class="section section-tight">
  <div class="container narrow">
    <form class="panel track-form" method="get" action="/track">
      <label>رقم الطلب<input name="code" required placeholder="JN-XXXXX" dir="ltr" value="${h(q.code || '')}"></label>
      <label>رقم الهاتف<input name="phone" required placeholder="09XXXXXXXX" dir="ltr" inputmode="tel" value="${h(q.phone || '')}"></label>
      <button class="btn btn-primary">تتبعي</button>
    </form>
    ${error ? `<p class="form-error">${h(error)}</p>` : ''}
    ${order ? `<div class="panel">
      <div class="row-between"><h2 dir="ltr">${h(order.code)}</h2><span class="status" style="--c:${STATUSES[order.status]?.color}">${STATUSES[order.status]?.label}</span></div>
      <p class="muted">${fmtDate(order.created_at)} · ${h(order.city)}</p>
      ${order.status === 'cancelled' ? '<p class="form-error">تم إلغاء هذا الطلب. تواصلي معنا لأي استفسار.</p>' : `<ol class="timeline">${steps.map((st, i) => `<li class="${i <= idx ? 'done' : ''}">${STATUSES[st].label}</li>`).join('')}</ol>`}
      <ul class="thanks-items">${items.map(i => `<li><img src="${h(thumb(i.image) || '/images/hero-box.jpg')}" alt=""><span>${h(i.name)} × ${i.qty}</span><b>${money(i.price * i.qty + (i.card_fee || 0) + (i.box_fee || 0) + (i.pack_fee || 0))}</b></li>`).join('')}</ul>
      <div class="row-between total"><span>الإجمالي</span><strong>${money(order.total)}</strong></div>
    </div>` : ''}
  </div>
</section>`;
}

const para = (t) => h(t || '').split(/\n\s*\n/).map(x => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('');

function about({ s }) {
  return `
<section class="page-head"><div class="container"><h1>من نحن 💕</h1></div></section>
<section class="section section-tight">
  <div class="container about-grid">
    <div class="panel prose">${para(s.about_text)}
      <h2 id="policy">سياسة الاستبدال</h2>${para(s.exchange_policy)}
    </div>
    <img class="about-img" src="/images/hero-box.jpg" alt="بوكس JAIN" loading="lazy">
  </div>
</section>`;
}

function faq({ s }) {
  const items = String(s.faq || '').split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => { const [q, ...a] = b.split('\n'); return { q, a: a.join('\n') }; });
  return `
<section class="page-head"><div class="container"><h1>الأسئلة الشائعة</h1></div></section>
<section class="section section-tight">
  <div class="container narrow">
    ${items.map(i => `<details class="faq"><summary>${h(i.q)}</summary><div>${para(i.a)}</div></details>`).join('')}
    <div class="panel center"><p>ما لقيتي إجابتك؟</p>${s.whatsapp ? `<a class="btn btn-wa" href="${h(waLink(s.whatsapp))}" target="_blank" rel="noopener">${icon.wa} اسألينا على واتساب</a>` : ''}</div>
  </div>
</section>`;
}

const notFound = () => `<section class="section"><div class="container narrow center empty"><span>🎀</span><h1>الصفحة غير موجودة</h1><p class="muted">يمكن الرابط تغيّر أو القطعة انحذفت.</p><a class="btn btn-primary" href="/shop">تصفحي المتجر</a></div></section>`;
const errorPage = () => `<section class="section"><div class="container narrow center empty"><span>😕</span><h1>صار خطأ بسيط</h1><p class="muted">جرّبي مرة ثانية بعد لحظات.</p><a class="btn btn-primary" href="/">الرئيسية</a></div></section>`;

module.exports = { home, shop, product, cart, thanks, track, about, faq, notFound, errorPage };
