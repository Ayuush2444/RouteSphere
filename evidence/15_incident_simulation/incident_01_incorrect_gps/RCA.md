# Incorrect GPS position

**Severity in simulation** Medium. An invalid coordinate could make a vehicle marker misleading.

Inject latitude 92, longitude -181, an invalid timestamp, a future timestamp and a timezone-free timestamp with the parameterized `test_invalid_gps` case. The issue would originate in unvalidated device input. FastAPI rejects the sample before an event or projection write. Verified by five 422 assertions in the Python integration run. Valid coordinates still pass the validation endpoint.
