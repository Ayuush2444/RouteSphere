# Route sequencing

The optimizer starts at a depot and picks feasible candidates ordered by priority, distance and stop ID. It computes great-circle distance, expected fixed-speed travel minutes and waiting time. It rejects stops that exceed vehicle load, precede their declared dependency, or arrive after the delivery window. Unassigned stops remain visible in the result.

```mermaid
flowchart TD
 A[Validate stops and dependency graph] --> B[Evaluate feasible next stops]
 B --> C{Candidates available?}
 C -->|Yes| D[Choose priority then distance]
 D --> B
 C -->|No| E[Return sequence and remaining stops]
```

This greedy planner has quadratic candidate evaluations and does not guarantee a global optimum. It models one vehicle per request, uses schematic distances, and omits traffic, road restrictions and depot return. Tests cover capacity, time windows, precedence, invalid data and a 200-stop benchmark.
