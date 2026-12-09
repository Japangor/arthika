/** Resend HTTP API — no self-hosted SMTP. Falls back to console log. */

function mailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

async function sendMail({ to, subject, text, html, from }) {
  const key = process.env.RESEND_API_KEY || '';
  const mailFrom = from || process.env.MAIL_FROM || 'noreply@localhost';
  if (!key) {
    console.log(`[mail:dev] to=${to} subject=${subject}\n${text}`);
    return { ok: true, via: 'log' };
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: mailFrom.includes('<') ? mailFrom : mailFrom,
      to: [to],
      subject,
      text,
      html: html || undefined,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const body = await res.text();
    throw Object.assign(new Error(`Resend ${res.status}: ${body.slice(0, 200)}`), { status: 502 });
  }
  return { ok: true, via: 'resend' };
}

function passwordResetEmail({ siteName, siteUrl, token, email }) {
  const url = `${siteUrl.replace(/\/+$/, '')}/account/?reset=${encodeURIComponent(token)}`;
  const subject = `Reset your ${siteName} password`;
  const text = `Reset your ${siteName} password (valid 30 minutes):\n\n${url}\n\nIf you did not request this, ignore this email.\n`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;padding:24px">
<h2>Reset your ${esc(siteName)} password</h2>
<p><a href="${esc(url)}" style="display:inline-block;background:#111;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:600">Reset password</a></p>
<p style="color:#666;font-size:13px">Link expires in 30 minutes. If you did not request this, ignore this email.</p>
</div>`;
  return { to: email, subject, text, html };
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;');
}

module.exports = { sendMail, mailConfigured, passwordResetEmail };
