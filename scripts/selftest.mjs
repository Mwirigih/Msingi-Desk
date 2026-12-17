// Offline test with fake data. No network, no API calls used.
import { renderBrief } from '../lib/brief.js';
import assert from 'node:assert/strict';

const now = new Date('2026-12-16T05:00:00Z');
const row = (date, v) => ({ date, total_net_inflow: v, total_value_traded: 3e9, total_net_assets: 120.3e9, cum_net_inflow: 60e9 });

const btcRows = [row('2026-12-15', 183400000), row('2026-12-14', 90e6), row('2026-12-12', 40e6), row('2026-12-11', -20e6), row('2026-12-10', 10e6)];
const ethRows = [row('2026-12-15', -22500000), row('2026-12-14', -5e6), row('2026-12-12', 3e6)];
const solRows = [row('2026-12-15', 4.2e6), row('2026-12-14', 1e6)];
const macroEvents = [
  { date: '2026-12-17', events: ['CPI', 'Nonfarm Payrolls'] },
  { date: '2027-01-02', events: ['Jobs report'] },
];
const news = [
  { title: 'Older story', source_link: 'https://example.com/a', release_time: 1000 },
  { title: 'Fresh <b>story</b> & more', source_link: 'https://example.com/b?x=1&y="2"', release_time: 3000 },
  { title: 'Middle story', source_link: 'https://example.com/c', release_time: 2000 },
];
const watch = [
  { symbol: 'SOL', state: 'ok', snap: { price: '142.3', change_pct_24h: 2.14, low_24h: '138.1', high_24h: '144.9', marketcap_rank: 6 }, story: { title: 'Solana ETF <inflows> grow', source_link: 'https://example.com/sol' } },
  { symbol: 'HYPE', state: 'ok', snap: { price: '38.2', change_pct_24h: 12.3, low_24h: '33', high_24h: '39.1' }, story: null },
  { symbol: 'ZEC', state: 'notfound', snap: null, story: null },
];

const full = renderBrief({ now, btcRows, ethRows, solRows, macroEvents, news, watch });
console.log(full, '\n');
assert.match(full, /Caution day/);                       // macro + ETH outflow + HYPE move = 3 reasons
assert.match(full, /HYPE moved 8%\+ in 24 hours/);
assert.match(full, /Tomorrow \(2026-12-17\): CPI, Nonfarm Payrolls/);
assert.match(full, /\+\$183\.4M on 2026-12-15/);
assert.match(full, /<b>SOL<\/b> \+\$4\.2M/);              // SOL ETF row
assert.match(full, /<b>SOL<\/b> \$142\.30 \(\+2\.1%\)/);   // SOL price row
assert.match(full, /<b>HYPE<\/b> \$38\.20 \(\+12\.3%\)/);
assert.match(full, /ZEC<\/b>: not found on SoSoValue/);
assert.match(full, /Solana ETF &lt;inflows&gt; grow/);    // escaped
assert.match(full, /1\. <a [^>]*>Fresh &lt;b&gt;story&lt;\/b&gt; &amp; more<\/a>/);
assert.ok(!full.includes('2027-01-02'));
assert.ok(!full.includes('<b>story</b>'));
assert.ok(full.length < 4096);

// Quiet day: all green, no macro -> Normal day.
const calm = renderBrief({
  now, btcRows, ethRows: [row('2026-12-15', 5e6)], solRows, macroEvents: [], news,
  watch: [{ symbol: 'SOL', state: 'ok', snap: { price: '142.3', change_pct_24h: 1.0 }, story: null }],
});
assert.match(calm, /Normal day/);

// Everything down must not throw.
const dead = renderBrief({ now });
console.log(dead, '\n');
assert.match(dead, /not enough data/);
assert.ok(dead.length < 4096);

// Oversized input must stay under Telegram's cap.
const huge = Array.from({ length: 50 }, (_, i) => ({ title: 'x'.repeat(300), source_link: 'https://e.com/' + 'y'.repeat(200), release_time: i }));
const bigWatch = ['A', 'B', 'C', 'D', 'E', 'F'].map((s) => ({ symbol: s, state: 'ok', snap: { price: '1', change_pct_24h: 1 }, story: huge[0] }));
assert.ok(renderBrief({ now, btcRows, ethRows, solRows, macroEvents, news: huge, watch: bigWatch }).length < 4096);

console.log('selftest passed');
