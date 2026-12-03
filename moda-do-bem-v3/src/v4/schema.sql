CREATE TABLE IF NOT EXISTS v4_schools (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS v4_point_policy (
  point TEXT PRIMARY KEY REFERENCES collection_points(id), school TEXT REFERENCES v4_schools(id),
  max_pieces INTEGER NOT NULL DEFAULT 30 CHECK(max_pieces BETWEEN 1 AND 30),
  social INTEGER NOT NULL DEFAULT 1 CHECK(social IN (0,1)), recycling INTEGER NOT NULL DEFAULT 0 CHECK(recycling IN (0,1)),
  instructions TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE TABLE IF NOT EXISTS v4_point_members (
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, point TEXT NOT NULL REFERENCES collection_points(id),
  role TEXT NOT NULL CHECK(role IN ('inspector','school_manager','logistics')),
  active INTEGER NOT NULL CHECK(active IN (0,1)), PRIMARY KEY(user_id,point,role)
) STRICT;
CREATE INDEX IF NOT EXISTS v4_point_members_scope ON v4_point_members(point,role,active);
CREATE TABLE IF NOT EXISTS v4_preferences (
  user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  last_point TEXT REFERENCES collection_points(id)
) STRICT;
CREATE TABLE IF NOT EXISTS v4_favorites (
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  point TEXT NOT NULL REFERENCES collection_points(id), PRIMARY KEY(user_id,point)
) STRICT;
CREATE TABLE IF NOT EXISTS v4_donation_items (
  donation_id TEXT NOT NULL REFERENCES donations(id), position INTEGER NOT NULL CHECK(position >= 0),
  category TEXT NOT NULL REFERENCES categories(id), condition TEXT NOT NULL,
  destination TEXT NOT NULL CHECK(destination IN ('social','recycling')),
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 30),
  unit_points INTEGER NOT NULL CHECK(unit_points >= 0),
  rule_version TEXT NOT NULL, PRIMARY KEY(donation_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS v4_recycling_rates (
  category TEXT PRIMARY KEY REFERENCES categories(id), unit_points INTEGER NOT NULL CHECK(unit_points >= 0),
  version TEXT NOT NULL, enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS v4_inspections (
  donation_id TEXT PRIMARY KEY REFERENCES donations(id), actor TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  result TEXT NOT NULL CHECK(result IN ('approved','partial','rejected')),
  reason TEXT NOT NULL, awarded INTEGER NOT NULL CHECK(awarded >= 0),
  inspected_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS v4_inspection_items (
  donation_id TEXT NOT NULL REFERENCES v4_inspections(donation_id),
  position INTEGER NOT NULL, category TEXT NOT NULL REFERENCES categories(id),
  condition TEXT NOT NULL, destination TEXT NOT NULL CHECK(destination IN ('social','recycling')),
  quantity INTEGER NOT NULL CHECK(quantity BETWEEN 0 AND 30), reason TEXT NOT NULL,
  unit_points INTEGER NOT NULL CHECK(unit_points >= 0), rule_version TEXT NOT NULL,
  PRIMARY KEY(donation_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS v4_disputes (
  id TEXT PRIMARY KEY, donation_id TEXT NOT NULL REFERENCES donations(id), opened_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','upheld','dismissed')),
  resolution TEXT, resolved_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL, resolved_at TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS v4_disputes_open ON v4_disputes(donation_id) WHERE status='open';

CREATE TABLE IF NOT EXISTS v42_rates (category TEXT PRIMARY KEY REFERENCES categories(id), recycling INTEGER NOT NULL CHECK(recycling BETWEEN 0 AND 1000000), social INTEGER NOT NULL CHECK(social BETWEEN 0 AND 1000000)) STRICT;
CREATE TABLE IF NOT EXISTS v42_donation_rules (donation_id TEXT PRIMARY KEY REFERENCES donations(id), rates TEXT NOT NULL) STRICT;
