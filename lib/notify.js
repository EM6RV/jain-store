// ===============================================
// الإشعارات على واتساب
//
// 1) بضغطة زر (يعمل دائماً ومجاناً): لوحة التحكم تفتح واتساب برسالة جاهزة للمكتب أو لك
// 2) تلقائياً (اختياري): عبر خدمة CallMeBot المجانية — كل رقم يفعّلها مرة واحدة ويأخذ مفتاح (apikey)
//    ثم تضعه في لوحة التحكم، فتصل الرسائل تلقائياً بدون ضغط أي زر
// ===============================================
const { money, waNumber, waLink } = require('./util');

function itemsText(items) {
  return items.map(i => `• ${i.name}${i.color ? ' - ' + i.color : ''}${i.size ? ' - مقاس ' + i.size : ''} × ${i.qty}${i.pack === 'without' ? ' (بدون باكج)' : i.pack === 'with' ? ' (مع الباكج 📦)' : i.gift ? ' 🎁' : ''}${i.pack_name ? ' + باقة ' + i.pack_name + ' 📦' : ''}${i.box_name ? ' + بوكس ' + i.box_name + ' 🎁' : ''}${i.gift_msg ? ' + كرت' + (i.card_name ? ' ' + i.card_name : '') + ' 💌' : ''}`).join('\n');
}

// رسالة مكتب التوصيل: كل ما يحتاجه المندوب
function officeMessage(order, items, s) {
  return `📦 شحنة جديدة من ${s.store_name}\n` +
    `رقم الطلب: ${order.code}\n\n` +
    `👤 الزبونة: ${order.name}\n` +
    `📞 الهاتف: ${order.phone}\n` +
    `📍 المدينة: ${order.city}\n` +
    `🏠 العنوان: ${order.address}\n` +
    (order.notes ? `📝 ملاحظات: ${order.notes}\n` : '') +
    `\n${itemsText(items)}\n\n` +
    `💵 المبلغ المطلوب تحصيله: ${money(order.total)}\n` +
    `(يشمل التوصيل ${money(order.delivery)})`;
}

// رسالة لصاحب المتجر عند تسليم الطلب للمكتب
function ownerShippedMessage(order, items, s, office) {
  return `✅ تم تسليم الطلب ${order.code} إلى: ${office.name}\n` +
    `${order.name} — ${order.city}\n${itemsText(items)}\n` +
    `المبلغ: ${money(order.total)}`;
}

// رسالة لصاحب المتجر عند وصول طلب جديد من الموقع
function ownerNewOrderMessage(order, items, base) {
  return `🛍️ طلب جديد ${order.code}\n` +
    `${order.name} — ${order.phone}\n${order.city} — ${order.address}\n\n` +
    `${itemsText(items)}\n\nالإجمالي: ${money(order.total)}\n` +
    `${base}/admin/orders/${order.id}`;
}

// إرسال تلقائي عبر CallMeBot (إذا كان للرقم مفتاح)
async function sendAuto(phone, apikey, text) {
  if (!phone || !apikey) return { sent: false, reason: 'no-key' };
  try {
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent('+' + waNumber(phone))}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(apikey)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    const body = await r.text();
    const ok = r.ok && !/error|invalid|not/i.test(body.slice(0, 300));
    if (!ok) console.warn('CallMeBot:', r.status, body.slice(0, 200));
    return { sent: ok, reason: ok ? '' : 'failed' };
  } catch (e) {
    console.warn('CallMeBot error:', e.message);
    return { sent: false, reason: 'failed' };
  }
}

module.exports = { officeMessage, ownerShippedMessage, ownerNewOrderMessage, sendAuto, waLink };
