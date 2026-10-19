// =====================================================
// JAIN — سكربت المتجر: السلة، الأدراج، معرض الصور، إتمام الطلب
// السلة محفوظة في المتصفح (localStorage)
// =====================================================
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const money = (n) => { const v = Number(n || 0); return (Number.isInteger(v) ? v : v.toFixed(2)) + ' د.ل'; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // الصورة المصغّرة للسلة والقوائم
  const sm = (u) => (u && /^\/media\/\d+/.test(u) && !u.includes('?')) ? u + '?t=1' : (u || '');
  const GIFT = () => Number(window.GIFT_PRICE || 0);
  // السعر الأساسي = مع الباكج. إذا المنتج له سعر بدون باكج والزبونة ألغت الباكج، ننزل للسعر الأقل
  const unit = (i) => (i.p.price_nopack && !i.gift ? i.p.price_nopack : i.p.price);
  const extra = (i) => (!i.p.price_nopack && i.gift ? GIFT() : 0);
  // الكروت والبوكسات المعرّفة من لوحة التحكم (ولو ما في كروت نرجع لسعر الكرت الواحد القديم)
  const ADD = window.ADDONS || { cards: [], boxes: [], packs: [] };
  const cardOf = (i) => (i.card_id ? ADD.cards.find(c => c.id === Number(i.card_id)) : null);
  const boxOf = (i) => (i.box_id ? ADD.boxes.find(b => b.id === Number(i.box_id)) : null);
  const cardFee = (i) => (!i.card ? 0 : ADD.cards.length ? (cardOf(i) ? cardOf(i).price : 0) : Number(window.CARD_PRICE || 0));
  const boxFee = (i) => (boxOf(i) ? boxOf(i).price * i.qty : 0);
  const packOf = (i) => (i.pack_id && i.gift ? (ADD.packs || []).find(k => k.id === Number(i.pack_id)) : null);
  const packFee = (i) => (packOf(i) ? packOf(i).price * i.qty : 0);
  const lineTotal = (i) => unit(i) * i.qty + extra(i) + cardFee(i) + boxFee(i) + packFee(i);

  // ---------- تخزين السلة ----------
  const KEY = 'jain_cart';
  const Cart = {
    get() { try { const c = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(c) ? c : []; } catch { return []; } },
    set(items) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { } updateBadge(); },
    add(item) {
      const items = Cart.get();
      const key = (i) => [i.id, i.color || '', i.size || '', i.np ? (i.gift ? 'pack' : 'nopack') : '', i.card ? 'card:' + (i.card_id || '') + ':' + (i.gift_msg || '') : '', i.box_id ? 'box:' + i.box_id : '', i.pack_id && i.gift ? 'pack:' + i.pack_id : ''].join('|');
      const found = items.find(i => key(i) === key(item));
      if (found) { found.qty = Math.min(20, found.qty + item.qty); found.gift = item.gift; }
      else items.push(item);
      Cart.set(items);
    },
    count() { return Cart.get().reduce((a, i) => a + (i.qty || 1), 0); }
  };

  function updateBadge(bump) {
    const n = Cart.count();
    $$('[data-cart-count]').forEach(el => {
      el.textContent = n; el.hidden = n === 0;
      if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    });
  }

  // جلب بيانات المنتجات الحالية من السيرفر (السعر والصورة المحدّثة)
  async function hydrate() {
    let items = Cart.get();
    // كرت أو بوكس انحذف/أُوقف من اللوحة: نشيله من السلة بدل ما يعلّق الطلب
    let dirty = false;
    items.forEach(i => {
      if (i.box_id && !boxOf(i)) { i.box_id = 0; dirty = true; }
      if (i.pack_id && !(ADD.packs || []).some(k => k.id === Number(i.pack_id))) { i.pack_id = 0; dirty = true; }
      if (i.card && ADD.cards.length && !cardOf(i)) { i.card = false; i.card_id = 0; i.gift_msg = ''; dirty = true; }
    });
    if (dirty) Cart.set(items);
    if (!items.length) return [];
    const ids = [...new Set(items.map(i => i.id))].join(',');
    try {
      const r = await fetch('/api/products?ids=' + ids);
      const list = await r.json();
      const byId = Object.fromEntries(list.map(p => [p.id, p]));
      const valid = items.filter(i => byId[i.id]);
      if (valid.length !== items.length) Cart.set(valid);
      return valid.map(i => ({ ...i, p: byId[i.id] }));
    } catch { return items.map(i => ({ ...i, p: { name: i.name, price: i.price, price_nopack: i.price_nopack || null, image: i.image, slug: i.slug, stock: 99 } })); }
  }

  const details = (i) => [i.color, i.size ? 'مقاس ' + i.size : '', i.p && i.p.price_nopack ? (i.gift ? '📦 مع الباكج' : 'بدون باكج') : ''].filter(Boolean).map(esc).join(' · ');

  // ---------- الأدراج ----------
  const overlay = $('.overlay');
  function openDrawer(id) {
    if (id === 'search') { const bar = $('.search-bar'); bar.hidden = !bar.hidden; if (!bar.hidden) $('input', bar).focus(); return; }
    const d = document.getElementById(id); if (!d) return;
    d.classList.add('open'); d.setAttribute('aria-hidden', 'false'); overlay.hidden = false; document.body.classList.add('locked');
    if (id === 'cart') renderMini();
  }
  function closeDrawers() {
    $$('.drawer.open').forEach(d => { d.classList.remove('open'); d.setAttribute('aria-hidden', 'true'); });
    overlay.hidden = true; document.body.classList.remove('locked');
  }
  document.addEventListener('click', (e) => {
    const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); openDrawer(o.dataset.open); }
    if (e.target.closest('[data-close]')) closeDrawers();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawers(); closeLightbox(); } });

  async function renderMini() {
    const box = $('[data-mini-cart]'); if (!box) return;
    const items = await hydrate();
    if (!items.length) {
      box.innerHTML = '<div class="cart-empty"><span>🛍️</span><p>سلتك فاضية</p><a class="btn btn-outline btn-sm" href="/shop">تسوقي الآن</a></div>';
      $('[data-mini-total]').textContent = money(0); return;
    }
    box.innerHTML = items.map((i, idx) => `<div class="mini-item">
      <img src="${esc(sm(i.p.image))}" alt="">
      <div><b>${esc(i.p.name)}</b><small>${details(i)}${!i.p.price_nopack && i.gift ? ' 🎁' : ''}${packOf(i) ? ' · 📦 ' + esc(packOf(i).name) : ''}${boxOf(i) ? ' · 🎁 ' + esc(boxOf(i).name) : ''}${i.card ? ' · 💌 كرت' : ''}</small><div class="price">${i.qty} × ${money(unit(i))}</div></div>
      <button class="remove-btn" data-remove-idx="${idx}" aria-label="حذف">✕</button></div>`).join('');
    const total = items.reduce((a, i) => a + lineTotal(i), 0);
    $('[data-mini-total]').textContent = money(total);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove-idx]'); if (!b) return;
    const items = Cart.get(); items.splice(Number(b.dataset.removeIdx), 1); Cart.set(items);
    renderMini(); if ($('[data-cart-list]')) renderCheckout();
  });

  // ---------- إشعار ----------
  let toastTimer;
  function toast(msg) {
    const t = $('.toast'); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
  }

  // ---------- إضافة سريعة من البطاقات ----------
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-quick-add]'); if (!b) return;
    e.preventDefault();
    if (b.dataset.needsOptions === '1') { location.href = '/p/' + encodeURIComponent(b.dataset.slug); return; }
    const r = await fetch('/api/products?ids=' + b.dataset.quickAdd); const [p] = await r.json();
    if (!p) return;
    Cart.add({ id: p.id, qty: 1, gift: true, name: p.name, price: p.price, image: p.image, slug: p.slug });
    updateBadge(true); toast('انضافت للسلة 💕'); openDrawer('cart');
  });

  // ---------- صفحة المنتج ----------
  const buy = $('.buy-form');
  if (buy) {
    const p = JSON.parse(buy.dataset.product);
    const qty = $('input[name=qty]', buy);
    $$('[data-step]', buy).forEach(btn => btn.addEventListener('click', () => {
      qty.value = Math.max(1, Math.min(Number(qty.max) || 20, (Number(qty.value) || 1) + Number(btn.dataset.step)));
    }));
    const giftMsg = $('textarea[name=gift_msg]', buy);
    const live0 = $('[data-live-price]'); const packHtml = live0 ? live0.innerHTML : '';
    const syncGift = () => {
      const on = !!new FormData(buy).get('gift');
      // تحديث السعر المعروض حسب اختيار الباكج
      if (p.price_nopack) {
        const v = on ? p.price : p.price_nopack;
        const live = $('[data-live-price]'); if (live) live.innerHTML = on ? packHtml : `<span class="price">${money(v)}</span>`;
        $$('.pack-opt', buy).forEach(l => l.classList.toggle('on', $('input', l).checked));
        const st = $('[data-sticky-price]'); if (st) st.textContent = money(v);
      }
    };
    $$('input[name=gift]', buy).forEach(x => x.addEventListener('change', syncGift)); syncGift();
    const cardCb = $('input[name=card]', buy);
    const cardFields = $('.card-fields', buy);
    if (cardCb && cardFields) cardCb.addEventListener('change', () => { cardFields.hidden = !cardCb.checked; if (cardCb.checked && giftMsg) giftMsg.focus(); });
    // اختيار الكرت/البوكس: تظليل الخيار المحدد
    // الباكج الإضافي يظهر فقط لو الزبونة اختارت الباكج/التغليف
    const packPick = $('.pack-pick', buy);
    const syncPack = () => { if (packPick) packPick.hidden = !new FormData(buy).get('gift'); };
    $$('input[name=gift]', buy).forEach(x => x.addEventListener('change', syncPack)); syncPack();
    $$('.addon-grid', buy).forEach(g => g.addEventListener('change', () => $$('.addon-opt', g).forEach(l => l.classList.toggle('on', $('input', l).checked))));
    buy.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(buy);
      if (fd.get('card') && !(fd.get('gift_msg') || '').trim()) { cardFields.hidden = false; giftMsg.focus(); giftMsg.classList.add('field-err'); toast('اكتبي رسالة الكرت أو ألغي الكرت'); return; }
      if (giftMsg) giftMsg.classList.remove('field-err');
      Cart.add({
        id: p.id, qty: Math.max(1, Number(fd.get('qty')) || 1), color: fd.get('color') || '', size: fd.get('size') || '',
        gift: !!fd.get('gift'), card: !!fd.get('card'), gift_msg: fd.get('card') ? (fd.get('gift_msg') || '').trim() : '',
        card_id: fd.get('card') ? Number(fd.get('card_id')) || 0 : 0, box_id: Number(fd.get('box_id')) || 0, pack_id: fd.get('gift') ? Number(fd.get('pack_id')) || 0 : 0,
        name: p.name, price: p.price, price_nopack: p.price_nopack, np: !!p.price_nopack, image: p.image, slug: p.slug
      });
      updateBadge(true); toast('انضافت للسلة 💕'); openDrawer('cart');
    });
    // الشريط السفلي على الجوال يظهر عند تجاوز زر الإضافة
    const sticky = $('.sticky-buy');
    const mainBtn = $('button[type=submit]', buy);
    if (sticky && mainBtn && 'IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => {
        const show = !en.isIntersecting && en.boundingClientRect.top < 0;
        sticky.classList.toggle('show', show); document.body.classList.toggle('has-sticky', show);
      }).observe(mainBtn);
      $('[data-sticky-add]').addEventListener('click', () => buy.requestSubmit());
    }
    // الصور المصغرة
    const main = $('#mainImg'); const mainBox = $('.gallery-main');
    $$('.thumb').forEach(t => t.addEventListener('click', () => {
      $$('.thumb').forEach(x => x.classList.remove('on')); t.classList.add('on');
      const old = $('video', mainBox); if (old) old.remove();
      if (t.dataset.video) {
        main.hidden = true;
        const v = document.createElement('video'); v.src = t.dataset.video; v.controls = true; v.autoplay = true; v.playsInline = true; v.muted = true;
        mainBox.prepend(v); mainBox.dataset.lightbox = '';
      } else {
        main.hidden = false; main.src = t.dataset.src; mainBox.dataset.lightbox = t.dataset.src;
      }
    }));
  }

  // ---------- عارض الصور ----------
  let lb;
  function closeLightbox() { if (lb) { lb.remove(); lb = null; document.body.classList.remove('locked'); } }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-lightbox]');
    if (!el || !el.dataset.lightbox || e.target.closest('video')) return;
    lb = document.createElement('div'); lb.className = 'lightbox';
    lb.innerHTML = `<img src="${esc(el.dataset.lightbox)}" alt=""><button aria-label="إغلاق">✕</button>`;
    lb.addEventListener('click', closeLightbox);
    document.body.append(lb); document.body.classList.add('locked');
  });

  // ---------- فلاتر المتجر: تطبيق تلقائي ----------
  const filters = $('form[data-autosubmit]');
  if (filters) {
    let t;
    filters.addEventListener('change', () => filters.submit());
    $$('input[type=number]', filters).forEach(i => i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => filters.submit(), 900); }));
  }

  // ---------- صفحة السلة وإتمام الطلب ----------
  let coupon = { code: '', discount: 0 };
  let current = [];
  async function renderCheckout() {
    const list = $('[data-cart-list]'); if (!list) return;
    current = await hydrate();
    if (!current.length) {
      list.innerHTML = '<div class="cart-empty"><span>🛍️</span><p>سلتك فاضية</p><a class="btn btn-primary" href="/shop">تصفحي القطع</a></div>';
      $('#checkout').hidden = true; return;
    }
    $('#checkout').hidden = false;
    list.innerHTML = current.map((i, idx) => `<div class="cart-line">
      <a href="/p/${encodeURIComponent(i.p.slug)}"><img src="${esc(sm(i.p.image))}" alt=""></a>
      <div><b>${esc(i.p.name)}</b><small>${details(i)}</small>
        <label class="check gift-note"><input type="checkbox" data-gift="${idx}" ${i.gift ? 'checked' : ''}> ${i.p.price_nopack ? `📦 مع الباكج (+${money(i.p.price - i.p.price_nopack)})` : `🎁 تغليف هدية${GIFT() ? ' (+' + money(GIFT()) + ')' : ''}`}</label>
        ${packOf(i) ? `<label class="check gift-note"><input type="checkbox" data-pack="${idx}" checked> 📦 باكج ${esc(packOf(i).name)} (+${money(packFee(i))})</label>` : ''}
        ${boxOf(i) ? `<label class="check gift-note"><input type="checkbox" data-box="${idx}" checked> 🎁 بوكس ${esc(boxOf(i).name)} (+${money(boxFee(i))})</label>` : ''}
        ${i.card ? `<label class="check gift-note"><input type="checkbox" data-card="${idx}" checked> 💌 كرت${cardOf(i) ? ' ' + esc(cardOf(i).name) : ''} برسالة (+${money(cardFee(i))})</label><small>"${esc(i.gift_msg)}"</small>` : ''}
        <div class="qty"><button type="button" data-q="${idx}" data-d="-1" aria-label="أقل">−</button><input value="${i.qty}" readonly aria-label="الكمية"><button type="button" data-q="${idx}" data-d="1" aria-label="أكثر">+</button></div>
      </div>
      <div><b class="price">${money(lineTotal(i))}</b><button class="remove-btn" data-remove-idx="${idx}">حذف</button></div>
    </div>`).join('');
    recalc();
  }
  function subtotal() { return current.reduce((a, i) => a + lineTotal(i), 0); }
  function recalc() {
    const form = $('#checkout'); if (!form) return;
    const sub = subtotal();
    const opt = form.city.selectedOptions[0];
    const fee = opt && opt.value ? Number(opt.dataset.fee) : null;
    if (coupon.pct) coupon.discount = Math.round(sub * coupon.pct) / 100;
    const disc = Math.min(sub, coupon.discount || 0);
    $('[data-sum-sub]').textContent = money(sub);
    $('[data-sum-del]').textContent = fee === null ? 'اختاري المدينة' : money(fee);
    $('[data-sum-disc-row]').hidden = !disc; $('[data-sum-disc]').textContent = '-' + money(disc);
    $('[data-sum-total]').textContent = money(sub - disc + (fee || 0));
  }
  if ($('[data-cart-list]')) {
    renderCheckout();
    const form = $('#checkout');
    form.city.addEventListener('change', recalc);
    document.addEventListener('click', (e) => {
      const q = e.target.closest('[data-q]'); if (!q) return;
      const items = Cart.get(); const it = items[Number(q.dataset.q)];
      const max = Math.min(20, current[Number(q.dataset.q)]?.p.stock || 20);
      it.qty = Math.max(1, Math.min(max, it.qty + Number(q.dataset.d)));
      if (it.qty === max && Number(q.dataset.d) > 0) toast('هذه أقصى كمية متوفرة');
      Cart.set(items); renderCheckout();
    });
    document.addEventListener('change', (e) => {
      const pk = e.target.closest('[data-pack]');
      if (pk) { const items = Cart.get(); const it = items.splice(Number(pk.dataset.pack), 1)[0]; it.pack_id = 0; Cart.set(items); Cart.add(it); renderCheckout(); return; }
      const bx = e.target.closest('[data-box]');
      if (bx) { const items = Cart.get(); const it = items.splice(Number(bx.dataset.box), 1)[0]; it.box_id = 0; Cart.set(items); Cart.add(it); renderCheckout(); return; }
      const c = e.target.closest('[data-card]');
      if (c) { const items = Cart.get(); const it = items.splice(Number(c.dataset.card), 1)[0]; it.card = false; it.card_id = 0; it.gift_msg = ''; Cart.set(items); Cart.add(it); renderCheckout(); return; }
      const g = e.target.closest('[data-gift]'); if (!g) return;
      const items = Cart.get(); const it = items.splice(Number(g.dataset.gift), 1)[0];
      it.gift = g.checked;
      Cart.set(items); Cart.add(it); renderCheckout();
    });
    $('[data-apply-coupon]').addEventListener('click', async () => {
      const code = form.coupon.value.trim(); const msg = $('[data-coupon-msg]');
      if (!code) return;
      const r = await fetch('/api/coupon', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, subtotal: subtotal() }) });
      const d = await r.json();
      if (d.ok) { coupon = { code: d.code, discount: d.discount, pct: /%/.test(d.label) ? parseFloat(d.label.match(/[\d.]+/)[0]) : 0 }; msg.textContent = '✓ ' + d.label; msg.className = 'coupon-msg ok'; }
      else { coupon = { code: '', discount: 0 }; msg.textContent = d.error; msg.className = 'coupon-msg err'; }
      recalc();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = $('[data-form-error]'); err.hidden = true;
      $$('.field-err', form).forEach(x => x.classList.remove('field-err'));
      const phone = form.phone.value.replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '');
      const bad = [];
      if (form.name.value.trim().length < 2) bad.push(form.name);
      if (!/^(09[1-6]\d{7}|2189[1-6]\d{7}|9[1-6]\d{7})$/.test(phone)) bad.push(form.phone);
      if (!form.city.value) bad.push(form.city);
      if (form.address.value.trim().length < 3) bad.push(form.address);
      if (bad.length) {
        bad.forEach(x => x.classList.add('field-err')); bad[0].focus();
        err.textContent = bad.includes(form.phone) && bad.length === 1 ? 'رقم الهاتف غير صحيح — اكتبيه هكذا: 09XXXXXXXX' : 'كمّلي البيانات المطلوبة من فضلك';
        err.hidden = false; return;
      }
      const btn = $('button[type=submit]', form); btn.disabled = true; btn.textContent = 'جاري إرسال الطلب...';
      try {
        const r = await fetch('/api/orders', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name.value, phone: form.phone.value, city: form.city.value, address: form.address.value, notes: form.notes.value,
            coupon: coupon.code, items: Cart.get().map(i => ({ id: i.id, qty: i.qty, color: i.color, size: i.size, gift: i.gift, card: i.card, gift_msg: i.gift_msg, card_id: i.card_id || 0, box_id: i.box_id || 0, pack_id: i.pack_id || 0 }))
          })
        });
        const d = await r.json();
        if (!d.ok) throw new Error(d.error || 'صار خطأ');
        Cart.set([]); location.href = d.url;
      } catch (ex) {
        err.textContent = ex.message || 'تعذر إرسال الطلب، تأكدي من الانترنت وحاولي مرة ثانية'; err.hidden = false;
        btn.disabled = false; btn.textContent = 'تأكيد الطلب 💕';
      }
    });
  }

  // ---------- حركات الظهور + هيدر ----------
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((ents) => ents.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -40px 0px' });
    $$('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
  } else $$('.reveal').forEach(el => el.classList.add('in'));
  const header = $('.site-header');
  const onScroll = () => header && header.classList.toggle('scrolled', scrollY > 10);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  updateBadge();
})();
