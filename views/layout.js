// القالب العام لصفحات المتجر (الهيدر + الفوتر + سلة جانبية)
const { h, waLink, packItems } = require('../lib/util');

const icon = {
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 7h12l1 14H5L6 7z"/><path d="M9 7V6a3 3 0 0 1 6 0v1"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3z"/></svg>',
  ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
  tt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.6 5.8A4.3 4.3 0 0 1 15.5 3h-3.2v12.4a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9.7a5.8 5.8 0 1 0 5 5.7V9.1a7.4 7.4 0 0 0 4.3 1.4V7.3a4.3 4.3 0 0 1-3.2-1.5z"/></svg>'
};

// الكروت والبوكسات الظاهرة للزبونة (للسلة وصفحة المنتج)
const pickAddons = (all) => {
  const f = (kind) => all.filter(a => a.kind === kind).map(a => ({ id: a.id, name: a.name, price: Number(a.price) || 0, image: a.image || '' }));
  const packs = all.filter(a => a.kind === 'pack').map(a => ({ id: a.id, name: a.name, price: Number(a.price) || 0, image: a.image || '', items: packItems(a.items) }));
  return { cards: f('card'), boxes: f('box'), packs };
};

function layout({ s, cats = [], addons = [], title, desc, body, path = '/', og = {}, base = '' }) {
  const fullTitle = title ? `${title} | ${s.store_name}` : `${s.store_name} — متجر إكسسوارات | توصيل لجميع مدن ليبيا`;
  const description = desc || s.hero_subtitle;
  const ogImage = og.image ? (og.image.startsWith('http') ? og.image : base + og.image) : base + '/images/og.jpg';
  const nav = [
    ['/', 'الرئيسية'], ['/shop', 'المتجر'], ['/shop?cat=sets', 'الأطقم'], ['/shop?cat=bracelets', 'الأساور'], ['/#reviews', 'آراء زبوناتي'], ['/about', 'من نحن']
  ];
  const logo = s.logo_image
    ? `<img src="${h(s.logo_image)}" alt="${h(s.store_name)}" width="136" height="56">`
    : `<span class="logo-bold">JAIN</span><span class="logo-script">jain</span>`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${h(fullTitle)}</title>
<meta name="description" content="${h(description)}">
<meta name="theme-color" content="#FEE2EE">
<meta property="og:type" content="${og.type || 'website'}">
<meta property="og:title" content="${h(title || s.store_name)}">
<meta property="og:description" content="${h(description)}">
<meta property="og:image" content="${h(ogImage)}">
<meta property="og:locale" content="ar_LY">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/images/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@300;400;500;600;700;800&family=Dancing+Script:wght@600;700&family=Montserrat:wght@700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/style.css?v=7">
</head>
<body>
<div class="announce" role="note"><div class="announce-track"><span>${h(s.announcement)}</span><span aria-hidden="true">${h(s.announcement)}</span><span aria-hidden="true">${h(s.announcement)}</span></div></div>

<header class="site-header">
  <div class="container header-row">
    <button class="icon-btn only-mobile" data-open="menu" aria-label="القائمة">${icon.menu}</button>
    <a href="/" class="logo" aria-label="${h(s.store_name)} — الرئيسية">${logo}</a>
    <nav class="main-nav" aria-label="القائمة الرئيسية">
      ${nav.map(([u, t]) => `<a href="${u}" class="${path === u ? 'active' : ''}">${t}</a>`).join('')}
    </nav>
    <div class="header-actions">
      <button class="icon-btn" data-open="search" aria-label="بحث">${icon.search}</button>
      <button class="icon-btn cart-btn" data-open="cart" aria-label="السلة">${icon.bag}<span class="cart-count" data-cart-count hidden>0</span></button>
    </div>
  </div>
  <form class="search-bar" action="/shop" method="get" role="search" hidden>
    <div class="container"><input type="search" name="q" placeholder="ابحثي عن خاتم، سلسلة، طقم..." aria-label="بحث"><button class="btn btn-primary btn-sm">بحث</button></div>
  </form>
</header>

<aside class="drawer drawer-menu" id="menu" aria-hidden="true">
  <div class="drawer-head"><img src="${h(s.logo_image || '/images/logo.png')}" alt="" height="40"><button class="icon-btn" data-close aria-label="إغلاق">${icon.close}</button></div>
  <nav class="drawer-nav">
    ${nav.map(([u, t]) => `<a href="${u}">${t}</a>`).join('')}
    <hr>
    ${cats.map(c => `<a href="/shop?cat=${h(c.slug)}">${h(c.name)}</a>`).join('')}
    <a href="/track">تتبع طلبك</a><a href="/faq">الأسئلة الشائعة</a>
  </nav>
</aside>

<aside class="drawer drawer-cart" id="cart" aria-hidden="true">
  <div class="drawer-head"><h3>سلتك 🛍️</h3><button class="icon-btn" data-close aria-label="إغلاق">${icon.close}</button></div>
  <div class="drawer-body" data-mini-cart><p class="muted center">جاري التحميل...</p></div>
  <div class="drawer-foot">
    <div class="row-between"><span>المجموع</span><strong data-mini-total>0 د.ل</strong></div>
    <a href="/cart" class="btn btn-primary btn-block">إتمام الطلب</a>
    <button class="btn btn-ghost btn-block" data-close>متابعة التسوق</button>
  </div>
</aside>
<div class="overlay" data-close hidden></div>

<main id="main">
${body}
</main>

<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <img src="${h(s.logo_image || '/images/logo.png')}" alt="${h(s.store_name)}" width="150" loading="lazy">
      <p>${h(s.footer_text)}</p>
      <div class="socials">
        ${s.instagram ? `<a href="${h(s.instagram)}" target="_blank" rel="noopener" aria-label="انستغرام">${icon.ig}</a>` : ''}
        ${s.tiktok ? `<a href="${h(s.tiktok)}" target="_blank" rel="noopener" aria-label="تيك توك">${icon.tt}</a>` : ''}
        ${s.whatsapp ? `<a href="${h(waLink(s.whatsapp))}" target="_blank" rel="noopener" aria-label="واتساب">${icon.wa}</a>` : ''}
      </div>
    </div>
    <div><h4>تسوّقي</h4>${cats.map(c => `<a href="/shop?cat=${h(c.slug)}">${h(c.name)}</a>`).join('')}</div>
    <div><h4>مساعدة</h4><a href="/track">تتبع طلبك</a><a href="/faq">الأسئلة الشائعة</a><a href="/about#policy">سياسة الاستبدال</a><a href="/about">من نحن</a></div>
    <div><h4>التوصيل</h4><p>🇱🇾 لجميع مدن ليبيا</p><p>💵 الدفع عند الاستلام</p><p>🎁 تغليف هدية مع كل طلب</p></div>
  </div>
  <div class="container footer-bottom">© ${new Date().getFullYear()} ${h(s.store_name)} — جميع الحقوق محفوظة</div>
</footer>

${s.whatsapp ? `<a class="wa-float" href="${h(waLink(s.whatsapp, 'مرحبا JAIN 💕'))}" target="_blank" rel="noopener" aria-label="تواصلي معنا على واتساب">${icon.wa}</a>` : ''}
<div class="toast" role="status" aria-live="polite" hidden></div>
<script>window.JAIN = { wa: ${JSON.stringify(s.whatsapp || '')} }; window.GIFT_PRICE = ${Number(s.gift_wrap_price) || 0}; window.CARD_PRICE = ${Number(s.card_price) || 0};
window.ADDONS = ${JSON.stringify(pickAddons(addons)).replace(/</g, '\\u003c')};</script>
<script src="/js/main.js?v=8" defer></script>
</body>
</html>`;
}

module.exports = { layout, icon };
