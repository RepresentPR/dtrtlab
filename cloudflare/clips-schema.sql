-- DTRT Clips community uploads. Same SQL for Cloudflare D1 and the local node:sqlite mock.
CREATE TABLE IF NOT EXISTS clips (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL,            -- pending | approved | rejected | flagged
  title TEXT NOT NULL,
  credit TEXT NOT NULL,
  owner_thumb TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  size INTEGER NOT NULL,
  mime TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  terms_version TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  reviewed_at INTEGER,
  reviewed_by TEXT,
  reject_reason TEXT,
  report_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS clips_status ON clips (status, created_at);
CREATE INDEX IF NOT EXISTS clips_owner ON clips (owner_thumb, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS clips_sha ON clips (sha256);
CREATE TABLE IF NOT EXISTS reports (
  clip_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (clip_id, ip_hash)
);
