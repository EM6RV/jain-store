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

  // معاينة الصور قبل الرفع
  $$('input[data-preview]').forEach(inp => inp.addEventListener('change', () => {
    const box = document.querySelector('[data-preview-list]'); if (!box) return;
    box.innerHTML = '';
    Array.from(inp.files).forEach(f => { const img = document.createElement('img'); img.src = URL.createObjectURL(f); box.append(img); });
  }));

  // اسم الملف المختار في أزرار الرفع
  $$('.file-btn input, .drop input:not([data-preview])').forEach(inp => inp.addEventListener('change', () => {
    const lbl = inp.parentElement; if (inp.files.length) { lbl.classList.add('has'); lbl.firstChild.textContent = '✓ ' + (inp.files.length > 1 ? inp.files.length + ' ملفات' : inp.files[0].name) + ' '; }
  }));

  // منع الإرسال المزدوج
  document.addEventListener('submit', (e) => {
    if (e.defaultPrevented) return;
    const b = e.submitter; if (b && !b.formAction.includes('delete')) setTimeout(() => { b.disabled = true; }, 0);
  });
})();
