# PostgreSQL data model

```mermaid
erDiagram
 ROLES ||--o{ USERS : grants
 WAREHOUSES ||--o{ SHIPMENTS : handles
 USERS ||--o{ SHIPMENTS : owns
 USERS ||--o| DRIVERS : profiles
 SHIPMENTS ||--o{ SHIPMENT_STOPS : includes
 SHIPMENTS ||--o{ SHIPMENT_ITEMS : contains
 SHIPMENTS ||--o{ ASSIGNMENTS : dispatched
 DRIVERS ||--o{ ASSIGNMENTS : drives
 VEHICLES ||--o{ ASSIGNMENTS : carries
 ROUTES ||--o{ ASSIGNMENTS : plans
 SHIPMENTS ||--o{ STATUS_HISTORY : records
 SHIPMENTS ||--o| PROOFS : documents
 VEHICLES ||--o{ GPS_EVENTS : reports
 GPS_EVENTS ||--o| LATEST_POSITIONS : projects
 VEHICLES ||--o{ MAINTENANCE : requires
 USERS ||--o{ NOTIFICATIONS : receives
 USERS ||--o{ REFRESH_TOKENS : authenticates
```

Partial unique indexes on active assignments protect vehicles, drivers and shipments against concurrent allocation. Operational queries use customer and warehouse scope indexes. GPS indexes support latest and bounded history by entity with a deterministic tie-break. Due-date and pending-notification indexes support background scans.

Migration and seed commands are in `scripts/`. The seed is transactional and skips reapplying once its dispatcher marker exists. For a local restore verification, use the backup and restore scripts. Restore creates a separate database for inspection.

Warehouse inventory is derived from received, loaded, unloaded and handed-over movements. A shipment lock serializes balance changes and a unique shipment/action pair makes retries safe. The inventory view exposes counts only at the assigned warehouse.

Use PostgreSQL to inspect the stored projection and its timestamp:

```sql
SELECT p.vehicle_id, g.lat, g.lon, g.occurred_at, g.ingested_at
FROM latest_positions p
JOIN gps_events g ON g.event_id = p.event_id
ORDER BY p.vehicle_id;
```
