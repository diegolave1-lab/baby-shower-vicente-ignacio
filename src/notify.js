/**
 * Despachador de notificaciones externas opcionales para el administrador:
 * - Webhook genérico / ntfy.sh / Discord / Make / Zapier (configurable desde el Panel Admin o .env)
 * - Correo vía Resend API (RESEND_API_KEY)
 * - Bot de Telegram (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID)
 */

export async function dispatchExternalNotification(settings, { title, body, eventType, metadata = {} }) {
  const results = [];

  const webhookUrl = (settings?.notify_webhook_url || process.env.NOTIFY_WEBHOOK_URL || '').trim();
  const emailTo = (settings?.notify_email_to || process.env.NOTIFY_EMAIL_TO || '').trim();
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const resendFrom = (process.env.RESEND_FROM || 'Baby Shower Vicente <onboarding@resend.dev>').trim();
  const tgToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const tgChatId = (process.env.TELEGRAM_CHAT_ID || '').trim();

  // 1. Webhook / ntfy.sh / Discord
  if (webhookUrl) {
    try {
      const isNtfy = webhookUrl.includes('ntfy.sh') || webhookUrl.includes('/ntfy');
      const isDiscord = webhookUrl.includes('discord.com/api/webhooks');

      let res;
      if (isNtfy) {
        res = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            Title: title.replace(/[^\x20-\x7E]/g, ''),
            Tags: eventType === 'gift_reserved' ? 'gift,star' : 'bell',
            Priority: 'default'
          },
          body: `${title}\n${body}`
        });
      } else if (isDiscord) {
        res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `**${title}**\n${body}`
          })
        });
      } else {
        res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: eventType,
            title,
            message: body,
            metadata,
            timestamp: new Date().toISOString()
          })
        });
      }
      results.push({ channel: 'webhook', ok: res.ok, status: res.status });
    } catch (err) {
      results.push({ channel: 'webhook', ok: false, error: err.message });
    }
  }

  // 2. Resend Email API
  if (resendApiKey && emailTo) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [emailTo],
          subject: title,
          html: `
            <div style="font-family: Georgia, serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #FAF6F0; color: #3D332B; border-radius: 12px; border: 1px solid #E8DFD3;">
              <p style="margin: 0 0 6px; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: #5D8AA8;">Baby Shower · Vicente Ignacio</p>
              <h2 style="margin: 0 0 12px; font-size: 22px; color: #2D2620;">${escapeHtml(title)}</h2>
              <p style="margin: 0 0 16px; font-family: sans-serif; font-size: 15px; line-height: 1.6; white-space: pre-line;">${escapeHtml(body)}</p>
              <hr style="border: none; border-top: 1px solid #E8DFD3; margin: 16px 0;" />
              <p style="margin: 0; font-family: sans-serif; font-size: 12px; color: #7C7065;">Notificación automática de tu Panel de Administrador.</p>
            </div>
          `
        })
      });
      results.push({ channel: 'email', ok: res.ok, status: res.status });
    } catch (err) {
      results.push({ channel: 'email', ok: false, error: err.message });
    }
  }

  // 3. Telegram Bot
  if (tgToken && tgChatId) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChatId,
          text: `${title}\n\n${body}`
        })
      });
      results.push({ channel: 'telegram', ok: res.ok, status: res.status });
    } catch (err) {
      results.push({ channel: 'telegram', ok: false, error: err.message });
    }
  }

  return results;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
