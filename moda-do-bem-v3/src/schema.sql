CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'donor' CHECK(role IN ('donor','operator','admin','superadmin')),
  points INTEGER NOT NULL DEFAULT 0 CHECK(points >= 0), avatar_key TEXT, preferences INTEGER NOT NULL DEFAULT 1,
  terms_at TEXT NOT NULL, created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY, label TEXT NOT NULL, image TEXT, active INTEGER NOT NULL, rates TEXT NOT NULL CHECK(json_valid(rates))
) STRICT;
CREATE TABLE IF NOT EXISTS collection_points (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT, city TEXT NOT NULL, state TEXT NOT NULL, cep TEXT,
  hours TEXT, contact TEXT, instructions TEXT, active INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS partners (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, website TEXT, active INTEGER NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, target INTEGER NOT NULL CHECK(target > 0),
  starts_at TEXT NOT NULL, ends_at TEXT NOT NULL CHECK(ends_at >= starts_at),
  point_id TEXT REFERENCES collection_points(id), priority_category TEXT REFERENCES categories(id), active INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rewards (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT, amount INTEGER NOT NULL, cost INTEGER NOT NULL CHECK(cost > 0),
  stock INTEGER NOT NULL CHECK(stock >= 0), active INTEGER NOT NULL, expires_at TEXT, partner_id TEXT REFERENCES partners(id)
) STRICT;
CREATE TABLE IF NOT EXISTS donations (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL, protocol TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL REFERENCES categories(id), condition TEXT NOT NULL CHECK(condition IN ('Ruim','Regular','Bom','Ótimo')),
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 30), point TEXT NOT NULL REFERENCES collection_points(id), campaign TEXT REFERENCES campaigns(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','received','reviewing','approved','rejected','cancelled')),
  estimated INTEGER NOT NULL CHECK(estimated >= 0), awarded INTEGER NOT NULL DEFAULT 0 CHECK(awarded >= 0),
  image_key TEXT, reason TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS donations_by_owner ON donations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS donations_by_status ON donations(status, created_at DESC);
CREATE INDEX IF NOT EXISTS donations_by_campaign ON donations(campaign, status);
CREATE TABLE IF NOT EXISTS donation_history (
  id INTEGER PRIMARY KEY, donation_id TEXT NOT NULL REFERENCES donations(id), actor TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL, note TEXT, created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS donation_history_lookup ON donation_history(donation_id, id);
CREATE TABLE IF NOT EXISTS reward_redemptions (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL, reward_id TEXT NOT NULL REFERENCES rewards(id),
  request_id TEXT NOT NULL, label TEXT NOT NULL, cost INTEGER NOT NULL, protocol TEXT NOT NULL UNIQUE,
  voucher TEXT UNIQUE, expires_at TEXT, used_at TEXT, created_at TEXT NOT NULL, UNIQUE(user_id, request_id)
) STRICT;
CREATE TABLE IF NOT EXISTS points_ledger (
  id INTEGER PRIMARY KEY, user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL, amount INTEGER NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('donation','redemption','migration')), source_id TEXT NOT NULL,
  created_at TEXT NOT NULL, UNIQUE(source,source_id)
) STRICT;
CREATE INDEX IF NOT EXISTS points_by_owner ON points_ledger(user_id, id DESC);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT NOT NULL, link TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS notifications_by_owner ON notifications(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY, actor TEXT REFERENCES profiles(id) ON DELETE SET NULL, action TEXT NOT NULL,
  entity TEXT NOT NULL, entity_id TEXT NOT NULL, previous TEXT, change TEXT, created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS private_images (
  key TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, mime TEXT NOT NULL, content BLOB NOT NULL
) STRICT;


CREATE TABLE IF NOT EXISTS user_onboarding (
  user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL
) STRICT;
