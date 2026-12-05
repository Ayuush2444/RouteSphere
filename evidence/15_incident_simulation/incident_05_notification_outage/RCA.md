# Notification provider outage

**Severity in simulation** Medium. The local provider refuses a notification for one synthetic admin.

Run `scripts/incident-queue.ps1` on the local development/TLS stack. The worker runs in explicit mock outage mode and records attempts with the notification ID. After three failed attempts the database retained a failed record. An authenticated retry returned 204 and the normal mock completed it on the next attempt. See the timestamped polling, request ID and delivery logs in `../queue-recovery.log`.
