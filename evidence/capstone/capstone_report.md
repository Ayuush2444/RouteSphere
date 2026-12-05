# Latest-position regression report

The PostgreSQL-backed regression sends a newer event, then an older event, then the original event again. The first event advances the projection. The second is stored but does not advance it. The retry adds no history row. The transaction keeps the history and projection consistent if a write fails.

See [observed inputs and outputs](actual.json) and the [pytest execution log](../12_testing/python-integration.log). The fixture includes a shipment in transit. The assertion checks that its status remains in transit after all events.

The root cause of the simulated defect is treating message arrival as the ordering key. Event timestamps drive the decision. UUIDs make ordering deterministic when timestamps are equal. To recover a damaged projection, use the included rebuild SQL after taking a backup. The rebuild applies the same ordering to stored samples.
