# Lazzat — Telegram Mini App (kafe / restoran)

> **Qisqacha (oʻzbekcha):** Loyiha nomi — **`lazzat-kafe`** (Vercel). Production manzil — **https://lazzat-kafe.vercel.app**.
> Deploy buyrugʻi: `npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"` (toʻliq tartib pastda).

## Project

| | |
|---|---|
| Vercel project | **`lazzat-kafe`** (`prj_sO0gaTXsTZ9wwGcDTH0gWDMMEqgB`) |
| Vercel team (scope) | `zayniyevogabek7-9866` (`team_jbK4958B1xDPiCxRP3mmQfdT`), Hobby plan |
| Production URL | https://lazzat-kafe.vercel.app |
| Database | Neon Postgres via the Vercel Neon integration (store `lazzat-db`, eu-central-1) |
| Function region | `fra1` (see `vercel.json`) |
| Owner setup page | `https://lazzat-kafe.vercel.app/setup?code=<SETUP_CODE>` |

The app is a food-ordering Mini App for one cafe: menu with options, cart, checkout (delivery / pickup / dine-in with
table number), cash or Click/Payme via Telegram Payments, promo codes and banners, 3% cashback bonus, reviews and
ratings, order tracking, and an admin panel inside the same app (orders, menu editor, stats, promos, reviews,
customers, broadcast, settings, admins). UI languages: Uzbek (default) and Russian.

## Deploy procedure

Always run the checks first, then deploy with exactly this command from the repository root:

```bash
npm ci                      # first time in a fresh checkout
npm run check               # tsc for the SPA and for api/
npm test                    # API tests on in-memory PGlite
npm run build               # vite build -> dist/
npm run e2e                 # optional: Playwright flows + screenshots in tests/screens/ (needs `npm run build`)

npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"
```

- **Linking.** `.vercel/` is git-ignored. In a fresh checkout link the project once before deploying:
  `npx vercel link --yes --project lazzat-kafe --scope zayniyevogabek7-9866 --token "$VERCEL_TOKEN"`.
- **Token.** Never commit or print the Vercel token. In Claude Code cloud sessions it is saved as a network secret
  for `api.vercel.com` and injected by the proxy, so `VERCEL_TOKEN` only needs a placeholder value
  (e.g. `export VERCEL_TOKEN=proxyinjected0000000000`). Set `VERCEL_TELEMETRY_DISABLED=1`; in a non-interactive shell
  also `npm_config_yes=true` so `npx` installs the CLI without a prompt.
- **Smoke test after deploy:** `/` and `/setup` → 200 HTML; `/api/health` → `{"ok":true,"db":true,...}`;
  `/api/bootstrap` → 200 JSON with the menu; `/assets/<missing>.js` → 404 (not the SPA fallback).
- The build runs on Vercel (`vercel.json`: framework `vite`, `npm run build`, output `dist/`). Files listed in
  `.vercelignore` (tests, scripts, `.env*`, `dist`, `node_modules`) are not uploaded.

### Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | Where | Purpose |
|---|---|---|
| `DATABASE_URL` (+ `POSTGRES_*`, `PG*`) | all envs, added by the Neon integration | Postgres connection |
| `SETUP_CODE` | Production, **sensitive** | Password for `/setup` (connect the bot, claim the owner). Never put it in the repo. |
| `PUBLIC_URL` | optional | Overrides the public base URL; default is `VERCEL_PROJECT_PRODUCTION_URL` |
| `BOT_TOKEN`, `CLICK_PROVIDER_TOKEN`, `PAYME_PROVIDER_TOKEN` | optional | Override tokens otherwise stored in the DB |

Rotate the setup code: `npx vercel env rm SETUP_CODE production --yes --token "$VERCEL_TOKEN"`, then
`npx vercel env add SETUP_CODE production --sensitive --token "$VERCEL_TOKEN"` (paste a new random value), then redeploy.

The bot token is **not** an env var by default: the owner pastes it on `/setup`; it is stored in the `kv` table
(`secrets`), the webhook is set to `<PUBLIC_URL>/api/bot` with a random `secret_token`, and the bot's menu button,
commands and descriptions are configured automatically. The first person who opens the claim link
(`t.me/<bot>?start=own_<code>`) becomes the owner (main admin).

## Architecture

- `src/` — Vite 8 + React 19 SPA (TypeScript, zustand, lucide-react). No router library: `src/lib/nav.tsx` is a
  stack navigator (pages and bottom sheets, iOS-style transitions, Telegram BackButton). Each layer declares its
  Telegram MainButton with `useMainButton`; outside Telegram a fallback button is rendered.
  - `src/pages/*` customer screens, `src/pages/Setup.tsx` owner onboarding, `src/admin/*` admin panel (lazy chunk).
  - `src/lib/tg.ts` WebApp SDK wrapper (version checks, haptics, MainButton colours), `src/lib/theme.ts` maps
    Telegram `themeParams` to CSS variables, `src/styles/app.css` is the whole design system (light + dark).
  - Texts: `t('uzbek', 'russian')` from `useT()`; server texts in `api/_lib/i18n.ts`.
- `api/index.ts` — the single Vercel function. `vercel.json` rewrites `/api/:path*` → `/api?__path=:path*`;
  `api/_lib/router.ts` dispatches. Auth = Telegram `initData` HMAC check (`api/_lib/auth.ts`).
- `api/_lib/schema.ts` — tables are created and the demo menu seeded on the first request (`ensureReady`,
  `SCHEMA_VERSION`). Bump `SCHEMA_VERSION` and add idempotent SQL for schema changes.
- Images are stored in Postgres (`images` table) and served from `/api/img/:id`.
- Business rules: Tashkent time, hours with overnight support (`open === close` means 24/7), minimum order
  50 000 so'm, delivery 15 000 so'm (free from 150 000), cashback 3 % — all editable in Admin → Sozlamalar.

## Local development

- `npm run local` — full app on http://localhost:3000 (`PORT=` to change) with in-memory PGlite and a stubbed Telegram API
  (`LOCAL_DEMO=1` adds demo orders/reviews, `LOCAL_ALWAYS_OPEN=1` makes the cafe open 24/7).
  Signed test `initData`: `/__dev/initdata?user=111|222|333` (111 = owner).
- `npm run dev` — Vite only (API calls need `npm run local` instead).

## Gotchas

- **TypeScript is pinned to 6.0.x on purpose.** Vercel's Node builder compiles `api/**/*.ts` with the project's
  `typescript` package through its JS API; TypeScript 7 has no JS API, so the function build breaks with it.
- Telegram rejects non-HTTPS webhooks: `/api/setup` returns `no_https` without a public https URL.
- Emoji whose default presentation is text (🍽 🛍 🛎 🛠 🎟 …) must be followed by U+FE0F, otherwise some
  platforms draw them as monochrome glyphs.
- Never print `.env*` files (they hold database credentials) and never commit `SETUP_CODE` or tokens.
- Vercel Hobby is for non-commercial use; a real cafe should move the project to Vercel Pro.
