import json, asyncio, os, time, sqlite3
from datetime import datetime, timezone
from secrets import token_urlsafe
from typing import Dict, List, Any, Optional
from uuid import uuid4

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.models.schemas import (
    Priority, ServiceStatus, VehicleStatus, Coordinates,
    RequestCreate, AssignmentCreate, RejectBody, LocationUpdate, IncidentCreate,
    NewSolicitudRequest, AssignRequest, AnomaliaRequest, RouteSelectRequest,
    RejectCrewRequest, CrewLocationRequest,
    CancelRequest, ReclassifyRequest, VehicleDamageRequest, BatchSimulateRequest
)
from backend.engine import DispatchEngine, OBJ, NM
from backend.database import get_db, init_db

# Initialize database schema
init_db()

app = FastAPI(
    title="Intelligent Ambulance Dispatch API · Grupo EMI - Falck",
    version="1.2.0",
    description="Unified API combining CAD Dispatch, Fleet Management, Crew App, and Patient Tracking.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = DispatchEngine()

def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def get_current_time_str() -> str:
    return time.strftime("%H:%M:%S")

# In-memory token cache for quick lookups
TOKEN_MAP: Dict[str, str] = {}

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: Dict[str, Any]):
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception:
                self.disconnect(connection)

manager = ConnectionManager()

def add_event_db(entity_type: str, entity_id: str, event_name: str, payload: Dict[str, Any] = None):
    conn = get_db()
    cur = conn.cursor()
    ts = now_iso()
    cur.execute("""
    INSERT INTO events (timestamp, entity_type, entity_id, event_name, payload_json)
    VALUES (?, ?, ?, ?, ?)
    """, (ts, entity_type, entity_id, event_name, json.dumps(payload or {})))
    
    # Also log to logs table
    cur.execute("INSERT INTO logs (message) VALUES (?)", (f"[{get_current_time_str()}] {event_name} ({entity_type}: {entity_id})",))
    conn.commit()
    conn.close()

def get_config(key: str, default: Any = None) -> Any:
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT value FROM config WHERE key = ?", (key,))
    row = cur.fetchone()
    conn.close()
    return row["value"] if row else default

def set_config(key: str, value: Any):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("INSERT OR REPLACE INTO config (key, value) VALUES (?, ?)", (key, str(value)))
    conn.commit()
    conn.close()

def load_scenario_db(scenario_id: str):
    seed = engine.data
    esc = next((e for e in seed["esc"] if e["id"] == scenario_id), seed["esc"][0])
    conn = get_db()
    cur = conn.cursor()

    set_config("current_scenario", esc["id"])
    set_config("clock_minutes", 0)
    set_config("manual_traffic", 1.0)
    set_config("reassignments", 0)

    cur.execute("DELETE FROM fleet")
    cur.execute("DELETE FROM solicitudes")
    cur.execute("DELETE FROM assignments")

    # Map capabilities per vehicle type
    cap_map = {
        "TAM": ["BASIC", "ADVANCED", "UCI"],
        "TAB": ["BASIC"],
        "VMD": ["DOCTOR_HOME"]
    }

    # Seed fleet
    for f in seed["fleet"]:
        if f[0] == scenario_id:
            mv_data = seed["mov"].get(f[1], {})
            z = f[5]
            coord = engine.zonas.get(z, {"lat": 6.25, "lon": -75.57})
            caps = cap_map.get(f[2], ["BASIC"])
            label = f"Ambulancia {f[1]}" if f[2] != "VMD" else f"Médico {f[1]}"
            cur.execute("""
            INSERT INTO fleet (id, label, t, b, estado, z, lib, nota, n, srv, cls, ck, ch, posLat, posLon, progress, routeType, anomalia, z0, capabilities_json, active_assignment)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                f[1], label, f[2], f[3], f[4], z, f[6], f[7] or "", 0, None, None,
                mv_data.get("ck", 3500), mv_data.get("ch", 52000),
                coord["lat"], coord["lon"], 0, "fastest", None, z, json.dumps(caps), None
            ))

    # Seed solicitudes
    sample_patients = [
        {"nombre": "Carlos Andrés Gómez", "edad": 58, "tel": "312 458 9210", "doc": "71.234.567", "dir": "Cra 43A # 18 Sur - 125, Apto 502", "barrio": "El Poblado", "mun": "Medellín"},
        {"nombre": "María Elena Restrepo", "edad": 72, "tel": "300 671 2234", "doc": "43.125.890", "dir": "Calle 48 # 65-14, Casa 2", "barrio": "Suramericana", "mun": "Medellín"},
        {"nombre": "Jorge Iván Uribe", "edad": 45, "tel": "315 890 1144", "doc": "98.765.432", "dir": "Diag 55 # 34-80, Torre 1", "barrio": "Niquía", "mun": "Bello"},
        {"nombre": "Luz Dary Montoya", "edad": 67, "tel": "311 234 5678", "doc": "32.456.789", "dir": "Cra 52 # 73-10", "barrio": "Aranjuez", "mun": "Medellín"},
        {"nombre": "Santiago Quintero", "edad": 29, "tel": "320 987 6543", "doc": "1.017.234.567", "dir": "Calle 10 Sur # 50FF - 20", "barrio": "Guayabal", "mun": "Medellín"},
        {"nombre": "Gloria Inés Ceballos", "edad": 81, "tel": "301 555 4321", "doc": "21.987.654", "dir": "Calle 33 # 78-45", "barrio": "Laureles", "mun": "Medellín"},
    ]

    for idx, s in enumerate(seed["sol"]):
        if s.get("e") == scenario_id:
            token = token_urlsafe(16)
            TOKEN_MAP[token] = s["id"]
            req_caps = ["ADVANCED"] if s.get("cls") == "01" else ["BASIC"]
            pat = sample_patients[idx % len(sample_patients)]
            cur.execute("""
            INSERT INTO solicitudes (
                id, e, caller_reference, min, hr, td, z, cls, motivo, disc, st, mv, eta, cost, 
                tripState, acceptedAt, startedAt, arrivedAt, anomaliaMsg, reassignedFrom, 
                routeSelected, routes_json, tracking_token, required_capabilities_json, active_assignment_id,
                canal, mun, ref, paciente_nombre, paciente_edad, paciente_telefono, paciente_documento, afiliacion, direccion_exacta, barrio
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                s["id"], scenario_id, s.get("id"), s.get("min", 0), 10, esc.get("td", "LUNES_A_VIERNES"),
                s.get("z"), s.get("cls"), s.get("motivo", ""), s.get("disc", ""),
                "PENDIENTE", None, None, None, "CREADO", None, None, None, None, None, "fastest", None,
                token, json.dumps(req_caps), None,
                "TELEFONO", pat["mun"], pat["dir"],
                pat["nombre"], pat["edad"], pat["tel"], pat["doc"], "EMI_FALCK", pat["dir"], pat["barrio"]
            ))

    conn.commit()
    conn.close()
    add_event_db("system", scenario_id, "SCENARIO_LOADED", {"scenario": scenario_id})

if not get_config("current_scenario"):
    load_scenario_db("ESC-01")

def query_full_state() -> Dict[str, Any]:
    conn = get_db()
    cur = conn.cursor()

    cur.execute("SELECT * FROM fleet")
    fleet_rows = cur.fetchall()
    fleet = {}
    for r in fleet_rows:
        d = dict(r)
        d["capabilities"] = json.loads(d["capabilities_json"]) if d.get("capabilities_json") else []
        fleet[d["id"]] = d

    cur.execute("SELECT * FROM solicitudes")
    sol_rows = cur.fetchall()
    solicitudes = []
    for r in sol_rows:
        d = dict(r)
        d["routes"] = json.loads(d["routes_json"]) if d.get("routes_json") else None
        d["required_capabilities"] = json.loads(d["required_capabilities_json"]) if d.get("required_capabilities_json") else []
        solicitudes.append(d)

    cur.execute("SELECT message FROM logs ORDER BY id DESC LIMIT 25")
    logs = [r["message"] for r in cur.fetchall()]
    logs.reverse()

    cur.execute("SELECT * FROM events ORDER BY id DESC LIMIT 30")
    events_list = []
    for r in cur.fetchall():
        ev = dict(r)
        ev["payload"] = json.loads(ev["payload_json"]) if ev.get("payload_json") else {}
        events_list.append(ev)
    events_list.reverse()

    current_scenario = get_config("current_scenario", "ESC-01")
    clock_minutes = int(get_config("clock_minutes", 0))
    manual_traffic = float(get_config("manual_traffic", 1.0))
    reassignments = int(get_config("reassignments", 0))

    conn.close()

    return {
        "current_scenario": current_scenario,
        "clock_minutes": clock_minutes,
        "manual_traffic": manual_traffic,
        "fleet": fleet,
        "solicitudes": solicitudes,
        "log": logs,
        "events": events_list,
        "reassignments": reassignments,
        "escenarios": engine.data["esc"],
        "zonas": engine.zonas,
        "bases": engine.data["bases"]
    }

# ==============================================================================
# CANONICAL IADTS API ENDPOINTS (intelligent-ambulance-dispatch contract)
# ==============================================================================

@app.get("/health")
def health():
    return {
        "status": "ok",
        "mode": "SIMULATION",
        "service": "Intelligent Ambulance Dispatch System",
        "organization": "Grupo EMI - Falck"
    }

@app.get("/vehicles")
def list_vehicles():
    state = query_full_state()
    res = []
    for m in state["fleet"].values():
        res.append({
            "id": m["id"],
            "label": m.get("label") or f"Móvil {m['id']}",
            "capabilities": m.get("capabilities", ["BASIC"]),
            "status": "AVAILABLE" if m["estado"] in ["DISPONIBLE", "RETORNANDO"] else "UNAVAILABLE" if m["estado"] == "FUERA_SERVICIO" else "ASSIGNED",
            "estado_emi": m["estado"],
            "location": {"latitude": m["posLat"], "longitude": m["posLon"]},
            "zone": m["z"],
            "active_assignment": m.get("active_assignment")
        })
    return res

@app.post("/requests", status_code=201)
async def create_request(req: RequestCreate):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) as count FROM solicitudes")
    cnt = cur.fetchone()["count"]
    req_id = f"REQ-{cnt + 1:04d}"
    token = token_urlsafe(16)
    TOKEN_MAP[token] = req_id

    # Find closest zone
    closest_zone = "Z-MED-10-01"
    min_dist = float("inf")
    for zk, zv in engine.zonas.items():
        d = ((zv["lat"] - req.location.latitude)**2 + (zv["lon"] - req.location.longitude)**2)
        if d < min_dist:
            min_dist = d
            closest_zone = zk

    cur_scen = get_config("current_scenario", "ESC-01")
    cur.execute("""
    INSERT INTO solicitudes (id, e, caller_reference, min, hr, td, z, cls, motivo, disc, st, mv, eta, cost, tripState, acceptedAt, startedAt, arrivedAt, anomaliaMsg, reassignedFrom, routeSelected, routes_json, tracking_token, required_capabilities_json, active_assignment_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        req_id, cur_scen, req.caller_reference, 0, 10, "LUNES_A_VIERNES", closest_zone, req.priority.value,
        req.notes or "Solicitud de asistencia", "", "PENDIENTE", None, None, None, "CREADO",
        None, None, None, None, None, "fastest", None, token, json.dumps(req.required_capabilities), None
    ))
    conn.commit()
    conn.close()

    add_event_db("request", req_id, "REQUEST_CREATED", {
        "caller_reference": req.caller_reference, "priority": req.priority.value, "zone": closest_zone
    })

    full_state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": full_state})

    return {
        "request": {
            "id": req_id,
            "caller_reference": req.caller_reference,
            "priority": req.priority.value,
            "status": "RECEIVED",
            "zone": closest_zone,
            "created_at": now_iso()
        },
        "tracking_url": f"/tracking/{token}",
        "tracking_token": token
    }

@app.get("/requests")
def list_requests():
    state = query_full_state()
    return state["solicitudes"]

@app.get("/requests/{request_id}")
def get_request(request_id: str):
    state = query_full_state()
    s = next((x for x in state["solicitudes"] if x["id"] == request_id), None)
    if not s:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")
    return s

@app.post("/requests/{request_id}/recommendations")
def request_recommendations(request_id: str):
    state = query_full_state()
    s = next((x for x in state["solicitudes"] if x["id"] == request_id), None)
    if not s:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")

    eval_res = engine.evaluate_fleet(s, state["fleet"], state["manual_traffic"])
    candidates = []
    for c in eval_res["rank"]:
        candidates.append({
            "vehicle_id": c["m"]["id"],
            "label": c["m"].get("label") or f"Ambulancia {c['m']['id']}",
            "type": c["m"]["t"],
            "eta_minutes": round(c["eta"], 1),
            "distance_straight_km": round(c["km"], 2),
            "cost_cop": round(c["cost"]),
            "meets_sla": c["meets"],
            "score": round(c["sc"], 3)
        })

    excluded = [{"vehicle_id": e["m"]["id"], "reason": e["w"]} for e in eval_res["excl"]]
    best_id = candidates[0]["vehicle_id"] if candidates else None

    return {
        "request_id": request_id,
        "priority": s["cls"],
        "recommended_vehicle_id": best_id,
        "is_lexicographic": eval_res["is_lexicographic"],
        "candidates": candidates,
        "excluded": excluded
    }

@app.post("/assignments", status_code=201)
async def create_assignment(payload: AssignmentCreate):
    state = query_full_state()
    s = next((x for x in state["solicitudes"] if x["id"] == payload.request_id), None)
    m = state["fleet"].get(payload.vehicle_id)
    if not s or not m:
        raise HTTPException(status_code=404, detail="Solicitud o vehículo no encontrado")

    asig_id = str(uuid4())
    routes = engine.calculate_routes(m["z"], s["z"], engine.get_traffic_factor(s["td"], s["hr"], state["manual_traffic"]))
    best_route = routes[0]

    conn = get_db()
    cur = conn.cursor()
    cur.execute("""
    INSERT INTO assignments (id, request_id, vehicle_id, status, created_at, incident_json)
    VALUES (?, ?, ?, ?, ?, ?)
    """, (asig_id, payload.request_id, payload.vehicle_id, "OFFERED", now_iso(), None))

    cur.execute("""
    UPDATE solicitudes
    SET st = 'ASIGNADO', tripState = 'PENDIENTE_ACEPTACION', mv = ?, eta = ?, cost = ?, routeSelected = 'fastest', routes_json = ?, active_assignment_id = ?
    WHERE id = ?
    """, (payload.vehicle_id, best_route["t"], best_route["km"] * m["ck"], json.dumps(routes), asig_id, payload.request_id))

    cur.execute("""
    UPDATE fleet
    SET estado = 'EN_RUTA', cls = ?, lib = ?, n = n + 1, srv = ?, progress = 0, anomalia = NULL, active_assignment = ?
    WHERE id = ?
    """, (s["cls"], int(best_route["t"] + 30), payload.request_id, asig_id, payload.vehicle_id))
    conn.commit()
    conn.close()

    add_event_db("assignment", asig_id, "ASSIGNMENT_OFFERED", {"vehicle_id": payload.vehicle_id, "request_id": payload.request_id})

    full_state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": full_state})

    return {
        "id": asig_id,
        "request_id": payload.request_id,
        "vehicle_id": payload.vehicle_id,
        "status": "OFFERED",
        "eta_minutes": best_route["t"],
        "created_at": now_iso()
    }

@app.post("/assignments/{assignment_id}/accept")
async def accept_assignment(assignment_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Asignación no encontrada")

    cur.execute("UPDATE assignments SET status = 'ACCEPTED' WHERE id = ?", (assignment_id,))
    cur.execute("UPDATE solicitudes SET tripState = 'ACEPTADO', acceptedAt = ? WHERE id = ?", (get_current_time_str(), row["request_id"]))
    conn.commit()
    conn.close()

    add_event_db("assignment", assignment_id, "ASSIGNMENT_ACCEPTED", {"vehicle_id": row["vehicle_id"]})
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "ACCEPTED", "assignment_id": assignment_id}

@app.post("/assignments/{assignment_id}/reject")
async def reject_assignment(assignment_id: str, payload: RejectBody):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Asignación no encontrada")

    cur.execute("UPDATE assignments SET status = 'REASSIGNMENT_REQUIRED' WHERE id = ?", (assignment_id,))
    cur.execute("""
    UPDATE solicitudes
    SET st = 'PENDIENTE', tripState = 'CREADO', mv = NULL, eta = NULL, active_assignment_id = NULL
    WHERE id = ?
    """, (row["request_id"],))
    cur.execute("UPDATE fleet SET estado = 'DISPONIBLE', active_assignment = NULL, srv = NULL WHERE id = ?", (row["vehicle_id"],))
    conn.commit()
    conn.close()

    add_event_db("assignment", assignment_id, "ASSIGNMENT_REJECTED", {"reason": payload.reason, "vehicle_id": row["vehicle_id"]})
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "REASSIGNMENT_REQUIRED", "message": "Asignación rechazada; devuelta a cola de despacho."}

@app.post("/assignments/{assignment_id}/start")
async def start_assignment(assignment_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Asignación no encontrada")

    cur.execute("UPDATE assignments SET status = 'EN_ROUTE' WHERE id = ?", (assignment_id,))
    cur.execute("UPDATE solicitudes SET tripState = 'EN_CAMINO', startedAt = ? WHERE id = ?", (get_current_time_str(), row["request_id"]))
    cur.execute("UPDATE fleet SET progress = 20, estado = 'EN_RUTA' WHERE id = ?", (row["vehicle_id"],))
    conn.commit()
    conn.close()

    add_event_db("assignment", assignment_id, "VEHICLE_EN_ROUTE", {"vehicle_id": row["vehicle_id"]})
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "EN_ROUTE", "assignment_id": assignment_id}

@app.post("/assignments/{assignment_id}/location")
async def update_location(assignment_id: str, payload: LocationUpdate):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Asignación no encontrada")

    cur.execute("""
    UPDATE fleet
    SET posLat = ?, posLon = ?
    WHERE id = ?
    """, (payload.location.latitude, payload.location.longitude, row["vehicle_id"]))
    conn.commit()
    conn.close()

    add_event_db("vehicle", row["vehicle_id"], "LOCATION_UPDATED", {
        "latitude": payload.location.latitude, "longitude": payload.location.longitude,
        "speed": payload.speed_kmh, "simulated": payload.simulated
    })
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "ok", "vehicle_id": row["vehicle_id"]}

@app.post("/assignments/{assignment_id}/arrive")
async def arrive_assignment(assignment_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Asignación no encontrada")

    cur.execute("UPDATE assignments SET status = 'ARRIVED' WHERE id = ?", (assignment_id,))
    cur.execute("UPDATE solicitudes SET tripState = 'EN_LUGAR', arrivedAt = ? WHERE id = ?", (get_current_time_str(), row["request_id"]))
    cur.execute("UPDATE fleet SET progress = 100, estado = 'EN_ATENCION' WHERE id = ?", (row["vehicle_id"],))
    conn.commit()
    conn.close()

    add_event_db("assignment", assignment_id, "VEHICLE_ARRIVED", {"vehicle_id": row["vehicle_id"]})
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "ARRIVED", "assignment_id": assignment_id}

@app.post("/assignments/{assignment_id}/complete")
async def complete_assignment(assignment_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Asignación no encontrada")

    cur.execute("UPDATE assignments SET status = 'COMPLETED' WHERE id = ?", (assignment_id,))
    cur.execute("UPDATE solicitudes SET st = 'ATENDIDO', tripState = 'COMPLETED' WHERE id = ?", (row["request_id"],))
    cur.execute("UPDATE fleet SET estado = 'DISPONIBLE', progress = 0, srv = NULL, active_assignment = NULL, anomalia = NULL WHERE id = ?", (row["vehicle_id"],))
    conn.commit()
    conn.close()

    add_event_db("assignment", assignment_id, "SERVICE_COMPLETED", {"vehicle_id": row["vehicle_id"], "request_id": row["request_id"]})
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "COMPLETED", "assignment_id": assignment_id}

@app.post("/assignments/{assignment_id}/incident")
async def incident_assignment(assignment_id: str, payload: IncidentCreate):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM assignments WHERE id = ?", (assignment_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Asignación no encontrada")

    new_st = "REASSIGNMENT_REQUIRED" if not payload.vehicle_can_continue else "INCIDENT"
    cur.execute("UPDATE assignments SET status = ?, incident_json = ? WHERE id = ?", (new_st, json.dumps(payload.model_dump()), assignment_id))
    cur.execute("UPDATE solicitudes SET tripState = 'ANOMALIA', anomaliaMsg = ? WHERE id = ?", (payload.description, row["request_id"]))
    if not payload.vehicle_can_continue:
        cur.execute("UPDATE fleet SET estado = 'FUERA_SERVICIO', anomalia = ? WHERE id = ?", (payload.description, row["vehicle_id"]))
    conn.commit()
    conn.close()

    add_event_db("assignment", assignment_id, "INCIDENT_REPORTED", payload.model_dump())
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": new_st, "dispatcher_alert": True, "reassignment_required": not payload.vehicle_can_continue}

@app.get("/tracking/{token}")
def public_tracking(token: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM solicitudes WHERE tracking_token = ?", (token,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Token de seguimiento no válido o expirado")

    sol = dict(row)
    cur.execute("SELECT * FROM fleet WHERE id = ?", (sol.get("mv"),))
    mv_row = cur.fetchone()
    conn.close()

    vehicle_info = None
    if mv_row:
        m = dict(mv_row)
        vehicle_info = {
            "id": m["id"],
            "label": m.get("label") or f"Móvil {m['id']}",
            "type": m["t"],
            "location": {"latitude": m["posLat"], "longitude": m["posLon"]},
            "progress": m["progress"],
            "estado": m["estado"]
        }

    return {
        "request_id": sol["id"],
        "priority": sol["cls"],
        "status": sol["tripState"],
        "eta_minutes": sol.get("eta"),
        "zone": sol["z"],
        "vehicle": vehicle_info,
        "anomalia": sol.get("anomaliaMsg")
    }

@app.get("/events")
def list_events():
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM events ORDER BY id DESC LIMIT 100")
    rows = cur.fetchall()
    conn.close()
    res = []
    for r in rows:
        d = dict(r)
        d["payload"] = json.loads(d["payload_json"]) if d.get("payload_json") else {}
        res.append(d)
    return res

# ==============================================================================
# CAD OPERATIONAL API ENDPOINTS (UI Bridge)
# ==============================================================================

@app.get("/api/state")
def get_state():
    return query_full_state()

@app.post("/api/scenario/{scenario_id}")
async def set_scenario(scenario_id: str):
    load_scenario_db(scenario_id)
    state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": state})
    return {"status": "ok", "scenario": scenario_id}

@app.post("/api/traffic")
async def update_traffic(factor: float):
    set_config("manual_traffic", factor)
    await manager.broadcast({"type": "TRAFFIC_UPDATE", "manual_traffic": factor})
    return {"status": "ok", "traffic": factor}

@app.get("/api/evaluate/{solicitud_id}")
def evaluate_solicitud(solicitud_id: str):
    state = query_full_state()
    s = next((x for x in state["solicitudes"] if x["id"] == solicitud_id), None)
    if not s:
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")

    eval_res = engine.evaluate_fleet(s, state["fleet"], state["manual_traffic"])

    conn = get_db()
    cur = conn.cursor()
    cur.execute("""
    INSERT INTO audit_decisions (solicitud_id, clasificacion, algoritmo, ranking_json)
    VALUES (?, ?, ?, ?)
    """, (
        solicitud_id, s.get("cls"),
        "LEXICOGRAFICO" if eval_res["is_lexicographic"] else "MULTICRITERIO_PONDERADO",
        json.dumps([{"m": c["m"]["id"], "eta": c["eta"], "cost": c["cost"], "sc": c["sc"]} for c in eval_res["rank"][:5]])
    ))
    conn.commit()
    conn.close()

    return eval_res

@app.post("/api/assign")
async def assign_solicitud_cad(req: AssignRequest):
    return await create_assignment(AssignmentCreate(request_id=req.solicitud_id, vehicle_id=req.movil_id))

@app.post("/api/crew/accept/{solicitud_id}")
async def crew_accept_cad(solicitud_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT active_assignment_id FROM solicitudes WHERE id = ?", (solicitud_id,))
    row = cur.fetchone()
    conn.close()
    if row and row["active_assignment_id"]:
        return await accept_assignment(row["active_assignment_id"])
    raise HTTPException(status_code=404, detail="Asignación activa no encontrada")

@app.post("/api/crew/start/{solicitud_id}")
async def crew_start_cad(solicitud_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT active_assignment_id FROM solicitudes WHERE id = ?", (solicitud_id,))
    row = cur.fetchone()
    conn.close()
    if row and row["active_assignment_id"]:
        return await start_assignment(row["active_assignment_id"])
    raise HTTPException(status_code=404, detail="Asignación activa no encontrada")

@app.post("/api/crew/arrive/{solicitud_id}")
async def crew_arrive_cad(solicitud_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT active_assignment_id FROM solicitudes WHERE id = ?", (solicitud_id,))
    row = cur.fetchone()
    conn.close()
    if row and row["active_assignment_id"]:
        return await arrive_assignment(row["active_assignment_id"])
    raise HTTPException(status_code=404, detail="Asignación activa no encontrada")

@app.post("/api/crew/complete/{solicitud_id}")
async def crew_complete_cad(solicitud_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT active_assignment_id FROM solicitudes WHERE id = ?", (solicitud_id,))
    row = cur.fetchone()
    conn.close()
    if row and row["active_assignment_id"]:
        return await complete_assignment(row["active_assignment_id"])
    raise HTTPException(status_code=404, detail="Asignación activa no encontrada")

@app.post("/api/crew/reject")
@app.post("/api/crew/reject/{solicitud_id}")
async def crew_reject_cad(solicitud_id: Optional[str] = None, req: Optional[RejectCrewRequest] = None):
    target_id = solicitud_id or (req.solicitud_id if req else None)
    if not target_id:
        raise HTTPException(status_code=400, detail="Falta ID de solicitud")
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT active_assignment_id FROM solicitudes WHERE id = ?", (target_id,))
    row = cur.fetchone()
    conn.close()
    if row and row["active_assignment_id"]:
        reason_txt = (req.reason if req and req.reason else "Rechazado por tripulación")
        return await reject_assignment(row["active_assignment_id"], RejectBody(reason=reason_txt))
    raise HTTPException(status_code=404, detail="Asignación activa no encontrada para rechazar")

@app.post("/api/crew/location")
async def crew_location_cad(payload: CrewLocationRequest):
    conn = get_db()
    cur = conn.cursor()
    if payload.progress is not None:
        cur.execute("UPDATE fleet SET posLat = ?, posLon = ?, progress = ? WHERE id = ?", 
                    (payload.lat, payload.lon, int(payload.progress), payload.vehicle_id))
    else:
        cur.execute("UPDATE fleet SET posLat = ?, posLon = ? WHERE id = ?", 
                    (payload.lat, payload.lon, payload.vehicle_id))
    conn.commit()
    conn.close()

    add_event_db("vehicle", payload.vehicle_id, "LOCATION_UPDATED", {
        "latitude": payload.lat, "longitude": payload.lon,
        "speed": payload.speed, "simulated": payload.simulated, "progress": payload.progress
    })
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "ok", "vehicle_id": payload.vehicle_id}

@app.post("/api/crew/anomalia")
async def crew_anomalia_cad(req: AnomaliaRequest):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT active_assignment_id FROM solicitudes WHERE id = ?", (req.solicitud_id,))
    row = cur.fetchone()
    conn.close()
    if row and row["active_assignment_id"]:
        return await incident_assignment(row["active_assignment_id"], IncidentCreate(
            incident_type="Falla / Incidente en desplazamiento",
            description=req.motivo,
            vehicle_can_continue=False
        ))
    raise HTTPException(status_code=404, detail="Asignación activa no encontrada")

@app.post("/api/crew/route")
async def crew_route_cad(req: RouteSelectRequest):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT routes_json, mv FROM solicitudes WHERE id = ?", (req.solicitud_id,))
    row = cur.fetchone()
    if not row or not row["routes_json"]:
        conn.close()
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")

    routes = json.loads(row["routes_json"])
    selected = next((r for r in routes if r["id"] == req.route_id), None)
    if not selected:
        conn.close()
        raise HTTPException(status_code=400, detail="Ruta no válida")

    cur.execute("UPDATE solicitudes SET routeSelected = ?, eta = ? WHERE id = ?", (req.route_id, selected["t"], req.solicitud_id))
    conn.commit()
    conn.close()

    add_event_db("solicitud", req.solicitud_id, "ROUTE_SELECTED", {"route_id": req.route_id, "eta": selected["t"]})
    await manager.broadcast({"type": "STATE_UPDATE", "data": query_full_state()})
    return {"status": "ok", "route": selected}

@app.get("/api/triage/protocols")
def get_triage_protocols():
    proto_file = "backend/data/triage_protocols.json"
    protocols = {"clf": [], "nt": {}, "mods": []}
    if os.path.exists(proto_file):
        with open(proto_file, "r", encoding="utf-8") as f:
            protocols = json.load(f)
    return {
        "clf": protocols.get("clf", []),
        "nt": protocols.get("nt", {}),
        "mods": protocols.get("mods", []),
        "zonas": engine.zonas,
        "obj": OBJ,
        "nm": NM
    }

@app.post("/api/solicitud/new")
async def create_solicitud_cad(req: NewSolicitudRequest):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) as count FROM solicitudes")
    cnt = cur.fetchone()["count"]
    req_id = f"SOL-{cnt + 1:03d}"
    token = token_urlsafe(16)
    TOKEN_MAP[token] = req_id

    cur_scen = get_config("current_scenario", "ESC-01")
    req_caps = req.required_capabilities or (["ADVANCED"] if req.cls == "01" else ["BASIC"])
    if req.cls in ["03", "06"]:
        req_caps = ["DOCTOR_HOME"]

    caller_ref = req.caller_reference or f"TEL-{int(time.time())%10000:04d}"
    zona_target = req.zona if req.zona in engine.zonas else "Z-MED-10-01"

    cur.execute("""
    INSERT INTO solicitudes (
        id, e, caller_reference, min, hr, td, z, cls, motivo, disc, st, mv, eta, cost, 
        tripState, acceptedAt, startedAt, arrivedAt, anomaliaMsg, reassignedFrom, 
        routeSelected, routes_json, tracking_token, required_capabilities_json, active_assignment_id,
        canal, mun, ref, paciente_nombre, paciente_edad, paciente_telefono, paciente_documento, afiliacion, direccion_exacta, barrio
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        req_id, cur_scen, caller_ref, req.min or 0, req.hr or 10, req.td or "LUNES_A_VIERNES",
        zona_target, req.cls, req.motivo, req.disc, "PENDIENTE", None, None, None,
        "CREADO", None, None, None, None, None, "fastest", None, token, json.dumps(req_caps), None,
        req.canal, req.mun, req.ref,
        req.paciente_nombre or "Paciente no identificado", req.paciente_edad or 45, req.paciente_telefono or "300 000 0000",
        req.paciente_documento or "CC-00000000", req.afiliacion or "EMI_FALCK", req.direccion_exacta or req.ref, req.barrio or req.mun
    ))
    conn.commit()
    conn.close()

    add_event_db("request", req_id, "REQUEST_CREATED", {
        "caller_reference": caller_ref, "priority": req.cls, "zone": zona_target, 
        "motivo": req.motivo, "disc": req.disc, "canal": req.canal,
        "paciente_nombre": req.paciente_nombre, "direccion": req.direccion_exacta
    })

    full_state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": full_state})

    return {
        "status": "ok",
        "solicitud_id": req_id,
        "tracking_url": f"/tracking/{token}",
        "tracking_token": token
    }

@app.post("/api/solicitud/cancel/{solicitud_id}")
async def cancel_solicitud_cad(solicitud_id: str, req: Optional[CancelRequest] = None):
    reason_text = req.reason if req and req.reason else "Desistimiento voluntario del usuario / Resuelto en sitio"
    cancelled_by = req.cancelled_by if req and req.cancelled_by else "DESPACHADOR_CAD"

    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM solicitudes WHERE id = ?", (solicitud_id,))
    sol = cur.fetchone()
    if not sol:
        conn.close()
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")

    sol_dict = dict(sol)
    assigned_mv = sol_dict.get("mv")
    active_asg_id = sol_dict.get("active_assignment_id")

    # If vehicle was assigned, free it immediately
    if assigned_mv:
        cur.execute("""
        UPDATE fleet 
        SET estado = 'DISPONIBLE', progress = 0, srv = NULL, active_assignment = NULL, anomalia = NULL 
        WHERE id = ?
        """, (assigned_mv,))

    if active_asg_id:
        cur.execute("UPDATE assignments SET status = 'CANCELLED' WHERE id = ?", (active_asg_id,))

    cur.execute("""
    UPDATE solicitudes 
    SET st = 'CANCELADO', tripState = 'CANCELLED', cancellation_reason = ?, cancellation_time = ? 
    WHERE id = ?
    """, (f"{cancelled_by}: {reason_text}", now_iso(), solicitud_id))

    conn.commit()
    conn.close()

    add_event_db("solicitud", solicitud_id, "SERVICE_CANCELLED", {
        "reason": reason_text,
        "cancelled_by": cancelled_by,
        "freed_vehicle": assigned_mv
    })

    full_state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": full_state})

    return {
        "status": "CANCELLED",
        "solicitud_id": solicitud_id,
        "vehicle_freed": assigned_mv,
        "reason": reason_text
    }

@app.post("/api/solicitud/reclassify")
async def reclassify_solicitud_cad(req: ReclassifyRequest):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM solicitudes WHERE id = ?", (req.solicitud_id,))
    row = cur.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Solicitud no encontrada")

    sol = dict(row)
    old_cls = sol["cls"]
    new_cls = req.new_cls

    assigned_mv = sol.get("mv")
    capability_mismatch = False
    alert_message = None

    if assigned_mv:
        cur.execute("SELECT * FROM fleet WHERE id = ?", (assigned_mv,))
        mv_row = cur.fetchone()
        if mv_row:
            mv = dict(mv_row)
            mv_type = mv["t"]
            if new_cls == "01" and mv_type in ["TAB", "VMD"]:
                capability_mismatch = True
                alert_message = f"ALERTA CLÍNICA: La solicitud escaló a P01 (Emergencia Vital), pero la móvil en camino es {mv_type} ({assigned_mv}). Requiere TAM Medicalizada."
            elif new_cls == "02" and mv_type == "VMD":
                capability_mismatch = True
                alert_message = f"ALERTA: Móvil asignada VMD ({assigned_mv}) puede ser insuficiente para P02 Urgencia Asistencial."

    history = []
    if sol.get("reclassification_history"):
        try:
            history = json.loads(sol["reclassification_history"])
        except Exception:
            pass
    history.append({
        "timestamp": now_iso(),
        "from": old_cls,
        "to": new_cls,
        "reason": req.reason,
        "en_route": bool(assigned_mv and sol.get("tripState") in ["EN_RUTA", "IN_PROGRESS", "ACCEPTED"])
    })

    new_motivo = req.new_motivo or sol.get("motivo")
    new_disc = req.new_disc or sol.get("disc")

    cur.execute("""
    UPDATE solicitudes 
    SET cls = ?, motivo = ?, disc = ?, reclassification_history = ? 
    WHERE id = ?
    """, (new_cls, new_motivo, new_disc, json.dumps(history), req.solicitud_id))

    conn.commit()
    conn.close()

    add_event_db("solicitud", req.solicitud_id, "URGENCY_RECLASSIFIED", {
        "from_cls": old_cls,
        "to_cls": new_cls,
        "reason": req.reason,
        "vehicle_id": assigned_mv,
        "capability_mismatch": capability_mismatch,
        "alert_message": alert_message
    })

    full_state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": full_state})

    return {
        "status": "RECLASSIFIED",
        "solicitud_id": req.solicitud_id,
        "from": old_cls,
        "to": new_cls,
        "capability_mismatch": capability_mismatch,
        "alert_message": alert_message
    }

@app.post("/api/solicitudes/batch-simulate")
async def batch_simulate_solicitudes(req: Optional[BatchSimulateRequest] = None):
    count = req.count if req else 5
    scenarios_motifs = [
        ("01", "Paro / colapso", "Sin pulso", "Z-MED-10-01", "Adulto colapsó súbitamente en vía pública"),
        ("01", "Dolor torácico", "Shock", "Z-MED-04", "Dolor opresivo, diaforesis fría e hipotensión"),
        ("02", "Déficit neurológico", "Déficit agudo con alteración", "Z-MED-07", "Hemiparesia derecha y habla traposa"),
        ("02", "Trauma / accidente", "Trauma craneoencefálico", "Z-MED-01", "Caída de altura con pérdida de conocimiento"),
        ("07", "Disnea en adulto", "Disnea moderada", "Z-MED-05", "Crisis asmática en tratamiento"),
        ("03", "Dolor abdominal", "Dolor localizado no agudo", "Z-MED-03", "Dolor epigástrico continuo"),
        ("06", "Fiebre / malestar", "Fiebre aislada sin signos de alarma", "Z-MED-08", "Síndrome viral 24 horas de evolución"),
        ("01", "Alergia", "Compromiso de vía aérea", "Z-MED-02", "Anafilaxia por picadura, estridor laríngeo")
    ]

    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) as count FROM solicitudes")
    current_cnt = cur.fetchone()["count"]

    cur_scen = get_config("current_scenario", "ESC-01")
    created_ids = []

    for i in range(count):
        cls_sample, mot_sample, disc_sample, zone_sample, ref_sample = scenarios_motifs[i % len(scenarios_motifs)]
        current_cnt += 1
        req_id = f"SOL-{current_cnt:03d}"
        token = token_urlsafe(16)
        TOKEN_MAP[token] = req_id

        req_caps = ["ADVANCED"] if cls_sample == "01" else ["DOCTOR_HOME"] if cls_sample in ["03", "06"] else ["BASIC"]

        names_sample = [
            ("Valentina Morales", 34, "314 555 1290", "1.020.345.678", "Cra 76 # 32B - 14", "Belén"),
            ("Guillermo Henao", 68, "310 888 4521", "70.123.456", "Calle 12 Sur # 50FF - 40", "Guayabal"),
            ("Ana Isabel Cano", 82, "316 444 7890", "32.111.222", "Calle 50A # 40 - 15", "Centro"),
            ("Esteban Rendón", 24, "318 222 3344", "1.152.333.444", "Cra 43 # 65 - 80", "Manrique"),
            ("Patricia Betancur", 51, "315 999 6655", "42.888.999", "Calle 35 # 80A - 25", "Laureles")
        ]
        p_info = names_sample[i % len(names_sample)]

        cur.execute("""
        INSERT INTO solicitudes (
            id, e, caller_reference, min, hr, td, z, cls, motivo, disc, st, mv, eta, cost, 
            tripState, acceptedAt, startedAt, arrivedAt, anomaliaMsg, reassignedFrom, 
            routeSelected, routes_json, tracking_token, required_capabilities_json, active_assignment_id,
            canal, mun, ref, paciente_nombre, paciente_edad, paciente_telefono, paciente_documento, afiliacion, direccion_exacta, barrio
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            req_id, cur_scen, f"OLEADA-123-#{i+1}", 0, 10, "LUNES_A_VIERNES",
            zone_sample, cls_sample, mot_sample, disc_sample, "PENDIENTE", None, None, None,
            "CREADO", None, None, None, None, None, "fastest", None, token, json.dumps(req_caps), None,
            "TELEFONO", "Medellín", ref_sample,
            p_info[0], p_info[1], p_info[2], p_info[3], "EMI_FALCK", p_info[4], p_info[5]
        ))
        created_ids.append(req_id)

    conn.commit()
    conn.close()

    add_event_db("system", f"BATCH-{count}", "BATCH_SOLICITUDES_GENERATED", {
        "count": count,
        "created_ids": created_ids
    })

    full_state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": full_state})

    return {"status": "ok", "generated_count": count, "ids": created_ids}

@app.post("/api/crew/vehicle-damage")
async def report_vehicle_damage(req: VehicleDamageRequest):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT * FROM fleet WHERE id = ?", (req.vehicle_id,))
    mv_row = cur.fetchone()
    if not mv_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Móvil no encontrado")

    cur.execute("SELECT * FROM solicitudes WHERE mv = ? AND st = 'ASIGNADO'", (req.vehicle_id,))
    sol_row = cur.fetchone()

    cur.execute("""
    UPDATE fleet 
    SET estado = 'FUERA_SERVICIO', anomalia = ?, damage_report = ? 
    WHERE id = ?
    """, (
        f"Daño ({req.damage_type}): {req.description}",
        json.dumps(req.model_dump()),
        req.vehicle_id
    ))

    sol_id = None
    if sol_row:
        sol_id = sol_row["id"]
        cur.execute("""
        UPDATE solicitudes 
        SET tripState = 'ANOMALIA', anomaliaMsg = ? 
        WHERE id = ?
        """, (f"Móvil {req.vehicle_id} sufrió daño en traslado ({req.damage_type}): {req.description}", sol_id))

    conn.commit()
    conn.close()

    add_event_db("vehicle", req.vehicle_id, "VEHICLE_DAMAGE_INCIDENT", req.model_dump())

    full_state = query_full_state()
    await manager.broadcast({"type": "STATE_UPDATE", "data": full_state})

    return {
        "status": "DAMAGED_OUT_OF_SERVICE",
        "vehicle_id": req.vehicle_id,
        "affected_solicitud": sol_id,
        "requires_reassignment": bool(sol_id)
    }

@app.post("/api/dispatch-to-vehicle/{vehicle_id}")
async def dispatch_to_vehicle(vehicle_id: str):
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT id FROM solicitudes WHERE st = 'PENDIENTE' ORDER BY cls ASC, id ASC LIMIT 1")
    row = cur.fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=400, detail="No hay solicitudes pendientes en cola")
    return await create_assignment(AssignmentCreate(request_id=row["id"], vehicle_id=vehicle_id))

@app.post("/api/auto-dispatch")
async def auto_dispatch_all():
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT id FROM solicitudes WHERE st = 'PENDIENTE' ORDER BY cls ASC, id ASC")
    pendings = cur.fetchall()
    conn.close()

    assigned_count = 0
    for p in pendings:
        st = query_full_state()
        s = next((x for x in st["solicitudes"] if x["id"] == p["id"]), None)
        if not s:
            continue
        eval_res = engine.evaluate_fleet(s, st["fleet"], st["manual_traffic"])
        if eval_res["rank"] and len(eval_res["rank"]) > 0:
            best_m = eval_res["rank"][0]["m"]["id"]
            await create_assignment(AssignmentCreate(request_id=s["id"], vehicle_id=best_m))
            assigned_count += 1

    return {"status": "ok", "assigned": assigned_count}

# WEBSOCKET REALTIME CHANNEL
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        await websocket.send_json({"type": "INIT", "data": query_full_state()})
        while True:
            await websocket.receive_text()
            await websocket.send_json({"type": "PONG"})
    except WebSocketDisconnect:
        manager.disconnect(websocket)

# Mount Static Frontend
if os.path.exists("dist"):
    app.mount("/", StaticFiles(directory="dist", html=True), name="static")
elif os.path.exists("ambulance-dispatch-mvp"):
    app.mount("/", StaticFiles(directory="ambulance-dispatch-mvp", html=True), name="static")
