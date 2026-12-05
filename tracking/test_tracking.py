import os
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from .main import app, db

client = TestClient(app)
KEY = os.environ.get("TRACKING_KEY", "test-only-key-" + "x" * 32)
HEADERS = {"x-service-key": KEY}


@pytest.fixture(autouse=True)
def key(monkeypatch):
    monkeypatch.setenv("TRACKING_KEY", KEY)


def event(**overrides):
    return {"event_id": str(uuid4()), "lat": 37.78, "lon": -122.42,
            "vehicle_id": 1, "occurred_at": datetime.now(UTC).isoformat(), **overrides}


@pytest.mark.parametrize("changes", [
    {"lat": 92}, {"lon": -181}, {"occurred_at": "last week"},
    {"occurred_at": "2038-09-01T00:00:00Z"},
    {"occurred_at": "2025-01-01T00:00:00"},
])
def test_invalid_gps(changes):
    response = client.post("/gps/validate", headers=HEADERS, json=event(**changes))
    assert response.status_code == 422


def test_tracking_requires_service_key():
    assert client.get("/fleet").status_code == 401


def test_valid_gps():
    assert client.post("/gps/validate", headers=HEADERS, json=event()).status_code == 200


@pytest.mark.skipif(not os.environ.get("DATABASE_URL"), reason="Requires local PostgreSQL")
def test_projection_capstone(tmp_path):
    with db() as conn:
        vehicle = conn.execute(
            "INSERT INTO vehicles(plate,type,capacity_kg) VALUES(%s,'test',2000) RETURNING id",
            ("TEST-" + str(uuid4()),),
        ).fetchone()["id"]
        shipment = conn.execute("""
            INSERT INTO shipments(tracking,customer_id,warehouse_id,sender,receiver,pickup,destination,
                weight_kg,volume_m3,priority,due_at,status)
            SELECT %s,customer_id,warehouse_id,sender,receiver,pickup,destination,weight_kg,volume_m3,
                priority,now()+interval '1 hour','in_transit' FROM shipments ORDER BY id LIMIT 1
            RETURNING id
        """, ("TEST-" + str(uuid4()),)).fetchone()["id"]
        conn.execute("""
            INSERT INTO assignments(shipment_id,vehicle_id,driver_id,request_key,started_at)
            SELECT %s,%s,d.user_id,%s,now() FROM drivers d
            WHERE NOT EXISTS (SELECT 1 FROM assignments a WHERE a.driver_id=d.user_id AND a.ended_at IS NULL)
            ORDER BY d.user_id LIMIT 1
        """, (shipment, vehicle, str(uuid4())))
    try:
        newer = event(vehicle_id=vehicle, shipment_id=shipment, lat=37.79)
        older = event(vehicle_id=vehicle, shipment_id=shipment, lat=37.70, occurred_at=(
            datetime.now(UTC) - timedelta(hours=2)).isoformat())
        results = [client.post("/gps", headers=HEADERS, json=e) for e in (newer, older, newer)]
        assert [r.status_code for r in results] == [200, 200, 200]
        assert [r.json() for r in results] == [
            {"duplicate": False, "projected": True},
            {"duplicate": False, "projected": False},
            {"duplicate": True, "projected": False},
        ]
        latest = client.get(f"/vehicles/{vehicle}/latest", headers=HEADERS).json()
        assert latest["event_id"] == newer["event_id"]
        with db() as conn:
            rows = conn.execute(
                "SELECT event_id,occurred_at,ingested_at FROM gps_events WHERE vehicle_id=%s",
                (vehicle,),
            ).fetchall()
            status = conn.execute("SELECT status FROM shipments WHERE id=%s", (shipment,)).fetchone()["status"]
        assert status == "in_transit"
        assert len(rows) == 2
        for row in rows:
            assert row["ingested_at"] >= row["occurred_at"]
        if output := os.environ.get("CAPSTONE_EVIDENCE"):
            import json
            from pathlib import Path
            path = Path(output)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps({
                "input": [newer, older, newer], "responses": [r.json() for r in results],
                "request_ids": [r.headers["x-request-id"] for r in results],
                "latest": latest, "history": rows, "shipment_status": status,
            }, indent=2, default=str), encoding="utf-8")
    finally:
        with db() as conn:
            conn.execute("DELETE FROM assignments WHERE shipment_id=%s", (shipment,))
            for table in ("latest_positions", "gps_events", "vehicles"):
                key = "id" if table == "vehicles" else "vehicle_id"
                conn.execute(f"DELETE FROM {table} WHERE {key}=%s", (vehicle,))
            conn.execute("DELETE FROM shipments WHERE id=%s", (shipment,))
