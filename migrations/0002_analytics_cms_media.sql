-- Stage 3-7: first-party analytics (consented visitors only), website content (CMS) and media library.
-- All timestamps are epoch milliseconds (UTC), set by the server.

-- ---- analytics ------------------------------------------------------------------------
-- Anonymous visitor: a random id kept in the visitor's browser after they allow analytics.
CREATE TABLE a_visitors (
  id          TEXT PRIMARY KEY,
  first_seen  INTEGER NOT NULL,
  last_seen   INTEGER NOT NULL,
  sessions    INTEGER NOT NULL DEFAULT 0
);

-- A session ends after `analytics.sessionTimeoutMin` without activity (default 30).
-- last_type records the last signal: 'leave' = the page was closed/hidden (an observed exit
-- signal), anything else = the session simply stopped (ended by inactivity timeout).
CREATE TABLE a_sessions (
  id            TEXT PRIMARY KEY,
  visitor_id    TEXT NOT NULL,
  started_at    INTEGER NOT NULL,
  last_at       INTEGER NOT NULL,
  last_type     TEXT NOT NULL DEFAULT 'pageview',
  landing_path  TEXT NOT NULL,
  exit_path     TEXT NOT NULL,
  referrer_host TEXT,
  channel       TEXT NOT NULL,           -- direct | organic | social | referral | paid | email | campaign
  source        TEXT,
  medium        TEXT,
  campaign      TEXT,
  content       TEXT,
  term          TEXT,
  device        TEXT NOT NULL,           -- desktop | tablet | mobile (from viewport width)
  locale        TEXT NOT NULL DEFAULT 'en',
  is_new        INTEGER NOT NULL DEFAULT 1,
  pageviews     INTEGER NOT NULL DEFAULT 0,
  events        INTEGER NOT NULL DEFAULT 0,
  engaged_ms    INTEGER NOT NULL DEFAULT 0,
  cta_clicks    INTEGER NOT NULL DEFAULT 0,
  form_viewed   INTEGER NOT NULL DEFAULT 0,
  form_started  INTEGER NOT NULL DEFAULT 0,
  converted     INTEGER NOT NULL DEFAULT 0,
  enquiry_id    INTEGER
);
CREATE INDEX a_sessions_started ON a_sessions (started_at);
CREATE INDEX a_sessions_last ON a_sessions (last_at);
CREATE INDEX a_sessions_visitor ON a_sessions (visitor_id);
CREATE INDEX a_sessions_enquiry ON a_sessions (enquiry_id);

-- Events. Never contains form values, keystrokes or free text typed by visitors.
-- Click position: el = stable key of the clicked element (data-cms/ id), ex/ey = position
-- inside that element (0..1), x = fraction of page width, y = fraction of page height.
CREATE TABLE a_events (
  id          INTEGER PRIMARY KEY,
  session_id  TEXT NOT NULL,
  ts          INTEGER NOT NULL,
  type        TEXT NOT NULL,
  path        TEXT NOT NULL,
  label       TEXT,                      -- data-track name, scroll milestone, form kind …
  item        TEXT,                      -- data-track-item / location
  el          TEXT,
  ex          REAL, ey REAL, x REAL, y REAL,
  page_h      INTEGER,
  vw          INTEGER,
  scroll      INTEGER,                   -- max scroll reached on the page, % of page height
  dur         INTEGER,                   -- engaged ms on the page (leave events)
  device      TEXT NOT NULL
);
CREATE INDEX a_events_session ON a_events (session_id, ts);
CREATE INDEX a_events_path ON a_events (path, type, ts);
CREATE INDEX a_events_ts ON a_events (ts);

-- ---- website content (CMS) ----------------------------------------------------------------
-- One document per scope: a page path ('/accommodation', '/ar/dining'), the shared header and
-- footer per language ('*en', '*ar') or site-wide settings ('site').
CREATE TABLE cms_docs (
  scope             TEXT PRIMARY KEY,
  draft             TEXT NOT NULL DEFAULT '{}',
  has_draft         INTEGER NOT NULL DEFAULT 0, -- 1 when the draft differs from what is published
  published         TEXT,
  draft_updated_at  INTEGER,
  draft_updated_by  TEXT,
  published_at      INTEGER,
  published_by      TEXT,
  version           INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cms_revisions (
  id          INTEGER PRIMARY KEY,
  scope       TEXT NOT NULL,
  version     INTEGER NOT NULL,
  body        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  user_name   TEXT,
  note        TEXT
);
CREATE INDEX cms_revisions_scope ON cms_revisions (scope, version);

-- ---- media library -------------------------------------------------------------------------
-- File bytes live in the MEDIA KV namespace: 'm/<id>/<version>/orig' and '…/w<width>' (WebP).
CREATE TABLE media (
  id          TEXT PRIMARY KEY,
  filename    TEXT NOT NULL,
  folder      TEXT NOT NULL DEFAULT 'General',
  kind        TEXT NOT NULL CHECK (kind IN ('image', 'video')),
  mime        TEXT NOT NULL,
  bytes       INTEGER NOT NULL,
  width       INTEGER,
  height      INTEGER,
  renditions  TEXT NOT NULL DEFAULT '[]', -- [{w, bytes}]
  alt_en      TEXT,
  alt_ar      TEXT,
  version     INTEGER NOT NULL DEFAULT 1,
  status      TEXT NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'ready')),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  created_by  TEXT
);
CREATE INDEX media_folder ON media (folder, created_at);
