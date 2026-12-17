// Offline wiring test: stubs fetch() with a fake SoSoValue, runs the real buildBrief().
import assert from 'node:assert/strict';
process.env.SOSOVALUE_API_KEY = 'test-key';

const calls = [];
globalThis.fetch = async (url, opts) => {
  const u = new URL(url);
  calls.push(u.pathname.replace('/openapi/v1', '') + u.search);
  assert.equal(opts.headers['x-soso-api-key'], 'test-key');
  const ok = (d) => new Response(JSON.stringify(d), { status: 200 });
  const p = u.pathname.replace('/openapi/v1', '');
  const today = new Date().toISOString().slice(0, 10);

  if (p === '/etfs/summary-history') return ok([{ date: '2026-12-15', total_net_inflow: 5e6, total_value_traded: 1, total_net_assets: 9e9, cum_net_inflow: 1 }]);
  if (p === '/macro/events') return ok({ code: 0, message: 'success', data: [{ date: today, events: ['CPI'] }] });
  if (p === '/news/pick') return new Response('{"code":40401}', { status: 404 }); // force fallback
  if (p === '/news/featured') return ok({ code: 0, data: { list: [{ title: 'Featured one', source_link: 'https://e.com/1', release_time: Date.now() }] } });
  if (p === '/news/search') return ok({ code: 0, data: { list: [{ title: 'About ' + u.searchParams.get('keyword'), source_link: 'https://e.com/s', release_time: Date.now() }] } });
  if (p === '/currencies') return ok([
    { currency_id: '1', symbol: 'SOL', name: 'Solana' },
    { currency_id: '2', symbol: 'HYPE', name: 'Hyperliquid' },
    { currency_id: '3', symbol: 'HYPE', name: 'Some Fake HYPE' },   // collision: bigger market cap must win
  ]);
  const m = p.match(/^\/currencies\/(\d+)\/market-snapshot$/);
  if (m) {
    const caps = { 1: 8e10, 2: 1e10, 3: 5e5 };
    return ok({ price: m[1] === '2' ? 38.2 : 142.3, change_pct_24h: 1.5, marketcap: caps[m[1]], low_24h: 1, high_24h: 2 });
  }
  return new Response('{"code":40400}', { status: 404 });
};

const { buildBrief } = await import('../lib/brief.js');
const { text, failures } = await buildBrief();
console.log(text, '\n\ncalls:', calls.length, '\nfailures:', failures);

assert.match(text, /Featured one/);                       // 404 fallback worked
assert.match(text, /<b>HYPE<\/b> \$38\.20/);              // picked the real HYPE (id 2), not the fake
assert.match(text, /About Hyperliquid/);
assert.match(text, /ZEC<\/b>: not found on SoSoValue/);   // absent from fake list
assert.match(text, /Today \(/);                           // macro wrapper unwrapped
assert.ok(calls.length <= 20, 'stays inside 20 req/min');
assert.ok(!text.includes('test-key'));
console.log('wiretest passed');
