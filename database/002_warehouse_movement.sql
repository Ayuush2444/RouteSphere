CREATE TABLE warehouse_movements(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 shipment_id integer NOT NULL REFERENCES shipments,
 warehouse_id integer NOT NULL REFERENCES warehouses,
 actor_id integer NOT NULL REFERENCES users,
 kind text NOT NULL CHECK(kind IN ('receive','load','unload','handover')),
 delta smallint NOT NULL CHECK(delta IN (-1,1)),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(shipment_id,kind)
);
CREATE INDEX warehouse_movements_balance ON warehouse_movements(warehouse_id,shipment_id);
CREATE VIEW warehouse_inventory AS
SELECT w.warehouse_id,w.shipment_id,s.tracking,s.status,sum(w.delta)::integer AS units_on_hand,
 sum(w.delta)::integer*(SELECT COALESCE(sum(i.quantity),0) FROM shipment_items i WHERE i.shipment_id=w.shipment_id) AS package_count
FROM warehouse_movements w JOIN shipments s ON s.id=w.shipment_id
GROUP BY w.warehouse_id,w.shipment_id,s.tracking,s.status HAVING sum(w.delta)>0;
