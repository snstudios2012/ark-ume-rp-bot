# Supply Crate V1

Serverless, multi-server Discord shop bot built on **Cloudflare Workers + Cloudflare D1** (HTTP Interactions only, no Gateway).

## Architecture
- `src/index.ts` — HTTP interaction router + hourly cron trigger (`0 * * * *`).
- `src/discord/` — Ed25519 signature verification (Web Crypto), REST v10 client, permission guards.
- `src/db/` — Guild-isolated D1 repositories (`guild_settings`, `shops`, `categories`, `items`, `bundles`, `events`, `orders`, `order_items`, atomic `order_counters`).
- `src/services/` — pure pricing engine (`pricing.ts`), resource parser (`resources.ts`), `#bot-assets` helper (`assets.ts`), catalog sync (`catalogSync.ts`), `.txt` transcript archive (`transcript.ts`), hourly draft reminders (`cron.ts`).
- `src/commands/` — `/setup`, `/shop create` (pick **or** auto-create channels/category), `/shop config`.
- `src/handlers/` — `Manage` menu (`manage.ts`) and full ticket state machine (`tickets.ts`).
- `src/ui/` — theme-clean catalog and live Order Card builders.
- `migrations/0001_init.sql` — normalized multi-server D1 schema.

## Setup & Deployment
1. **Discord Developer Portal:** Set **Interactions Endpoint URL** to your Cloudflare Worker URL. Invite the bot with `View Channels`, `Manage Channels`, `Send Messages`, `Embed Links`, `Attach Files`, `Read Message History`, and `Manage Messages` (for pinning).
2. **Secrets (Cloudflare Worker / GitHub Actions):**
   - `DISCORD_TOKEN` (Worker) / `DISCORD_BOT_TOKEN` (GitHub Actions)
   - `DISCORD_PUBLIC_KEY`
   - `DISCORD_APPLICATION_ID`
   - `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` (GitHub Actions)
3. **Database Migration:**
   ```bash
   npx wrangler d1 migrations apply ark-rp-db --remote
   ```
4. **Deploy:** Push to `main` (auto-deploys via `.github/workflows/deploy.yml`) or run `npm run deploy`.
5. **Register Slash Commands:**
   - **GitHub Actions:** Open the **Actions** tab → **Register Supply Crate Commands** → **Run workflow** (optionally pass a `guild_id` for instant dev registration).
   - **Local:** `DISCORD_APPLICATION_ID=... DISCORD_TOKEN=... npx tsx scripts/register-command.ts`

## Verification
```bash
npm run typecheck
npm test
```

## Reference Docs
- [docs/SUPPLY_CRATE_PROGRESS.md](docs/SUPPLY_CRATE_PROGRESS.md) — completed and remaining work log.
- [docs/supply-crate-v1-spec.md](docs/supply-crate-v1-spec.md) — saved initial design spec.
