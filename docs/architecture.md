# Architecture

StoreHand is one Next.js app. The browser talks to the app. The app talks to PostgreSQL and, later, to an AI provider.

Phase 0 only sets up the foundation:

- Next.js App Router with TypeScript
- Design variables for light and dark themes
- Environment validation at server startup
- Neon PostgreSQL as the default database, with optional Docker Compose for local PostgreSQL
- Lint, type check, unit tests, browser tests and GitHub Actions
- A script that checks Cloudflare Workers AI streaming and tool calls

Later phases add the database schema, demo stores, the assistant, and approval. The AI will be able to read store data and prepare changes. It will not be able to apply a change. A person must press Approve.
