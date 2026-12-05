# GPS event order capstone

Run `./scripts/test-integration.ps1` with the development Compose override. The test sends a newer event, an older event, then a duplicate of the newer event. It writes observed responses, correlation IDs, the projected position and the persisted history to `actual.json`.

Expected responses in order are projected, retained without projection, and duplicate with no new record. There should be two immutable event rows and one projection pointing to the newer event. Shipment statuses are controlled by the dispatch state machine and GPS writes do not modify them.

An arrival-order overwrite would move a vehicle backwards when a late update arrived. The projection compares the tuple of event time and UUID so arrival order cannot override a newer observation. Both writes share the same transaction. `database/rebuild_projection.sql` rebuilds the projection from the durable event history using the same ordering rule.
