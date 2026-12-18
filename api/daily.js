// GET /api/daily
//   - Vercel Cron calls it with "Authorization: Bearer <CRON_SECRET>".
//   - Manual: /api/daily?key=<CRON_SECRET>&dry=1  -> shows the brief, posts nothing.
//             /api/daily?key=<CRON_SECRET>        -> posts to Telegram now.

import { timingSafeEqual } from 'node:crypto';
import { buildBrief } from '../lib/brief.js';
import { sendMessage } from '../lib/telegram.js';

function safeEqual(a, b) {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && timingSafeEqual(x, y);
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  const authorised = secret && (safeEqual(bearer, secret) || safeEqual(req.query?.key, secret));
  if (!authorised) return res.status(401).json({ error: 'unauthorised' });

  try {
    const { text, failures, watch } = await buildBrief();

    if (req.query?.dry === '1') {
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      let out = text + (failures.length ? `\n\n[source errors]\n${failures.join('\n')}` : '');
      // &raw=1 also prints the raw price snapshots (no secrets) so field formats can be checked.
      if (req.query?.raw === '1') {
        out += `\n\n[raw snapshots]\n${JSON.stringify(watch.map((w) => ({ symbol: w.symbol, snap: w.snap })), null, 2)}`;
      }
      return res.status(200).send(out);
    }

    await sendMessage(text, {
      buttonUrl: process.env.SODEX_URL || undefined,
      buttonText: process.env.SODEX_BUTTON_TEXT || 'Trade on SoDEX',
    });
    return res.status(200).json({ ok: true, failures });
  } catch (err) {
    console.error(err.message);
    return res.status(500).json({ ok: false, error: err.message });
  }
}
