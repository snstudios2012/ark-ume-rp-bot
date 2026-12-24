# Mechanical Audit Report (`docs/raw/` vs. `docs/drafts/`)

> [!NOTE]
> The prompt referenced `data/raw/`, which does not exist in the workspace; the actual raw data directory is `docs/raw/`. All files in `docs/drafts/` and `docs/raw/` were inspected read-only.

---

## 1. Exact Item Counts, Keys, and Schema per JSON File

| File | Type | Count | Keys / Top-Level Structure |
| :--- | :--- | :--- | :--- |
| `aliases.json` | Object | 111 keys | Creature alias mappings (`Achatina Aberration`, `Argy`, etc.) |
| `blacklist.json` | Array | 21 | String array of blacklisted entries |
| `campaignPursuits.json` | Array | 98 | `card_reward`, `category`, `coin_reward`, `item_reward`, `pursuit_id`, `pursuit_name`, `pursuit_type` |
| `cardDB.json` | Array | 45 | `card_name`, `card_type`, `requires_quality`, `requires_user_input`, `reward_category` |
| `chibiDB.json` | Array | 148 | `category`, `chibi_name`, `gficommand`, `rarity`, `type` |
| `colorDB.json` | Array | 126 | `ark_color_id`, `color_name`, `hex_code` |
| `dailyPursuitsCalendar.json` | Array | 3,652 | `date`, `evo_coins`, `pursuit_name`, `pursuit_type`, `reward` |
| `equalColorIds.json` | Array (BOM!) | — | **Parse Error**: Starts with UTF-8 BOM (`\uFEFF`) |
| `kibbles.json` | Object | 2 keys | `ver`, `kibble` |
| `masterZoologist.json` | Array | 91 | `creature`, `tamed_` |
| `namePatternTemplates.json` | Object | 3 keys | `Format`, `Version`, `Data` |
| `pursuitsDB.json` | Array | 172 | `card_reward`, `category`, `coin_reward`, `item_reward`, `pursuit_id`, `pursuit_name`, `pursuit_type` (`Daily`: 73, `One Time`: 98, `Weekly`: 1) |
| `resourceLibrary.json` | Array | 49 | `baseQty`, `gfiName`, `id`, `name`, `stackSize`, `tier` |
| `rewardsLibrary.json` | Array | 521 | `base_qty`, `gfi_path`, `item_name`, `requires_quality`, `reward_category`, `type` |
| `serverMultipliers.json` | Object | 3 keys | `format`, `version`, `serverMultiplierDictionary` |
| `shop.json` | Array | 45 | `category`, `cost`, `currency`, `id`, `name`, `rewardItem` |
| `starterKit.json` | Array | 26 | `category`, `id`, `name`, `needs_math`, `restricted`, `spawn_blueprint` |
| `tameDB.json` | Array | 141 | `category`, `gameStage`, `id`, `name`, `rarity`, `role`, `type` |
| `tamingFoodData.json` | Object | 3 keys | `version`, `format`, `tamingFoodData` |
| `values.json` | Object | 6 keys | `version`, `format`, `species`, `colorDefinitions`, `dyeDefinitions`, `remaps` |
| `version.json` | Object | 5 keys | `version`, `last_updated`, `notes`, `manifest`, `deleted` |

---

## 2. Typos, Inconsistent Naming, Duplicates, Nulls & Broken Cross-References

1. **Currency Typo in `shop.json`**:
   - `shop.json` uses `"Primal Essense"` instead of `"Primal Essence"` across all Primal Essence items.
2. **UTF-8 BOM in `equalColorIds.json`**:
   - `equalColorIds.json` begins with a UTF-8 BOM (`\uFEFF`), causing standard `JSON.parse()` to fail unless stripped.
3. **Duplicate Entries**:
   - `colorDB.json`: `"Purple Coloring"` appears twice in `color_name`.
   - `pursuitsDB.json`: `"Reaper"` appears twice in `pursuit_name`.
4. **Null / Sentinel Fields**:
   - `masterZoologist.json`: `tamed_` is `null` on all 91 entries.
   - `pursuitsDB.json`: `card_reward` uses the literal string `"None"` instead of `null` when there is no card reward.
5. **Broken / Mismatched Cross-References**:
   - `cardDB.json` vs `rewardsLibrary.json`: `cardDB.json` has `reward_category: "Saddle"`, whereas `rewardsLibrary.json` uses `"Blueprint/Saddle"` (there is no `"Saddle"` category in `rewardsLibrary.json`).
   - `masterZoologist.json` vs `tameDB.json`: 5 creature names in `masterZoologist.json` (`Angler`, `Carno`, `Pachy`, `Spinosaurus`, `Trike`) do not match `tameDB.json` `name` values.
   - `RP bot.txt` vs `starterKit.json` / `tameDB.json`: Draft spells `"Baryonix"` instead of `"Baryonyx"`.

---

## 3. Direct Conflicts, Flipped Prices, Missing Tables & Ambiguities

1. **Flipped Prices in `shop.json`**:
   - `Chibi License Selector Card` is **300 Evo Coin**, while `Chibi License Draw Card` is **600 Evo Coin**. Everywhere else (and per the draft's 1:2:4 ratio), Selector is 2x Draw.
2. **Shop Currency Mismatch (`RP bot.txt` vs `shop.json`)**:
   - `RP bot.txt` lists **Boss Gamma/Beta/Alpha Teleport Selector Cards**, **Mission Bypass Card**, **Taming Effectiveness Reset Card**, and **Recolor Card** under the **Evo Coins** shop.
   - `shop.json` prices all of these in **Primal Essense**.
3. **Individual Resource Selling Missing**:
   - `RP bot.txt` states: *"Also Individual resource selling from the resource library or DB"*, but `shop.json` only contains the 6 Resource Packs and 0 individual resources from `resourceLibrary.json`.
4. **Chibi Passives Wording Ambiguity**:
   - `RP bot.txt` says: *"The higher the number of tame licenses owned in that tier, higher will be the buff"*, then lists buffs *"per owned chibi license"*. (`chibiDB.json` has the 5 tiers: `Common` 73, `Uncommon` 18, `Rare` 21, `Very Rare` 15, `Legendary` 21).
5. **Streak Multiplier Formula**:
   - `RP bot.txt` specifies a 7x cap at day 365 with an exponential profile that is fast early and slow later, but no exact mathematical formula is locked yet.
6. **Trading Zone & System Sell-Back Rates**:
   - `RP bot.txt` mentions players can *"sell licenses, cards or other stuff back to the system for some Evo coins"*, but no sell-back percentage or flat rate is defined.

---

## 4. Discord UI (Components V2) & D1 Edge Cases

1. **Select Menus > 25 Options**:
   - Discord limits each String Select Menu to **25 options**. The following pools exceed 25 and require pagination or sub-category filtering:
     - `tameDB.json`: **141**
     - `chibiDB.json`: **148**
     - `colorDB.json`: **126**
     - `rewardsLibrary.json` categories: `Skin` (**177**), `Blueprint/Saddle` (**104**), `Blueprint` (**71**), `ApexDrops` (**38**), `Emote` (**29**), `Weather` (**26**)
2. **Color Swatches**:
   - `colorDB.json` has 126 valid `#RRGGBB` hex codes (`0` missing/invalid), which will need Application Emojis mapped to `ark_color_id` for visual swatches in Discord.
3. **4,000-Character & 40-Component Limits**:
   - Monthly Daily Pursuits view (~30 days), full Inventory, and Master Zoologist (91 creatures) will exceed 4,000 characters if rendered at once and must be paginated.
