// Tiny SoSoValue client: auth header, 429 retry, short in-memory cache.
// The API key is only ever read from the environment and never logged.

const BASE = 'https://openapi.sosovalue.com/openapi/v1';
const cache = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function soso(path, params = {}, { ttlMs = 10 * 60 * 1000, retries = 2 } = {}) {
  const key = process.env.SOSOVALUE_API_KEY;
  if (!key) throw new Error('SOSOVALUE_API_KEY is not set');

  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));

  const cacheKey = url.toString();
  const hit = cache.get(cacheKey);
  if (hit && hit.exp > Date.now()) return hit.data;

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      headers: { 'x-soso-api-key': key, accept: 'application/json' },
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { json = null; }

    if (res.status === 429 && attempt < retries) {
      const wait = Math.min(Number(json?.details?.retry_after ?? 5), 30);
      await sleep(wait * 1000);
      continue;
    }

    const wrapped = json && !Array.isArray(json) && typeof json === 'object' && 'code' in json;
    if (!res.ok || json === null || (wrapped && json.code !== 0)) {
      throw new Error(`SoSoValue ${path} failed: HTTP ${res.status} ${json?.code ?? ''} ${json?.message ?? ''}`.trim());
    }

    // Docs show both wrapped ({code, data}) and bare responses; handle both.
    const data = wrapped && 'data' in json ? json.data : json;
    cache.set(cacheKey, { data, exp: Date.now() + ttlMs });
    return data;
  }
}

export const getEtfHistory = (symbol, limit = 10) =>
  soso('/etfs/summary-history', { symbol, country_code: 'US', limit });

export const getMacroEvents = () => soso('/macro/events');

const asList = (d) => (Array.isArray(d) ? d : d?.list ?? []);

// The docs list this endpoint as both /news/pick and /news/featured, so try one, then the other.
export async function getFeaturedNews(pageSize = 20) {
  const params = { page: 1, page_size: pageSize };
  try {
    return asList(await soso('/news/pick', params));
  } catch (err) {
    if (!/HTTP 404/.test(err.message)) throw err;
    return asList(await soso('/news/featured', params));
  }
}

export const searchNews = async (keyword, pageSize = 20) =>
  asList(await soso('/news/search', { keyword, page: 1, page_size: pageSize }));

// GET /currencies returns [{ currency_id, symbol, name }]. IDs are strings.
export const getCurrencies = () => soso('/currencies', {}, { ttlMs: 6 * 60 * 60 * 1000 });
export const getSnapshot = (id) => soso(`/currencies/${encodeURIComponent(id)}/market-snapshot`);

// Symbol -> SoSoValue currency_id. Override with e.g. HYPE_CURRENCY_ID in env if ever wrong.
// If several tokens share a symbol, the one with the biggest market cap wins.
const idCache = new Map();
export async function resolveCurrencyId(symbol) {
  const override = process.env[`${symbol}_CURRENCY_ID`];
  if (override) return override;
  if (idCache.has(symbol)) return idCache.get(symbol);

  const all = await getCurrencies();
  const matches = (Array.isArray(all) ? all : all?.list ?? []).filter(
    (c) => String(c.symbol ?? '').toUpperCase() === symbol.toUpperCase(),
  );
  if (!matches.length) return null;

  let best = matches[0];
  if (matches.length > 1) {
    const scored = await Promise.all(
      matches.slice(0, 5).map(async (c) => {
        try { return { c, cap: Number((await getSnapshot(c.currency_id)).marketcap) || 0 }; }
        catch { return { c, cap: 0 }; }
      }),
    );
    best = scored.sort((a, b) => b.cap - a.cap)[0].c;
  }
  const id = String(best.currency_id);
  idCache.set(symbol, id);
  return id;
}
