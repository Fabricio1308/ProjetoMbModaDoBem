CREATE TABLE IF NOT EXISTS v4_collectors (
  id TEXT PRIMARY KEY, point TEXT NOT NULL REFERENCES collection_points(id), name TEXT NOT NULL,
  destination TEXT NOT NULL CHECK(destination IN ('social','recycling')),
  capacity INTEGER NOT NULL CHECK(capacity>0), unit TEXT NOT NULL CHECK(unit IN ('l','kg','m3')),
  threshold INTEGER NOT NULL CHECK(threshold BETWEEN 1 AND 100), occupancy INTEGER NOT NULL DEFAULT 0 CHECK(occupancy BETWEEN 0 AND 100),
  status TEXT NOT NULL CHECK(status IN ('active','maintenance','inactive')), updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS v4_collectors_point ON v4_collectors(point,status);
CREATE TABLE IF NOT EXISTS v4_collector_events (
  id TEXT PRIMARY KEY, collector TEXT NOT NULL REFERENCES v4_collectors(id), actor TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  kind TEXT NOT NULL, value INTEGER, note TEXT NOT NULL, created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS v4_collector_history ON v4_collector_events(collector,created_at DESC);
CREATE TABLE IF NOT EXISTS v4_destinations (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, region TEXT NOT NULL, criteria TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '', document TEXT NOT NULL DEFAULT '',
  social INTEGER NOT NULL CHECK(social IN (0,1)), recycling INTEGER NOT NULL CHECK(recycling IN (0,1)),
  active INTEGER NOT NULL CHECK(active IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS v4_pickups (
  id TEXT PRIMARY KEY, collector TEXT NOT NULL REFERENCES v4_collectors(id), actor TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  occupancy INTEGER NOT NULL, priority TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL,
  operator TEXT REFERENCES profiles(id) ON DELETE SET NULL, schedule TEXT, carrier TEXT, route TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, collected_at TEXT
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS v4_pickup_one_active ON v4_pickups(collector)
  WHERE status IN ('requested','reviewing','scheduled','collecting');
CREATE INDEX IF NOT EXISTS v4_pickup_operator ON v4_pickups(operator,status,updated_at);
CREATE TABLE IF NOT EXISTS v4_batches (
  id TEXT PRIMARY KEY, destination_id TEXT NOT NULL REFERENCES v4_destinations(id), modality TEXT NOT NULL,
  estimated_pieces INTEGER NOT NULL CHECK(estimated_pieces >= 0), gross_g INTEGER NOT NULL CHECK(gross_g > 0),
  tare_g INTEGER NOT NULL CHECK(tare_g >= 0 AND gross_g > tare_g), status TEXT NOT NULL,
  proof TEXT NOT NULL, delivered_pieces INTEGER, delivered_g INTEGER,
  created_at TEXT NOT NULL, delivered_at TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS v4_batch_pickups (
  batch TEXT NOT NULL REFERENCES v4_batches(id), pickup TEXT PRIMARY KEY REFERENCES v4_pickups(id)
) STRICT;
CREATE INDEX IF NOT EXISTS v4_batch_origins ON v4_batch_pickups(batch);
