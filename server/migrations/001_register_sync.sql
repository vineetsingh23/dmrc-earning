CREATE TABLE IF NOT EXISTS stations (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  has_sv4_recharge boolean NOT NULL DEFAULT false,
  has_parking boolean NOT NULL DEFAULT false
);

INSERT INTO stations (id, name, has_sv4_recharge, has_parking)
VALUES
  ('noida-electronic-city', 'Noida Electronic City', true, true),
  ('sector-62-noida', 'Sector 62 Noida', false, false)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  has_sv4_recharge = EXCLUDED.has_sv4_recharge,
  has_parking = EXCLUDED.has_parking;

CREATE TABLE IF NOT EXISTS approved_devices (
  id text PRIMARY KEY CHECK (id ~ '^[a-f0-9]{64}$'),
  public_key jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'revoked')),
  station_id text REFERENCES stations(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  CHECK ((status = 'approved') = (station_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS device_challenges (
  nonce_hash text PRIMARY KEY,
  device_id text NOT NULL REFERENCES approved_devices(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS device_challenges_expiry_idx
  ON device_challenges (expires_at);

CREATE TABLE IF NOT EXISTS station_registers (
  station_id text PRIMARY KEY REFERENCES stations(id),
  revision bigint NOT NULL CHECK (revision > 0),
  state jsonb NOT NULL,
  updated_by text NOT NULL REFERENCES approved_devices(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT CONNECT ON DATABASE dmrc_earning TO dmrc_app;
GRANT USAGE ON SCHEMA public TO dmrc_app;
GRANT SELECT ON stations TO dmrc_app;
GRANT SELECT ON approved_devices TO dmrc_app;
GRANT INSERT (id, public_key, last_seen_at) ON approved_devices TO dmrc_app;
GRANT UPDATE (last_seen_at) ON approved_devices TO dmrc_app;
GRANT SELECT, INSERT, DELETE ON device_challenges TO dmrc_app;
GRANT SELECT, INSERT ON station_registers TO dmrc_app;
GRANT UPDATE (revision, state, updated_by, updated_at)
  ON station_registers TO dmrc_app;
