import sqlite3, json, os
from typing import Dict, List, Any, Optional

DB_PATH = os.environ.get("DB_PATH", "backend/data/dispatch.db")

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db(seed_path: str = "backend/data/seed_data.json"):
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = get_db()
    cur = conn.cursor()

    cur.execute("""
    CREATE TABLE IF NOT EXISTS config (
        key TEXT PRIMARY KEY,
        value TEXT
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS fleet (
        id TEXT PRIMARY KEY,
        label TEXT,
        t TEXT,
        b TEXT,
        estado TEXT,
        z TEXT,
        lib INTEGER,
        nota TEXT,
        n INTEGER DEFAULT 0,
        srv TEXT,
        cls TEXT,
        ck REAL,
        ch REAL,
        posLat REAL,
        posLon REAL,
        progress INTEGER DEFAULT 0,
        routeType TEXT DEFAULT 'fastest',
        anomalia TEXT,
        z0 TEXT,
        capabilities_json TEXT,
        active_assignment TEXT
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS solicitudes (
        id TEXT PRIMARY KEY,
        e TEXT,
        caller_reference TEXT,
        min INTEGER,
        hr INTEGER,
        td TEXT,
        z TEXT,
        cls TEXT,
        motivo TEXT,
        disc TEXT,
        st TEXT,
        mv TEXT,
        eta REAL,
        cost REAL,
        tripState TEXT,
        acceptedAt TEXT,
        startedAt TEXT,
        arrivedAt TEXT,
        anomaliaMsg TEXT,
        reassignedFrom TEXT,
        routeSelected TEXT DEFAULT 'fastest',
        routes_json TEXT,
        tracking_token TEXT UNIQUE,
        required_capabilities_json TEXT,
        active_assignment_id TEXT
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS assignments (
        id TEXT PRIMARY KEY,
        request_id TEXT,
        vehicle_id TEXT,
        status TEXT,
        created_at TEXT,
        incident_json TEXT
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT,
        entity_type TEXT,
        entity_id TEXT,
        event_name TEXT,
        payload_json TEXT
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        message TEXT
    );
    """)

    cur.execute("""
    CREATE TABLE IF NOT EXISTS audit_decisions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        solicitud_id TEXT,
        movil_id TEXT,
        clasificacion TEXT,
        algoritmo TEXT,
        eta REAL,
        cost REAL,
        ranking_json TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    """)

    # Safe column additions if table already exists
    def safe_add_col(table, col, defn):
        try:
            cur.execute(f"ALTER TABLE {table} ADD COLUMN {col} {defn}")
        except sqlite3.OperationalError:
            pass # column already exists

    safe_add_col("solicitudes", "cancellation_reason", "TEXT")
    safe_add_col("solicitudes", "cancellation_time", "TEXT")
    safe_add_col("solicitudes", "reclassification_history", "TEXT")
    safe_add_col("solicitudes", "canal", "TEXT DEFAULT 'TELEFONO'")
    safe_add_col("solicitudes", "mun", "TEXT")
    safe_add_col("solicitudes", "ref", "TEXT")
    safe_add_col("solicitudes", "paciente_nombre", "TEXT")
    safe_add_col("solicitudes", "paciente_edad", "INTEGER")
    safe_add_col("solicitudes", "paciente_telefono", "TEXT")
    safe_add_col("solicitudes", "paciente_documento", "TEXT")
    safe_add_col("solicitudes", "afiliacion", "TEXT DEFAULT 'EMI_FALCK'")
    safe_add_col("solicitudes", "direccion_exacta", "TEXT")
    safe_add_col("solicitudes", "barrio", "TEXT")
    safe_add_col("fleet", "damage_report", "TEXT")

    conn.commit()
    conn.close()

if __name__ == "__main__":
    init_db()
    print("Database schema successfully upgraded at", DB_PATH)
