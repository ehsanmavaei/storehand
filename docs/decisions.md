# Decisions

## Why the AI cannot approve

A store change can alter prices or stock. The model can misunderstand a request or follow text hidden in a product description. Approval is a normal server action that a person starts by pressing a button. There is no approve tool.

## Why previews can become out of date

A preview is a snapshot. If a product changes after the preview was made, applying the old preview could overwrite newer work. The approval step compares saved versions and refuses a stale proposal.

## Why demo stores are separate

A public demo must not mix one visitor's edits with another's. Each demo visitor gets a private copy that expires after 24 hours. The browser keeps only an HTTP-only cookie. The database stores a hash of that token, not the token itself. Demo creation is limited with a keyed hash of the IP address, so the raw address is never stored.

## Why demo usage is counted in one transaction

Two visitors can send a message at the same moment. The daily demo limits are checked and increased together in PostgreSQL, with the usage rows locked, so simultaneous requests cannot pass 10 messages per visitor or 80 messages in total.

## Why this AI model was chosen

The demo uses `@cf/google/gemma-4-26b-a4b-it` on Cloudflare Workers AI, through the OpenAI-compatible endpoint and `@ai-sdk/openai-compatible`. On 25 December 2026, `pnpm ai:check` confirmed that this model can stream text and return a valid tool call, so it stays the default.

## Why tests use a separate database

Development data lives in the main Neon database. Automated tests truncate tables. Those tests run only against `storehand_test`, and they refuse to start if the test address points at any other database name.

## Why owner keys are encrypted and never shown in full

A store owner's AI key can spend money and read the questions sent to the provider. StoreHand encrypts the key with AES-256-GCM, using `KEY_ENCRYPTION_SECRET` and a new IV each time. The app shows only the last four characters, and it never returns or logs the full key. Only Gemini, OpenAI and Anthropic are accepted, through their official AI SDK packages. A custom web address is refused.

## Why CSV import is all or nothing

A half-imported catalogue would leave the store in a mixed state. The owner first sees a preview and any row errors. If any row is invalid, or the file is over 2 MB or 2,000 rows, nothing is saved. Export prefixes cells that start with `=`, `+`, `-` or `@` so a spreadsheet does not treat them as formulas.

## Why automatic AI checks use a mock model

The live demo model uses a daily free allowance and can answer differently from one run to the next. Automatic checks use a mock model so the tools, database results and approval rule can be tested every time. The live eval is a separate manual script that records the real pass rate, including failures.

## Sample store images

Northline product images are original illustrated SVG placeholders in `public/sample`. They were created for this project and use the MIT licence.
