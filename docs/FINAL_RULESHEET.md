# ARK: UME RP Bot — Final Rulesheet (Build-Ready)

> **Status**: Locked & Contradiction-Free  
> **Target Stack**: Cloudflare Workers (TypeScript) + D1 (SQLite) + Discord Components V2 (`/ark` single-command dashboard)

---

## 1. Save Slots & Isolation
- Each player has **3 named save slots**, isolated by `save_id` in D1.
- Each slot has independent currencies, difficulty, starter kit state, licenses, inventory, pursuits, streak, death counter, Master Zoologist progress, and Code Vault.
- Players can **reset** any individual save slot (`save_id`) without affecting their other slots.

---

## 2. Universal Quality Formula
- Players set an in-game **Difficulty Value** during onboarding.
- **Quality**: $\ln(\text{DifficultyValue}^2)$
- Used everywhere item/blueprint quality is required.

---

## 3. Currencies & Auto-Shatter
1. **Evo Coins**: Earned via Pursuits (Daily, Weekly, Regular/One-Time), Common Chibi passive generation, and Trading Zone system sell-back.
2. **Primal Essence**: Earned **only** by shattering duplicate Tame or Chibi licenses.
   - *(Note: Normalized from `"Primal Essense"` in `docs/raw/shop.json`.)*
3. **Auto-Shatter**: Picking a duplicate license in a Draft Roll or Card redemption automatically shatters it into Primal Essence.

---

## 4. Chibi Passives (Per Owned Chibi License)
Counted per **owned Chibi license** in each rarity tier (`chibiDB.json`):
- **Common (73)**: `+1` Evo Coin passive daily generation per owned license.
- **Uncommon (18)**: `+0.5%` coin multiplier boost per owned license.
- **Rare (21)**: `1%` Shop discount per owned license.
- **Very Rare (15)**: `+1` day **Streak Shield** per owned license. When a daily streak would break, 1 shield day is consumed instead, keeping the streak intact.
- **Legendary (21)**: `+1` free **Reroll** per owned license (usable on a Daily Pursuit or a Tame/Chibi License Draft Roll).

---

## 5. Streaks & Multiplier Milestones
- Applies to **Daily Pursuits** Evo Coin rewards (does **not** apply to Regular/One-Time Pursuits).
- Players receive a notification when their streak reaches a new multiplier tier:

| Streak Days | Multiplier |
| :--- | :--- |
| **Day 1 – 7** | **1×** |
| **Day 8 – 21** | **2×** |
| **Day 22 – 45** | **3×** |
| **Day 46 – 90** | **4×** |
| **Day 91 – 150** | **5×** |
| **Day 151 – 240** | **6×** |
| **Day 241 – 365+** | **7×** (Cap) |

---

## 6. Onboarding, Starter Kit & Draft Rolls
1. **Onboarding**: Set Difficulty Value → Accept or Deny Starter Kit (if denied, gone forever) → Free **Starter Draft Roll**.
2. **Starter Kit** (`starterKit.json`):
   - Map choice or random: *The Island, Scorched Earth, Aberration, Extinction, Genesis Part 1, Genesis Part 2, Ragnarok*.
   - Gear (using calculated Quality): Flak Armor set, Metal Pickaxe, Metal Hatchet, Spyglass, Sword, Crossbow, 100 Tranq Arrows.
   - 1 Random Starter Tame at `DifficultyValue * 25` (license unlocked + Dododex-format spawn code).
     - *Aberration / Genesis Part 1*: Stegosaurus, Baryonyx, Direbear, Reaper, Basilisk, Bloodstalker.
     - *Other maps*: Above + Tapejara, Phoenix, Mantis, Gasbags, Maewing, Argentavis.
   - Max **3 rerolls** per save. Spawn codes are hidden behind copy buttons.
3. **Starter Draft Roll**: Pick **5** licenses from **25** options (`tameDB.json`, weighted by `gameStage`: Early > Midgame > Endgame).
4. **Daily License Draft Roll**: 1 free roll/day showing **5 Tames** and **5 Chibis** (4 unique to player + 1 global featured Tame/Chibi). Pick **2 Tames** and **2 Chibis**.

---

## 7. Pursuits (`pursuitsDB.json`, `dailyPursuitsCalendar.json`)
- **Regular (One-Time, 98)**: Completed once per save; **not** affected by streak multiplier.
- **Daily (73 unique, 3,652-day calendar)**: Affected by streak multiplier and Chibi passives. Monthly calendar view must be paginated.
- **Weekly (1)**: Completable once per week; rewards a **Blueprint Selector Card**.

---

## 8. Shop (`shop.json`)
- **Two Tabs**: **Evo Coin Shop** and **Primal Essence Shop** (with purchase history).
- **Locked Price Corrections**:
  - `Chibi License Draw Card`: **300 Evo Coin** *(swapped from 600)*
  - `Chibi License Selector Card`: **600 Evo Coin** *(swapped from 300)*
- **Currency Assignments**: Follow `shop.json` (Boss Teleport Gamma/Beta/Alpha, Mission Bypass, Tame Effectiveness Reset, and Recolor Cards remain in **Primal Essence**).
- **Resource Packs**: 6 tiers (`Primitive` through `Ascendant`) in Evo Coin Shop.

---

## 9. Cards, Redemption & Spawn Code Stitching (`cardDB.json`, `rewardsLibrary.json`)
- **Types**: `Normal` (direct or user-input), `Draw` (random from pool), `Selector` (user picks from pool).
- **Pool Mapping**:
  - `Recolor` → `colorDB.json` (126 colors, Application Emoji swatches).
  - `Tames` → `tameDB.json` (141 tames).
  - `Chibi` → `chibiDB.json` (148 chibis).
  - `Saddle` → `rewardsLibrary.json` where `reward_category == "Blueprint/Saddle"` (spawned as item `0`).
  - `Blueprint` → `rewardsLibrary.json` where `reward_category IN ("Blueprint", "Blueprint/Saddle")` (spawned as blueprint `1`).
  - All other categories → `rewardsLibrary.json` matching `reward_category`.
- **Stitching**:
  - If `gfi_path` starts with `cheat` or `summon`, return `gfi_path` directly.
  - Otherwise: `cheat gfi <gfi_path> <base_qty> <quality_or_0> <1_if_blueprint_else_0>`.
  - Special inputs: `Crate` (Skybox ID `0–7`), `Level UP` (stat + levels), `Level Up AOE` (stat + range `500–5000` step `500` + levels), `Time` (`hh:mm:ss`), `Weather` (filter by `type`/map), `Horde` (`CRATE`/`ELEMENT` + difficulty `1–4`).
- **Code Vault**: Stores redeemed spawn codes for **24 hours** with acquisition time, expiry time, and remaining time in the user's timezone.

---

## 10. Trading Zone & Master Zoologist
- **Trading Zone**: Player-to-player exchange of Tame licenses, Chibi licenses, Cards, and resources/items.
  - **System Sell-Back**: **50% of shop Evo Coin cost** for cards; **50 Evo Coins** per Tame/Chibi license.
- **Master Zoologist** (`masterZoologist.json`, 91 creatures): Checklist of tamed vs. untamed creatures. Maps the 5 short names (`Angler`, `Carno`, `Pachy`, `Spinosaurus`, `Trike`) to `tameDB.json` via `aliases.json`.

---

## 11. Discord Components V2 & Data Guardrails
- **Select Menu Pagination**: Any pool > 25 items (`tameDB` 141, `chibiDB` 148, `colorDB` 126, `Skin` 177, `Blueprint/Saddle` 104, `Blueprint` 71, `ApexDrops` 38, `Emote` 29, `Weather` 26) must use paginated select menus (max 25 options/page) or sub-category filters.
- **Message Limits**: Paginate Monthly Pursuits, Inventory, and Master Zoologist views to stay under 4,000 characters and 40 components.
- **JSON Hygiene**: Strip UTF-8 BOM when reading `equalColorIds.json`; treat `pursuitsDB.json` `card_reward: "None"` as `null`.

---

## 12. Future Additions (Deferred) & Architecture Notes
- **Individual Resource Selling**: Selling individual items from `resourceLibrary.json` (49 items) in the Evo Coin shop is deferred to a future update.
- **Starter Kit Future-Proofing**: Drive all starter maps, gear, and tames from `starterKit.json` (using `category`, `needs_math`, `restricted`, and `spawn_blueprint`) rather than hardcoding lists in TypeScript.
- **Database Flexibility for Expansions**: Keep static catalogs (`tameDB`, `chibiDB`, `cardDB`, `rewardsLibrary`, `shop`, `pursuitsDB`) as data-driven JSON/D1 tables keyed by `id` and `reward_category` so new items, cards, or licenses can be added without changing bot logic.
