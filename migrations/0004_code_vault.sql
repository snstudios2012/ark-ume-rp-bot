-- Migration 0004: 24-hour Code Vault for saving spawn codes per save slot

CREATE TABLE IF NOT EXISTS code_vault (
  vault_id TEXT PRIMARY KEY,
  save_id TEXT NOT NULL,
  label TEXT NOT NULL,
  code TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_code_vault_save_id ON code_vault(save_id);
