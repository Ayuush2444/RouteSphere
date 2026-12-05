from statistics import median
from time import perf_counter

from tracking.optimizer import Plan, optimize

print("| Stops | Runs | Median seconds | Distance (km) | Feasible |")
print("|---:|---:|---:|---:|---|")
for size in (25, 100, 200, 250):
    plan = Plan.model_validate({
        "depot": {"lat": 37.75, "lon": -122.45}, "capacity": size,
        "stops": [
            {"id": str(i), "lat": 37.75 + i / 10000, "lon": -122.45, "load_delta": 1}
            for i in range(size)
        ],
    })
    runs = []
    for _ in range(5):
        start = perf_counter()
        result = optimize(plan)
        runs.append(perf_counter() - start)
    print(f"| {size} | 5 | {median(runs):.5f} | {result['distance_km']} | {result['feasible']} |")

