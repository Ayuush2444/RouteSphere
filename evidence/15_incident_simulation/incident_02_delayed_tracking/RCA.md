# Delayed tracking

**Severity in simulation** High. The newest display could regress after delayed transmission.

The capstone test sends a new event, a late event and a retry. Arrival order would be the root cause if it were used as freshness. The fix compares event timestamp and UUID in a conditional upsert. Database rows and response timestamps are in `../../capstone/actual.json`. The newest event was selected, both original observations remained in history and the duplicate added zero rows.
