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
  // الصور تُحفظ في قاعدة البيانات، فنصغّرها هنا (أقصى عرض 1600px، جودة 82%) لتبقى خفيفة وسريعة
  const MAX_SIDE = 1600, QUALITY = 0.82;
  const pending = new Set();
  function loadImage(file) {
    return new Promise((ok, bad) => { const img = new Image(); img.onload = () => ok(img); img.onerror = bad; img.src = URL.createObjectURL(file); });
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
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', QUALITY));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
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
          const dt = new DataTransfer(); files.forEach(f => dt.items.add(f)); inp.files = dt.files;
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
})();
