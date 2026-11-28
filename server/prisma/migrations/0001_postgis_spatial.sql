-- Enable PostGIS extension for geospatial queries in Supabase / PostgreSQL
CREATE EXTENSION IF NOT EXISTS postgis;

-- Add PostGIS geometry(Point, 4326) column to incidents if not present
ALTER TABLE IF EXISTS incidents
  ADD COLUMN IF NOT EXISTS geom geometry(Point, 4326);

-- Populate geom from latitude/longitude
UPDATE incidents
SET geom = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
WHERE geom IS NULL AND latitude IS NOT NULL AND longitude IS NOT NULL;

-- Spatial GIST index for fast ST_DWithin / ST_ClusterDBSCAN queries
CREATE INDEX IF NOT EXISTS idx_incidents_geom_gist ON incidents USING GIST (geom);

-- Trigger to keep geom synchronized on INSERT or UPDATE
CREATE OR REPLACE FUNCTION sync_incident_geom()
RETURNS TRIGGER AS $$
BEGIN
  NEW.geom := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_incident_geom ON incidents;
CREATE TRIGGER trg_sync_incident_geom
  BEFORE INSERT OR UPDATE OF latitude, longitude ON incidents
  FOR EACH ROW
  EXECUTE FUNCTION sync_incident_geom();

-- Example Supabase Row Level Security (RLS) policy template
-- ALTER TABLE incidents ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY "Authenticated read access" ON incidents FOR SELECT TO authenticated USING (true);
