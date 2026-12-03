-- =====================================================
--  PRTPL — Step 2 of 2: create the tables
--  Run in pgAdmin (Query Tool) while connected to the "prtpl" database,
--  or:  psql -U postgres -d prtpl -f 02-create-tables.sql
--
--  Safe to run again: it only creates what is missing.
-- =====================================================

-- Extra columns added from the software (name, type).
-- The real data column for each one is added to vehicle_details.
CREATE TABLE IF NOT EXISTS vehicle_columns (
  key       text PRIMARY KEY,
  label     text NOT NULL,
  col_type  text NOT NULL CHECK (col_type IN ('text', 'number', 'date')),
  position  integer NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS vehicle_columns_label_uq ON vehicle_columns (lower(label));

-- One row per vehicle. Vehicle No is the unique key.
CREATE TABLE IF NOT EXISTS vehicle_details (
  id          bigserial PRIMARY KEY,
  sr          integer NOT NULL DEFAULT 0,
  vehicle_no  text NOT NULL UNIQUE,
  driver      text,
  incharge    text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- Audit trail shown in the Activity log screen.
CREATE TABLE IF NOT EXISTS activity_log (
  id      bigserial PRIMARY KEY,
  t       timestamptz NOT NULL DEFAULT now(),
  tag     text NOT NULL,
  action  text NOT NULL,
  detail  text
);

-- The app login owns these tables so it can add columns to vehicle_details.
ALTER TABLE vehicle_columns  OWNER TO prtpl_app;
ALTER TABLE vehicle_details  OWNER TO prtpl_app;
ALTER TABLE activity_log     OWNER TO prtpl_app;
ALTER SEQUENCE vehicle_details_id_seq OWNER TO prtpl_app;
ALTER SEQUENCE activity_log_id_seq    OWNER TO prtpl_app;
GRANT USAGE ON SCHEMA public TO prtpl_app;
