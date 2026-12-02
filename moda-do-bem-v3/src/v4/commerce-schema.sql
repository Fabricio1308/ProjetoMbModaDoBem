CREATE TABLE IF NOT EXISTS v4_merchants (
  id TEXT PRIMARY KEY, owner TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL, legal_name TEXT NOT NULL, document TEXT NOT NULL UNIQUE, contact TEXT NOT NULL,
  city TEXT NOT NULL, region TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('review','approved','rejected','suspended')),
  terms TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS v4_stores (
  id TEXT PRIMARY KEY, merchant TEXT NOT NULL REFERENCES v4_merchants(id),
  name TEXT NOT NULL, city TEXT NOT NULL, region TEXT NOT NULL, address TEXT NOT NULL, cep TEXT NOT NULL,
  active INTEGER NOT NULL CHECK(active IN (0,1))
) STRICT;
CREATE INDEX IF NOT EXISTS v4_stores_merchant ON v4_stores(merchant,active);
CREATE TABLE IF NOT EXISTS v4_store_members (
  store TEXT NOT NULL REFERENCES v4_stores(id), user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  active INTEGER NOT NULL CHECK(active IN (0,1)), PRIMARY KEY(store,user_id)
) STRICT;
CREATE INDEX IF NOT EXISTS v4_store_member_user ON v4_store_members(user_id,active);
CREATE TABLE IF NOT EXISTS v4_offers (
  id TEXT PRIMARY KEY, store TEXT NOT NULL REFERENCES v4_stores(id), active_version TEXT
) STRICT;
CREATE INDEX IF NOT EXISTS v4_offers_store ON v4_offers(store);
CREATE TABLE IF NOT EXISTS v4_offer_versions (
  id TEXT PRIMARY KEY, offer_id TEXT NOT NULL REFERENCES v4_offers(id), name TEXT NOT NULL, description TEXT NOT NULL,
  category TEXT NOT NULL, terms TEXT NOT NULL, cost INTEGER NOT NULL CHECK(cost>0), stock INTEGER NOT NULL CHECK(stock>=0),
  starts_on TEXT NOT NULL, expires_on TEXT NOT NULL, validity_days INTEGER NOT NULL CHECK(validity_days BETWEEN 1 AND 365),
  per_user INTEGER NOT NULL CHECK(per_user>0), refundable INTEGER NOT NULL CHECK(refundable IN (0,1)),
  status TEXT NOT NULL CHECK(status IN ('review','approved','rejected','paused','superseded')), note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS v4_offer_version_state ON v4_offer_versions(status,created_at);
CREATE TABLE IF NOT EXISTS v4_fees (
  id TEXT PRIMARY KEY, scope TEXT NOT NULL CHECK(scope IN ('platform','merchant','store','offer')), scope_id TEXT NOT NULL,
  cents INTEGER NOT NULL CHECK(cents>=0), start_on TEXT NOT NULL, end_on TEXT, terms TEXT NOT NULL,
  active INTEGER NOT NULL CHECK(active IN (0,1)), created_at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS v4_fees_resolve ON v4_fees(scope,scope_id,active,start_on DESC);
CREATE TABLE IF NOT EXISTS v4_fee_acceptance (
  merchant TEXT NOT NULL REFERENCES v4_merchants(id), fee TEXT NOT NULL REFERENCES v4_fees(id),
  actor TEXT REFERENCES profiles(id) ON DELETE SET NULL, accepted_at TEXT NOT NULL, PRIMARY KEY(merchant,fee)
) STRICT;
CREATE TABLE IF NOT EXISTS v4_vouchers (
  id TEXT PRIMARY KEY, request_id TEXT NOT NULL, donor TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  version TEXT NOT NULL REFERENCES v4_offer_versions(id), store TEXT NOT NULL REFERENCES v4_stores(id),
  code_hash TEXT NOT NULL UNIQUE, code TEXT NOT NULL UNIQUE, label TEXT NOT NULL, conditions TEXT NOT NULL,
  points INTEGER NOT NULL CHECK(points>0), status TEXT NOT NULL CHECK(status IN ('active','used','expired','cancelled')),
  expires_on TEXT NOT NULL, redeemed_at TEXT NOT NULL, used_at TEXT, used_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  fee_version TEXT REFERENCES v4_fees(id), fee_cents INTEGER CHECK(fee_cents>=0), refundable INTEGER NOT NULL,
  restored INTEGER NOT NULL DEFAULT 0 CHECK(restored IN (0,1)), UNIQUE(donor,request_id)
) STRICT;
CREATE INDEX IF NOT EXISTS v4_vouchers_owner ON v4_vouchers(donor,redeemed_at DESC);
CREATE INDEX IF NOT EXISTS v4_vouchers_expire ON v4_vouchers(status,expires_on);
CREATE TABLE IF NOT EXISTS v4_finance_members (
  user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE, active INTEGER NOT NULL CHECK(active IN (0,1))
) STRICT;
CREATE TABLE IF NOT EXISTS v4_invoices (
  id TEXT PRIMARY KEY, merchant TEXT NOT NULL REFERENCES v4_merchants(id), month TEXT NOT NULL, due_on TEXT NOT NULL,
  net_cents INTEGER NOT NULL CHECK(net_cents>=0), created_at TEXT NOT NULL, UNIQUE(merchant,month)
) STRICT;
CREATE TABLE IF NOT EXISTS v4_charges (
  id TEXT PRIMARY KEY, voucher TEXT REFERENCES v4_vouchers(id), merchant TEXT NOT NULL REFERENCES v4_merchants(id),
  store TEXT REFERENCES v4_stores(id), cents INTEGER NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('usage','credit')),
  reversal_of TEXT REFERENCES v4_charges(id), invoice TEXT REFERENCES v4_invoices(id), reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, business_on TEXT NOT NULL, UNIQUE(voucher,kind), UNIQUE(reversal_of)
) STRICT;
CREATE INDEX IF NOT EXISTS v4_charge_period ON v4_charges(merchant,business_on,invoice);
CREATE TABLE IF NOT EXISTS v4_payments (
  id TEXT PRIMARY KEY, invoice TEXT NOT NULL REFERENCES v4_invoices(id), actor TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  cents INTEGER NOT NULL CHECK(cents>0), reference TEXT NOT NULL UNIQUE, received_on TEXT NOT NULL, recorded_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS v4_finance_credit (
  merchant TEXT PRIMARY KEY REFERENCES v4_merchants(id), cents INTEGER NOT NULL CHECK(cents>=0)
) STRICT;
CREATE TABLE IF NOT EXISTS v4_invoice_credit_application (
  invoice TEXT PRIMARY KEY REFERENCES v4_invoices(id), consumed INTEGER NOT NULL CHECK(consumed>=0), carry INTEGER NOT NULL CHECK(carry>=0)
) STRICT;
