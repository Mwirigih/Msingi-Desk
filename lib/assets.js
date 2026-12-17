// The Msingi watchlist. Edit this file to add or remove coins.
//   - ETF flows (BTC, ETH, SOL) come from the ETF endpoints.
//   - Every watchlist coin gets a price snapshot + its newest story.
//   - `keyword` is what we search the SoSoValue news feed for.

export const ETF_ASSETS = ['BTC', 'ETH', 'SOL'];

export const WATCHLIST = [
  { symbol: 'SOL', keyword: 'Solana' },
  { symbol: 'HYPE', keyword: 'Hyperliquid' },
  { symbol: 'ZEC', keyword: 'Zcash' },
];
