CREATE OR REPLACE FUNCTION sync_incident_geom()
RETURNS TRIGGER AS $$
BEGIN
  NEW.geom := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_incident_geom
  BEFORE INSERT OR UPDATE OF latitude, longitude ON "incidents"
  FOR EACH ROW
  EXECUTE FUNCTION sync_incident_geom();

UPDATE "incidents"
SET "geom" = ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)
WHERE "geom" IS NULL AND "latitude" IS NOT NULL AND "longitude" IS NOT NULL;
