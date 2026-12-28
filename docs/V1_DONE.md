# Supply Crate V1 — Completed

Last updated: 2026-12-28

## Core Infrastructure
- Multi-server isolation (`guild_id` on every table, query, shop, catalog, event, order counter, and ticket).
- Serverless Cloudflare Workers + D1 (`ark-rp-bot` / `ark-rp-db`), HTTP Interactions only, Ed25519 signature verification via Web Crypto.
- GitHub Actions auto-deploy (`.github/workflows/deploy.yml`) and one-click command registration (`.github/workflows/register-commands.yml`).
- Pluggable strategy interfaces: `src/payments/index.ts` (`in_game_fee`), `src/delivery/index.ts` (`ticket_channel`).
- Clean Discord panels with **no raw JSON / UUID / `SC_DRAFT` codes** (`AGENTS.md` Rule #6).

## Slash Commands & Admin Setup (Interactive Panels)
- **`/setup`** — Server Setup Panel (`#bot-assets` Channel Select + Server Currencies manager).
- **`/shop create`** — Interactive Shop Setup Panel (Owner mentionable select, Catalog/Orders/Logs channel selects with auto-create fallback, `Name & Prefix` modal, `Limits & Banner` modal, `Stack Mode` dropdown).
- **`/shop config`** — Pre-filled Shop Setup Panel with Shop Picker dropdown + safe 2-step **`Delete Shop`** (deletes unused shops; deactivates shops with past orders).

## Catalog & Manage Menu
- Single persistent **`Order`** + **`Manage`** button row at the bottom of `#catalog` (in-place edit + duplicate cleanup on sync).
- **`Categories`** — Add, Rename, and safe Delete (blocks deleting non-empty categories).
- **`Item Builder Panel`** (`Add Item` / `Edit Item` / `Clone Item` / safe `Delete Item`) — Quality (`No` / `Yes`) dropdown, Status (`Available` / `Out of Stock` / `Discontinued`) dropdown, dynamic `+ Add Material`, `+ Add Fee` (uses server-defined currency dropdown when configured), `Edit Mat / Fee`, `Remove Mat / Fee`, non-empty validation before save.
- **`Bundles`** — Multi-select items, conditional `Fee Rule` dropdown (`Sum` / `Fixed Fee` / `% Off`), dynamic material summation, multiple fixed fee currencies, included in `#catalog`, `Edit Item`, `Delete Item`, and ticket `Add Items`.
- **`Event Builder Panel`** — Create, Edit, Toggle Active/Inactive, Delete; `Target` dropdown (`Fees Only` / `Materials Only` / `Both`), `Stack Mode` dropdown (`Highest Only` / `Multiplicative`), optional UTC date range (`YYYY-MM-DD to YYYY-MM-DD`).

## Pricing Engine, Tickets & Ops
- Pure pricing engine (`src/services/pricing.ts`) with `highest_only` / `multiplicative` stacking, `Math.ceil` + min `1`, `100%` waive → `0`, mixed-quality bundle exclusion, deterministic `preview_pricing_hash` guard, and **6/6** passing Vitest unit tests (`tests/pricing.test.ts`).
- Full ticket state machine (`draft` → `awaiting_materials` → `materials_submitted` → `ready_for_pickup` → `collected` → `completed` / `cancelled` / `admin_closed`) with atomic order counters (`<PREFIX>-001`), `Go to Ticket` link button, Quantity modal (`1..max_qty_per_line`), `Remove Item`, `IGN & Vault`, `Place Order` price-change guard & snapshot freeze, `Materials Submitted`, `Claim`, `Materials Missing`, `Order Ready`, `Allow Edit / Add More`, `Collected`, `Complete (24h Override)`, `Order Complete` (auto-fills `close_reason`), `Cancel Order`, and `Admin Close`.
- Upload-before-delete `.txt` transcript archive (`src/services/transcript.ts`) + rich `#shop-logs` summary embed.
- Hourly Cron (`0 * * * *`) idle draft reminders (`src/services/cron.ts`).
