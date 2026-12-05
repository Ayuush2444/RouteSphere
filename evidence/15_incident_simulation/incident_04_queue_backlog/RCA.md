# Queue backlog

**Severity in simulation** Medium. A paused worker delays notifications while shipment writes remain durable.

The controlled worker stop and synthetic insert are recorded in `../queue-recovery.log`. The notification is initially pending with zero attempts. The worker polls durable notification rows and enqueues them after restart. The log shows the pending record was processed and the later outage followed its own retry policy.
