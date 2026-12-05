import json
import logging
import os
from datetime import UTC, datetime, timedelta
from hmac import compare_digest
from uuid import UUID, uuid4

import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from psycopg.rows import dict_row
from pydantic import AwareDatetime, Field, field_validator

from .optimizer import Plan, Point, distance, optimize

app = FastAPI(title="RouteSphere Tracking", version="1.0")
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("routesphere.tracking")


def db():
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=3)


def trusted(x_service_key: str = Header(default="")):
    key = os.environ.get("TRACKING_KEY", "")
    if len(key) < 32 or not compare_digest(key.encode(), x_service_key.encode()):
        raise HTTPException(401, "Internal service credentials required")


@app.middleware("http")
async def requests(request, call_next):
    key = request.headers.get("x-request-id", "")
    try:
        request_id = str(UUID(key))
    except ValueError:
        request_id = str(uuid4())
    try:
        response = await call_next(request)
    except (psycopg.Error, KeyError):
        response = JSONResponse(status_code=503, content={"detail": "Tracking storage unavailable"})
    response.headers["x-request-id"] = request_id
    log.info(json.dumps({"requestId": request_id, "method": request.method, "status": response.status_code}))
    return response


class Event(Point):
    event_id: UUID
    vehicle_id: int = Field(gt=0)
    shipment_id: int | None = Field(default=None, gt=0)
    occurred_at: AwareDatetime

    @field_validator("occurred_at")
    @classmethod
    def plausible(cls, value):
        now = datetime.now(UTC)
        if value > now + timedelta(minutes=2) or value.year < 2000:
            raise ValueError("Timestamp is outside the supported range")
        return value


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/ready")
def ready():
    with db() as conn:
        conn.execute("SELECT 1 FROM gps_events LIMIT 1")
    return {"status": "ready"}


@app.post("/gps/validate", dependencies=[Depends(trusted)])
def validate(event: Event):
    return {"valid": True, "event_id": event.event_id}


@app.post("/gps", dependencies=[Depends(trusted)])
def ingest(event: Event):
    values = event.model_dump()
    with db() as conn:
        if event.shipment_id is not None:
            active = conn.execute("""
                SELECT shipment_id FROM assignments
                WHERE shipment_id=%s AND vehicle_id=%s AND ended_at IS NULL
                FOR SHARE
            """, (event.shipment_id, event.vehicle_id)).fetchone()
            if not active:
                raise HTTPException(422, "Shipment and vehicle have no active assignment")
        try:
            inserted = conn.execute("""
                INSERT INTO gps_events(event_id,vehicle_id,shipment_id,lat,lon,occurred_at)
                VALUES (%(event_id)s,%(vehicle_id)s,%(shipment_id)s,%(lat)s,%(lon)s,%(occurred_at)s)
                ON CONFLICT(event_id) DO NOTHING RETURNING event_id
            """, values).fetchone()
        except psycopg.errors.ForeignKeyViolation as error:
            raise HTTPException(422, "Unknown vehicle or shipment") from error
        if not inserted:
            return {"duplicate": True, "projected": False}
        projected = conn.execute("""
            INSERT INTO latest_positions(vehicle_id,event_id,occurred_at)
            VALUES (%(vehicle_id)s,%(event_id)s,%(occurred_at)s)
            ON CONFLICT(vehicle_id) DO UPDATE SET event_id=EXCLUDED.event_id,occurred_at=EXCLUDED.occurred_at
            WHERE (latest_positions.occurred_at,latest_positions.event_id)
                < (EXCLUDED.occurred_at,EXCLUDED.event_id)
            RETURNING event_id
        """, values).fetchone()
        return {"duplicate": False, "projected": bool(projected)}


@app.get("/vehicles/{vehicle_id}/latest", dependencies=[Depends(trusted)])
def latest_vehicle(vehicle_id: int):
    with db() as conn:
        row = conn.execute("""
            SELECT g.* FROM latest_positions p JOIN gps_events g USING(event_id)
            WHERE p.vehicle_id=%s
        """, (vehicle_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "No position")
    return row


@app.get("/shipments/{shipment_id}/history", dependencies=[Depends(trusted)])
def history(shipment_id: int):
    with db() as conn:
        return conn.execute("""
            SELECT event_id,lat,lon,occurred_at,ingested_at FROM gps_events
            WHERE shipment_id=%s ORDER BY occurred_at DESC,event_id DESC LIMIT 100
        """, (shipment_id,)).fetchall()


@app.get("/shipments/{shipment_id}/latest", dependencies=[Depends(trusted)])
def latest_shipment(shipment_id: int):
    with db() as conn:
        return conn.execute("""
            SELECT lat,lon,occurred_at FROM gps_events WHERE shipment_id=%s
            ORDER BY occurred_at DESC,event_id DESC LIMIT 1
        """, (shipment_id,)).fetchone()


@app.get("/shipments/{shipment_id}/eta", dependencies=[Depends(trusted)])
def eta(shipment_id: int):
    position = latest_shipment(shipment_id)
    with db() as conn:
        destination = conn.execute("""
            SELECT lat,lon FROM shipment_stops WHERE shipment_id=%s AND kind='delivery'
        """, (shipment_id,)).fetchone()
    if not position or not destination:
        return {"eta": None, "reason": "Waiting for position or destination"}
    now = datetime.now(UTC)
    if now - position["occurred_at"] > timedelta(minutes=30):
        return {"eta": None, "reason": "Position is stale"}
    km = distance(Point(**position), Point(**destination))
    return {"eta": now + timedelta(hours=km / 35), "distance_km": round(km, 2), "speed_kmh": 35}


@app.get("/fleet", dependencies=[Depends(trusted)])
def fleet():
    with db() as conn:
        return conn.execute("""
            SELECT v.plate,v.status,p.vehicle_id,g.lat,g.lon,g.occurred_at
            FROM latest_positions p JOIN gps_events g USING(event_id)
            JOIN vehicles v ON v.id=p.vehicle_id ORDER BY v.plate
        """).fetchall()


@app.get("/fleet/analytics", dependencies=[Depends(trusted)])
def analytics():
    with db() as conn:
        return conn.execute("""
            SELECT count(*) AS tracked,
            count(*) FILTER (WHERE occurred_at < now()-interval '30 minutes') AS stale
            FROM latest_positions
        """).fetchone()


@app.post("/optimize", dependencies=[Depends(trusted)])
def optimize_route(plan: Plan):
    return optimize(plan)

