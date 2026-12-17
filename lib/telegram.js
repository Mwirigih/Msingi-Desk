export async function sendMessage(text, { buttonUrl, buttonText } = {}) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat_id = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat_id) throw new Error('TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set');

  const body = { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (buttonUrl) {
    body.reply_markup = { inline_keyboard: [[{ text: buttonText || 'Open', url: buttonUrl }]] };
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) throw new Error(`Telegram error: ${json.description ?? res.status}`);
  return json.result;
}
