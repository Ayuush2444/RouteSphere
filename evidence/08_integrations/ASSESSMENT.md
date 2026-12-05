# Logistics integrations

**Acceptance status** PARTIALLY COMPLETED

Local geocoding, shipping labels and mock notification delivery with a queue retry policy.

## Learner checklist

- [x] Source and design locations recorded. See `backend/src/providers.ts and backend/src/worker.ts`.
- [x] Verification workflow recorded. See `backend/test/api.test.ts and scripts/incident-queue.ps1`.
- [ ] Demonstrate all handbook requirements in a live review.

## Acceptance checklist

- [x] Core implementation or local simulation is available.
- [ ] All required paths have positive, negative and failure evidence.

## Evidence checklist

- [x] Capture references and reproduction instructions.
- [ ] Complete every assessment-specific artifact from the master prompt.

Evidence locations include ../15_incident_simulation/queue-recovery.log. See the root README for local setup.

Outstanding work includes Provider plug-in selection, rate-limit and timeout simulation across all adapters, separate email and SMS transports.

## Evaluator scorecard

| Dimension | Available | Awarded |
|---|---:|---|
| Functional correctness | 30 | Pending |
| Architecture and technical implementation | 25 | Pending |
| Code quality and maintainability | 15 | Pending |
| Testing and error handling | 15 | Pending |
| Documentation and demonstration | 15 | Pending |

