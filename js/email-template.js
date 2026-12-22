/* Branded email layout. Tables and inline styles, so Gmail and Outlook show it correctly. */

export const COMPANY = {
  name: 'Wadi Alhuroof Translation Services',
  email: 'info@wadialhuroof.com',
  web: 'https://wadialhuroof.com',
  whatsapp: '971527969655',
  phone: '052 796 9655',
  address: 'Office 118, First Floor, Al Hilal Bank Building, Al Qusais, Dubai, UAE'
};

export const PRESETS = {
  legal: {
    label: 'Legal translation', lang: 'en',
    subject: 'Legal translation support for {company}',
    heading: 'MOJ certified legal translation',
    message: 'Dear {name},\n\nWadi Alhuroof provides certified legal translation in Dubai for contracts, court papers and company documents.\n\nWe would be glad to support {company}. Reply to this email or message us on WhatsApp for a quotation.',
    button: 'Request a quote on WhatsApp'
  },
  attestation: {
    label: 'Attestation', lang: 'en',
    subject: 'Document attestation for {company}',
    heading: 'MOFA, embassy and notary attestation',
    message: 'Dear {name},\n\nWe handle attestation for personal and company documents, including MOFA, embassy, notary and apostille.\n\nTell us which documents {company} needs, and we will explain the steps and cost.',
    button: 'Ask us on WhatsApp'
  },
  arabic: {
    label: 'Arabic', lang: 'ar',
    subject: 'خدمات الترجمة القانونية لشركة {company}',
    heading: 'ترجمة قانونية معتمدة',
    message: 'السيد/ة {name} المحترم/ة،\n\nتقدم وادي الحروف خدمات الترجمة القانونية المعتمدة في دبي للعقود والمستندات القضائية ووثائق الشركات.\n\nيسعدنا خدمة {company}. للحصول على عرض سعر، يرجى الرد على هذه الرسالة أو مراسلتنا عبر واتساب.',
    button: 'اطلب عرض سعر عبر واتساب'
  }
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export function fill(text, contact, client) {
  const fallback = client.lang === 'ar' ? 'العميل' : 'Sir/Madam';
  return String(text || '')
    .replaceAll('{name}', contact.name || fallback)
    .replaceAll('{company}', client.name || '');
}

export function buildEmail(client, contact, logoUrl) {
  const ar = client.lang === 'ar';
  const dir = ar ? 'rtl' : 'ltr';
  const align = ar ? 'right' : 'left';
  const t = (v) => fill(v, contact, client);
  const paragraphs = t(client.message).split(/\n\s*\n/)
    .map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const wa = `https://wa.me/${COMPANY.whatsapp}`;
  const unsubscribe = `mailto:${COMPANY.email}?subject=${encodeURIComponent('Unsubscribe ' + contact.email)}`;
  const logo = logoUrl
    ? `<img src="${esc(logoUrl)}" width="56" height="56" alt="" style="display:block;margin:0 auto 10px;border-radius:28px;background:#ffffff">` : '';

  return `<div dir="${dir}" style="margin:0;padding:24px 12px;background:#f1e9f5;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:#430b59;padding:24px;text-align:center;color:#ffffff">${logo}<div style="font-size:18px;font-weight:bold">${esc(COMPANY.name)}</div></td></tr>
<tr><td dir="${dir}" style="padding:28px;text-align:${align};color:#1d1d22;font-size:15px;line-height:1.6">
<h1 style="margin:0 0 16px;font-size:21px;color:#430b59">${esc(t(client.heading))}</h1>
${paragraphs}
<p style="margin:24px 0 8px;text-align:center"><a href="${wa}" style="display:inline-block;background:#430b59;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 26px;border-radius:8px">${esc(t(client.button) || 'WhatsApp')}</a></p>
</td></tr>
<tr><td style="border-top:2px solid #430b59;padding:18px;text-align:center;color:#666666;font-size:12px;line-height:1.7">
${esc(COMPANY.address)}<br>
<span dir="ltr">${esc(COMPANY.phone)}</span> &nbsp;|&nbsp; <a href="mailto:${COMPANY.email}" style="color:#430b59">${COMPANY.email}</a> &nbsp;|&nbsp; <a href="${COMPANY.web}" style="color:#430b59">wadialhuroof.com</a><br>
<a href="${unsubscribe}" style="color:#666666">${ar ? 'إلغاء الاشتراك' : 'Unsubscribe'}</a>
</td></tr></table></div>`;
}

export function buildText(client, contact) {
  return `${fill(client.message, contact, client)}\n\nWhatsApp: https://wa.me/${COMPANY.whatsapp}\n${COMPANY.name}\n${COMPANY.address}\n\nTo unsubscribe, reply with "Unsubscribe".`;
}
