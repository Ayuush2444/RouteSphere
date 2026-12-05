# Dispatch and event engine

**Acceptance status** PARTIALLY COMPLETED

Atomic assignment, lifecycle, delayed scan, retries, recovery and persisted notification state.

## Learner checklist

- [x] Source and design locations recorded. See `backend/src/shipments.ts, backend/src/domain.ts and backend/src/worker.ts`.
- [x] Verification workflow recorded. See `backend/test/api.test.ts and tests/lifecycle.spec.ts`.
- [ ] Demonstrate all handbook requirements in a live review.

## Acceptance checklist

- [x] Core implementation or local simulation is available.
- [ ] All required paths have positive, negative and failure evidence.

## Evidence checklist

- [x] Capture references and reproduction instructions.
- [ ] Complete every assessment-specific artifact from the master prompt.

Evidence locations include ../12_testing/backend-integration.log and ../15_incident_simulation/queue-recovery.log. See the root README for local setup.

Outstanding work includes Separate dispatch approval lifecycle and UI for failed-job review.

## Evaluator scorecard

| Dimension | Available | Awarded |
|---|---:|---|
| Functional correctness | 30 | Pending |
| Architecture and technical implementation | 25 | Pending |
| Code quality and maintainability | 15 | Pending |
| Testing and error handling | 15 | Pending |
| Documentation and demonstration | 15 | Pending |

