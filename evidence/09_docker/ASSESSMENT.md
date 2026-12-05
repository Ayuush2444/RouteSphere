# Docker logistics stack

**Acceptance status** PARTIALLY COMPLETED

Compose builds frontend, Express, worker and tracking. PostgreSQL and Redis use project binds.

## Learner checklist

- [x] Source and design locations recorded. See `compose.yml and service Dockerfiles`.
- [x] Verification workflow recorded. See `scripts/health-check.ps1 and scripts/generate-evidence.ps1`.
- [ ] Demonstrate all handbook requirements in a live review.

## Acceptance checklist

- [x] Core implementation or local simulation is available.
- [ ] All required paths have positive, negative and failure evidence.

## Evidence checklist

- [x] Capture references and reproduction instructions.
- [ ] Complete every assessment-specific artifact from the master prompt.

Evidence locations include containers.log, redis.log and database-counts.log. See the root README for local setup.

Outstanding work includes Extended Redis queue restart coverage and Docker Desktop screenshots.

## Evaluator scorecard

| Dimension | Available | Awarded |
|---|---:|---|
| Functional correctness | 30 | Pending |
| Architecture and technical implementation | 25 | Pending |
| Code quality and maintainability | 15 | Pending |
| Testing and error handling | 15 | Pending |
| Documentation and demonstration | 15 | Pending |

