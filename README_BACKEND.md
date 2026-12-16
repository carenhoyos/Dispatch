# Instrucciones de Ejecución del Backend & API

Este proyecto cuenta con un **Backend desacoplado en FastAPI con persistencia SQLite real**, WebSocket y API REST.

### 1. Iniciar el Servidor en Puerto Seguro (8055 por defecto)
```bash
python3 run_server.py
```
O especificando cualquier otro puerto que prefieras (evitando colisiones):
```bash
python3 run_server.py 8090
```
O con `uvicorn`:
```bash
uvicorn backend.main:app --host 127.0.0.1 --port 8055 --reload
```

### 2. Acceso a las Interfaces
- **Aplicación Web**: [http://127.0.0.1:8055/](http://127.0.0.1:8055/)
- **Swagger OpenAPI**: [http://127.0.0.1:8055/docs](http://127.0.0.1:8055/docs)
- **ReDoc**: [http://127.0.0.1:8055/redoc](http://127.0.0.1:8055/redoc)

### 3. Persistencia Real en Base de Datos
Toda la flota, solicitudes, reasignaciones y bitácoras se guardan en `backend/data/dispatch.db`. Cada evaluación algorítmica genera un registro en la tabla `audit_decisions` para trazabilidad clínica y operativa.
