# Python route optimization

**Acceptance status** COMPLETED

Greedy sequencing with load, priority, precedence and windows. Includes benchmark and reproducible examples.

## Learner checklist

- [x] Source and design locations recorded. See `tracking/optimizer.py`.
- [x] Verification workflow recorded. See `tracking/test_optimizer.py`.
- [x] Route creation and rendered stop sequence executed in a local browser.

## Acceptance checklist

- [x] Core implementation or local simulation is available.
- [x] Correctness, invalid input, capacity, time-window and performance cases captured.

## Evidence checklist

- [x] Capture references and reproduction instructions.
- [x] Save sample input/output, benchmark, screenshot, algorithm notes and test reports.

Evidence includes [sample input](sample-input.json), [sample output](sample-output.json), [benchmark report](benchmark.md), [browser route visualization](route.png), [optimizer design and flowchart](../../docs/optimizer.md) and [pytest integration](../12_testing/python-integration.log). See the root README for local setup.

The benchmark uses regularly spaced stops. Real road topology, traffic and a global optimality guarantee are outside this heuristic model.

## Evaluator scorecard

| Dimension | Available | Awarded |
|---|---:|---|
| Functional correctness | 30 | Pending |
| Architecture and technical implementation | 25 | Pending |
| Code quality and maintainability | 15 | Pending |
| Testing and error handling | 15 | Pending |
| Documentation and demonstration | 15 | Pending |

