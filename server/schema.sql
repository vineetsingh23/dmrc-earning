-- Run in the Supabase SQL Editor before starting the server; safe to repeat.

-- every PC that has asked for access; only 'approved' PCs can log in
CREATE TABLE IF NOT EXISTS devices (
  device_id         text PRIMARY KEY,                       -- derived from the PC's public key
  public_key        text NOT NULL,                          -- base64 SPKI, used to check the login signature
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'revoked')),
  station_name      text,                                   -- the one station this PC is bound to (set on approval)
  requested_station text,                                   -- what the PC asked for the first time
  label             text,                                   -- optional note for the admin, e.g. "Cash counter PC"
  created_at        timestamptz NOT NULL DEFAULT now(),
  approved_at       timestamptz,
  last_seen_at      timestamptz
);

-- employee IDs are unique across stations; passwords are stored only as salted scrypt hashes
CREATE TABLE IF NOT EXISTS employee_accounts (
  employee_id   text PRIMARY KEY,
  station_name  text NOT NULL,
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- register data of every station: one row per shift row, TVM row, bank transfer and one settings row per station
CREATE TABLE IF NOT EXISTS register_records (
  station_name text   NOT NULL,
  record_id    text   NOT NULL,                             -- e.g. shiftRows|2026-10-18|3
  store        text   NOT NULL,                             -- shiftRows | tvmRows | bankTransfers | settings
  payload      jsonb,
  deleted      boolean NOT NULL DEFAULT false,
  updated_at   bigint NOT NULL,                             -- client clock in ms; the newest change wins
  device_id    text   NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (station_name, record_id)
);
CREATE INDEX IF NOT EXISTS register_records_station_store ON register_records (station_name, store);

ALTER TABLE devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE employee_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE register_records ENABLE ROW LEVEL SECURITY;

-- Called only by the server with its service-role key. Keep conflict resolution
-- atomic so an older offline change cannot overwrite a newer register value.
CREATE OR REPLACE FUNCTION public.sync_register_records(
  p_station_name text,
  p_device_id text,
  p_records jsonb
)
RETURNS void
LANGUAGE sql
SET search_path = public
AS $$
  INSERT INTO register_records (station_name, record_id, store, payload, deleted, updated_at, device_id)
  SELECT p_station_name, r.record_id, r.store, r.payload, COALESCE(r.deleted, false), r.updated_at, p_device_id
    FROM jsonb_to_recordset(p_records) AS r(record_id text, store text, payload jsonb, deleted boolean, updated_at bigint)
  ON CONFLICT (station_name, record_id) DO UPDATE
    SET store = EXCLUDED.store,
        payload = EXCLUDED.payload,
        deleted = EXCLUDED.deleted,
        updated_at = EXCLUDED.updated_at,
        device_id = EXCLUDED.device_id,
        received_at = now()
    WHERE register_records.updated_at <= EXCLUDED.updated_at;
$$;

REVOKE ALL ON FUNCTION public.sync_register_records(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_register_records(text, text, jsonb) TO service_role;
