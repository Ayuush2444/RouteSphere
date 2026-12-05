# Local stack operations

Run setup from PowerShell 7. `docker compose ps` shows health, and `docker compose logs` provides service logs. For propagation issues, start with the Express request ID and locate the matching FastAPI entry. Search queue logs by notification ID.

For a production-like TLS run, create a local certificate with `./scripts/tls.ps1`, then run `docker compose -f compose.yml -f compose.https.yml up -d --wait` and open https://localhost:4343. Inspect the certificate locally before using it. The HTTPS configuration adds the Secure flag to the session cookie. Its certificate is self-signed. This stack uses the LAN-isolated storage network and laptop loopback listeners.

Use `./scripts/backup.ps1` to create a dated SQL dump under `data/backups`, and `./scripts/restore.ps1 -Backup data/backups/<file>.sql` to load and query a fresh verification database. Backups include synthetic credentials and proof files and belong in the ignored data directory.

For database-backed test execution start `docker compose -f compose.yml -f compose.dev.yml up -d --wait` and run `./scripts/test-integration.ps1`. It expects installed Microsoft Edge. Then rerun `docker compose up -d --wait` to remove the test port mappings.

Operations use local health status and structured logs. Production beyond a sandbox would require an approved hosting environment, explicit TLS trust, separate least-privilege database accounts, managed storage and a monitoring and escalation service.


After a stop, use ./scripts/start.ps1 -Https to restore the TLS profile. The stop script covers the base stack and the optional reverse proxy.
