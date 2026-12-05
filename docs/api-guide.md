# Business API

The browser and external local clients use `/api/v1`. Send `Authorization: Bearer <access>` after login. The response uses `data`. Errors carry `error.code`, `error.message` and `error.requestId`. Use the request ID to find correlated server logs. Mutation results may return 201, 202 or 204. Query parameters for shipment lists are page, limit, search, status and sort (newest, oldest or due).

| Workflow | Key endpoints | Scope |
|---|---|---|
| Session | POST /auth/login, /auth/refresh, /auth/logout | Refresh cookie from login |
| Account | POST /auth/register, /auth/reset/request, /auth/reset/confirm | Local sign-up, reset mailbox |
| Shipment | GET/POST /shipments and GET/PATCH/DELETE /shipments/{id} | Scoped reads, dispatcher writes |
| Dispatch | POST /shipments/{id}/assignment | Dispatcher, idempotency key required |
| Status | POST /shipments/{id}/status | Dispatcher or assigned driver |
| Warehouse | POST /shipments/{id}/warehouse | Assigned warehouse |
| Stops | POST /shipments/{id}/stops/{kind} | Assigned driver |
| Delivery proof | GET/POST /shipments/{id}/proof | Scoped reads, assigned driver writes |
| Tracking | GET /shipments/{id}/tracking, /eta and POST /shipments/{id}/gps | Scoped reads, assigned driver or dispatcher writes |
| Planning | GET/POST /routes and POST /routes/optimize | Dispatch writes, scoped driver reads |
| Fleet | GET/POST /vehicles, PATCH /vehicles/{id}, GET /drivers, PATCH /drivers/{id} | Dispatch and admin reads, admin writes |
| Maintenance | GET/POST /maintenance and PATCH /maintenance/{id} | Admin |
| Messages | GET /notifications and PATCH /notifications/{id} | Recipient |
| Reporting | GET /analytics and /fleet/positions | Dispatcher or admin |
| Queue recovery | GET /jobs/failed and POST /jobs/{id}/retry | Fleet admin |
| Provider webhook | POST /webhooks/shipping | Signed by the local mock sender |

Log in with a demo email and the password in `.env`. Save the returned access token in the Postman collection variable `accessToken`. Start a trip before sending GPS. Include a UUID, numeric latitude and longitude and an RFC 3339 timestamp with offset. Use the same event UUID for retries. Warehouse scans require a barcode. Dispatch retries must reuse the same idempotency key and payload. Delivery proof is base64-encoded PNG, JPEG, PDF or text up to 2 MiB.

Invalid field values return 422, stale or conflicting business state returns 409 and dependency outages return 503. Successful GPS ingestion returns 202 even when its event is a duplicate or preserved without projection. Refer to the security guide for webhook signing and role details.

