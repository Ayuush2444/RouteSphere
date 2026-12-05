# Location and role security

**Acceptance status** PARTIALLY COMPLETED

JWT sessions, refresh replay revocation, role checks, resource scoping and signed webhook verification.

## Learner checklist

- [x] Source and design locations recorded. See `backend/src/auth.ts and backend/src/domain.ts`.
- [x] Verification workflow recorded. See `backend/test/api.test.ts`.
- [ ] Demonstrate all handbook requirements in a live review.

## Acceptance checklist

- [x] Core implementation or local simulation is available.
- [ ] All required paths have positive, negative and failure evidence.

## Evidence checklist

- [x] Capture references and reproduction instructions.
- [ ] Complete every assessment-specific artifact from the master prompt.

Evidence includes [password reset verification](password-reset.log) and [API security tests](../12_testing/backend-integration.log). See the root README for local setup.

Outstanding work includes Broader tests for view-level location exposure and privileged account changes.

## Evaluator scorecard

| Dimension | Available | Awarded |
|---|---:|---|
| Functional correctness | 30 | Pending |
| Architecture and technical implementation | 25 | Pending |
| Code quality and maintainability | 15 | Pending |
| Testing and error handling | 15 | Pending |
| Documentation and demonstration | 15 | Pending |

