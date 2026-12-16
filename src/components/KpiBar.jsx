import React from 'react';
import { Activity, Clock, ShieldAlert, Truck, AlertTriangle, Layers, RefreshCw } from 'lucide-react';

export default function KpiBar({ fleet, solicitudes, reassignments }) {
  const solsList = solicitudes || [];
  const fleetList = Object.values(fleet || {});

  const pending = solsList.filter(s => s.st === 'PENDIENTE').length;
  const available = fleetList.filter(m => m.estado === 'DISPONIBLE' || m.estado === 'RETORNANDO').length;
  const inService = fleetList.filter(m => m.estado === 'EN_RUTA' || m.estado === 'EN_ATENCION' || m.estado === 'EN_TRASLADO').length;
  const outOfService = fleetList.filter(m => m.estado === 'FUERA_SERVICIO').length;
  const anomalias = solsList.filter(s => s.tripState === 'ANOMALIA').length;

  const kpis = [
    { label: 'Solicitudes Activas', value: solsList.length, icon: Layers, color: 'text-zinc-800 dark:text-zinc-100' },
    { label: 'En Cola Pendiente', value: pending, icon: Clock, color: pending > 0 ? 'text-[#FE1E2E] font-bold' : 'text-zinc-500' },
    { label: 'Móviles Disponibles', value: available, icon: Truck, color: 'text-emerald-500' },
    { label: 'En Desplazamiento', value: inService, icon: Activity, color: 'text-blue-500' },
    { label: 'Fuera de Servicio', value: outOfService, icon: ShieldAlert, color: 'text-[#717171]' },
    { label: 'Reasignaciones', value: reassignments || 0, icon: RefreshCw, color: 'text-purple-500' },
    { label: 'Incidencias Operativas', value: anomalias, icon: AlertTriangle, color: anomalias > 0 ? 'text-[#FE1E2E] font-extrabold' : 'text-zinc-400' }
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3 mb-6">
      {kpis.map((kpi, idx) => {
        const Icon = kpi.icon;
        return (
          <div
            key={idx}
            className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#15181B] shadow-sm flex flex-col justify-between hover:border-zinc-300 dark:hover:border-zinc-700 transition-all"
          >
            <div className="flex items-center justify-between text-xs text-[#717171] dark:text-zinc-400 mb-1">
              <span className="font-medium text-[11px]">{kpi.label}</span>
              <Icon className={`w-3.5 h-3.5 ${kpi.color}`} />
            </div>
            <div className={`text-xl font-bold tracking-tight ${kpi.color}`}>
              {kpi.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}
