from time import perf_counter

import pytest
from pydantic import ValidationError

from .optimizer import Plan, optimize


def plan(weight=10, end=1000):
    return Plan.model_validate({
        "depot": {"lat": 37.75, "lon": -122.45}, "capacity": 100,
        "stops": [
            {"id": "a", "lat": 37.76, "lon": -122.45, "load_delta": weight, "latest": end},
            {"id": "b", "lat": 37.77, "lon": -122.45, "load_delta": -weight, "after": "a"},
        ],
    })


def test_precedence_and_capacity():
    result = optimize(plan())
    assert result["feasible"]
    assert [s["id"] for s in result["stops"]] == ["a", "b"]
    assert result["stops"][-1]["load_kg"] == 0
    assert result["distance_km"] > 0


@pytest.mark.parametrize("weight,end", [(101, 1000), (10, 0)])
def test_infeasible(weight, end):
    result = optimize(plan(weight, end))
    assert not result["feasible"]
    assert len(result["unassigned"]) == 2


def test_invalid_input():
    with pytest.raises(ValidationError):
        plan(end=-1)


def test_benchmark():
    example = Plan.model_validate({
        "depot": {"lat": 37.75, "lon": -122.45}, "capacity": 200, "speed": 50,
        "stops": [{"id": str(i), "lat": 37.75+i/10000, "lon": -122.45, "load_delta": 1}
                  for i in range(200)],
    })
    start = perf_counter()
    result = optimize(example)
    elapsed = perf_counter() - start
    print(f"Route benchmark: 200 stops, {elapsed:.4f}s, {result['distance_km']} km")
    assert result["feasible"]

