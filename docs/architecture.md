# Architecture

```mermaid
flowchart LR
 UI[Next.js] --> API[Express business API]
 API --> DB[(PostgreSQL)]
 API --> GPS[FastAPI tracking and optimization]
 GPS --> DB
 Worker --> DB
 Worker --> Queue[(Redis / BullMQ)]
```

Express owns business writes, accounts and resource access. FastAPI owns GPS ingestion and read projections. PostgreSQL is authoritative. GPS event time determines projection order. Event insertion and projection updates share one transaction. Job payloads contain database identifiers and delivery writes are idempotent. Parameterized SQL permits explicit row locks and conflict handling.

```mermaid
stateDiagram-v2
 [*] --> pending
 pending --> ready
 ready --> assigned
 assigned --> in_transit
 in_transit --> delayed
 delayed --> in_transit
 in_transit --> delivered
 delayed --> delivered
 in_transit --> failed
 delayed --> failed
```
