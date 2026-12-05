# Reproduction catalogue

| Scenario | Initial condition and reproduction | Impact | Mitigation and verification |
|---|---|---|---|
| Incorrect GPS position | Send latitude 92 to the validation endpoint. Run `test_invalid_gps`. | Invalid device sample threatens location integrity. | Pydantic range check returns 422. |
| Delayed tracking | Run `test_projection_capstone`, which inserts a late event after a newer position. | Arrival-order projections would show an old location. | Both observations persist and projection remains on the newest event. |
| Route calculation failure | Run the capacity and empty-window cases in `test_infeasible`. | Over-capacity or deadline-constrained plans cannot complete. | The result marks the plan infeasible, listing unassigned stops. |
| Queue backlog | Run `./scripts/incident-queue.ps1` while the local TLS/test stack is active. It stops the worker and inserts a synthetic notification. | Delivery waits while business data remains committed. | Worker polling picks up durable pending records when processing resumes. |
| Notification outage | The same script starts the worker with the local mock outage, waits for exhausted retries then uses authenticated recovery. | Processing fails temporarily. | Failed records are retained after attempts are exhausted and retry succeeds once the mock is restored. |

Each scenario exercises a controlled condition. HTTP and worker logs record request or job identifiers. The capstone and worker logs contain observed timing and database results.
