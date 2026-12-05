# Route infeasibility

**Severity in simulation** Medium. A dispatch plan would be unusable if vehicle load or the first delivery deadline were ignored.

Reproduce with `test_infeasible`. One candidate exceeds a 100 kg load limit, and a second test places a stop farther away than a zero-minute deadline can permit. The optimizer returns an infeasible result and preserves both unassigned stops. The companion precedence test verifies a feasible plan after inputs fit the capacity and available time.
