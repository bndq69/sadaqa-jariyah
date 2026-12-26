-- Sadaqah Jariyah — Initial D1 SQLite Schema (v1.0)
-- Every tenant-owned table includes tenant_id with composite indexes to stay lean on Free Tier.

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
  birth_date TEXT,
  death_date TEXT NOT NULL,
  hijri_offset INTEGER NOT NULL DEFAULT 0 CHECK (hijri_offset BETWEEN -2 AND 2),
  photo_blob_id TEXT,
  photo_tone TEXT NOT NULL DEFAULT 'natural' CHECK (photo_tone IN ('natural', 'mono')),
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  -- Hidden lifecycle columns (Launch-Free now; future-ready without schema rewrite)
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'suspended', 'deleted')),
  plan_type TEXT NOT NULL DEFAULT 'launch-free' CHECK (plan_type IN ('launch-free', 'pay-once', 'annual')),
  expires_at TEXT,
  paid_at TEXT,
  -- Fast counters (avoids scanning daily_metrics on every public read)
  dua_total INTEGER NOT NULL DEFAULT 0,
  last_dua_milestone INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  activated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_tenants_status_created
  ON tenants (status, created_at DESC);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  relation_tag TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'hidden')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_memories_tenant_status_created
  ON memories (tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_memories_status_created
  ON memories (status, created_at DESC);

-- Aggregated daily metrics ONLY (zero raw IPs, zero cookies, zero PII)
CREATE TABLE IF NOT EXISTS daily_metrics (
  tenant_id TEXT NOT NULL,
  day_iso TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  dua_taps INTEGER NOT NULL DEFAULT 0,
  submitted_memories INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, day_iso),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_daily_metrics_day
  ON daily_metrics (day_iso DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('admin', 'tenant')),
  tenant_id TEXT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link_path TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
  created_at TEXT NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notifications_scope_read
  ON notifications (scope, tenant_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK (scope IN ('admin', 'tenant')),
  tenant_id TEXT,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_push_scope_tenant
  ON push_subscriptions (scope, tenant_id);

CREATE TABLE IF NOT EXISTS media_blobs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  bytes BLOB NOT NULL,
  byte_size INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_media_tenant
  ON media_blobs (tenant_id);

-- Ephemeral hashed rate-limit buckets (never stores raw IP addresses)
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
