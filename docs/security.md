# Authorization and privacy

| Role | Scope | Writes |
|---|---|---|
| Dispatcher | Shipment and fleet operations | Orders, dispatch, cancellations, route plans, GPS simulation |
| Driver | Own assignments and associated location | Start trip, stops, delay, simulated GPS, proof |
| Warehouse | Shipments at assigned warehouse | Warehouse activities, dispatch preparation |
| Customer | Own shipments and latest position | Own profile and notifications |
| Fleet administrator | Fleet, accounts and reporting | Vehicles, drivers, maintenance, accounts, failed-job recovery |

The API validates the JWT and checks active users and the refresh-token family. Refresh tokens are stored as digests and rotate in a locked transaction. Replay revokes the family. Login uses salted scrypt. New registrations always receive customer access. Drivers and customers receive scoped results, with 404 for an inaccessible shipment.

Sign shipping webhooks using the lowercase hexadecimal HMAC-SHA256 of the exact request body preceded by the Unix timestamp and a period. Supply the timestamp and signature in `X-Webhook-Timestamp` and `X-Webhook-Signature`. The server checks a five-minute window and deduplicates by event ID.

The internal tracking service requires its own key. Browser access to location passes through Express. The default local Docker stack exposes the frontend on loopback. The dev override adds loopback-only PostgreSQL and Redis ports for verification.
