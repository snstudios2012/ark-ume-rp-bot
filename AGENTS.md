# AGENTS.md — Standing Project Rules

1. **Strict Single-Responsibility Principle (SRP)**:
   - Keep **game math** (quality, streak multipliers, chibi passives, spawn code stitching), **D1 queries** (SQLite reads/writes isolated by `save_id`), **JSON data pools** (`docs/raw/`), and **Discord UI cards** (Components V2 builders/pagination) in separate, single-responsibility files.
2. **Confirm Before Removing or Replacing**:
   - Always ask for explicit user confirmation before removing or replacing any existing feature, command, or game rule.
3. **Flag Schema & Command Changes**:
   - Explicitly flag any change that alters **D1 schema / migrations** or **Discord slash commands** before applying it.
4. **Secrets & Tokens**:
   - Never commit or hardcode Discord tokens, Cloudflare API keys, or secrets in repo files, logs, or prompts. Use environment variables / Wrangler secrets.
5. **Read-Only Source Data**:
   - Do not modify `docs/drafts/` or `docs/raw/` unless explicitly instructed.
6. **Clean Discord Panels (No Raw Draft Codes)**:
   - Never display raw JSON, UUIDs, or internal state strings (such as `SC_DRAFT:{...}`) in any Discord panel embed, description, or footer. Pass compact IDs via component `custom_id` and parse visible values from the embed fields.
7. **Shop-Type Isolation & Additive Migrations**:
   - Every new shop type must use its own **separate D1 tables**, its own handler/UI modules, and its own `custom_id` prefix (do not bloat or alter existing shop-type tables).
   - Database migrations must be **additive** (new tables or columns with safe defaults) so existing live shops and open tickets continue working without disruption.
8. **Impact Check & Discuss First**:
   - Before changing or adding anything, first check everywhere else in the project it can impact or connect to (DB schema/queries, handlers, UI panels, CSV import/export, slash commands, ticket/order flows, and existing data), and discuss the impact with the user before applying changes.
