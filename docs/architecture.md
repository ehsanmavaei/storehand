# Architecture

StoreHand is one Next.js app. The browser talks to the app. The app talks to PostgreSQL and, later, to an AI provider.

Phase 0 set up the foundation. Phase 1 adds:

- PostgreSQL tables for stores, products, variants, discounts, orders and later assistant records
- Drizzle migrations, applied with the direct database address
- Money and date helpers
- Product and order services that always filter by `store_id`
- A Northline sample store with a fixed random seed
- A separate `storehand_test` database so automated tests never erase development data

The app uses the pooled `DATABASE_URL`. Sale prices are calculated when data is read, so a discount ends on time without a scheduled job.

Phase 2 adds the app layout, Products page and Orders page.

Phase 3 adds one-click private demo stores, Better Auth email and password accounts, and store creation. The server finds the current store from the signed-in user or the demo cookie. The browser never sends a store ID. Another store's product or order returns 404.

Phase 4 adds the Assistant page, saved conversations, streaming answers, and eight read-only tools. The server passes the current store into those tools. Demo answers use Cloudflare Workers AI. Daily demo usage is counted in PostgreSQL. A real store without its own key is asked for a key and never uses the demo key.

Phase 5 adds six proposal tools, proposal cards, the Approvals page and the Activity page. A proposal tool can only save a pending preview. Approval is a normal API route that a person starts by pressing Approve. The server applies the change in one PostgreSQL transaction, or changes nothing.

Phase 6 adds the Settings page, encrypted owner AI keys, and CSV import and export. A real store uses only its own Gemini, OpenAI or Anthropic key. Keys are stored with AES-256-GCM and a fresh IV. The browser sees only the last four characters. CSV import is previewed first and saved in one transaction, or not at all. Exported CSV files neutralize spreadsheet formulas.

Phase 7 finishes the landing page and adds an AI eval set, a manual live eval script, Playwright journey tests and axe accessibility checks. Automatic evals use a mock model. The live demo eval is run by hand.
