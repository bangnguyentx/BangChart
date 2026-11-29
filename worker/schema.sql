-- Kinetix Terminal - Complete Cloudflare D1 SQLite Schema
-- Zero-Cost Fullstack Architecture | Safe Idempotent Migrations

PRAGMA foreign_keys = ON;

-- 1. Users & Authentication
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT DEFAULT NULL,
  password_salt TEXT DEFAULT NULL,
  has_password INTEGER NOT NULL DEFAULT 0,
  pwd_version INTEGER NOT NULL DEFAULT 1,
  google_id TEXT DEFAULT NULL,
  avatar_url TEXT DEFAULT NULL,
  role TEXT NOT NULL DEFAULT 'user', -- 'user' | 'admin' | 'super_admin'
  plan_id TEXT NOT NULL DEFAULT 'free',
  plan_rank INTEGER NOT NULL DEFAULT 0,
  plan_expires_at INTEGER DEFAULT NULL,
  trial_used INTEGER NOT NULL DEFAULT 0,
  wallet_balance INTEGER NOT NULL DEFAULT 0,
  token_balance INTEGER NOT NULL DEFAULT 50000,
  daily_ai_used INTEGER NOT NULL DEFAULT 0,
  daily_ai_reset_day TEXT DEFAULT '',
  devices_json TEXT NOT NULL DEFAULT '[]',
  telegram_bot_token TEXT DEFAULT NULL,
  telegram_chat_id TEXT DEFAULT NULL,
  preferences_json TEXT NOT NULL DEFAULT '{}',
  is_banned INTEGER NOT NULL DEFAULT 0,
  ai_banned INTEGER NOT NULL DEFAULT 0,
  ban_reason TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_google ON users(google_id);

-- 2. Dynamic Global Settings (All secrets/configs live in D1, zero hardcode in GitHub)
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 3. Dynamic Plans (NO hardcoded paid plans; only 'free' default seeded and fully editable)
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  badge_text TEXT NOT NULL DEFAULT '',
  rank INTEGER NOT NULL DEFAULT 0, -- 0 = free, higher = stronger tier (anti-downgrade)
  is_default INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  prices_json TEXT NOT NULL DEFAULT '[]', -- [{ label, days, price_vnd, original_price_vnd }]
  features_json TEXT NOT NULL DEFAULT '{}', -- full dynamic feature matrix
  bg_media_id TEXT DEFAULT NULL,
  bg_image_url TEXT DEFAULT NULL,
  accent_color TEXT NOT NULL DEFAULT '#2962FF',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 4. Payment Orders (VietQR SePay / Casso with 15-min promo lock)
CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  order_type TEXT NOT NULL, -- 'plan' | 'wallet'
  plan_id TEXT DEFAULT NULL,
  plan_rank INTEGER NOT NULL DEFAULT 0,
  cycle_days INTEGER NOT NULL DEFAULT 0,
  base_amount INTEGER NOT NULL,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  locked_price INTEGER NOT NULL,
  voucher_code TEXT DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'paid' | 'expired' | 'cancelled'
  payment_provider TEXT DEFAULT 'vietqr',
  provider_tx_id TEXT DEFAULT NULL,
  qr_url TEXT DEFAULT NULL,
  is_sandbox INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  paid_at INTEGER DEFAULT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_code ON payment_orders(order_code);
CREATE INDEX IF NOT EXISTS idx_orders_user ON payment_orders(user_id);

-- 5. Wallet Transactions Ledger
CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  tx_type TEXT NOT NULL, -- 'topup' | 'plan_purchase' | 'admin_adjust' | 'promo_bonus' | 'refund'
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reference_id TEXT DEFAULT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wallet_user ON wallet_transactions(user_id);

-- 6. Queued Plans (Anti-Downgrade State Machine)
CREATE TABLE IF NOT EXISTS queued_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  plan_rank INTEGER NOT NULL,
  cycle_days INTEGER NOT NULL,
  order_code TEXT DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'queued', -- 'queued' | 'activated' | 'cancelled'
  created_at INTEGER NOT NULL,
  activated_at INTEGER DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_queued_user ON queued_plans(user_id);

-- 7. Vouchers & Gift Keys
CREATE TABLE IF NOT EXISTS vouchers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  voucher_type TEXT NOT NULL DEFAULT 'percent', -- 'percent' | 'fixed_vnd' | 'gift_plan' | 'gift_tokens'
  value INTEGER NOT NULL DEFAULT 0,
  target_plan_id TEXT DEFAULT NULL,
  gift_days INTEGER NOT NULL DEFAULT 0,
  max_uses INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER DEFAULT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

-- 8. AI Providers (Multi-vendor Key Pool) & Models
CREATE TABLE IF NOT EXISTS api_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider_type TEXT NOT NULL DEFAULT 'openai_compatible', -- 'openai_compatible' | 'gemini' | 'anthropic'
  base_url TEXT NOT NULL,
  api_keys_json TEXT NOT NULL DEFAULT '[]', -- array of keys for automatic rotation
  key_index INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_models (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL,
  model_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  token_multiplier REAL NOT NULL DEFAULT 1.0,
  supports_reasoning INTEGER NOT NULL DEFAULT 0,
  supports_vision INTEGER NOT NULL DEFAULT 1,
  is_free_allowed INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- 9. AI Conversations & Messages
CREATE TABLE IF NOT EXISTS ai_conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  folder_name TEXT NOT NULL DEFAULT 'Chung',
  title TEXT NOT NULL DEFAULT 'Cuộc trò chuyện mới',
  symbol TEXT DEFAULT 'XAUUSD',
  timeframe TEXT DEFAULT '15m',
  profile_id TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL, -- 'user' | 'assistant' | 'system'
  content TEXT NOT NULL,
  meta_json TEXT NOT NULL DEFAULT '{}', -- draw_commands, indicator_code, model_used, tokens_charged
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON ai_messages(conversation_id);

-- 10. User AI Training Profiles (Elliott, ICT, SMC, Custom RAG)
CREATE TABLE IF NOT EXISTS training_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Custom', -- 'Elliott' | 'ICT' | 'SMC' | 'MSNR' | 'Wyckoff' | 'Price Action' | 'Custom'
  description TEXT NOT NULL DEFAULT '',
  rules_prompt TEXT NOT NULL DEFAULT '',
  knowledge_mode TEXT NOT NULL DEFAULT 'user_docs_plus_ai', -- 'ai_only' | 'user_docs_plus_ai' | 'interactive_coach'
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS training_docs (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  filename TEXT NOT NULL,
  content_text TEXT NOT NULL,
  chunks_json TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tdocs_profile ON training_docs(profile_id);

-- 11. AI Sentinel Continuous Chart Monitoring Rules
CREATE TABLE IF NOT EXISTS sentinel_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  timeframes_json TEXT NOT NULL DEFAULT '["5m","15m","1h"]',
  method_type TEXT NOT NULL DEFAULT 'profile', -- 'builtin' | 'profile'
  method_name TEXT NOT NULL DEFAULT '',
  profile_id TEXT DEFAULT NULL,
  poi_conditions_json TEXT NOT NULL DEFAULT '{}',
  model_id TEXT DEFAULT NULL,
  notify_telegram INTEGER NOT NULL DEFAULT 1,
  notify_app INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_triggered_at INTEGER DEFAULT NULL,
  last_analysis_json TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 12. Pine Script Hub (Personal + Community with Admin Moderation)
CREATE TABLE IF NOT EXISTS pine_scripts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  pine_code TEXT NOT NULL,
  js_code TEXT DEFAULT NULL,
  inputs_schema_json TEXT NOT NULL DEFAULT '[]',
  cover_media_id TEXT DEFAULT NULL,
  cover_image_url TEXT DEFAULT NULL,
  visibility TEXT NOT NULL DEFAULT 'private', -- 'private' | 'pending' | 'approved' | 'rejected'
  reject_reason TEXT DEFAULT NULL,
  likes_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_pine_vis ON pine_scripts(visibility);

-- 13. Chart Sync Tables (Watchlists, Drawings, Alerts, Trade Journal)
CREATE TABLE IF NOT EXISTS watchlists (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  groups_json TEXT NOT NULL DEFAULT '[]',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS drawings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  tool_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_drawings_user_sym ON drawings(user_id, symbol);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL DEFAULT '15m',
  condition_type TEXT NOT NULL, -- 'cross_above' | 'cross_below' | 'indicator' | 'sentinel'
  target_value REAL DEFAULT NULL,
  message TEXT NOT NULL DEFAULT '',
  notify_telegram INTEGER NOT NULL DEFAULT 1,
  notify_email INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  triggered_at INTEGER DEFAULT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS trade_journal (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'LONG', -- 'LONG' | 'SHORT' | 'NOTE'
  entry_price REAL DEFAULT NULL,
  sl_price REAL DEFAULT NULL,
  tp_price REAL DEFAULT NULL,
  pnl_usd REAL DEFAULT NULL,
  rr_ratio REAL DEFAULT NULL,
  tags_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  snapshot_media_id TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 14. News Cache & Macro Events (NFP, CPI, FOMC, PPI, Rates)
CREATE TABLE IF NOT EXISTS news_cache (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  symbols_json TEXT NOT NULL DEFAULT '[]',
  impact TEXT NOT NULL DEFAULT 'medium', -- 'low' | 'medium' | 'high'
  published_at INTEGER NOT NULL,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS macro_events (
  id TEXT PRIMARY KEY,
  event_code TEXT NOT NULL, -- 'NFP' | 'CPI' | 'FOMC' | 'PPI' | 'RATE' | 'GDP'
  title TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  impact TEXT NOT NULL DEFAULT 'high',
  event_time INTEGER NOT NULL,
  forecast TEXT DEFAULT '',
  previous TEXT DEFAULT '',
  actual TEXT DEFAULT '',
  historical_notes TEXT DEFAULT '',
  created_at INTEGER NOT NULL
);

-- 15. Media Library (Client WebP <=180KB or External URL)
CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'general', -- 'plan_bg' | 'banner' | 'pine_cover' | 'journal' | 'avatar'
  storage_type TEXT NOT NULL DEFAULT 'inline_webp', -- 'inline_webp' | 'external_url'
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  data_base64 TEXT DEFAULT NULL,
  external_url TEXT DEFAULT NULL,
  contrast_text TEXT NOT NULL DEFAULT '#FFFFFF',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- 16. Security Audit Logs (AI Policy Firewall Alerts to Super Admin)
CREATE TABLE IF NOT EXISTS security_audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_email TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'high', -- 'medium' | 'high' | 'critical'
  category TEXT NOT NULL, -- 'privilege_escalation' | 'prompt_injection' | 'wallet_tamper' | 'key_exfiltration' | 'xss_sandbox'
  prompt_excerpt TEXT NOT NULL,
  matched_rule TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open', -- 'open' | 'banned_user' | 'banned_ai' | 'dismissed'
  admin_note TEXT DEFAULT NULL,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER DEFAULT NULL
);

-- 17. Password Resets (Dual Link Token + 6-digit OTP)
CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  reset_token TEXT NOT NULL UNIQUE,
  otp_code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- 18. Registration Email Verification OTPs (Strict 5-minute cooldown)
CREATE TABLE IF NOT EXISTS registration_otps (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  otp_code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reg_otp_email ON registration_otps(email, created_at);
