from math import asin, cos, radians, sin, sqrt

from pydantic import BaseModel, Field, model_validator


class Point(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class Stop(Point):
    id: str = Field(min_length=1, max_length=80)
    load_delta: float = Field(allow_inf_nan=False)
    after: str | None = None
    earliest: float = Field(default=0, ge=0, le=10080)
    latest: float = Field(default=1440, ge=0, le=10080)
    priority: int = Field(default=0, ge=0, le=9)


class Plan(BaseModel):
    depot: Point
    capacity: float = Field(gt=0, allow_inf_nan=False)
    speed: float = Field(default=35, gt=0, le=150)
    stops: list[Stop] = Field(min_length=1, max_length=250)

    @model_validator(mode="after")
    def validate_stops(self):
        lookup = {stop.id: stop for stop in self.stops}
        if len(lookup) != len(self.stops):
            raise ValueError("Stop IDs must be unique")
        for stop in self.stops:
            if stop.latest < stop.earliest:
                raise ValueError("Invalid delivery window")
            seen = {stop.id}
            current = stop
            while current.after:
                if current.after in seen or current.after not in lookup:
                    raise ValueError("Invalid stop dependency")
                seen.add(current.after)
                current = lookup[current.after]
        return self


def distance(a: Point, b: Point) -> float:
    x, y = radians(a.lat), radians(b.lat)
    delta = radians(b.lon - a.lon)
    h = sin((y - x) / 2) ** 2 + cos(x) * cos(y) * sin(delta / 2) ** 2
    return 12742 * asin(sqrt(min(1, h)))


def optimize(plan: Plan) -> dict:
    pending = {stop.id: stop for stop in plan.stops}
    current = plan.depot
    load = elapsed = km = 0.0
    sequence = []
    while pending:
        candidates = []
        for stop in pending.values():
            leg = distance(current, stop)
            arrival = max(stop.earliest, elapsed + leg / plan.speed * 60)
            next_load = load + stop.load_delta
            if stop.after in pending or not 0 <= next_load <= plan.capacity:
                continue
            if arrival > stop.latest:
                continue
            candidates.append((-stop.priority, leg, stop.id, arrival, next_load))
        if not candidates:
            break
        _, leg, stop_id, elapsed, load = min(candidates)
        current = pending.pop(stop_id)
        km += leg
        sequence.append({
            "id": stop_id, "lat": current.lat, "lon": current.lon,
            "arrival_min": round(elapsed, 2), "load_kg": round(load, 2),
        })
    return {
        "feasible": not pending, "stops": sequence, "distance_km": round(km, 2),
        "duration_min": round(elapsed, 2),
        "unassigned": [{"id": key, "reason": "capacity, dependency or time window"} for key in pending],
    }

