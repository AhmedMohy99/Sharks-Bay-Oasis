-- Shark's Bay Oasis admin platform: accounts, sessions, audit log, settings, and
-- stored reservation and contact enquiries.
-- Apply:  npx wrangler d1 migrations apply sbo-site --remote          (production)
--         npx wrangler d1 migrations apply sbo-site-staging --remote  (previews)
-- Timestamps are epoch milliseconds (UTC); the dashboard shows them in Africa/Cairo.
-- Personal data lives only in `enquiries` and `enquiry_events`.

-- Staff accounts. Passwords: PBKDF2-SHA256, per-user salt (see src/server/auth.ts).
CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('super_admin', 'website_manager', 'reservation_manager', 'analytics_viewer')),
  pw_hash       TEXT NOT NULL,
  pw_salt       TEXT NOT NULL,
  pw_iter       INTEGER NOT NULL,
  active        INTEGER NOT NULL DEFAULT 1,
  must_change   INTEGER NOT NULL DEFAULT 0,      -- set when an admin issues a temporary password
  notif_seen_id INTEGER NOT NULL DEFAULT 0,      -- last notification this user has seen
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  last_login_at INTEGER
);

-- Sign-in sessions. Only a SHA-256 of the cookie token is stored.
CREATE TABLE auth_sessions (
  token_hash   TEXT PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf         TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,                 -- absolute limit; the idle limit is checked against last_seen_at
  ip_hash      TEXT,
  user_agent   TEXT
);
CREATE INDEX auth_sessions_by_user ON auth_sessions(user_id);
CREATE INDEX auth_sessions_by_expiry ON auth_sessions(expires_at);

-- Failed sign-ins, for lockout. key = 'ip:<hash>' or 'acct:<email hash>'.
CREATE TABLE login_attempts (
  id  INTEGER PRIMARY KEY,
  key TEXT NOT NULL,
  ts  INTEGER NOT NULL
);
CREATE INDEX login_attempts_by_key ON login_attempts(key, ts);

-- Who did what. Never holds passwords or tokens; detail is small JSON.
CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY,
  ts          INTEGER NOT NULL,
  user_id     INTEGER,
  user_name   TEXT,                              -- copied so the log survives account deletion
  action      TEXT NOT NULL,                     -- e.g. login, login_failed, enquiry.status, user.create
  target_type TEXT,
  target_id   TEXT,
  detail      TEXT,
  ip_hash     TEXT
);
CREATE INDEX audit_by_ts ON audit_log(ts);
CREATE INDEX audit_by_user ON audit_log(user_id, ts);
CREATE INDEX audit_by_target ON audit_log(target_type, target_id, ts);

-- Key/value settings edited in Admin → Settings (JSON values).
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by INTEGER
);

-- Enquiries submitted through the public form. kind 'booking' = reservation enquiry,
-- 'contact' = general contact enquiry. A stored enquiry is never a confirmed booking until
-- staff set status 'confirmed'.
CREATE TABLE enquiries (
  id            INTEGER PRIMARY KEY,
  ref           TEXT NOT NULL UNIQUE,            -- SBO-XXXXXX, shown to staff
  submission_id TEXT UNIQUE,                     -- the form's UUID; makes retries idempotent
  kind          TEXT NOT NULL CHECK (kind IN ('booking', 'contact')),
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected')),
  locale        TEXT NOT NULL,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  phone         TEXT,
  check_in      TEXT,                            -- YYYY-MM-DD
  check_out     TEXT,
  nights        INTEGER,
  adults        INTEGER,
  children      INTEGER,
  children_ages TEXT,
  apartment     TEXT,                            -- apartment slug, or NULL for no preference
  message       TEXT,
  assigned_to   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  email_status  TEXT NOT NULL DEFAULT 'not_configured', -- sent | failed | not_configured
  -- Attribution (filled when the visitor allowed analytics; see the analytics migration)
  visitor_id    TEXT,
  session_id    TEXT,
  source        TEXT,
  medium        TEXT,
  campaign      TEXT,
  landing_path  TEXT,
  referrer_host TEXT,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  deleted_at    INTEGER
);
CREATE INDEX enquiries_by_created ON enquiries(created_at);
CREATE INDEX enquiries_by_status ON enquiries(kind, status, created_at);
CREATE INDEX enquiries_by_checkin ON enquiries(check_in);
CREATE INDEX enquiries_by_email ON enquiries(email COLLATE NOCASE);
CREATE INDEX enquiries_by_session ON enquiries(session_id);

-- Everything that happens to an enquiry: creation, status changes, notes, edits,
-- assignment, contact attempts and follow-ups. Append-only.
CREATE TABLE enquiry_events (
  id          INTEGER PRIMARY KEY,
  enquiry_id  INTEGER NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  ts          INTEGER NOT NULL,
  user_id     INTEGER,
  user_name   TEXT,
  type        TEXT NOT NULL CHECK (type IN ('created', 'status', 'note', 'edit', 'assign', 'contact', 'followup', 'followup_done')),
  from_status TEXT,
  to_status   TEXT,
  body        TEXT,                              -- note text, or JSON of changed fields for 'edit'
  due_at      INTEGER                            -- follow-ups only
);
CREATE INDEX enquiry_events_by_enquiry ON enquiry_events(enquiry_id, ts);
CREATE INDEX enquiry_events_followups ON enquiry_events(type, due_at);

-- In-dashboard notifications (new enquiries, status changes). Read state is per user
-- via users.notif_seen_id. Holds no personal data beyond the reference number.
CREATE TABLE notifications (
  id         INTEGER PRIMARY KEY,
  ts         INTEGER NOT NULL,
  kind       TEXT NOT NULL,                      -- enquiry_new | enquiry_status
  enquiry_id INTEGER REFERENCES enquiries(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  audience   TEXT NOT NULL DEFAULT 'reservations' -- which roles see it
);
CREATE INDEX notifications_by_ts ON notifications(ts);
