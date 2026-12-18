// Turns raw SoSoValue data into the Msingi Desk message.
// renderBrief() is pure (no network) so it can be tested offline.

import {
  getEtfHistory, getMacroEvents, getFeaturedNews, getSnapshot, resolveCurrencyId, searchNews,
} from './sosovalue.js';
import { ETF_ASSETS, WATCHLIST } from './assets.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => esc(s).replace(/"/g, '&quot;');
const plain = (s) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const clip = (s, max) => (s.length > max ? s.slice(0, max - 1).trimEnd() + '\u2026' : s);
const link = (n, max) => {
  const title = esc(clip(plain(n.title ?? 'Untitled'), max));
  return n.source_link ? `<a href="${attr(n.source_link)}">${title}</a>` : title;
};

// SoSoValue sends change_pct_24h as a fraction (0.034 = +3.4%), so convert to percent.
const pct24 = (snap) => Number(snap?.change_pct_24h) * 100;

function usd(n, signed = true) {
  const a = Math.abs(n);
  const sign = signed ? (n < 0 ? '-' : '+') : '';
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)}M`;
  return `${sign}$${Math.round(a).toLocaleString('en-US')}`;
}

function price(n) {
  if (n >= 1000) return `$${Math.round(n).toLocaleString('en-US')}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

const isoDay = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

function etfBlock(symbol, rows) {
  if (!rows?.length) return { symbol, text: `⚪ <b>${symbol}</b>: data unavailable right now`, net: null };

  const sorted = [...rows].sort((a, b) => b.date.localeCompare(a.date));
  const latest = sorted[0];
  const net = Number(latest.total_net_inflow);
  const sum5 = sorted.slice(0, 5).reduce((s, r) => s + Number(r.total_net_inflow), 0);

  let streak = 0;
  for (const r of sorted) {
    const v = Number(r.total_net_inflow);
    if (net !== 0 && Math.sign(v) === Math.sign(net)) streak++;
    else break;
  }

  let note;
  if (net > 0) note = streak >= 3 ? `${streak} inflow days in a row. ETF investors keep adding.` : 'More money went into the ETFs than out.';
  else if (net < 0) note = streak >= 3 ? `${streak} outflow days in a row. ETF investors are pulling money out.` : 'More money left the ETFs than came in.';
  else note = 'Flat day for ETF flows.';

  const dot = net > 0 ? '🟢' : net < 0 ? '🔴' : '⚪';
  const text =
    `${dot} <b>${symbol}</b> ${usd(net)} on ${latest.date} · last 5 days ${usd(sum5)}\n` +
    `Net assets ${usd(Number(latest.total_net_assets), false)}. ${note}`;
  return { symbol, text, net };
}

function watchBlock(watch) {
  return watch
    .map((w) => {
      let line;
      if (w.state === 'notfound') line = `⚪ <b>${w.symbol}</b>: not found on SoSoValue`;
      else if (!w.snap) line = `⚪ <b>${w.symbol}</b>: price unavailable right now`;
      else {
        const p = Number(w.snap.price);
        const ch = pct24(w.snap);
        const dot = !Number.isFinite(ch) ? '⚪' : ch > 0 ? '🟢' : ch < 0 ? '🔴' : '⚪';
        const chTxt = Number.isFinite(ch) ? ` (${ch > 0 ? '+' : ''}${ch.toFixed(1)}%)` : '';
        const lo = Number(w.snap.low_24h);
        const hi = Number(w.snap.high_24h);
        const range = lo && hi ? ` · 24h range ${price(lo)} to ${price(hi)}` : '';
        const rank = w.snap.marketcap_rank ? ` · rank #${w.snap.marketcap_rank}` : '';
        line = `${dot} <b>${w.symbol}</b> ${price(p)}${chTxt}${range}${rank}`;
      }
      return w.story ? `${line}\n   📰 ${link(w.story, 110)}` : line;
    })
    .join('\n');
}

function macroBlock(events, today) {
  if (!Array.isArray(events)) return { text: '⚪ Macro calendar unavailable right now', soon: null };
  const t0 = isoDay(today);
  const t2 = isoDay(addDays(today, 2));
  const soon = events
    .filter((e) => e?.date >= t0 && e.date <= t2 && e.events?.length)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!soon.length) return { text: 'Nothing major on the calendar.', soon: [] };

  const label = (d) => {
    const diff = Math.round((Date.parse(d) - Date.parse(t0)) / 86400000);
    return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : 'In 2 days';
  };
  return {
    text: soon.map((e) => `• ${label(e.date)} (${e.date}): ${esc(e.events.join(', '))}`).join('\n'),
    soon,
  };
}

function newsBlock(list) {
  if (!Array.isArray(list)) return '⚪ News unavailable right now';
  const top = [...list].sort((a, b) => Number(b.release_time) - Number(a.release_time)).slice(0, 3);
  if (!top.length) return 'No featured stories right now.';
  return top.map((n, i) => `${i + 1}. ${link(n, 140)}`).join('\n');
}

const BIG_MOVE_PCT = 8;

function riskBlock({ etfs, macro, watch }) {
  const known = etfs.some((e) => e.net !== null) || macro.soon !== null || watch.some((w) => w.snap);
  if (!known) return '⚪ <b>Risk read: not enough data today</b>';

  const reasons = [];
  if (macro.soon?.length) reasons.push('major macro data due within 48 hours');
  for (const e of etfs) if (e.net !== null && e.net < 0) reasons.push(`${e.symbol} ETFs saw outflows`);
  const movers = watch
    .filter((w) => w.snap && Math.abs(pct24(w.snap)) >= BIG_MOVE_PCT)
    .map((w) => w.symbol);
  if (movers.length) reasons.push(`${movers.join(', ')} moved ${BIG_MOVE_PCT}%+ in 24 hours`);

  const label = reasons.length === 0 ? '🟢 Normal day' : reasons.length <= 2 ? '🟡 Stay alert' : '🔴 Caution day';
  const why = reasons.length ? reasons.join('; ') : 'nothing unusual in today\u2019s data';
  return `<b>Risk read: ${label}</b>\n${esc(why.charAt(0).toUpperCase() + why.slice(1))}.`;
}

export function renderBrief({
  now = new Date(), btcRows, ethRows, solRows, macroEvents, news, watch = [],
}) {
  const rowsBySymbol = { BTC: btcRows, ETH: ethRows, SOL: solRows };
  const etfs = ETF_ASSETS.map((s) => etfBlock(s, rowsBySymbol[s]));
  const macro = macroBlock(macroEvents, now);

  const dateLabel = now.toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Nairobi',
  });

  const head = [
    `<b>MSINGI DESK</b> · ${dateLabel}`,
    '<i>Your morning market brief</i>',
    '',
    riskBlock({ etfs, macro, watch }),
    '',
    '<b>ETF flows (US spot)</b>',
    ...etfs.map((e) => e.text),
    '',
  ];
  const watchSection = watch.length ? ['<b>Watchlist</b>', watchBlock(watch), ''] : [];
  const macroSection = ['<b>Macro, next 48 hours</b>', macro.text, ''];
  const newsSection = ['<b>Top stories</b>', newsBlock(news), ''];
  const foot = ['<i>Information only, not financial advice. Data: SoSoValue.</i>'];

  let text = [...head, ...watchSection, ...macroSection, ...newsSection, ...foot].join('\n');
  // Telegram caps messages at 4096 characters: drop the general stories first if we ever get close.
  if (text.length > 4000) text = [...head, ...watchSection, ...macroSection, ...foot].join('\n');
  return text;
}

const DAY_MS = 86400000;

function freshestStory(list, now, maxAgeDays = 3) {
  if (!Array.isArray(list)) return null;
  const t = (n) => Number(n.release_time ?? n.create_time ?? 0);
  const newest = [...list].sort((a, b) => t(b) - t(a))[0];
  return newest && now.getTime() - t(newest) <= maxAgeDays * DAY_MS ? newest : null;
}

async function loadWatch(asset, now) {
  const [snapRes, newsRes] = await Promise.allSettled([
    (async () => {
      const id = await resolveCurrencyId(asset.symbol);
      return id ? getSnapshot(id) : 'NOT_FOUND';
    })(),
    searchNews(asset.keyword),
  ]);
  const notFound = snapRes.status === 'fulfilled' && snapRes.value === 'NOT_FOUND';
  return {
    symbol: asset.symbol,
    state: notFound ? 'notfound' : 'ok',
    snap: snapRes.status === 'fulfilled' && !notFound ? snapRes.value : null,
    story: newsRes.status === 'fulfilled' ? freshestStory(newsRes.value, now) : null,
    errors: [snapRes, newsRes].filter((r) => r.status === 'rejected').map((r) => r.reason?.message),
  };
}

// Fetch everything in parallel; one failing source never kills the brief.
export async function buildBrief(now = new Date()) {
  const [etfRes, macroRes, newsRes, watch] = await Promise.all([
    Promise.allSettled(ETF_ASSETS.map((s) => getEtfHistory(s))),
    Promise.allSettled([getMacroEvents()]),
    Promise.allSettled([getFeaturedNews(20)]),
    Promise.all(WATCHLIST.map((a) => loadWatch(a, now))),
  ]);
  const ok = (r) => (r.status === 'fulfilled' ? r.value : null);
  const [btc, eth, sol] = etfRes;

  const failures = [
    ...etfRes, ...macroRes, ...newsRes,
  ].filter((r) => r.status === 'rejected').map((r) => r.reason?.message)
    .concat(watch.flatMap((w) => w.errors.map((e) => `${w.symbol}: ${e}`)));

  return {
    text: renderBrief({
      now,
      btcRows: ok(btc), ethRows: ok(eth), solRows: ok(sol),
      macroEvents: ok(macroRes[0]), news: ok(newsRes[0]), watch,
    }),
    failures,
    watch,
  };
}
