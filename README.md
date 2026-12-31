# StoreHand

[![CI](https://github.com/ehsanmavaei/storehand/actions/workflows/ci.yml/badge.svg)](https://github.com/ehsanmavaei/storehand/actions/workflows/ci.yml)

StoreHand lets an online store owner manage the store by typing normal sentences. The assistant answers from real store data and prepares changes. It cannot change anything itself. The owner sees exactly what would change and presses Approve.

Live demo: [https://storehand.ehsanmavaei.ir](https://storehand.ehsanmavaei.ir)

Source code: [https://github.com/ehsanmavaei/storehand](https://github.com/ehsanmavaei/storehand)

![StoreHand landing page](docs/screenshots/landing-1440-light.png)

![StoreHand assistant](docs/screenshots/assistant-1440-light.png)

## What it does

- Answers questions such as which products are almost sold out, using tables from the database.
- Prepares changes such as a discount, with old and new prices, and waits for approval.
- Records approved changes so they can be reviewed and, when it is safe, undone.

A visitor can press **Try the demo** and get a private copy of the Northline sample store. A store owner can create an account, import products and orders from CSV files, and add their own AI key.

## How approval keeps the store safe

The AI has no way to write to store data. A proposal tool can only save a pending preview. Approval happens only when a person presses Approve, and the server applies the change in one database transaction. If a product changed after the preview was made, approval is refused and nothing is written.

## Simple diagram

```text
Owner types a question
        |
        v
   StoreHand app  --->  PostgreSQL (store data)
        |
        +--> AI reads data and may prepare a proposal
        |
        v
Owner reviews the preview and presses Approve or Reject
        |
        v
Server applies the change only after approval
```

## Tools used

- Next.js, React, TypeScript
- Tailwind CSS and shadcn/ui
- PostgreSQL, with Neon as the default hosted database
- Drizzle ORM
- Better Auth
- AI SDK
- Cloudflare Workers AI for the demo
- Gemini, OpenAI and Anthropic for a store owner's own key
- Vitest and Playwright
- GitHub Actions
- Vercel for hosting

## How to run it

You need Node.js 22 and pnpm. Neon is the default database. Docker is optional.

1. Clone [https://github.com/ehsanmavaei/storehand](https://github.com/ehsanmavaei/storehand) and open the project folder.
2. Copy `.env.example` to `.env.local`.
3. Fill every value in `.env.local`. Keep this file private. Never commit it.
   - Set `DATABASE_URL` to the Neon pooled connection string. The app uses this address.
   - Set `DATABASE_URL_DIRECT` to the Neon direct connection string. Migrations use this address.
   - Create a second database named `storehand_test` on the same server. Put its address in `TEST_DATABASE_URL`. Automated tests use only this database.
   - Docker is optional. If you prefer local PostgreSQL, start Docker, run `pnpm db:up`, and use the local addresses from `docker-compose.yml`.
   - Use long random strings for `BETTER_AUTH_SECRET`, `KEY_ENCRYPTION_SECRET` and `RATE_LIMIT_SECRET`.
   - Set `BETTER_AUTH_URL=http://localhost:3000`.
   - Add your Cloudflare account ID and a Workers AI token.
4. Install packages, create the tables, load the sample store, and start the app:

```bash
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

To prepare the separate test database:

```bash
pnpm db:setup-test
pnpm db:migrate:test
```

5. Open [http://localhost:3000](http://localhost:3000).
6. Press **Try the demo** to open a private copy of the Northline sample store, or create an account and then create a store. The demo opens on the Assistant page. A real store can import products and orders from Settings, add its own Gemini, OpenAI or Anthropic key, and then use the assistant. Without a key, the assistant asks for one and never uses the demo key.

If a required environment value is missing, the app stops at startup and names the missing variables.

To check that the chosen AI model can stream text and call a tool:

```bash
pnpm ai:check
```

Screenshots of the landing page, assistant, products, orders and settings at 360, 768 and 1440 px, in light and dark themes, are in `docs/screenshots`.

## How to test it

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
pnpm eval:live
```

GitHub Actions runs lint, type check, tests, build and the browser tests.

## AI test results

The eval set has 42 questions in `evals/cases.ts`. Automatic checks use a mock model.

The live demo model is `@cf/google/gemma-4-26b-a4b-it` on Cloudflare Workers AI. On 25 December 2026, `pnpm ai:check` confirmed that this model can stream text and return a valid tool call.

The live demo eval has not been run yet. Run it by hand with `pnpm eval:live`. That command uses the daily demo allowance and writes the model, date, pass rate, speed and failures to `evals/results/latest.json`.

## Known limits

- A new account store starts empty. Import products and orders from Settings, then add an AI key.
- StoreHand accepts only Gemini, OpenAI and Anthropic keys. It never allows a custom AI web address.
- Saved AI keys are encrypted. The Settings page shows only the last four characters.
- Demo stores expire after 24 hours. Each visitor can start 20 demo stores a day.
- Demo assistant answers use Cloudflare Workers AI, with 10 messages per visitor and 80 messages in total each day. When that limit is reached, the rest of the demo still works and a recorded example is shown.
- Neon is the default database. Docker is optional and only needed for the local PostgreSQL containers in `docker-compose.yml`.

## Future ideas

These are out of scope for version 1:

- Payments
- A customer-facing shop
- Teams and roles
- Live Shopify or WooCommerce connections
- Email sending
- Voice
- Languages other than English

## Licence

MIT. Copyright 2026 Ehsan Mavaei. See [LICENSE](LICENSE).
