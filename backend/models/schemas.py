from __future__ import annotations
from enum import Enum
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

class Priority(str, Enum):
    EMERGENCY = "01"
    URGENCY = "02"
    PRIORITIZED = "07"
    CONSULTATION = "03"
    NON_URGENT = "06"

class ServiceStatus(str, Enum):
    RECEIVED = "RECEIVED"
    PENDING_ASSIGNMENT = "PENDING_ASSIGNMENT"
    OFFERED = "OFFERED"
    ACCEPTED = "ACCEPTED"
    EN_ROUTE = "EN_ROUTE"
    ARRIVED = "ARRIVED"
    INCIDENT = "INCIDENT"
    REASSIGNMENT_REQUIRED = "REASSIGNMENT_REQUIRED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"

class VehicleStatus(str, Enum):
    AVAILABLE = "AVAILABLE"
    OFFERED = "OFFERED"
    ASSIGNED = "ASSIGNED"
    EN_ROUTE = "EN_ROUTE"
    UNAVAILABLE = "UNAVAILABLE"

class Coordinates(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)

class RequestCreate(BaseModel):
    caller_reference: str = Field(min_length=1, max_length=80)
    priority: Priority
    location: Coordinates
    required_capabilities: list[str] = Field(default_factory=list)
    notes: Optional[str] = Field(default=None, max_length=500)

class AssignmentCreate(BaseModel):
    request_id: str
    vehicle_id: str

class RejectBody(BaseModel):
    reason: str = Field(min_length=3, max_length=300)

class LocationUpdate(BaseModel):
    location: Coordinates
    speed_kmh: Optional[float] = Field(default=0.0, ge=0, le=200)
    heading_deg: Optional[float] = Field(default=0.0, ge=0, le=360)
    simulated: bool = True

class IncidentCreate(BaseModel):
    incident_type: str = Field(min_length=3, max_length=60)
    description: str = Field(min_length=5, max_length=500)
    vehicle_can_continue: bool = False

class RouteOption(BaseModel):
    id: str
    name: str
    t: float
    km: float
    desc: str
    tag: str

class Movil(BaseModel):
    id: str
    label: Optional[str] = None
    t: str # TAM, TAB, VMD
    b: str # Base
    estado: str
    z: str
    lib: int = 0
    nota: Optional[str] = ""
    n: int = 0
    srv: Optional[str] = None
    cls: Optional[str] = None
    ck: float = 0.0
    ch: float = 0.0
    posLat: float = 6.25
    posLon: float = -75.57
    progress: int = 0
    routeType: str = "fastest"
    anomalia: Optional[str] = None
    capabilities: List[str] = Field(default_factory=list)

class Solicitud(BaseModel):
    id: str
    e: str
    min: int = 0
    hr: int = 10
    td: str = "LUNES_A_VIERNES"
    z: str
    cls: str
    motivo: Optional[str] = ""
    disc: Optional[str] = ""
    st: str = "PENDIENTE"
    mv: Optional[str] = None
    eta: Optional[float] = None
    cost: Optional[float] = None
    tripState: str = "CREADO"
    acceptedAt: Optional[str] = None
    startedAt: Optional[str] = None
    arrivedAt: Optional[str] = None
    anomaliaMsg: Optional[str] = None
    reassignedFrom: Optional[str] = None
    routeSelected: str = "fastest"
    routes: Optional[List[RouteOption]] = None
    tracking_token: Optional[str] = None

class NewSolicitudRequest(BaseModel):
    canal: str = "TELEFONO"
    caller_reference: Optional[str] = None
    paciente_nombre: Optional[str] = "Paciente no identificado"
    paciente_edad: Optional[int] = None
    paciente_telefono: Optional[str] = None
    paciente_documento: Optional[str] = None
    afiliacion: Optional[str] = "EMI_FALCK"
    direccion_exacta: Optional[str] = None
    barrio: Optional[str] = None
    mun: str
    zona: str
    ref: Optional[str] = ""
    motivo: str
    disc: str
    mods: List[int] = []
    cls: str
    tm: str = "auto"
    hr: Optional[int] = None
    td: Optional[str] = None
    min: Optional[int] = 0
    required_capabilities: List[str] = Field(default_factory=list)

class AssignRequest(BaseModel):
    solicitud_id: str
    movil_id: str
    eta: float
    cost: float

class AnomaliaRequest(BaseModel):
    solicitud_id: str
    motivo: str

class RouteSelectRequest(BaseModel):
    solicitud_id: str
    route_id: str

class RejectCrewRequest(BaseModel):
    solicitud_id: Optional[str] = None
    reason: Optional[str] = "Rechazado por tripulación"

class CrewLocationRequest(BaseModel):
    vehicle_id: str
    lat: float
    lon: float
    speed: Optional[float] = 45.0
    progress: Optional[float] = None
    simulated: Optional[bool] = True

class CancelRequest(BaseModel):
    solicitud_id: Optional[str] = None
    reason: str = Field(default="Desistimiento o resolución en sitio", min_length=3, max_length=200)
    details: Optional[str] = None
    cancelled_by: Optional[str] = "DESPACHADOR_CAD"

class ReclassifyRequest(BaseModel):
    solicitud_id: str
    new_cls: str
    reason: str = Field(min_length=3, max_length=300)
    new_motivo: Optional[str] = None
    new_disc: Optional[str] = None

class VehicleDamageRequest(BaseModel):
    vehicle_id: str
    damage_type: str = Field(default="Falla mecánica grave", min_length=3, max_length=100)
    severity: str = Field(default="GRAVE_INMOVILIZADO")
    description: str = Field(min_length=3, max_length=500)
    requires_tow: bool = False
    patient_on_board: bool = False
    location_note: Optional[str] = None

class BatchSimulateRequest(BaseModel):
    count: int = Field(default=5, ge=1, le=20)

