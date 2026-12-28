# Supply Crate V1 — Initial Design Spec (Reference Copy)

This is the saved reference copy of the initial **Supply Crate V1** specification provided at project kickoff.
See [SUPPLY_CRATE_PROGRESS.md](SUPPLY_CRATE_PROGRESS.md) for current build status.

## Core Summary
- **Stack:** Serverless, mobile-friendly Discord shop bot on **Cloudflare Workers + Cloudflare D1** (HTTP Interactions only, Ed25519 verification via Web Crypto, REST API v10 via `fetch`).
- **Hard Scope Rule:** Do not hardcode, invent, or seed any game/shop catalog, categories, items, bundles, crafting materials, or fees.
- **V1 Shop Type:** In-game crafting service (browse → open ticket → place order → drop mats & fees in-game → Shop Owner crafts → buyer collects in-game).
- **Roles:** Always **Shop Owner** (Role ID or single User ID) for operators; **Admins** (`Administrator` / `Manage Guild`) for setup commands.
- **Multi-Server Isolation:** Every table, query, asset channel, catalog, event, order counter, and ticket is strictly scoped to `guild_id`.

## Key Decisions Confirmed
1. Keep existing `wrangler.toml` Worker name (`ark-rp-bot`) and D1 binding (`DB` / `ark-rp-db`) so existing GitHub Actions deploy and secrets stay intact.
2. Old RP bot files are archived on branch `archive/rp-bot-v1` and tag `rp-bot-v1`.
3. `Add Item` modal keeps **Materials** and **Fees** in separate fields (line-by-line `qty x Resource` format for exact bulk summation across clubbed orders).
4. Bundle `fixed` / `percent_off` rules affect **fees only**; crafting mats always sum dynamically from linked items.
5. `/shop create` supports **both** picking existing channels/category OR auto-creating missing `#catalog`, Orders category, and `#shop-logs`.
6. **Generalized wording:** Keep all prompts, labels, and templates generic (no game-specific or single-shop-type terms) so any server can customize Supply Crate for its own shop.
7. **Dynamic quality:** Items simply have an optional **quality** (yes/no); if enabled, the owner fills in the quality label directly. *(Future addition: Shop Owner-defined reusable quality presets.)*

## Milestones
1. **Milestone 1:** Worker skeleton, Ed25519 verification, D1 schema & migrations, `/setup`, command registration script, `#bot-assets` upload probe / `link_fallback`.
2. **Milestone 2:** `/shop create` + `/shop config`, single `Manage` menu, empty `#catalog` card, Category/Item/Bundle/Event CRUD, linked bundle mats, status rules, image handling, sync, and `pricing` unit tests.
3. **Milestone 3:** Full ticket state machine, preview/hash guard, snapshot freeze, all buttons, `guild_id` & permission guards.
4. **Milestone 4:** Upload-before-delete `.txt` transcripts, `#shop-logs`, hourly Cron draft reminders, resilient error handling, and concise `README.md`.
