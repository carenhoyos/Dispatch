# Sistema Inteligente de Despacho y Asistencia de Ambulancias
### Grupo EMI · FALCK

Plataforma integral y unificada de despacho inteligente de emergencias médicas, navegación en ruta con tráfico vehicular en tiempo real (estilo Waze), seguimiento satelital para el paciente (estilo Uber) y auditoría operativa continua.

---

## 🎨 Identidad Institucional y Paleta de Colores
Diseñada con la paleta oficial de **Grupo EMI - FALCK**:
- **Blanco Puro (`#FFFFFF`)** y Gris Suave (`#F8F9FA`): Fondos predeterminados, tarjetas y contraste de alta visibilidad clínica.
- **Rojo Falck (`#FE1E2E`)**: Balizas de emergencia, códigos de prioridad P01, botones principales, rutas activas y trazabilidad de ambulancias.
- **Gris Pizarra (`#717171` / `#1A1D20`)**: Tipografía ejecutiva, marcas institucionales y separadores.

---

## 🚀 Módulos del Sistema

1. **Centro de Despacho CAD (Computer-Aided Dispatch):**
   - Clasificación y triaje Manchester (P01 Emergencia Vital, P02 Urgencia, P07 Priorizada, P03 Consulta, P06 No urgente).
   - Motor de recomendación lexicográfico con cálculo de ETA, costos operativos (`ck`), tiempos de servicio y balance de carga de flota.
   - Creación de nuevas llamadas, reasignación automática ante incidentes y métricas KPI en tiempo real.

2. **App de Tripulación y Conductor (Experiencia Waze):**
   - Mapa GPS interactivo permanente con capas viales y de tráfico en tiempo real.
   - Botón de simulación inmediata de despacho para pruebas asistenciales de punta a punta.
   - Alternativas dinámicas de rutas según congestión vial.
   - **Simulación de conducción GPS en vivo**: animación fluida del desplazamiento de la unidad reduciendo el ETA en tiempo real.
   - Reporte de novedades/incidentes en ruta con desvío y reasignación automática inmediata.

3. **Portal de Seguimiento para el Paciente (Experiencia Uber):**
   - Visualización satelital de la ambulancia asignada aproximándose a la ubicación de la emergencia.
   - Tarjeta de la unidad médica, tripulación y cuenta regresiva de ETA.
   - Flujo asistencial de 5 estados: *Solicitud Recibida → Móvil Asignado → En Desplazamiento → Arribo a la Escena → Asistencia Completada*.
   - Generación y copiado de enlaces de tracking públicos seguros con tokens cifrados.

4. **Monitoreo Satelital de Flota:**
   - Mapa interactivo de toda el área metropolitana de Medellín con zonas operativas (`Z-MED-01` a `Z-MED-10`), bases fijas (`BAS-01` a `BAS-03`) y ambulancias (`TAM`, `TAB`, `VMD`).

5. **Auditoría, Trazabilidad y Eventos:**
   - Registro cronológico inmutable de cada decisión de asignación, cambio de estado, telemetría de ubicación y resolución de incidentes.

---

## 🛠️ Requisitos e Instalación

### Requisitos Previos:
- Python 3.9+
- Node.js 18+ (opcional para desarrollo de frontend; el bundle compilado ya está incluido y listo para producción)

### 1. Inicio Rápido (Servidor Unificado):
El proyecto se ejecuta en un solo comando sirviendo tanto la API REST/WebSocket como la aplicación web React compilada:

```bash
# Dar permisos de ejecución e iniciar
./start.sh
```

O directamente mediante Python:
```bash
pip install -r requirements.txt
python3 run_server.py 8055
```

Acceso en el navegador:
- **Aplicación Web:** [http://127.0.0.1:8055/](http://127.0.0.1:8055/)
- **Documentación Swagger / OpenAPI:** [http://127.0.0.1:8055/docs](http://127.0.0.1:8055/docs)
- **Canal WebSocket en Vivo:** `ws://127.0.0.1:8055/ws`

### 2. Ejecutar Pruebas Automatizadas:
```bash
pytest backend/tests/test_api.py -v
```

### 3. Desarrollo Frontend (Modo Vite con Hot Reload):
```bash
npm install
npm run dev
```

Para generar una nueva compilación de producción:
```bash
npm run build
```

---

## 📁 Estructura del Proyecto

```text
intelligent-ambulance-dispatch/
├── backend/
│   ├── data/                 # Base de datos persistente SQLite (dispatch.db)
│   ├── models/               # Modelos de datos Pydantic y validaciones
│   ├── tests/                # Suite de pruebas unitarias pytest
│   ├── database.py           # Gestor de base de datos SQLite y migraciones
│   ├── engine.py             # Algoritmo de despacho y evaluación lexicográfica
│   └── main.py               # Servidor FastAPI, WebSockets y endpoints REST
├── src/                      # Código fuente React (Componentes, Vistas, Estilos)
│   ├── components/
│   │   ├── DespachoView.jsx   # Vista de Centro de Despacho CAD
│   │   ├── TripulacionView.jsx# App de Conductor con Waze y simulación GPS
│   │   ├── UsuarioView.jsx    # Portal de Tracking de Paciente estilo Uber
│   │   ├── MapaView.jsx       # Mapa general de Flota y Tráfico
│   │   ├── EventsView.jsx     # Auditoría de eventos y logs
│   │   ├── Header.jsx         # Encabezado institucional emi FALCK
│   │   └── KpiBar.jsx         # Barra de métricas operativas en vivo
│   ├── services/api.js        # Cliente REST y suscripción a WebSockets
│   ├── App.jsx                # Componente principal con contenedor responsivo PWA
│   └── main.jsx               # Punto de entrada React
├── dist/                     # Bundle optimizado listo para producción
├── public/                   # Logotipo oficial emi FALCK y recursos estáticos
├── run_server.py             # Launcher principal del servidor Python
├── start.sh                  # Script bash de inicio automático
├── requirements.txt          # Dependencias de Python
└── package.json              # Dependencias de Node.js / React
```

---

## 🔒 Seguridad y Persistencia
- **Base de datos SQLite persistente:** `backend/data/dispatch.db`.
- **Zero API Key Friction:** La visualización de mapas y tráfico vial funciona de manera nativa e inmediata sin requerir configuración manual de claves por parte del usuario final.
- **Canal WebSocket:** Difusión en tiempo real de cambios de estado y telemetría a todas las pantallas conectadas.
