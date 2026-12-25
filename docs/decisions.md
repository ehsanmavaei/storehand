# Decisions

## Why the AI cannot approve

A store change can alter prices or stock. The model can misunderstand a request or follow text hidden in a product description. Approval is a normal server action that a person starts by pressing a button. There is no approve tool.

## Why previews can become out of date

A preview is a snapshot. If a product changes after the preview was made, applying the old preview could overwrite newer work. The approval step will compare saved versions and refuse a stale proposal.

## Why demo stores are separate

A public demo must not mix one visitor's edits with another's. Each demo visitor gets a private copy that expires after 24 hours. The browser keeps only an HTTP-only cookie. The database stores a hash of that token, not the token itself. Demo creation is limited with a keyed hash of the IP address, so the raw address is never stored.

## Why demo usage is counted in one transaction

Two visitors can send a message at the same moment. The daily demo limits are checked and increased together in PostgreSQL, with the usage rows locked, so simultaneous requests cannot pass 10 messages per visitor or 80 messages in total.

## Why this AI model was chosen

The demo uses `@cf/google/gemma-4-26b-a4b-it` on Cloudflare Workers AI, through the OpenAI-compatible endpoint and `@ai-sdk/openai-compatible`. On 25 December 2026, `pnpm ai:check` confirmed that this model can stream text and return a valid tool call, so it stays the default.

## Why tests use a separate database

Development data lives in the main Neon database. Automated tests truncate tables. Those tests run only against `storehand_test`, and they refuse to start if the test address points at any other database name.

## Sample store images

Northline product images are original illustrated SVG placeholders in `public/sample`. They were created for this project and use the MIT licence.
