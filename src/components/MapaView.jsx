import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Layers, Navigation2, Shield, Eye, EyeOff, Radio, Compass } from 'lucide-react';

// Tile Layer URLs (Google Maps Tiles & CartoDB)
const TILE_PROVIDERS = {
  roadmap: {
    name: 'Google Maps Vial',
    url: 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: '&copy; Google Maps'
  },
  traffic: {
    name: 'Google Maps con Tráfico',
    url: 'https://mt1.google.com/vt/lyrs=m,traffic&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: '&copy; Google Maps Traffic'
  },
  satellite: {
    name: 'Google Maps Satélite',
    url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: '&copy; Google Maps Satellite'
  },
  clean: {
    name: 'CartoDB Positron',
    url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    subdomains: 'abcd',
    attribution: '&copy; OpenStreetMap &copy; CartoDB'
  }
};

export default function MapaView({ fleet = {}, solicitudes = [], bases = [], zonas = {}, darkMode = false }) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const routesLayerRef = useRef(null);

  const [activeLayer, setActiveLayer] = useState('traffic');
  const [selectedItem, setSelectedItem] = useState(null);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Destroy existing instance if container was reused
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const medellinPos = [6.2518, -75.5636]; // Center on Medellín / Valle de Aburrá

    const map = L.map(mapContainerRef.current, {
      center: medellinPos,
      zoom: 12,
      zoomControl: true,
      attributionControl: false
    });

    const provider = TILE_PROVIDERS[activeLayer] || TILE_PROVIDERS.traffic;
    const tileLayer = L.tileLayer(provider.url, {
      maxZoom: 19,
      subdomains: provider.subdomains || 'abc'
    }).addTo(map);

    tileLayerRef.current = tileLayer;
    markersLayerRef.current = L.layerGroup().addTo(map);
    routesLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    // Invalidate size after mount to prevent grey tiles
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

  // Update Tile Layer when layer changes
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const provider = TILE_PROVIDERS[activeLayer] || TILE_PROVIDERS.traffic;

    if (tileLayerRef.current) {
      mapInstanceRef.current.removeLayer(tileLayerRef.current);
    }

    tileLayerRef.current = L.tileLayer(provider.url, {
      maxZoom: 19,
      subdomains: provider.subdomains || 'abc'
    }).addTo(mapInstanceRef.current);
  }, [activeLayer]);

  // Render Markers and Routes
  useEffect(() => {
    if (!mapInstanceRef.current || !markersLayerRef.current || !routesLayerRef.current) return;

    markersLayerRef.current.clearLayers();
    routesLayerRef.current.clearLayers();

    const bounds = L.latLngBounds();
    let hasPoints = false;

    // 1. BASES HOSPITALARIAS / DE DESPACHO
    (bases || []).forEach(b => {
      if (!b.lat || !b.lon) return;
      const latlng = [b.lat, b.lon];
      bounds.extend(latlng);
      hasPoints = true;

      const baseIcon = L.divIcon({
        className: 'custom-base-icon',
        html: `
          <div style="background-color: #1A1D20; color: #FFFFFF; border: 2px solid #FFFFFF; width: 28px; height: 28px; border-radius: 8px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: bold; box-shadow: 0 4px 10px rgba(0,0,0,0.3);">
            🏥
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const m = L.marker(latlng, { icon: baseIcon });
      m.bindPopup(`
        <div style="font-family: sans-serif; font-size: 12px; line-height: 1.4; padding: 2px;">
          <b style="color: #1A1D20; font-size: 13px;">🏥 Base ${b.n}</b>
          <div style="color: #717171; font-size: 11px;">ID: ${b.id}</div>
          <div style="margin-top: 4px; font-size: 11px;">Base operativa asistencial emi FALCK</div>
        </div>
      `);
      m.on('click', () => setSelectedItem({ type: 'base', data: b }));
      markersLayerRef.current.addLayer(m);
    });

    // 2. MÓVILES (AMBULANCIAS Y MÉDICOS)
    Object.values(fleet || {}).forEach(m => {
      const lat = m.posLat || (zonas && zonas[m.z]?.lat) || 6.25;
      const lon = m.posLon || (zonas && zonas[m.z]?.lon) || -75.57;
      const latlng = [lat, lon];
      bounds.extend(latlng);
      hasPoints = true;

      const isEnRuta = m.estado === 'EN_RUTA';
      const isFree = m.estado === 'DISPONIBLE' || m.estado === 'RETORNANDO';
      const isIncident = m.estado === 'FUERA_SERVICIO' || !!m.anomalia;
      const bgCol = isIncident ? '#717171' : isEnRuta ? '#FE1E2E' : isFree ? '#10B981' : '#F59E0B';

      const vehicleIcon = L.divIcon({
        className: 'custom-vehicle-icon',
        html: `
          <div style="background: ${bgCol}; color: white; width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; border: 2.5px solid white; box-shadow: 0 4px 12px rgba(0,0,0,0.35); position: relative;">
            🚑
            ${isEnRuta ? '<span style="position: absolute; top: -3px; right: -3px; width: 10px; height: 10px; background: #FE1E2E; border-radius: 50%; border: 1.5px solid white; animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>' : ''}
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });

      const marker = L.marker(latlng, { icon: vehicleIcon });
      marker.bindPopup(`
        <div style="font-family: sans-serif; font-size: 12px; line-height: 1.4; padding: 2px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
            <b style="color: #1A1D20; font-size: 13px;">${m.id} (${m.t})</b>
            <span style="background: ${bgCol}20; color: ${bgCol}; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 4px;">${m.estado}</span>
          </div>
          <div style="margin-top: 4px; color: #717171;">Base: <b>${m.b}</b> · Zona: <b>${m.z}</b></div>
          <div style="font-size: 11px; color: #717171;">Servicios hoy: ${m.n || 0}</div>
          ${m.anomalia ? `<div style="color: #FE1E2E; font-weight: bold; margin-top: 3px;">⚠️ ${m.anomalia}</div>` : ''}
        </div>
      `);
      marker.on('click', () => setSelectedItem({ type: 'movil', data: m }));
      markersLayerRef.current.addLayer(marker);
    });

    // 3. SOLICITUDES Y LÍNEAS DE RUTA CONECTADAS
    (solicitudes || []).forEach(q => {
      const z = zonas && zonas[q.z];
      if (!z) return;
      const latlng = [z.lat, z.lon];
      bounds.extend(latlng);
      hasPoints = true;

      const prioColor = q.cls === '01' ? '#FE1E2E' : q.cls === '02' ? '#F59E0B' : '#3B82F6';

      const requestIcon = L.divIcon({
        className: 'custom-request-icon',
        html: `
          <div style="background: ${prioColor}; color: white; width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 900; border: 2px solid white; box-shadow: 0 3px 8px rgba(0,0,0,0.3);">
            ${q.cls}
          </div>
        `,
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });

      const marker = L.marker(latlng, { icon: requestIcon });
      marker.bindPopup(`
        <div style="font-family: sans-serif; font-size: 12px; line-height: 1.4; padding: 2px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
            <b style="color: #1A1D20; font-size: 13px;">📍 ${q.id} (P${q.cls})</b>
            <span style="background: ${prioColor}20; color: ${prioColor}; font-size: 10px; font-weight: bold; padding: 2px 6px; border-radius: 4px;">${q.tripState || q.st}</span>
          </div>
          <div style="margin-top: 4px;"><b>Zona:</b> ${q.z} (${z.c})</div>
          <div style="color: #717171; font-size: 11px;">${q.motivo}</div>
          ${q.mv ? `<div style="color: #FE1E2E; font-weight: bold; margin-top: 4px;">Asignada a ${q.mv} · ETA: ${q.eta?.toFixed(1) || '--'} min</div>` : ''}
        </div>
      `);
      marker.on('click', () => setSelectedItem({ type: 'solicitud', data: q }));
      markersLayerRef.current.addLayer(marker);

      // Trazo de ruta geodésica si la ambulancia está asignada
      if (q.mv && fleet && fleet[q.mv]) {
        const m = fleet[q.mv];
        const mLat = m.posLat || (zonas && zonas[m.z]?.lat) || 6.25;
        const mLon = m.posLon || (zonas && zonas[m.z]?.lon) || -75.57;

        const polyline = L.polyline([[mLat, mLon], latlng], {
          color: '#FE1E2E',
          weight: 4,
          opacity: 0.85,
          dashArray: '6, 8'
        });
        routesLayerRef.current.addLayer(polyline);
      }
    });

    if (hasPoints && mapInstanceRef.current) {
      mapInstanceRef.current.fitBounds(bounds, { padding: [35, 35], maxZoom: 14 });
    }
  }, [fleet, solicitudes, bases, zonas]);

  return (
    <div className="space-y-3 pb-16 md:pb-4">
      {/* Map Controls Header */}
      <div className="p-4 rounded-2xl border border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-[#15181B] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-xl bg-[#FE1E2E]/10 text-[#FE1E2E]">
              <Navigation2 className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-sm font-black text-[#1A1D20] dark:text-zinc-50 flex items-center gap-2">
                <span>Google Maps en Vivo · Valle de Aburrá</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ● Tráfico Activo
                </span>
              </h2>
              <span className="text-xs text-[#717171]">
                Red asistencial Grupo EMI – Falck (Medellín, Envigado, Bello, Itagüí, Sabaneta)
              </span>
            </div>
          </div>
        </div>

        {/* Layer Selector */}
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {Object.entries(TILE_PROVIDERS).map(([key, prov]) => (
            <button
              key={key}
              onClick={() => setActiveLayer(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeLayer === key
                  ? 'bg-[#FE1E2E] text-white shadow-sm'
                  : 'bg-[#F4F5F7] dark:bg-zinc-800 text-[#717171] hover:text-[#1A1D20]'
              }`}
            >
              {prov.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Map Container */}
      <div className="relative w-full h-[600px] rounded-3xl border border-[#E5E7EB] dark:border-zinc-800 overflow-hidden shadow-inner bg-zinc-100">
        <div ref={mapContainerRef} className="w-full h-full" style={{ zIndex: 1 }} />

        {/* Legend */}
        <div className="absolute bottom-4 left-4 z-[400] bg-white/95 dark:bg-[#15181B]/95 backdrop-blur-md p-3 rounded-2xl border border-[#E5E7EB] dark:border-zinc-800 text-[11px] shadow-lg flex flex-wrap gap-3 text-zinc-700 dark:text-zinc-300">
          <span className="flex items-center gap-1.5 font-bold">
            <span className="w-2.5 h-2.5 rounded bg-[#1A1D20]" /> Base Asistencial
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Disponible
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FE1E2E]" /> En Ruta
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#717171]" /> Fuera Servicio
          </span>
          <span className="flex items-center gap-1.5 font-bold text-[#FE1E2E]">
            ▲ Solicitud Manchester
          </span>
        </div>
      </div>
    </div>
  );
}