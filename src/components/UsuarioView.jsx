import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { 
  Clock, ShieldCheck, MapPin, Truck, AlertCircle, PhoneCall, 
  Search, Copy, Check, Navigation, Radio, Info, Zap, Ban 
} from 'lucide-react';
import { fetchTracking, evaluateSolicitud, assignSolicitud, cancelSolicitud } from '../services/api';

export default function UsuarioView({ solicitudes = [], fleet = {}, activeSolId, onSelectSol, zonas = {}, darkMode = false, onRefresh }) {
  const [tokenInput, setTokenInput] = useState('');
  const [trackedData, setTrackedData] = useState(null);
  const [trackError, setTrackError] = useState(null);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dispatching, setDispatching] = useState(false);

  // Active request from parent selection
  const activeSol = (solicitudes || []).find(s => s.id === activeSolId) || solicitudes[0];
  const assignedMovil = activeSol?.mv ? fleet[activeSol.mv] : null;

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersLayerRef = useRef(null);
  const routeLayerRef = useRef(null);

  // Handle Token Lookup
  const handleSearchToken = async (e) => {
    if (e) e.preventDefault();
    if (!tokenInput.trim()) return;
    setLoadingTrack(true);
    setTrackError(null);
    try {
      const data = await fetchTracking(tokenInput.trim());
      setTrackedData(data);
    } catch (err) {
      setTrackError(err.message || 'No se encontró información para este código.');
      setTrackedData(null);
    } finally {
      setLoadingTrack(false);
    }
  };

  // Determine current display model
  const isTokenMode = !!trackedData;
  const currentStatus = isTokenMode ? trackedData.status : (activeSol?.tripState || activeSol?.st);
  const isAnom = isTokenMode ? trackedData.status === 'INCIDENT' : activeSol?.tripState === 'ANOMALIA';
  const etaMinutes = isTokenMode ? trackedData.eta_minutes : activeSol?.eta;
  const vehicleName = isTokenMode 
    ? (trackedData.vehicle ? trackedData.vehicle.label : 'En asignación') 
    : (assignedMovil ? assignedMovil.id : (activeSol?.mv || null));

  // Coordinate resolution
  const destCoords = isTokenMode
    ? (trackedData.request?.location || { latitude: 6.25, longitude: -75.57 })
    : {
        latitude: zonas[activeSol?.z]?.lat || 6.25,
        longitude: zonas[activeSol?.z]?.lon || -75.57
      };

  const vehicleCoords = isTokenMode
    ? (trackedData.vehicle?.current_location || null)
    : (assignedMovil ? {
        latitude: assignedMovil.posLat || zonas[assignedMovil.z]?.lat || 6.25,
        longitude: assignedMovil.posLon || zonas[assignedMovil.z]?.lon || -75.57
      } : null);

  // Copy tracking link
  const copyTrackingLink = () => {
    const token = activeSol?.tracking_token || tokenInput;
    if (!token) return;
    const url = `${window.location.origin}/tracking/${token}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // One-click dispatch best ambulance for patient demo
  const handleAutoAssignPatient = async () => {
    if (!activeSol) return;
    setDispatching(true);
    try {
      const evalRes = await evaluateSolicitud(activeSol.id);
      if (evalRes && evalRes.rank && evalRes.rank.length > 0) {
        const best = evalRes.rank[0];
        await assignSolicitud({
          solicitud_id: activeSol.id,
          movil_id: best.m.id,
          eta: best.eta,
          cost: best.cost
        });
        if (onRefresh) await onRefresh();
      }
    } catch (e) {
      alert('Error en despacho: ' + e.message);
    } finally {
      setDispatching(false);
    }
  };

  // Leaflet Map with Google Maps Traffic Tiles
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const defaultPos = [destCoords.latitude, destCoords.longitude];
    const map = L.map(mapContainerRef.current, {
      center: defaultPos,
      zoom: 14,
      zoomControl: true,
      attributionControl: false
    });

    // Google Maps Traffic Layer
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

  // Update Markers & Path
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current || !routeLayerRef.current) return;

    markersLayerRef.current.clearLayers();
    routeLayerRef.current.clearLayers();

    const destLatLng = [destCoords.latitude, destCoords.longitude];

    // Patient Pin Icon
    const patientIcon = L.divIcon({
      className: 'patient-beacon-icon',
      html: `
        <div style="background: #FE1E2E; color: white; width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 15px; border: 3px solid white; box-shadow: 0 4px 12px rgba(254,30,46,0.5); position: relative;">
          📍
          <span style="position: absolute; inset: -4px; border-radius: 50%; border: 2px solid #FE1E2E; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });

    const pMarker = L.marker(destLatLng, { icon: patientIcon });
    pMarker.bindPopup('<b>Tu Ubicación</b><br>Asistencia Médica emi FALCK');
    markersLayerRef.current.addLayer(pMarker);

    if (vehicleCoords && vehicleName) {
      const ambLatLng = [vehicleCoords.latitude, vehicleCoords.longitude];

      const ambIcon = L.divIcon({
        className: 'approaching-ambulance-icon',
        html: `
          <div style="background: #1A1D20; color: white; width: 34px; height: 34px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 16px; border: 3px solid #FE1E2E; box-shadow: 0 4px 12px rgba(0,0,0,0.4);">
            🚑
          </div>
        `,
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      });

      const aMarker = L.marker(ambLatLng, { icon: ambIcon });
      aMarker.bindPopup(`<b>Ambulancia ${vehicleName}</b><br>En camino hacia tu ubicación`);
      markersLayerRef.current.addLayer(aMarker);

      const polyline = L.polyline([ambLatLng, destLatLng], {
        color: '#FE1E2E',
        weight: 5,
        opacity: 0.95
      });
      routeLayerRef.current.addLayer(polyline);

      const bounds = L.latLngBounds([ambLatLng, destLatLng]);
      mapInstanceRef.current.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
    } else {
      mapInstanceRef.current.setView(destLatLng, 14);
    }

    setTimeout(() => {
      if (mapInstanceRef.current) mapInstanceRef.current.invalidateSize();
    }, 150);
  }, [destCoords.latitude, destCoords.longitude, vehicleCoords?.latitude, vehicleCoords?.longitude, vehicleName]);

  const getStepStatus = (stepIdx) => {
    if (isAnom) return stepIdx <= 1 ? 'done' : 'anomalia';
    if (!currentStatus) return stepIdx === 0 ? 'current' : 'pending';

    const st = currentStatus.toUpperCase();
    if (st === 'EN_LUGAR' || st === 'ON_SCENE' || st === 'COMPLETED') return 'done';
    if (st === 'EN_RUTA' || st === 'EN_ROUTE' || st === 'IN_PROGRESS' || st === 'INICIADO') {
      if (stepIdx <= 1) return 'done';
      if (stepIdx === 2) return 'current';
      return 'pending';
    }
    if (st === 'ASIGNADO' || st === 'ASSIGNED' || st === 'ACEPTADO' || st === 'ACCEPTED') {
      if (stepIdx === 0) return 'done';
      if (stepIdx === 1) return 'current';
      return 'pending';
    }
    return stepIdx === 0 ? 'current' : 'pending';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-20 md:pb-6">
      {/* Left Column: Tracking Status & Ride Card */}
      <div className="lg:col-span-5 space-y-3.5">
        {/* Brand Header */}
        <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-[#15181B] border border-[#E5E7EB] dark:border-zinc-800 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center p-1 border border-[#E5E7EB] shadow-sm">
              <img src="/logo_emi_falck.png" alt="emi FALCK" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="text-xs font-black tracking-tight flex items-center gap-1.5">
                <span className="text-[#717171] lowercase text-sm">emi</span>
                <span className="text-[#FE1E2E] uppercase text-xs font-black">FALCK</span>
                <span className="text-[10px] font-bold text-[#717171] uppercase px-1.5 py-0.2 rounded bg-[#F4F5F7]">
                  Tracking
                </span>
              </div>
              <div className="text-[11px] text-[#717171]">Seguimiento satelital en vivo</div>
            </div>
          </div>

          <a
            href="tel:018000123456"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-bold transition-all shadow-sm"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Llamar Médica</span>
          </a>
        </div>

        {/* Mode Selector & Token Lookup */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#15181B] border border-[#E5E7EB] dark:border-zinc-800 space-y-3 shadow-sm">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#717171]">Modo de Consulta:</span>
            {isTokenMode ? (
              <button
                onClick={() => { setTrackedData(null); setTokenInput(''); }}
                className="text-[11px] text-[#FE1E2E] hover:underline font-bold"
              >
                ← Volver a solicitudes activas
              </button>
            ) : (
              <span className="text-[10px] text-[#717171]">Llamada en curso</span>
            )}
          </div>

          {!isTokenMode ? (
            <div className="flex gap-2">
              <select
                value={activeSol?.id || ''}
                onChange={(e) => onSelectSol && onSelectSol(e.target.value)}
                className="flex-1 bg-[#F8F9FA] dark:bg-zinc-900 border border-[#E5E7EB] dark:border-zinc-800 rounded-xl px-3 py-2 text-xs font-bold text-[#1A1D20] dark:text-zinc-100 cursor-pointer"
              >
                {solicitudes.map(s => (
                  <option key={s.id} value={s.id} className="dark:bg-zinc-900">
                    {s.id} ({s.cls}) — Zona: {s.z} ({s.st || s.tripState})
                  </option>
                ))}
              </select>

              {activeSol?.tracking_token && (
                <button
                  onClick={copyTrackingLink}
                  title="Copiar enlace de seguimiento seguro"
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-[#F4F5F7] hover:bg-[#E5E7EB] text-[#1A1D20] rounded-xl text-xs font-bold transition-colors border border-[#E5E7EB]"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiado' : 'Link'}</span>
                </button>
              )}
            </div>
          ) : null}

          {/* Token Search Bar */}
          <form onSubmit={handleSearchToken} className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Ingresa token seguro (ej: 1V6emTXZCW...)"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="w-full bg-[#F8F9FA] dark:bg-zinc-900 border border-[#E5E7EB] dark:border-zinc-800 rounded-xl px-3 py-2 pl-8 text-xs font-mono text-[#1A1D20] dark:text-zinc-100 placeholder:text-zinc-400"
              />
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-3" />
            </div>
            <button
              type="submit"
              disabled={loadingTrack || !tokenInput.trim()}
              className="px-4 py-2 bg-[#FE1E2E] hover:bg-[#D61826] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors"
            >
              {loadingTrack ? '...' : 'Buscar'}
            </button>
          </form>

          {trackError && (
            <div className="text-xs text-[#FE1E2E] flex items-center gap-1.5 font-bold">
              <AlertCircle className="w-3.5 h-3.5" /> {trackError}
            </div>
          )}
        </div>

        {/* Uber-like Live Status Card */}
        <div className="p-5 rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-[#15181B] shadow-md space-y-4">
          {isAnom ? (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2.5">
              <div className="flex items-center gap-2 text-[#FE1E2E] font-black text-sm">
                <AlertCircle className="w-5 h-5 animate-bounce" /> Novedad en tu Servicio
              </div>
              <p className="text-xs text-zinc-800 leading-relaxed">
                La ambulancia asignada presentó una novedad técnica en la ruta. El Centro de Despacho <b>emi FALCK</b> ya está reasignando el vehículo más cercano de inmediato.
              </p>
              <div className="p-2.5 rounded-xl bg-white border border-rose-200 text-xs font-bold text-[#FE1E2E] flex items-center justify-between">
                <span>Mantén tu línea telefónica despejada.</span>
                <span className="text-[10px] uppercase">Prioridad Activa</span>
              </div>
            </div>
          ) : (
            <>
              {/* Patient and Destination Badge */}
              {activeSol && (
                <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">Paciente Solicitante</span>
                    <div className="font-black text-zinc-900 dark:text-zinc-100">
                      👤 {activeSol.paciente_nombre || 'Paciente'}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-zinc-400 uppercase font-bold">Dirección de Asistencia</span>
                    <div className="font-bold text-[#FE1E2E] dark:text-rose-400 truncate max-w-[200px]">
                      📍 {activeSol.direccion_exacta || activeSol.z}
                    </div>
                  </div>
                </div>
              )}

              {/* Top Stat: ETA */}
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] uppercase font-black tracking-wider text-[#717171]">
                    Tiempo Estimado de Llegada
                  </span>
                  <div className="text-5xl font-black tracking-tight text-[#FE1E2E] font-mono mt-0.5">
                    {etaMinutes ? Number(etaMinutes).toFixed(1) : '--'}{' '}
                    <span className="text-base font-bold text-[#717171]">min</span>
                  </div>
                </div>
                <span className="text-xs font-black px-3 py-1.5 rounded-full bg-[#FE1E2E]/10 text-[#FE1E2E] border border-[#FE1E2E]/20 uppercase tracking-wide">
                  {currentStatus?.replace(/_/g, ' ') || 'PROCESANDO'}
                </span>
              </div>

              {/* Stepper / Timeline */}
              <div className="py-1">
                <div className="grid grid-cols-4 gap-1 relative text-center">
                  {['Solicitud', 'Asignada', 'En Camino', 'En Lugar'].map((step, idx) => {
                    const st = getStepStatus(idx);
                    return (
                      <div key={step} className="flex flex-col items-center">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black mb-1 transition-all ${
                          st === 'done' 
                            ? 'bg-[#FE1E2E] text-white shadow-sm'
                            : st === 'current'
                            ? 'bg-[#FE1E2E] text-white ring-4 ring-[#FE1E2E]/20 animate-pulse'
                            : 'bg-[#F4F5F7] dark:bg-zinc-800 text-[#717171]'
                        }`}>
                          {st === 'done' ? '✓' : idx + 1}
                        </div>
                        <span className={`text-[10px] font-bold ${
                          st === 'current' ? 'text-[#FE1E2E]' : 'text-[#717171]'
                        }`}>
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="w-full bg-[#F4F5F7] dark:bg-zinc-800 h-1.5 rounded-full overflow-hidden mt-2.5">
                  <div 
                    className="bg-[#FE1E2E] h-full transition-all duration-700"
                    style={{
                      width: currentStatus === 'EN_LUGAR' || currentStatus === 'ON_SCENE' || currentStatus === 'COMPLETED' ? '100%'
                           : currentStatus === 'EN_RUTA' || currentStatus === 'EN_ROUTE' ? '65%'
                           : currentStatus === 'ASIGNADO' || currentStatus === 'ASSIGNED' ? '30%'
                           : '10%'
                    }}
                  />
                </div>
              </div>

              {/* Vehicle Card or Pending Dispatch Action */}
              {vehicleName ? (
                <div className="p-3.5 rounded-2xl bg-[#F8F9FA] dark:bg-zinc-900 border border-[#E5E7EB] dark:border-zinc-800 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center p-1 border border-[#E5E7EB] text-xl shadow-sm">
                      🚑
                    </div>
                    <div>
                      <div className="font-black text-[#1A1D20] dark:text-zinc-50 flex items-center gap-2">
                        <span>{vehicleName}</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-[#FE1E2E]/10 text-[#FE1E2E]">
                          emi FALCK
                        </span>
                      </div>
                      <div className="text-[11px] text-[#717171]">
                        {assignedMovil ? `Tipo ${assignedMovil.t} · Base ${assignedMovil.b}` : 'Unidad Asignada'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-bold text-[#1A1D20] dark:text-zinc-200">Destino</div>
                    <div className="text-[11px] text-[#717171] font-mono">
                      {activeSol?.z ? `Zona ${activeSol.z}` : 'GPS'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#FE1E2E]/5 border border-[#FE1E2E]/20 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-[#FE1E2E] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#FE1E2E] animate-ping" /> Buscando Ambulancia Más Cercana...
                    </span>
                    <span className="text-[10px] font-bold text-[#717171]">Zona {activeSol?.z}</span>
                  </div>
                  <p className="text-[#717171] text-[11px]">
                    El motor de decisión lexicográfico emi FALCK está calculando el menor tiempo de llegada entre las unidades elegibles.
                  </p>
                  <button
                    onClick={handleAutoAssignPatient}
                    disabled={dispatching}
                    className="w-full py-2.5 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-white font-black text-xs flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
                  >
                    <Zap className="w-4 h-4 fill-white" />
                    {dispatching ? 'Despachando móvil...' : '⚡ Despachar Ambulancia Recomendada Ahora'}
                  </button>
                </div>
              )}
              {/* Patient Cancel Service Option */}
              {activeSol && activeSol.st !== 'CANCELADO' && (
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={async () => {
                      if (window.confirm('¿Está seguro de que desea cancelar la solicitud de ambulancia?')) {
                        try {
                          await cancelSolicitud(activeSol.id, {
                            reason: 'Cancelado por el usuario desde portal de seguimiento',
                            cancelled_by: 'PACIENTE'
                          });
                          if (onRefresh) onRefresh();
                        } catch (e) {
                          alert('Error cancelando: ' + e.message);
                        }
                      }
                    }}
                    className="text-xs text-rose-500 hover:text-rose-600 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" /> Cancelar esta solicitud
                  </button>
                </div>
              )}

              {activeSol && activeSol.st === 'CANCELADO' && (
                <div className="p-3.5 rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-500 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-zinc-700 dark:text-zinc-200">
                    <Ban className="w-4 h-4 text-rose-500" /> Solicitud Cancelada
                  </div>
                  <p>{activeSol.cancellation_reason || 'Servicio cancelado'}</p>
                </div>
              )}
            </>
          )}

          {/* Bottom Safety Disclaimer */}
          <div className="text-[11px] text-[#717171] flex items-center gap-2 pt-1 border-t border-[#E5E7EB] dark:border-zinc-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Acceso seguro mediante token temporal. Privacidad protegida y supervisión continua del despacho.</span>
          </div>
        </div>
      </div>

      {/* Right Column: Live Map Container */}
      <div className="lg:col-span-7 space-y-2">
        <div className="flex items-center justify-between text-xs text-[#717171] font-bold p-1">
          <span className="flex items-center gap-1.5 text-[#1A1D20] dark:text-zinc-200">
            <MapPin className="w-4 h-4 text-[#FE1E2E]" /> Seguimiento en Google Maps Platform
          </span>
          <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            ● Tráfico en Tiempo Real
          </span>
        </div>
        <div className="relative w-full h-[520px] rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 overflow-hidden shadow-inner bg-zinc-100">
          <div ref={mapContainerRef} className="w-full h-full" style={{ zIndex: 1 }} />
          <div className="absolute top-3 right-3 z-[400] bg-white/95 dark:bg-[#15181B]/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-[#E5E7EB] dark:border-zinc-800 text-[11px] font-bold shadow-sm">
            Destino: Zona {activeSol?.z}
          </div>
        </div>
      </div>
    </div>
  );
}