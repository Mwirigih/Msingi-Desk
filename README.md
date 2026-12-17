# Msingi Desk (Week 1)

Posts a daily market brief to the Msingi Telegram group at 08:00 Nairobi time:
risk read, BTC/ETH/SOL ETF flows, a watchlist (SOL, HYPE, ZEC: price, 24h move, newest story),
macro events in the next 48h, top 3 stories.
Data from the SoSoValue API. Runs on Vercel, no database needed yet.

## Setup

1. **Telegram bot**: message @BotFather, `/newbot`, copy the token.
2. Add the bot to your Msingi group (make it admin if it is a channel).
3. **Chat id**: send any message in the group, then open
   `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `chat.id`
   (groups look like `-100xxxxxxxxxx`).
4. Push this folder to a new GitHub repo, import it in Vercel.
5. In Vercel > Settings > Environment Variables add:
   `SOSOVALUE_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `CRON_SECRET`
   (and optionally `SODEX_URL`, `SODEX_BUTTON_TEXT`). Redeploy.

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
