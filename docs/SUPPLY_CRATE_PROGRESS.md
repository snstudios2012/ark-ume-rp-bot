# Supply Crate V1 — Progress Log

Last updated: 2026-12-28

## Completed

### Milestone 1 — Foundation
- Archived old RP bot on branch `archive/rp-bot-v1` and tag `rp-bot-v1`; kept Worker name (`ark-rp-bot`), D1 binding (`DB` / `ark-rp-db`), and secrets intact.
- Normalized multi-server D1 schema: `migrations/0001_init.sql` (`guild_settings`, `shops`, `categories`, `items`, `bundles`, `bundle_items`, `events`, `order_counters`, `orders`, `order_items`).
- Added hourly cron trigger (`0 * * * *`) in `wrangler.toml`.
- Built Worker skeleton (`src/index.ts`, `src/config.ts`, `src/discord/verify.ts`, `src/discord/types.ts`, `src/discord/api.ts`, `src/db/guildSettings.ts`).
- Added pluggable strategy interfaces: `src/payments/index.ts` (`in_game_fee`), `src/delivery/index.ts` (`ticket_channel`).
- Added `#bot-assets` upload probe + CDN query-param stripper + `link_fallback` resolver (`src/services/assets.ts`).
- Added `/setup` command (`src/commands/setup.ts`) and slash command registration script (`scripts/register-command.ts`).

### Milestone 2 — Catalog, Pricing & Shop Setup
- Pure resource parser (`src/services/resources.ts`) and pricing engine (`src/services/pricing.ts`) with `highest_only` / `multiplicative` stacking, `Math.ceil` + min `1`, `100%` waive → `0`, mixed-quality bundle exclusion, and deterministic `pricingHash` guard.
- Unit tests (`tests/pricing.test.ts`): **6/6 passing**.
- Guild-scoped D1 repositories (`src/db/shops.ts`, `src/db/catalog.ts`, `src/db/events.ts`) and auth guards (`src/discord/permissions.ts`).
- Theme-clean catalog UI (`src/ui/catalog.ts`) with persistent `Order` + `Manage` buttons and sync service (`src/services/catalogSync.ts`).
- `/shop create` + `/shop config` (`src/commands/shop.ts`) — supports **both** picking existing channels or auto-creating missing `#catalog`, Orders category, and `#shop-logs`.
- `Manage` menu (`src/handlers/manage.ts`) with `Add Category`, `Add Item` (separate **Materials** and **Fees** fields), and `Sync`.
- Cleaned old RP bot tests from `tests/`.

### Milestone 3 — Ticket Workflow & Order State Machine
- Guild-scoped D1 orders repository (`src/db/orders.ts`) with atomic per-`(guild_id, shop_id)` order counter (`order_counters` → `<PREFIX>-001`).
- Live Order Card UI (`src/ui/orderCard.ts`) with status-gated buttons.
- Ticket workflow handlers (`src/handlers/tickets.ts`): `Order` tap guard, `max_open_tickets_per_buyer`, private ticket channel creation (deny `@everyone`, allow buyer, Shop Owner role/user, bot) + pinned Order Card, `IGN & Vault` modal, `Add Items` select, `Place Order` with `preview_pricing_hash` guard & snapshot freeze, `Materials Submitted`, `Claim`, `Materials Missing`, `Order Ready`, `Allow Edit / Add More`, `Collected`, `Complete (24h Override)` time-left guard, `Order Complete`, `Cancel Order` (locked during `draft` until reminder or edit unlock), and `Admin Close` (required reason).
- Wired into `src/index.ts`.

### Milestone 4 — Cron, Transcripts & Ops
- Added manual `.github/workflows/register-commands.yml` workflow reusing existing repo secrets (`DISCORD_APPLICATION_ID`, `DISCORD_BOT_TOKEN`).
- Updated `scripts/register-command.ts` to accept both `DISCORD_TOKEN` and `DISCORD_BOT_TOKEN`.
- Added upload-before-delete `.txt` transcript archive (`src/services/transcript.ts`) wired into `override`, `complete`, `cancel`, and `admin_close` in `src/handlers/tickets.ts`.
- Added hourly cron idle draft reminders (`src/services/cron.ts`) wired into `src/index.ts`.
- Added concise `README.md` with setup, deployment, and command registration instructions.

### Milestone 2 (Polish) — Completed
- Category picker when a shop has >1 category during `Add Item`.
- `Edit Item` pre-filled modal (separate **Materials** and **Fees** fields) + auto-sync `#catalog`.
- `Clone Item` duplicate with `(Copy)` suffix + auto-sync `#catalog`.
- `Bundle` multi-select + modal (`sum` / `fixed` / `percent_off` fee rules affecting fees only) + auto-sync `#catalog`.
- `Events` list, `Create Event` modal, and active/inactive toggle.
- `Set Image` modal supporting both direct `https://` URLs and `#bot-assets` Discord message links (`ASSET_UPLOAD_MODE=link_fallback`).

## Remaining
None — **Supply Crate V1** core is complete and deployed green (`52292909241`).

## Deferred to V2 — Item Images
- **What we built:**
  - `assets_channel_id` on `guild_settings` (`/setup`) and optional per-shop `assets_channel_id` on `shops` (`migrations/0003_shop_assets_channel.sql`).
  - `image_url`, `asset_channel_id`, `asset_message_id` columns on `items` / `bundles`, and `banner_url` on `shops` (`migrations/0002_shop_banner.sql`).
  - Paginated `#bot-assets` image picker (`listChannelImagesPage` in `src/services/assets.ts`) + `Set / Change / Remove Image` buttons in `src/handlers/itemPanel.ts`.
- **What didn't work & why:**
  1. **#catalog item embeds don't render `item.image_url` yet** — `buildCategoryEmbed` in `src/ui/catalog.ts` currently combines all items of a category into one text embed (`title` + `description`), and Discord embeds only support one `thumbnail`/`image` per embed.
  2. **Wiki / external page URLs** (like `wiki.gg` page links) don't render as thumbnails unless they point directly to an image file (`.png`/`.jpg`/`.webp`).
  3. **Empty assets picker** happens if the bot lacks `Read Message History` in the chosen assets channel, or if the image messages weren't found as `image/*` attachments.
- **V2 Plan:** Switch `#catalog` to 1 embed per item (or a per-item view) to render `thumbnail`/`image` reliably, and test Discord modal `File Upload` or a dedicated image hosting flow.

## Future Additions (Saved for V2+)
- **Custom `quality_label` column on `items`:** Save the owner-entered quality name (1-column D1 migration) and show it next to the item name in `#catalog` (hide when blank).
- **Predefined quality presets:** Reusable quality lists defined per shop by the Shop Owner.
- **Server-managed currencies + per-shop toggle:** Admins define official server currencies once in `/setup` (dropdown for fees, prevents typo splits like `Talon` vs `Talons`), with an optional per-shop *Allow custom currencies?* toggle.
- **`#showcase` channel:** Full-size image cards with **`Order`** + **`View Catalog`** buttons for visual/screenshot-heavy shop types.
