# ARK: UME RP Bot — Dev Log & Master Roadmap (Single Source of Truth)

> Based strictly on `docs/FINAL_RULESHEET.md`, `docs/spec/01–09`, and `AGENTS.md`.
> No extra features invented. User suggestions are tracked under **Future Additions**.

## Standing Conventions
- **Time Handling**: Store and calculate all timestamps/resets **internally in UTC**, but **always display times to users in their local timezone** using Discord dynamic timestamps (`<t:unix:style>` via `src/ui/time.ts`).
- **Spawn Codes**: Stitch multi-item spawn codes with ` | `, plain text without triple backticks (`` ``` ``), and always remind players that Discord cannot auto-copy to clipboard.

---

## Completed
- [x] **Repo & Source Import** (`79ab0e4`) — Extracted `RP.zip` (`docs/`, `AGENTS.md`, `.antigravityignore`, `.gitignore`). Read-only `docs/drafts/` and `docs/raw/` untouched.
- [x] **Cloudflare Worker Vertical Slice** (`79ab0e4`, `3eb5a89`) — `wrangler.toml`, `migrations/0001_init.sql`, Ed25519 signature verification (`src/discord/verify.ts`), `/ark` Components V2 dashboard (`src/ui/dashboard.ts`), `scripts/register-command.ts`, and `.github/workflows/deploy.yml`. Live on Cloudflare with real D1 `database_id`.
- [x] **3 Save Slots System & Admin Foundation** (`aea03b4`) — `migrations/0002_saves_and_guild_settings.sql`, `src/db/saves.ts`, `src/discord/permissions.ts` (`ADMINISTRATOR` bitfield `0x8n` + `guild_settings.rp_admin_role_id` hook), `src/ui/saves.ts` (Create/Switch/Rename/2-step Delete + Modals), Vitest unit tests.
- [x] **TOML & Error-Handling Fixes** (`d31c60b`, `fb1b3ff`) — Restored valid `wrangler.toml` syntax, removed hardcoded key, wrapped interactions & `guild_settings` lookup in `try/catch`.
- [x] **Ephemeral Panels, Ownership & Admin Security** (`c9105a8`) — `src/ui/flags.ts` (`32768 | 64 = 32832`), server-side `isAdminCustomId` re-check on every `nav:admin` / `admin:*` component & modal, `isPanelOwner` cross-user guard, and `tests/security.test.ts` (12/12 tests passing).

---

## Master Roadmap (Build Order)

### Phase 1 — Core Math, Onboarding & Save Slot Completeness *(Next Up)*
- [ ] **Difficulty Value & Universal Quality Formula** — Per-save `difficulty_value`, max wild spawn cap (`DifficultyValue * 25`), and `Quality = ln(DifficultyValue²)` (`FINAL_RULESHEET.md` §2).
- [ ] **Save Slot Reset** — Reset an individual save slot (`save_id`) without affecting other slots (`FINAL_RULESHEET.md` §1).
- [ ] **Starter Kit** (`docs/raw/starterKit.json`) — Map choice or random (7 maps), Flak/tools/weapon gear with calculated Quality, 1 random starter tame (respecting `restricted` maps: Aberration/Gen1), max **3 rerolls** per save, spawn codes behind copy buttons; if denied, gone forever (`FINAL_RULESHEET.md` §6).
- [ ] **Starter Draft Roll** — Free roll picking **5** licenses from **25** options (`tameDB.json`, weighted by `gameStage`: Early > Midgame > Endgame).
- [ ] **Cleanup** — Remove unused `src/db/queries.ts`.

### Phase 2 — Currencies, Auto-Shatter, Streaks & Daily Draft Roll
- [ ] **Currencies & Auto-Shatter** — `Evo Coins` and `Primal Essence` (earned **only** by shattering duplicate Tame or Chibi licenses). Auto-shatter duplicates picked in Draft Rolls or Card redemption (`FINAL_RULESHEET.md` §3).
- [ ] **Streaks & Multiplier Milestones** — Daily Pursuit coin multiplier tiers (`1×` Days 1–7, `2×` 8–21, `3×` 22–45, `4×` 46–90, `5×` 91–150, `6×` 151–240, `7×` 241–365+ cap) with tier-up notification (`FINAL_RULESHEET.md` §5). Does **not** apply to Regular/One-Time Pursuits.
- [ ] **Daily License Draft Roll** — 1 free roll/day showing **5 Tames** and **5 Chibis** (4 unique to player + 1 global featured Tame/Chibi); pick **2 Tames** and **2 Chibis** (`FINAL_RULESHEET.md` §6).

### Phase 3 — Chibi Passives (`docs/raw/chibiDB.json`)
- [ ] **Per-Owned-License Passives** (`FINAL_RULESHEET.md` §4):
  - Common (73): `+1` Evo Coin daily passive generation per license.
  - Uncommon (18): `+0.5%` coin multiplier boost per license.
  - Rare (21): `1%` Shop discount per license.
  - Very Rare (15): `+1` day **Streak Shield** per license (consumed to prevent streak break).
  - Legendary (21): `+1` free **Reroll** per license (Daily Pursuit or License Draft Roll).

### Phase 4 — Pursuits (`docs/raw/pursuitsDB.json`, `dailyPursuitsCalendar.json`)
- [ ] **Regular (One-Time, 98)** — Once per save; not affected by streak multiplier; treat `card_reward: "None"` as `null`.
- [ ] **Daily (73 unique, 3,652-day calendar)** — Affected by streak multiplier & Chibi passives; paginated monthly calendar view.
- [ ] **Weekly (1)** — Once per week; rewards a **Blueprint Selector Card**.

### Phase 5 — Shop (`docs/raw/shop.json`)
- [ ] **Evo Coin Shop & Primal Essence Shop** — Two tabs + purchase history.
- [ ] **Locked Prices**: `Chibi License Draw Card` = **300 Evo Coin**, `Chibi License Selector Card` = **600 Evo Coin**.
- [ ] **Resource Packs**: 6 tiers (`Primitive` through `Ascendant`) in Evo Coin Shop.
- [ ] **Currency Assignments**: Boss Teleport (Gamma/Beta/Alpha), Mission Bypass, Tame Effectiveness Reset, and Recolor Cards in **Primal Essence**.

### Phase 6 — Cards, Redemption, Spawn Code Stitching & Code Vault
- [ ] **Card Types**: `Normal` (direct or user-input), `Draw` (random), `Selector` (user picks) (`docs/raw/cardDB.json`, `rewardsLibrary.json`).
- [ ] **Pool Mapping & Pagination** — Paginate any pool > 25 items (`tameDB` 141, `chibiDB` 148, `colorDB` 126, `Skin` 177, `Blueprint/Saddle` 104, `Blueprint` 71, `ApexDrops` 38, `Emote` 29, `Weather` 26). Strip UTF-8 BOM on `equalColorIds.json`.
- [ ] **Spawn Code Stitching** — `cheat`/`summon` passthrough, otherwise `cheat gfi <gfi_path> <base_qty> <quality_or_0> <1_if_bp_else_0>`, plus special inputs (`Crate`, `Level UP`, `Level Up AOE`, `Time`, `Weather`, `Horde`).
- [ ] **Code Vault** — Stores redeemed spawn codes for **24 hours** (acquisition time, expiry time, time left in user's timezone).

### Phase 7 — Inventory, Dashboard Full View, Master Zoologist & Trading Zone
- [ ] **Inventory** — Paginated list of Evo Coins, Primal Essence, Cards, Tame Licenses, Chibi Licenses; redeem cards directly from inventory.
- [ ] **Full `/ark` Dashboard** — Difficulty + max wild cap, currencies, today's Daily Pursuit (+ Complete button), current & all-time max streak + coin multiplier, Weekly Pursuit, Chibi passive & consumable buffs left, **Death Counter** (manual input / honor system), and nav buttons.
- [ ] **Master Zoologist Tracker** (`docs/raw/masterZoologist.json`, 91 creatures) — Paginated checklist using `aliases.json` for short names (`Angler`, `Carno`, `Pachy`, `Spinosaurus`, `Trike`), tamed/untamed + color variations.
- [ ] **Trading Zone** — Player-to-player exchange (licenses, cards, resources/items) + **System Sell-Back** (`50%` of shop Evo Coin cost for cards; `50 Evo Coins` per Tame/Chibi license).

### Phase 8 — Server Admin Panel
- [ ] **Custom RP Admin Role** — Select/clear `guild_settings.rp_admin_role_id` via server admin UI.
- [ ] **Admin Tools** — Server-level management actions behind `isServerAdmin` re-check.

---

## Future Additions (User Suggestions & Deferred)
- [ ] **Global Leaderboards** *(user suggestion)* — Cross-server / global rankings (Evo Coins, Primal Essence, Streaks, Pursuits completed).
- [ ] **Shop Management (Admin/Dynamic)** *(user suggestion)* — A way to update shop prices, add/remove cards from the shop, and manage catalog items without code changes.
- [ ] **Individual Resource Selling** *(deferred in `FINAL_RULESHEET.md` §12)* — Selling individual items from `resourceLibrary.json` (49 items) in the Evo Coin shop.
- [ ] **Player-to-Player Trading** *(from `RP bot.txt`)* — Trade offers between server members (tame/chibi licenses, cards, resources/items) with native member dropdown and Accept/Cancel.
- [ ] **Shop Purchase History** *(from `RP bot.txt`)* — Persist and display past shop purchases per save.
- [ ] **Dashboard Inline Pursuits** *(from `RP bot.txt`)* — Show today's Daily Pursuit (+ Complete button) and Weekly Pursuit directly on `/ark`.
- [ ] **Legendary Chibi Free Reroll Button** *(from `RP bot.txt`)* — Wire consuming free rerolls on Daily Pursuit or Daily License Draft Roll.
- [ ] **Master Zoologist Extras** *(from `RP bot.txt`)* — Color variations for tamed vs untamed creatures and "left to tame" filter.
- [ ] **Special Card Input Flows** *(from `FINAL_RULESHEET.md` §9 / Cards draft)* — Dedicated modals/selects for `Crate` (Skybox ID 0–7), `Level UP`, `Level Up AOE`, `Time` (`hh:mm:ss`), `Weather` (map filter), and `Horde` (`CRATE`/`ELEMENT` + difficulty 1–4).
- [ ] **Custom RP Admin Role Selector** *(Phase 8)* — UI in Admin Panel to select/clear `guild_settings.rp_admin_role_id`.

---

## Chronological Dev Log
| Date | Commit | Summary |
|------|--------|---------|
| 2026-12-23 | `79ab0e4` | Imported project files and scaffolded Cloudflare Worker vertical slice + GitHub Actions deploy. |
| 2026-12-24 | `3eb5a89` | Configured real D1 `database_id` in `wrangler.toml`; first green deploy. |
| 2026-12-24 | `aea03b4` | Implemented 3-slot saves system, `guild_settings`, `isServerAdmin`, Saves UI + Modals, and Vitest tests. |
| 2026-12-24 | `d31c60b` | Fixed invalid JSON snippet in `wrangler.toml` and removed hardcoded public key. |
| 2026-12-24 | `fb1b3ff` | Added top-level `try/catch` in `src/index.ts` and `guild_settings` error handling in `isServerAdmin`. |
| 2026-12-24 | `c9105a8` | Enforced ephemeral Components V2 (`32832`), `isPanelOwner` guard, and strict `admin:` server-side re-check (12/12 tests). |
| 2026-12-24 | — | Updated `docs/DEV_LOG.md` into Master Roadmap grounded in `FINAL_RULESHEET.md` (with Global Leaderboards in Future Additions). |
