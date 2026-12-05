# RouteSphere

Local fleet, dispatch, warehouse and delivery tracking. Next.js uses an Express API, PostgreSQL, FastAPI GPS and route services, and a Redis/BullMQ worker.

## Local setup

From PowerShell 7 run `./scripts/setup.ps1` with Python 3.11, Node 24 and Docker Desktop running. Initial setup requires package and image registry access. The script generates local credentials in `.env` and stores PostgreSQL and Redis data under `data/docker`.

Open http://localhost:4300. Read `DEMO_PASSWORD` from your local `.env`.

| Role | Email |
|---|---|
| Dispatcher | dispatcher1@demo.invalid |
| Driver | driver1@demo.invalid |
| Warehouse | warehouse1@demo.invalid |
| Customer | customer1@demo.invalid |
| Fleet administrator | admin1@demo.invalid |

Try driver 1 and search for RS-1001 to send a simulated GPS update. Customer 1 can search for the same shipment and see its latest position. Use the dispatch overview for the schematic fleet map. Geocoding, labels and notification delivery use local mock providers. Password reset codes are written to `data/mailbox/reset-mailbox.jsonl`.

- API docs are at http://localhost:4300/api/docs/
- Stop and restart using `./scripts/stop.ps1` and `./scripts/start.ps1`.
- See [architecture](docs/architecture.md), [assessment matrix](ASSESSMENT_MAPPING.md), and [project verification](PROJECT_PROGRESS.md).


## Verification

Run ./scripts/run-local-ci.ps1 for local type checks, Python lint, backend unit tests and frontend component tests. Follow [operations](docs/operations.md) for the PostgreSQL-backed suite and browser screenshots. The Playwright lifecycle and route tests add synthetic deliverables and a route plan to the local demonstration dataset.
