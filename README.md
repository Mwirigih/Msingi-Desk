# Msingi Desk (Daily Brief)
Posts a daily market brief to the Msingi Telegram group at 08:00 Nairobi time:
risk read, BTC/ETH/SOL ETF flows, a watchlist (SOL, HYPE, ZEC: price, 24h move, newest story),
macro events in the next 48h, top 3 stories.
Data from the SoSoValue API. Runs on Vercel, no database needed yet.

## Setup

1. **Telegram bot**.
2. Add the bot to your Msingi group (make it admin if it is a channel).
3. **Chat id**.
4. Build the code
5. Deploy.

## Test

- Offline checks (no API calls): `npm run selftest`
- Live preview in terminal: copy `.env.example` to `.env`, fill it, `npm run preview`
- On the deployed site, preview without posting:
  `https://YOUR-APP.vercel.app/api/daily?key=CRON_SECRET&dry=1`
- Post to the group right now:
  `https://YOUR-APP.vercel.app/api/daily?key=CRON_SECRET`

## Changing the coins

Edit `lib/assets.js`. `ETF_ASSETS` takes any of BTC, ETH, SOL, LTC, HBAR, XRP, DOGE, LINK, AVAX, DOT.
`WATCHLIST` takes any coin listed on SoSoValue (price + newest story). HYPE and ZEC have no US
spot ETF, so they appear in the watchlist only. If a symbol ever resolves to the wrong token, set
e.g. `HYPE_CURRENCY_ID` in Vercel env vars to force the right SoSoValue currency id.

## Notes

- The cron in `vercel.json` is `0 5 * * *` (05:00 UTC = 08:00 EAT). On Vercel's
  free (Hobby) plan the run can land anywhere inside that hour.
- Usage is about 12 to 15 SoSoValue calls per day (well under the documented 20/min and 100k/month).
- Never put the SoSoValue key in front-end code. It only lives in Vercel env vars.
- Each source fails independently: if one is down, the brief says so instead of guessing.
