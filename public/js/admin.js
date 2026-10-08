// سكربت لوحة التحكم
(function () {
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  // القائمة الجانبية على الجوال
  $$('[data-toggle-side]').forEach(b => b.addEventListener('click', () => document.body.classList.toggle('side-open')));

  // تأكيد قبل الحذف
  document.addEventListener('submit', (e) => {
    const f = e.target;
    const btn = e.submitter;
    const msg = (btn && btn.dataset.confirm) || f.dataset.confirm;
    if (msg && !confirm(msg)) e.preventDefault();
  });

  // الضغط على صف الطلب يفتحه
  $$('tr[data-href]').forEach(tr => tr.addEventListener('click', (e) => { if (!e.target.closest('a,button')) location.href = tr.dataset.href; }));

  // ترتيب وحذف صور المنتج
  document.addEventListener('click', (e) => {
    const item = e.target.closest('.img-item'); if (!item) return;
    if (e.target.closest('[data-remove]')) { item.remove(); return; }
    const mv = e.target.closest('[data-move]');
    if (mv) {
      const dir = Number(mv.dataset.move);
      if (dir < 0 && item.previousElementSibling) item.parentNode.insertBefore(item, item.previousElementSibling);
      if (dir > 0 && item.nextElementSibling) item.parentNode.insertBefore(item.nextElementSibling, item);
    }
  });

  // ---------- تصغير الصور قبل الرفع ----------
  // الصور تُحفظ في قاعدة البيانات، فنصغّرها هنا لتبقى خفيفة وسريعة:
  // نسخة كبيرة (أقصى 1400px) لصفحة المنتج + نسخة مصغّرة (560px) للبطاقات والقوائم
  const MAX_SIDE = 1400, QUALITY = 0.8, THUMB_SIDE = 560, THUMB_Q = 0.72;
  const pending = new Set();
  function loadImage(file) {
    return new Promise((ok, bad) => { const img = new Image(); img.onload = () => ok(img); img.onerror = bad; img.src = URL.createObjectURL(file); });
  }
  // يرسم الصورة بمقاس معيّن ويرجعها webp (أو jpeg لو المتصفح ما يدعمش webp)
  async function encode(img, side, q, alpha) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    if (!alpha) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    let blob = await new Promise(r => c.toBlob(r, 'image/webp', q));
    if (!blob || blob.type !== 'image/webp') {
      if (alpha) return null; // ما نخسروش الشفافية
      blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    }
    return blob;
  }
  const ext = (b) => b.type === 'image/webp' ? '.webp' : b.type === 'image/png' ? '.png' : '.jpg';
  async function makeThumb(file) {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') return null;
    const img = await loadImage(file);
    const blob = await encode(img, THUMB_SIDE, THUMB_Q, file.type === 'image/png');
    return blob ? new File([blob], '__thumb__' + file.name.replace(/\.\w+$/, '') + ext(blob), { type: blob.type }) : null;
  }
  async function shrink(file, keepPng) {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
    if (keepPng && file.type === 'image/png' && file.size < 1.5 * 1024 * 1024) return file; // الشعار يبقى PNG شفاف
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size < 600 * 1024) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    const ctx = c.getContext('2d');
    if (keepPng && file.type === 'image/png') {
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      return new File([blob], file.name.replace(/\.\w+$/, '') + '.png', { type: 'image/png' });
    }
    const blob = await encode(img, MAX_SIDE, QUALITY, false);
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + ext(blob), { type: blob.type }) : file;
  }
  function label(inp, text) {
    const lbl = inp.closest('.file-btn, .drop'); if (!lbl) return;
    lbl.classList.add('has'); lbl.firstChild.textContent = text + ' ';
  }
  $$('input[type=file]').forEach(inp => inp.addEventListener('change', () => {
    if (!inp.files.length) return;
    const isImages = (inp.accept || '').startsWith('image');
    const job = (async () => {
      let files = Array.from(inp.files);
      if (isImages) {
        label(inp, '⏳ جاري تجهيز الصور...');
        try {
          files = await Promise.all(files.map(f => shrink(f, inp.name === 'logo_image')));
          const dt = new DataTransfer();
          for (const f of files) {
            dt.items.add(f);
            if (inp.name !== 'logo_image') { const t = await makeThumb(f).catch(() => null); if (t) dt.items.add(t); }
          }
          inp.files = dt.files;
        } catch (e) { /* إذا فشل التصغير نرفع الأصل */ }
      } else if (files[0].size > 8 * 1024 * 1024) {
        alert('الفيديو أكبر من 8 ميغا — اختاري مقطعاً أقصر أو اضغطيه أولاً');
        inp.value = ''; return;
      }
      label(inp, '✓ ' + (files.length > 1 ? files.length + ' ملفات' : files[0].name));
      if (inp.hasAttribute('data-preview')) {
        const box = document.querySelector('[data-preview-list]');
        if (box) { box.innerHTML = ''; files.forEach(f => { const img = document.createElement('img'); img.src = URL.createObjectURL(f); box.append(img); }); }
      }
    })();
    pending.add(job); job.finally(() => pending.delete(job));
  }));
  // لا نرسل النموذج قبل انتهاء تصغير الصور
  document.addEventListener('submit', async (e) => {
    if (!pending.size || e.defaultPrevented) return;
    e.preventDefault();
    const form = e.target, sub = e.submitter;
    await Promise.all(pending);
    form.requestSubmit(sub);
  }, true);

  // حساب الربح مباشرة في صفحة المنتج
  const price = document.querySelector('input[name=price]'), cost = document.querySelector('[data-cost]'), out = document.querySelector('[data-profit-out]');
  if (price && cost && out) {
    const calc = () => {
      const p = Number(price.value) || 0, c = Number(cost.value) || 0;
      if (!c) { out.textContent = '—'; return; }
      const g = p - c; out.textContent = (Number.isInteger(g) ? g : g.toFixed(2)) + ' د.ل' + (p ? ` (${Math.round(g / p * 100)}%)` : '');
      out.style.color = g < 0 ? '#C23B5A' : '#2E9D5B';
    };
    price.addEventListener('input', calc); cost.addEventListener('input', calc); calc();
  }

  // بحث في المدن
  $$('[data-city-filter]').forEach(inp => inp.addEventListener('input', () => {
    const q = inp.value.trim(); const box = inp.nextElementSibling;
    $$('label', box).forEach(l => { l.hidden = q && !l.textContent.includes(q); });
  }));
  $$('[data-row-filter]').forEach(inp => inp.addEventListener('input', () => {
    const q = inp.value.trim();
    $$('[data-city-row]', inp.closest('form')).forEach(r => { r.hidden = q && !r.querySelector('.city-name').textContent.includes(q); });
  }));
  // تحديد/إلغاء كل المدن الظاهرة
  $$('[data-check-all]').forEach(all => all.addEventListener('change', () => {
    $$('[data-city-row]:not([hidden]) input[name=active]', all.closest('form')).forEach(c => { c.checked = all.checked; c.dispatchEvent(new Event('change', { bubbles: true })); });
  }));

  // لون المدينة يتغير مباشرة عند التفعيل
  document.addEventListener('change', (e) => {
    const t = e.target.closest('.city-row input[name=active]'); if (t) t.closest('.city-row').classList.toggle('is-on', t.checked);
  });

  // منع الإرسال المزدوج
  document.addEventListener('submit', (e) => {
    if (e.defaultPrevented) return;
    const b = e.submitter; if (b && !b.formAction.includes('delete')) setTimeout(() => { b.disabled = true; }, 0);
  });

  // ---------- محتويات الباكج: إضافة وحذف العناصر ----------
  $$('[data-pack-editor]').forEach(ed => {
    const hidden = ed.querySelector('input[type=hidden]');
    const chips = ed.querySelector('[data-chips]');
    const empty = ed.querySelector('[data-chips-empty]');
    const input = ed.querySelector('[data-pack-input]');
    const items = () => Array.from(chips.querySelectorAll('.pack-chip')).map(c => c.firstChild.textContent.trim());
    const sync = () => {
      const list = items();
      hidden.value = list.join(' + ');
      empty.hidden = list.length > 0;
      ed.querySelectorAll('[data-pack-quick]').forEach(b => { b.hidden = list.includes(b.dataset.packQuick); });
    };
    const add = (text) => {
      text = String(text || '').replace(/[+،,]/g, ' ').trim();
      if (!text || items().includes(text)) return;
      const chip = document.createElement('span');
      chip.className = 'pack-chip';
      chip.append(document.createTextNode(text));
      const del = document.createElement('button');
      del.type = 'button'; del.setAttribute('data-chip-del', ''); del.setAttribute('aria-label', 'حذف'); del.textContent = '✕';
      chip.append(del);
      chips.append(chip); sync();
    };
    ed.addEventListener('click', (e) => {
      const del = e.target.closest('[data-chip-del]');
      if (del) { del.parentNode.remove(); sync(); return; }
      const q = e.target.closest('[data-pack-quick]');
      if (q) { add(q.dataset.packQuick); return; }
      if (e.target.closest('[data-pack-add]')) { add(input.value); input.value = ''; input.focus(); }
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(input.value); input.value = ''; } });
    sync();
  });

  // ---------- تحسين الصور القديمة (مرة وحدة) ----------
  // يصنع نسخة مصغّرة لكل صورة قديمة، ويخفف الصورة الكبيرة لو كانت ثقيلة — كله من المتصفح بدون أي خدمة خارجية
  const optBox = document.querySelector('[data-optimize]');
  if (optBox) {
    const btn = optBox.querySelector('button'), msg = optBox.querySelector('[data-opt-msg]'), bar = optBox.querySelector('[data-opt-bar]');
    let running = false;
    async function run() {
      if (running) return; running = true; btn.disabled = true;
      try {
        const list = await (await fetch('/admin/media/pending', { credentials: 'same-origin' })).json();
        let done = 0, saved = 0;
        for (const m of list) {
          msg.textContent = `جاري تحسين الصور… ${done} / ${list.length}`;
          bar.style.width = Math.round(done / list.length * 100) + '%';
          try {
            const blob = await (await fetch('/media/' + m.id + '.img', { cache: 'no-store' })).blob();
            const file = new File([blob], 'img', { type: blob.type });
            const img = await loadImage(file);
            const alpha = blob.type === 'image/png';
            const small = await encode(img, THUMB_SIDE, THUMB_Q, alpha);
            if (!small) { done++; continue; }
            const fd = new FormData();
            fd.append('thumb', new File([small], 'thumb' + ext(small), { type: small.type }));
            if (blob.size > 250 * 1024 || Math.max(img.naturalWidth, img.naturalHeight) > MAX_SIDE) {
              const big = await encode(img, MAX_SIDE, QUALITY, alpha);
              if (big && big.size < blob.size) { fd.append('full', new File([big], 'full' + ext(big), { type: big.type })); saved += blob.size - big.size; }
            }
            await fetch('/admin/media/' + m.id + '/optimize', { method: 'POST', body: fd, credentials: 'same-origin' });
          } catch (e) { /* نكمّلو الباقي */ }
          done++;
        }
        bar.style.width = '100%';
        msg.textContent = list.length ? `✓ تم تحسين ${done} صورة — وفّرنا حوالي ${(saved / 1048576).toFixed(1)} ميغا من الصور الكبيرة` : '✓ كل الصور محسّنة';
        if (list.length) setTimeout(() => optBox.remove(), 6000);
      } catch (e) { msg.textContent = 'صار خطأ، اضغطي الزر مرة ثانية'; btn.disabled = false; }
      running = false;
    }
    btn.addEventListener('click', run);
    if (optBox.dataset.optimize === 'auto') run();
  }
})();
