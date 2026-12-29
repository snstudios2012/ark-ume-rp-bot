# Supply Crate V2 — Roadmap & Future Additions

Everything below is saved for **V2+** (not part of V1).

## Currency & Economy
- **Per-shop custom currency toggle:** Allow Admins to turn on *Allow custom currencies?* per shop so individual Shop Owners can also type custom/barter currencies beyond the server-defined list.
- **Discord currency payments:** Automated balance deduction/crediting via a pluggable payment strategy.
- **Payment-gated ticket shop type (external economy bots / in-game currency):** Separate shop type (own D1 tables, handlers, UI, and `custom_id` prefix per Rule 7) where buyer pays outside the bot (e.g., UnbelievaBoat `/pay` or in-game trade) and **`Ready for Pickup`** / **`Transfer Item`** stays locked until the seller taps **`Payment Received`**.

## Qualities & Catalog Media
- **Custom `quality_label` column on `items`:** Save the owner-entered quality name (1-column D1 migration) and show it next to the item name in `#catalog` (hide when blank).
- **Predefined quality presets:** Reusable quality lists defined per shop by the Shop Owner.
- **Item images & `#showcase` channel:**
  - Dedicated **image / assets channel selection command** (moved out of V1 `/setup`).
  - Switch `#catalog` to 1 embed per item (or a per-item view) to render `thumbnail`/`image` reliably.
  - Add a `#showcase` channel with full-size image cards + **`Order`** / **`View Catalog`** buttons for visual/screenshot-heavy shop types.
  - Test direct Discord modal `File Upload` or dedicated image hosting flow.
- **`Edit Bundle` status dropdown:** Convert the last typed `status` field in the `Edit Bundle` modal into a dropdown.

## Shop Types & V2+ Features
- Player-run shops, stock limits (`items.stock_qty` column already reserved), auto-delivery (roles/PINs), queue-card shops.
- Reorder / `/myorders`, restock alerts (*Notify Me*), barter alternatives, seller ratings & reviews.
- Shop open/paused toggle (*Holiday Mode*), promo/coupon codes, live queue/wait-time board, `no_show_count`, monthly stats & staff leaderboard.
- Server shop directory (`/shops`), JSON catalog export/import, pickup reminders before the 24h override unlocks.
