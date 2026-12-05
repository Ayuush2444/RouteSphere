BEGIN;
LOCK TABLE gps_events IN SHARE MODE;
INSERT INTO latest_positions
SELECT DISTINCT ON(vehicle_id) vehicle_id,event_id,occurred_at
FROM gps_events ORDER BY vehicle_id,occurred_at DESC,event_id DESC
ON CONFLICT(vehicle_id) DO UPDATE SET event_id=EXCLUDED.event_id,occurred_at=EXCLUDED.occurred_at;
COMMIT;

