# Local collaboration

Use `main` as the reviewed branch. Work on `feature/<topic>` or `fix/<topic>`, record the need in a local assessment issue and use the review template to document the merge. Require a second review and a green local test run by convention. Tag reviewed snapshots with `git tag -a v0.1.0 -m "Local assessment snapshot"`.

## Route logic review example

Review question. What happens if an early high-priority stop makes a second window unreachable?

The greedy optimizer can leave the second stop unassigned. The plan includes an explicit feasibility flag and lists unassigned stops. The regression tests exercise precedence, load and time-window constraints. A later improvement could compare alternate feasible sequences where workload justifies the cost.

