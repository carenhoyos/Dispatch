import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { 
  Truck, Check, X, Navigation, AlertTriangle, Flag, MapPin, 
  Radio, Compass, ShieldAlert, ArrowUpRight, Zap, RefreshCw, Layers,
  Play, Pause, Bell, PhoneCall, CheckCircle2, ChevronRight
} from 'lucide-react';
import { crewAction, dispatchToVehicle, autoDispatchAll, updateCrewLocation, assignSolicitud, reportVehicleDamage } from '../services/api';

// Professional Web Audio Dispatch Chime
function playDispatchChime() {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
    osc.frequency.exponentialRampToValueAtTime(1760, audioCtx.currentTime + 0.15); // A6
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.35);
  } catch (e) {
    // Audio context may require user gesture on some browsers
  }
}

export default function TripulacionView({ fleet = {}, solicitudes = [], activeMovilId, onSelectMovil, zonas = {}, darkMode = false, onRefresh }) {
  const fleetList = Object.values(fleet || {});
  const activeMovil = fleet[activeMovilId] || fleetList[0];
  
  // Find assigned request for this vehicle
  const assignedSol = (solicitudes || []).find(s => 
    s.mv === (activeMovil?.id) && (s.st === 'ASIGNADO' || s.tripState === 'ANOMALIA')
  );

  // List pending requests waiting in CAD
  const pendingSolicitudes = (solicitudes || []).filter(s => s.st === 'PENDIENTE');

  const [anomaliaOpen, setAnomaliaOpen] = useState(false);
  const [anomaliaMotivo, setAnomaliaMotivo] = useState('Colisión o siniestro vial con impacto en ruta');
  const [damageSeverity, setDamageSeverity] = useState('GRAVE_INMOVILIZADO');
  const [damageDetails, setDamageDetails] = useState('');
  const [requiresTow, setRequiresTow] = useState(true);
  const [patientOnBoard, setPatientOnBoard] = useState(false);
  const [useRealGps, setUseRealGps] = useState(false);
  const [realGpsPos, setRealGpsPos] = useState(null);
  const [dispatching, setDispatching] = useState(false);
  const [isSimulatingDrive, setIsSimulatingDrive] = useState(false);
  const [simStep, setSimStep] = useState(0);

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const routeLayerRef = useRef(null);
  const driveIntervalRef = useRef(null);

  // Sound chime when an assignment is offered
  const prevTripStateRef = useRef(null);
  useEffect(() => {
    if (assignedSol && assignedSol.tripState === 'PENDIENTE_ACEPTACION' && prevTripStateRef.current !== 'PENDIENTE_ACEPTACION') {
      playDispatchChime();
    }
    prevTripStateRef.current = assignedSol?.tripState;
  }, [assignedSol?.tripState]);

  // Real GPS Geolocation Watcher
  useEffect(() => {
    if (!useRealGps || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          speed: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 45,
          heading: pos.coords.heading || 0
        };
        setRealGpsPos(coords);
        if (activeMovil?.id) {
          updateCrewLocation({
            vehicle_id: activeMovil.id,
            lat: coords.lat,
            lon: coords.lon,
            speed: coords.speed,
            simulated: false
          }).catch(() => {});
        }
      },
      (err) => {
        console.warn('Geolocation warning:', err.message);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 2000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [useRealGps, activeMovil?.id]);

  // Driver action dispatcher
  const handleAction = async (action, payload = {}) => {
    if (!assignedSol) return;
    try {
      if (action === 'start') {
        setIsSimulatingDrive(true);
      } else if (action === 'arrive' || action === 'complete' || action === 'reject') {
        setIsSimulatingDrive(false);
      }
      await crewAction(action, assignedSol.id, payload);
      if (onRefresh) await onRefresh();
    } catch (e) {
      console.error(e);
      alert('Error en acción: ' + (e.message || e));
    }
  };

  const handleSelectRoute = async (routeId) => {
    if (!assignedSol) return;
    try {
      await crewAction('route', assignedSol.id, { route_id: routeId });
      if (onRefresh) await onRefresh();
    } catch (e) {}
  };

  const handleReportAnomalia = async () => {
    if (!activeMovil) return;
    try {
      setIsSimulatingDrive(false);
      await reportVehicleDamage({
        vehicle_id: activeMovil.id,
        damage_type: anomaliaMotivo,
        severity: damageSeverity,
        description: damageDetails ? `${anomaliaMotivo} — ${damageDetails}` : anomaliaMotivo,
        requires_tow: requiresTow,
        patient_on_board: patientOnBoard
      });
      setAnomaliaOpen(false);
      if (onRefresh) await onRefresh();
    } catch (e) {
      alert('Error reportando novedad/daño: ' + e.message);
    }
  };

  // Immediate dispatch simulation to current vehicle
  const handleSimulateDispatch = async () => {
    if (!activeMovil) return;
    setDispatching(true);
    try {
      await dispatchToVehicle(activeMovil.id);
      playDispatchChime();
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert(err.message || 'No fue posible asignar una llamada pendiente a este móvil.');
    } finally {
      setDispatching(false);
    }
  };

  // Dispatch specific request from pending list
  const handleTakePendingRequest = async (solId) => {
    if (!activeMovil) return;
    setDispatching(true);
    try {
      await assignSolicitud({
        solicitud_id: solId,
        movil_id: activeMovil.id,
        eta: 7.5,
        cost: 45000
      });
      playDispatchChime();
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error asignando servicio: ' + err.message);
    } finally {
      setDispatching(false);
    }
  };

  // Auto-dispatch all queue
  const handleAutoDispatch = async () => {
    setDispatching(true);
    try {
      await autoDispatchAll();
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error auto-despachando: ' + err.message);
    } finally {
      setDispatching(false);
    }
  };

  // Animated GPS driving simulation along route
  useEffect(() => {
    if (!isSimulatingDrive || !assignedSol || assignedSol.tripState !== 'EN_CAMINO') {
      if (driveIntervalRef.current) clearInterval(driveIntervalRef.current);
      return;
    }

    const startLat = activeMovil?.posLat || 6.2518;
    const startLon = activeMovil?.posLon || -75.5636;
    const destZone = zonas[assignedSol.z];
    const destLat = destZone?.lat || 6.2442;
    const destLon = destZone?.lon || -75.5732;

    driveIntervalRef.current = setInterval(() => {
      setSimStep((prev) => {
        const nextStep = prev + 1;
        const totalSteps = 8;
        const t = Math.min(nextStep / totalSteps, 1);
        
        // Linear interpolation with slight jitter for realism
        const currentLat = startLat + (destLat - startLat) * t + (Math.random() - 0.5) * 0.0005;
        const currentLon = startLon + (destLon - startLon) * t + (Math.random() - 0.5) * 0.0005;
        const progressPct = Math.round(t * 100);

        updateCrewLocation({
          vehicle_id: activeMovil.id,
          lat: currentLat,
          lon: currentLon,
          progress: progressPct,
          speed: 48,
          simulated: true
        }).catch(() => {});

        if (t >= 1) {
          setIsSimulatingDrive(false);
          clearInterval(driveIntervalRef.current);
        }
        return nextStep;
      });
    }, 1800);

    return () => {
      if (driveIntervalRef.current) clearInterval(driveIntervalRef.current);
    };
  }, [isSimulatingDrive, assignedSol?.tripState, activeMovil?.id, assignedSol?.z, zonas]);

  // Leaflet Map Initialization with Google Maps Traffic Tiles
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const defaultPos = [6.2518, -75.5636];
    const map = L.map(mapContainerRef.current, {
      center: defaultPos,
      zoom: 13,
      zoomControl: true,
      attributionControl: false
    });

    // Google Maps Traffic Tiles (fast, ultra-reliable, zero API key)
    L.tileLayer('https://mt1.google.com/vt/lyrs=m,traffic&x={x}&y={y}&z={z}', {
      maxZoom: 19,
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3']
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update Markers & Route Polyline
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current || !routeLayerRef.current) return;

    markersLayerRef.current.clearLayers();
    routeLayerRef.current.clearLayers();

    const origLat = useRealGps && realGpsPos ? realGpsPos.lat : (activeMovil?.posLat || 6.2518);
    const origLon = useRealGps && realGpsPos ? realGpsPos.lon : (activeMovil?.posLon || -75.5636);
    const origLatLng = [origLat, origLon];

    // Ambulance Marker
    const ambulanceIcon = L.divIcon({
      className: 'custom-ambulance-driver-icon',
      html: `
        <div style="background: #FE1E2E; color: white; width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 18px; border: 3px solid white; box-shadow: 0 4px 14px rgba(254,30,46,0.6); position: relative;">
          🚑
          <span style="position: absolute; inset: -3px; border-radius: 50%; border: 2.5px solid #FE1E2E; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    });

    const ambMarker = L.marker(origLatLng, { icon: ambulanceIcon });
    ambMarker.bindPopup(`<b>${activeMovil?.id || 'Móvil'}</b><br>Estado: <b>${activeMovil?.estado || 'DISPONIBLE'}</b><br>Base: ${activeMovil?.b || 'Central'}`);
    markersLayerRef.current.addLayer(ambMarker);

    if (assignedSol && zonas && zonas[assignedSol.z]) {
      const destZ = zonas[assignedSol.z];
      const destLatLng = [destZ.lat, destZ.lon];

      const patientIcon = L.divIcon({
        className: 'custom-patient-dest-icon',
        html: `
          <div style="background: #1A1D20; color: white; width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: bold; border: 3px solid #FE1E2E; box-shadow: 0 4px 12px rgba(0,0,0,0.4);">
            📍
          </div>
        `,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });

      const pMarker = L.marker(destLatLng, { icon: patientIcon });
      pMarker.bindPopup(`<b>Paciente ${assignedSol.id}</b><br>Zona: ${assignedSol.z} (${destZ.c})<br>Motivo: ${assignedSol.motivo}`);
      markersLayerRef.current.addLayer(pMarker);

      // Route polyline with Falck red
      const polyline = L.polyline([origLatLng, destLatLng], {
        color: '#FE1E2E',
        weight: 6,
        opacity: 0.95
      });
      routeLayerRef.current.addLayer(polyline);

      const bounds = L.latLngBounds([origLatLng, destLatLng]);
      mapInstanceRef.current.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    } else {
      mapInstanceRef.current.setView(origLatLng, 13);
    }

    setTimeout(() => {
      if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
    }, 150);
  }, [assignedSol, activeMovil, zonas, useRealGps, realGpsPos]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-20 md:pb-6">
      {/* Left Column: Driver Mobile Controls & Turn-by-Turn Card */}
      <div className="lg:col-span-5 space-y-3.5">
        
        {/* Unit Selector & Telemetry Bar */}
        <div className="p-4 rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-[#15181B] shadow-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FE1E2E]/10 flex items-center justify-center text-[#FE1E2E] shadow-sm">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black text-[#1A1D20] dark:text-zinc-100">
                  {activeMovil?.id || 'Móvil'}
                </span>
                <span className="text-[10px] font-bold text-[#717171] uppercase px-1.5 py-0.2 rounded bg-[#F4F5F7] dark:bg-zinc-800">
                  {activeMovil?.t || 'TAM'}
                </span>
              </div>
              <select
                value={activeMovil?.id}
                onChange={(e) => onSelectMovil(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#717171] cursor-pointer focus:outline-none"
              >
                {fleetList.map(m => {
                  const hasAssigned = (solicitudes || []).some(s => s.mv === m.id && s.st === 'ASIGNADO');
                  return (
                    <option key={m.id} value={m.id} className="text-zinc-900 dark:bg-zinc-900">
                      {m.id} ({m.estado}) {hasAssigned ? '🚨 CON ASISTENCIA' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Real / Simulated GPS Toggle */}
            <button
              onClick={() => setUseRealGps(!useRealGps)}
              className={`text-[10px] font-black px-2.5 py-1.5 rounded-xl border transition-colors flex items-center gap-1 ${
                useRealGps 
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40' 
                  : 'bg-[#F4F5F7] dark:bg-zinc-800 text-[#717171] border-[#E5E7EB]'
              }`}
              title="Alternar entre GPS Real del Navegador y Simulación CAD"
            >
              <Compass className={`w-3.5 h-3.5 ${useRealGps ? 'text-emerald-500 animate-spin' : ''}`} />
              <span>{useRealGps ? 'GPS Real' : 'GPS Sim'}</span>
            </button>

            <span className={`text-[10px] font-black uppercase px-2.5 py-1.5 rounded-xl ${
              activeMovil?.estado === 'DISPONIBLE' ? 'bg-emerald-50 text-emerald-600 border border-emerald-200' :
              activeMovil?.estado === 'EN_RUTA' ? 'bg-[#FE1E2E]/10 text-[#FE1E2E] border border-[#FE1E2E]/20' :
              'bg-zinc-100 text-[#717171]'
            }`}>
              {activeMovil?.estado || 'LIBRE'}
            </span>
          </div>
        </div>

        {/* ============================================================== */}
        {/* CASE 1: STANDBY / DISPONIBLE (NO CURRENT DISPATCH)            */}
        {/* ============================================================== */}
        {!assignedSol ? (
          <div className="space-y-3.5">
            {/* Standby Card with Direct Simulation Triggers */}
            <div className="p-6 rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-[#15181B] space-y-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#FE1E2E]/10 flex items-center justify-center text-2xl">
                  📡
                </div>
                <div>
                  <h3 className="text-base font-black text-[#1A1D20] dark:text-zinc-100">
                    En Base / Patrullaje Activo
                  </h3>
                  <p className="text-xs text-[#717171]">
                    Unidad posicionada en base <b>{activeMovil?.b}</b> (Zona {activeMovil?.z})
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F8F9FA] dark:bg-zinc-900 border border-[#E5E7EB] dark:border-zinc-800 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#717171]">Tipo de recurso:</span>
                  <b className="font-bold">{activeMovil?.t === 'TAM' ? 'Ambulancia Medicalizada TAM' : activeMovil?.t === 'TAB' ? 'Ambulancia Básica TAB' : 'Médico Domiciliario VMD'}</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#717171]">Servicios atendidos hoy:</span>
                  <b className="font-bold">{activeMovil?.n || 0} asistencias</b>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#717171]">Canal de Radio & CAD:</span>
                  <span className="text-emerald-600 font-bold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /> Conectado en Vivo (12ms)
                  </span>
                </div>
              </div>

              {/* Instant Simulation Action Buttons */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={handleSimulateDispatch}
                  disabled={dispatching}
                  className="w-full py-4 rounded-2xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer"
                >
                  <Zap className="w-4 h-4 fill-white" />
                  {dispatching ? 'Despachando...' : '🚨 SIMULAR DESPACHO INMEDIATO A ESTA UNIDAD'}
                </button>
                
                <button
                  onClick={handleAutoDispatch}
                  disabled={dispatching}
                  className="w-full py-2.5 rounded-xl border border-[#E5E7EB] dark:border-zinc-700 bg-[#F4F5F7] dark:bg-zinc-800 text-[#1A1D20] dark:text-zinc-200 text-xs font-bold hover:bg-zinc-200 transition-colors"
                >
                  ⚡ Despachar Toda la Cola de Despacho CAD ({pendingSolicitudes.length} en espera)
                </button>
              </div>
            </div>

            {/* Quick List of Pending Emergencies in CAD Queue */}
            {pendingSolicitudes.length > 0 && (
              <div className="p-4 rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-[#15181B] shadow-sm space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#1A1D20] dark:text-zinc-200 font-black">
                    Llamadas en Espera en CAD ({pendingSolicitudes.length})
                  </span>
                  <span className="text-[10px] text-[#717171]">Seleccionar para tomar</span>
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {pendingSolicitudes.slice(0, 4).map((sol) => (
                    <div 
                      key={sol.id} 
                      className="p-3 rounded-2xl border border-[#E5E7EB] dark:border-zinc-800 bg-[#F8F9FA] dark:bg-zinc-900/60 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-bold">
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#FE1E2E] text-white font-mono">
                            P{sol.cls}
                          </span>
                          <span className="font-mono text-zinc-900 dark:text-zinc-100">{sol.id}</span>
                          <span className="text-[#717171]">· {sol.z}</span>
                        </div>
                        <p className="text-[11px] text-[#717171] truncate max-w-[200px]">
                          {sol.motivo}
                        </p>
                      </div>
                      <button
                        onClick={() => handleTakePendingRequest(sol.id)}
                        disabled={dispatching}
                        className="px-3 py-1.5 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-[11px] font-black transition-all active:scale-95 whitespace-nowrap"
                      >
                        Tomar 🚨
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ============================================================== */
          /* CASE 2: ACTIVE DISPATCH (OFFERED, ACCEPTED, EN ROUTE, ON SCENE)*/
          /* ============================================================== */
          <div className="p-5 rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-[#15181B] shadow-md space-y-4">
            
            {/* Header of Assigned Service */}
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB] dark:border-zinc-800">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#FE1E2E] flex items-center gap-1">
                  <span>🚨 Asistencia Asignada</span>
                  <span className="px-1.5 py-0.2 rounded bg-[#FE1E2E] text-white text-[9px] font-mono">
                    Prioridad {assignedSol.cls}
                  </span>
                </span>
                <h3 className="text-lg font-black text-[#1A1D20] dark:text-zinc-50">{assignedSol.id}</h3>
              </div>
              <span className="text-xs font-black uppercase px-2.5 py-1 rounded-full bg-[#FE1E2E]/10 text-[#FE1E2E] border border-[#FE1E2E]/20">
                {assignedSol.tripState?.replace(/_/g, ' ')}
              </span>
            </div>

            {/* Waze-Style Turn-by-Turn Banner */}
            <div className="p-3.5 rounded-2xl bg-[#15181B] text-white flex items-center justify-between shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FE1E2E] flex items-center justify-center text-white shrink-0">
                  <ArrowUpRight className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs font-black flex items-center gap-1.5">
                    <span>En 200m avance por vía principal</span>
                  </div>
                  <div className="text-[11px] text-[#A1A1AA]">
                    Hacia {assignedSol.z} · Tráfico Google Maps en tiempo real
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xl font-black text-[#FE1E2E] font-mono leading-none">
                  {assignedSol.eta ? assignedSol.eta.toFixed(1) : '7.5'}
                </div>
                <div className="text-[10px] text-[#717171] uppercase font-bold">minutos</div>
              </div>
            </div>

            {/* Incident Alert Banner */}
            {assignedSol.tripState === 'ANOMALIA' && (
              <div className="p-4 rounded-2xl bg-[#FE1E2E]/10 border border-[#FE1E2E]/30 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-black text-[#FE1E2E]">
                  <ShieldAlert className="w-4 h-4" /> Incidencia Registrada en Ruta
                </div>
                <p className="text-zinc-800 dark:text-zinc-200">
                  "{assignedSol.anomaliaMsg}". El vehículo fue puesto fuera de servicio y el CAD reasignó la asistencia.
                </p>
              </div>
            )}

            {/* Reclassification en route alert */}
            {assignedSol.reclassification_history && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-amber-500/50 space-y-1 text-xs animate-pulse">
                <div className="flex items-center gap-2 font-black text-amber-600 dark:text-amber-400 text-sm">
                  <Zap className="w-5 h-5 text-amber-500" /> ¡ATENCIÓN: RECLASIFICACIÓN DE PRIORIDAD EN CAMINO!
                </div>
                <p className="font-bold text-zinc-900 dark:text-zinc-100">
                  La central CAD elevó la prioridad a <b>{assignedSol.cls}</b>. Active código rojo, balizas y sirenas sonoras inmediatamente.
                </p>
              </div>
            )}

            {/* Patient Details Breakdown */}
            <div className="p-4 rounded-2xl bg-[#F8F9FA] dark:bg-[#0C0E10] border border-[#E5E7EB] dark:border-zinc-800 space-y-2.5 text-xs">
              <div className="flex justify-between items-start pb-2 border-b border-zinc-200 dark:border-zinc-800">
                <div>
                  <span className="text-[10px] uppercase font-bold text-zinc-400">Paciente a Asistir</span>
                  <div className="font-black text-sm text-[#1A1D20] dark:text-zinc-50">
                    👤 {assignedSol.paciente_nombre || 'Paciente asignado'}
                    {assignedSol.paciente_edad ? ` · ${assignedSol.paciente_edad} años` : ''}
                  </div>
                </div>
                {assignedSol.paciente_telefono && (
                  <a
                    href={`tel:${assignedSol.paciente_telefono}`}
                    className="px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1"
                  >
                    <PhoneCall className="w-3 h-3" /> {assignedSol.paciente_telefono}
                  </a>
                )}
              </div>

              <div className="flex justify-between items-start pt-0.5">
                <span className="text-[#717171] font-semibold">Dirección Destino:</span>
                <div className="text-right">
                  <b className="text-[#FE1E2E] dark:text-rose-400 font-bold block">
                    📍 {assignedSol.direccion_exacta || `${assignedSol.z} (${zonas && zonas[assignedSol.z] ? zonas[assignedSol.z].c : ''})`}
                  </b>
                  <span className="text-[10px] text-zinc-400">
                    {assignedSol.barrio ? `${assignedSol.barrio}, ` : ''}{assignedSol.mun || 'Medellín'} (Zona {assignedSol.z})
                  </span>
                </div>
              </div>

              {assignedSol.ref && (
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-[#717171]">Referencia:</span>
                  <span className="italic text-zinc-600 dark:text-zinc-300">{assignedSol.ref}</span>
                </div>
              )}

              <div className="flex justify-between items-center pt-1 border-t border-zinc-200 dark:border-zinc-800">
                <span className="text-[#717171] font-semibold">Motivo Clínico:</span>
                <span className="font-bold text-[#1A1D20] dark:text-zinc-200">{assignedSol.motivo}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#717171] font-semibold">Discriminador:</span>
                <span className="text-[#717171] italic">{assignedSol.disc || 'Sin observaciones'}</span>
              </div>
            </div>

            {/* Dynamic Route Options Selector */}
            {assignedSol.routes && (assignedSol.tripState === 'ACEPTADO' || assignedSol.tripState === 'EN_CAMINO') && (
              <div className="pt-2 border-t border-[#E5E7EB] dark:border-zinc-800">
                <span className="text-xs font-black text-[#1A1D20] dark:text-zinc-200 block mb-2">
                  Seleccionar ruta según congestión:
                </span>
                <div className="space-y-2">
                  {assignedSol.routes.map(r => (
                    <div
                      key={r.id}
                      onClick={() => handleSelectRoute(r.id)}
                      className={`p-3 rounded-xl border text-xs cursor-pointer flex justify-between items-center transition-all ${
                        (assignedSol.routeSelected || 'fastest') === r.id
                          ? 'border-[#FE1E2E] bg-[#FE1E2E]/10 font-black shadow-sm'
                          : 'border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-300'
                      }`}
                    >
                      <div>
                        <div className="text-zinc-900 dark:text-zinc-100 font-bold">{r.name}</div>
                        <span className="text-[11px] text-[#717171] font-normal">{r.km} km · {r.desc}</span>
                      </div>
                      <div className="text-right font-mono">
                        <b className="text-sm font-black text-[#FE1E2E]">{r.t.toFixed(1)}m</b>
                        <div className="text-[10px] font-bold text-[#717171]">{r.tag}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Live GPS Driving Simulator Controls (When En Camino) */}
            {assignedSol.tripState === 'EN_CAMINO' && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <Navigation className="w-4 h-4 text-amber-600" />
                    Simulación de Avance GPS
                  </span>
                  <span className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400">
                    Paso {simStep}/8
                  </span>
                </div>
                <button
                  onClick={() => setIsSimulatingDrive(!isSimulatingDrive)}
                  className={`w-full py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition-all shadow-sm ${
                    isSimulatingDrive
                      ? 'bg-amber-600 hover:bg-amber-700 text-white animate-pulse'
                      : 'bg-white dark:bg-zinc-800 text-amber-800 dark:text-amber-300 border border-amber-300'
                  }`}
                >
                  {isSimulatingDrive ? (
                    <>
                      <Pause className="w-4 h-4" /> Pausar Avance en Ruta
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" /> ▶ Simular Avance GPS en Tiempo Real
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Driver Flow Buttons (Accept, Start, Arrive, Complete) */}
            <div className="pt-2 space-y-2.5">
              {assignedSol.tripState === 'PENDIENTE_ACEPTACION' && (
                <div className="space-y-2">
                  <div className="p-3 rounded-2xl bg-[#FE1E2E]/10 border border-[#FE1E2E]/30 text-center animate-pulse">
                    <span className="text-xs font-black text-[#FE1E2E] flex items-center justify-center gap-1.5">
                      <Bell className="w-4 h-4" /> NUEVA ALERTA DE DESPACHO ENTRANTE
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleAction('accept')}
                      className="bg-[#FE1E2E] hover:bg-[#D61826] text-white font-black text-xs py-4 rounded-2xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" /> Aceptar Servicio
                    </button>
                    <button
                      onClick={() => handleAction('reject', { reason: 'Rechazado por tripulación' })}
                      className="bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#717171] font-bold text-xs py-4 rounded-2xl transition-all border border-[#E5E7EB] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" /> Rechazar
                    </button>
                  </div>
                </div>
              )}

              {assignedSol.tripState === 'ACEPTADO' && (
                <button
                  onClick={() => handleAction('start')}
                  className="w-full bg-[#FE1E2E] hover:bg-[#D61826] text-white font-black text-xs py-4 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Navigation className="w-4 h-4" /> Iniciar Ruta con Sirena / Código Activo
                </button>
              )}

              {assignedSol.tripState === 'EN_CAMINO' && (
                <button
                  onClick={() => handleAction('arrive')}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs py-4 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Flag className="w-4 h-4" /> He Llegado a la Escena / Destino
                </button>
              )}

              {assignedSol.tripState === 'EN_LUGAR' && (
                <div className="space-y-2">
                  <div className="p-3.5 rounded-2xl bg-emerald-50 text-emerald-800 text-xs font-bold text-center border border-emerald-200 flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Atención médica en sitio en progreso
                  </div>
                  <button
                    onClick={() => handleAction('complete')}
                    className="w-full bg-[#1A1D20] hover:bg-black text-white font-black text-xs py-4 rounded-2xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Check className="w-4 h-4 text-emerald-400" /> Finalizar Asistencia y Liberar Móvil
                  </button>
                </div>
              )}

              {/* Anomaly Incident Button */}
              {assignedSol.tripState !== 'EN_LUGAR' && assignedSol.tripState !== 'ANOMALIA' && (
                <button
                  onClick={() => setAnomaliaOpen(true)}
                  className="w-full py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#FE1E2E] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Reportar Novedad o Incidente en Ruta
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Interactive Navigation Map (ALWAYS VISIBLE!) */}
      <div className="lg:col-span-7 space-y-2">
        <div className="flex items-center justify-between text-xs text-[#717171] font-bold p-1">
          <span className="flex items-center gap-1.5 text-[#1A1D20] dark:text-zinc-200">
            <Navigation className="w-4 h-4 text-[#FE1E2E]" /> Google Maps Tráfico en Vivo & Posicionamiento
          </span>
          <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            ● Señal Telemetría Activa
          </span>
        </div>
        <div className="relative w-full h-[540px] rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 overflow-hidden shadow-inner bg-zinc-100">
          <div ref={mapContainerRef} className="w-full h-full" style={{ zIndex: 1 }} />
          <div className="absolute top-3 right-3 z-[400] bg-white/95 dark:bg-[#15181B]/95 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-[#E5E7EB] dark:border-zinc-800 text-xs font-black shadow-sm flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FE1E2E] animate-ping" />
            <span>Unidad: {activeMovil?.id}</span>
          </div>
        </div>
      </div>

      {/* Anomaly & Vehicle Damage Modal */}
      {anomaliaOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#15181B] border border-[#E5E7EB] dark:border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-[#FE1E2E] font-black text-sm">
              <AlertTriangle className="w-5 h-5" /> Reportar Novedad / Daño de Unidad Móvil
            </div>
            <p className="text-xs text-[#717171] leading-relaxed">
              Al reportar daños a la unidad en traslado, el vehículo <b>{activeMovil?.id}</b> se pondrá de inmediato <b>fuera de servicio</b>. Si hay un servicio asignado, el CAD activará el protocolo de reasignación asistencial inmediata.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Tipo de Novedad / Daño Ocurrido:</label>
                <select
                  value={anomaliaMotivo}
                  onChange={(e) => setAnomaliaMotivo(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100"
                >
                  <option value="Colisión o siniestro vial con impacto en ruta">💥 Colisión o siniestro vial con impacto en ruta</option>
                  <option value="Falla mecánica de motor / recalentamiento / varada">⚙️ Falla mecánica de motor / recalentamiento / varada</option>
                  <option value="Pinchadura múltiple o daño grave de neumáticos">🛞 Pinchadura múltiple o daño de neumáticos</option>
                  <option value="Avería de equipo biomédico a bordo (oxígeno / monitor / DEA)">🩺 Avería de equipo biomédico a bordo (DEA/oxígeno)</option>
                  <option value="Falla eléctrica / batería / sistema de balizas y sirenas">⚡ Falla eléctrica / balizas y sirenas</option>
                  <option value="Vía bloqueada o siniestro sin desvío viable">🚧 Vía bloqueada sin posibilidad de desvío</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Severidad del Daño:</label>
                <select
                  value={damageSeverity}
                  onChange={(e) => setDamageSeverity(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-semibold text-zinc-900 dark:text-zinc-100"
                >
                  <option value="GRAVE_INMOVILIZADO">Inmovilización Total (Requiere remolque/grúa urgente)</option>
                  <option value="MODERADO">Moderado (Puede orillarse con precaución a zona segura)</option>
                  <option value="LEVE">Leve (Requiere cambio de unidad en base)</option>
                </select>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="flex items-center gap-2 p-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 cursor-pointer font-semibold text-zinc-800 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={requiresTow}
                    onChange={(e) => setRequiresTow(e.target.checked)}
                    className="rounded text-[#FE1E2E] focus:ring-[#FE1E2E]"
                  />
                  <span>Solicitar grúa / soporte vial urgente a la central</span>
                </label>

                <label className="flex items-center gap-2 p-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 cursor-pointer font-semibold text-zinc-800 dark:text-zinc-200">
                  <input
                    type="checkbox"
                    checked={patientOnBoard}
                    onChange={(e) => setPatientOnBoard(e.target.checked)}
                    className="rounded text-[#FE1E2E] focus:ring-[#FE1E2E]"
                  />
                  <span>¿Paciente a bordo en traslado? (Activa transbordo inmediato)</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Detalles Adicionales:</label>
                <input
                  type="text"
                  placeholder="Ej: Kilómetro 4 autopista norte, cruce semaforizado"
                  value={damageDetails}
                  onChange={(e) => setDamageDetails(e.target.value)}
                  className="w-full p-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>

            <div className="flex gap-2 text-xs pt-2">
              <button
                onClick={() => setAnomaliaOpen(false)}
                className="flex-1 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleReportAnomalia}
                className="flex-1 py-2.5 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-white font-black transition-all shadow-md cursor-pointer"
              >
                Confirmar y Notificar CAD
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
