# Handbook traceability

The pasted master prompt sets the local-only scope. The handbook supplies the engineering and evidence criteria. Track implementation and verification against the following inventory.

| # | Handbook objective | Implementation location | Verification |
|---|---|---|---|
|01|Role dashboards and map|frontend|Browser|
|02|Express business APIs|backend|Supertest|
|03|Relational model and migrations|database|PostgreSQL integration|
|04|RBAC and location data scope|backend|Negative API tests|
|05|Constrained route optimizer|tracking/optimizer.py|pytest|
|06|Tracking and ETA|tracking/main.py|pytest and live smoke|
|07|Dispatch events, conflicts and retries|backend and database|Concurrency and worker tests|
|08|Local maps, labels and notifications|backend|Adapter tests|
|09|Docker services|compose.yml|Compose health|
|10|Local collaboration|docs and .github|Local Git history|
|11|CI configuration|scripts and .github|Local CI report|
|12|Tracking and dispatch cases|backend and tracking|Test output|
|13|OpenAPI and API collection|docs|Live API review|
|14|Local operations|deploy and scripts|HTTPS and restore|
|15|Incident investigation|evidence|Reproduction and recovery|

