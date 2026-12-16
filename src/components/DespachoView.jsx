import React, { useState } from 'react';
import { 
  AlertCircle, CheckCircle, Navigation, Clock, Shield, Sparkles, 
  Send, RefreshCcw, ExternalLink, Link2, Plus, X, PhoneCall,
  Zap, Ban, Sliders, ShieldAlert, Layers, Activity, AlertTriangle
} from 'lucide-react';
import { 
  evaluateSolicitud, assignSolicitud, crewAction, createNewSolicitud,
  cancelSolicitud, reclassifySolicitud, batchSimulateSolicitudes, autoDispatchAll
} from '../services/api';

const PRIORITY_COLORS = {
  '01': 'bg-[#FE1E2E]/10 text-[#FE1E2E] border-[#FE1E2E]/30',
  '02': 'bg-amber-500/10 text-amber-500 border-amber-500/30',
  '07': 'bg-yellow-500/10 text-yellow-500 border-yellow-500/30',
  '03': 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  '06': 'bg-blue-500/10 text-blue-500 border-blue-500/20',
};

const OBJ = { '01': 15, '02': 20, '07': 45, '03': 90, '06': 180 };
const NM = { '01': 'Emergencia', '02': 'Urgencia', '07': 'Priorizado', '03': 'Consulta', '06': 'No urgente' };

export default function DespachoView({ 
  solicitudes = [], 
  fleet = {}, 
  selectedSolId, 
  onSelectSol, 
  zonas = {}, 
  onRefresh,
  onNavigateToRecepcion
}) {
  const [evaluation, setEvaluation] = useState(null);
  const [loadingEval, setLoadingEval] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [filterTab, setFilterTab] = useState('ALL');

  // Concurrency & Batch Action States
  const [simulatingBatch, setSimulatingBatch] = useState(false);
  const [autoDispatching, setAutoDispatching] = useState(false);

  // Cancellation Modal State
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Paciente se trasladó por sus propios medios');
  const [canceling, setCanceling] = useState(false);

  // Reclassification Modal State
  const [showReclassModal, setShowReclassModal] = useState(false);
  const [reclassPriority, setReclassPriority] = useState('01');
  const [reclassReason, setReclassReason] = useState('Deterioro clínico agudo del paciente en segunda llamada');
  const [reclassifying, setReclassifying] = useState(false);

  // Filter requests
  const filteredSolicitudes = solicitudes.filter(sol => {
    if (filterTab === 'PENDIENTE') return sol.st === 'PENDIENTE';
    if (filterTab === 'ASIGNADO') return sol.st === 'ASIGNADO';
    if (filterTab === 'CRITICAS') return sol.cls === '01';
    if (filterTab === 'CANCELADO') return sol.st === 'CANCELADO';
    return true;
  });

  const selectedSol = solicitudes.find(s => s.id === selectedSolId) || filteredSolicitudes[0] || solicitudes[0];

  const handleEvaluate = async () => {
    if (!selectedSol) return;
    setLoadingEval(true);
    try {
      const res = await evaluateSolicitud(selectedSol.id);
      setEvaluation(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingEval(false);
    }
  };

  const handleAssign = async (movilId, eta, cost) => {
    if (!selectedSol) return;
    setAssigning(true);
    try {
      await assignSolicitud({
        solicitud_id: selectedSol.id,
        movil_id: movilId,
        eta,
        cost
      });
      setEvaluation(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      console.error(err);
    } finally {
      setAssigning(false);
    }
  };

  // Handle Cancellation
  const handleConfirmCancel = async () => {
    if (!selectedSol) return;
    setCanceling(true);
    try {
      await cancelSolicitud(selectedSol.id, {
        reason: cancelReason,
        cancelled_by: 'DESPACHADOR_CAD'
      });
      setShowCancelModal(false);
      setEvaluation(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error cancelando servicio: ' + err.message);
    } finally {
      setCanceling(false);
    }
  };

  // Handle Reclassification En Route
  const handleConfirmReclassification = async () => {
    if (!selectedSol) return;
    setReclassifying(true);
    try {
      await reclassifySolicitud({
        solicitud_id: selectedSol.id,
        new_cls: reclassPriority,
        reason: reclassReason
      });
      setShowReclassModal(false);
      setEvaluation(null);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error reclasificando solicitud: ' + err.message);
    } finally {
      setReclassifying(false);
    }
  };

  // Handle Batch Simultaneous Requests
  const handleBatchSimulate = async () => {
    setSimulatingBatch(true);
    try {
      await batchSimulateSolicitudes(5);
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error generando oleada simultánea: ' + err.message);
    } finally {
      setSimulatingBatch(false);
    }
  };

  // Handle Auto Dispatch All
  const handleAutoDispatchAll = async () => {
    setAutoDispatching(true);
    try {
      await autoDispatchAll();
      if (onRefresh) await onRefresh();
    } catch (err) {
      alert('Error en despacho automático: ' + err.message);
    } finally {
      setAutoDispatching(false);
    }
  };

  // Counts for filter pills
  const pendingCount = solicitudes.filter(s => s.st === 'PENDIENTE').length;
  const assignedCount = solicitudes.filter(s => s.st === 'ASIGNADO').length;
  const p01Count = solicitudes.filter(s => s.cls === '01' && s.st !== 'CANCELADO').length;

  return (
    <div className="space-y-4">
      {/* CAD Operational Toolbar: Concurrency, Batch Dispatch & Intake */}
      <div className="p-4 rounded-3xl bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-[#717171] dark:text-zinc-400 mr-1 flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-[#FE1E2E]" /> CAD Operativo
          </span>

          {/* Filter Pills */}
          {[
            { id: 'ALL', label: `Todas (${solicitudes.length})` },
            { id: 'PENDIENTE', label: `En Cola (${pendingCount})`, badge: pendingCount > 3 ? 'Alta Demanda' : null },
            { id: 'ASIGNADO', label: `Asignadas (${assignedCount})` },
            { id: 'CRITICAS', label: `P01 Vitales (${p01Count})`, highlight: p01Count > 0 },
            { id: 'CANCELADO', label: `Canceladas` },
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setFilterTab(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                filterTab === f.id
                  ? 'bg-[#FE1E2E] text-white shadow-sm'
                  : 'bg-zinc-100 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
              }`}
            >
              <span>{f.label}</span>
              {f.highlight && (
                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              )}
            </button>
          ))}
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Batch Influx Button */}
          <button
            onClick={handleBatchSimulate}
            disabled={simulatingBatch}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs font-bold transition-all shadow-sm"
            title="Simula la llegada de 5 solicitudes simultáneas para probar concurrencia y saturación de flota"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{simulatingBatch ? 'Generando...' : '⚡ Oleada Concurrente (+5)'}</span>
          </button>

          {/* Auto Dispatch Queue */}
          <button
            onClick={handleAutoDispatchAll}
            disabled={autoDispatching || pendingCount === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-bold transition-all shadow-sm disabled:opacity-40"
            title="Asigna automáticamente la cola completa aplicando el algoritmo lexicográfico a las mejores unidades"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{autoDispatching ? 'Despachando...' : '🚀 Despacho Automático Cola'}</span>
          </button>

          {/* Call Intake Wizard Button */}
          <button
            onClick={() => {
              if (onNavigateToRecepcion) onNavigateToRecepcion();
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-black transition-all shadow-sm"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>+ Recepción & Triaje</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* List of Requests */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#717171] dark:text-zinc-400">
              Cola de Servicios CAD ({filteredSolicitudes.length})
            </h2>
            <span className="text-[10px] text-zinc-500 font-mono">
              {pendingCount} pendientes · {assignedCount} en ruta
            </span>
          </div>

          <div className="space-y-2 max-h-[680px] overflow-y-auto pr-1">
            {filteredSolicitudes.map((sol) => {
              const isSelected = selectedSol && selectedSol.id === sol.id;
              const isAnom = sol.tripState === 'ANOMALIA';
              const isCancelled = sol.st === 'CANCELADO';
              const zonaInfo = zonas && zonas[sol.z];
              const isEnRoute = sol.st === 'ASIGNADO' && !isCancelled;

              return (
                <div
                  key={sol.id}
                  onClick={() => {
                    onSelectSol(sol.id);
                    setEvaluation(null);
                  }}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                    isCancelled
                      ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-100/60 dark:bg-[#111315]/60 opacity-60'
                      : isAnom
                      ? 'border-[#FE1E2E] bg-[#FE1E2E]/5 shadow-sm'
                      : isSelected
                      ? 'border-[#FE1E2E] bg-[#FE1E2E]/5 ring-1 ring-[#FE1E2E]/30'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#15181B] hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold border ${PRIORITY_COLORS[sol.cls] || 'border-zinc-500'}`}>
                        {sol.cls}
                      </span>
                      <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100">{sol.id}</span>
                      {sol.caller_reference && (
                        <span className="text-[10px] text-zinc-400 font-mono">({sol.caller_reference})</span>
                      )}
                    </div>
                    <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                      isCancelled
                        ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                        : isAnom
                        ? 'bg-[#FE1E2E] text-white animate-pulse'
                        : sol.st === 'ASIGNADO'
                        ? 'bg-blue-500/10 text-blue-500'
                        : 'bg-amber-500/10 text-amber-500'
                    }`}>
                      {isCancelled ? 'CANCELADO' : sol.tripState || sol.st}
                    </span>
                  </div>

                  {/* Patient Name and Address in List Card */}
                  <div className="text-xs font-black text-zinc-900 dark:text-zinc-100 truncate">
                    👤 {sol.paciente_nombre || 'Paciente no registrado'}
                  </div>
                  <div className="text-[11px] text-[#FE1E2E] dark:text-rose-400 font-medium truncate">
                    📍 {sol.direccion_exacta || `${sol.z} · ${zonaInfo?.c || ''}`}
                  </div>
                  <div className="text-xs text-[#717171] dark:text-zinc-400 truncate mt-0.5">
                    {sol.motivo} {sol.disc ? `— ${sol.disc}` : ''}
                  </div>

                  {/* Reclassification Badge if present */}
                  {sol.reclassification_history && (
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                      <span>🔄 Reclasificado en trayecto</span>
                    </div>
                  )}

                  {isEnRoute && (
                    <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#FE1E2E] flex items-center gap-1">
                        🚑 {sol.mv} {fleet[sol.mv]?.t ? `(${fleet[sol.mv].t})` : ''}
                      </span>
                      <span className="text-zinc-500 text-[11px]">
                        ETA: <b className="text-zinc-900 dark:text-zinc-100 font-mono">{sol.eta ? sol.eta.toFixed(1) : '—'} min</b>
                      </span>
                    </div>
                  )}

                  {isCancelled && sol.cancellation_reason && (
                    <div className="mt-1 text-[10px] text-zinc-400 italic">
                      Motivo: {sol.cancellation_reason}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Request Detail & Recommendation */}
        <div className="lg:col-span-7 space-y-4">
          {selectedSol ? (
            <div className="p-5 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#15181B] shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-zinc-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded text-xs font-bold border ${PRIORITY_COLORS[selectedSol.cls]}`}>
                      Prioridad {selectedSol.cls} · {NM[selectedSol.cls]}
                    </span>
                    <h3 className="text-lg font-black text-zinc-950 dark:text-zinc-50">{selectedSol.id}</h3>
                    {selectedSol.caller_reference && (
                      <span className="text-xs text-zinc-400 font-mono">Ref: {selectedSol.caller_reference}</span>
                    )}
                  </div>
                  <p className="text-xs text-[#717171] dark:text-zinc-400 mt-1">
                    Zona: <b className="text-zinc-900 dark:text-zinc-100">{selectedSol.z}</b> {zonas && zonas[selectedSol.z] ? `(${zonas[selectedSol.z].c})` : ''} · Objetivo SLA: <b>≤ {OBJ[selectedSol.cls] || 20} min</b>
                  </p>
                </div>

                {/* Primary Action Buttons on Selected Solicitud */}
                <div className="flex items-center gap-2">
                  {/* Reclassify Urgency Button (Crucial when unit is en route) */}
                  {selectedSol.st !== 'CANCELADO' && (
                    <button
                      onClick={() => setShowReclassModal(true)}
                      className="inline-flex items-center gap-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs font-bold px-3 py-2 rounded-xl transition-all shadow-sm"
                      title="Reclasificar nivel de urgencia Manchester con el móvil en camino"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>Reclasificar Urgencia</span>
                    </button>
                  )}

                  {/* Cancel Service Button (When already assigned or in queue) */}
                  {selectedSol.st !== 'CANCELADO' && (
                    <button
                      onClick={() => setShowCancelModal(true)}
                      className="inline-flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-xs font-bold px-3 py-2 rounded-xl transition-all shadow-sm"
                      title="Cancelar el servicio y liberar inmediatamente la ambulancia asignada"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Cancelar Servicio</span>
                    </button>
                  )}

                  {/* Algorithmic Evaluation */}
                  <button
                    onClick={handleEvaluate}
                    disabled={loadingEval || (selectedSol.st === 'ASIGNADO' && selectedSol.tripState !== 'ANOMALIA') || selectedSol.st === 'CANCELADO'}
                    className="inline-flex items-center gap-2 bg-[#FE1E2E] hover:bg-[#D61826] disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-sm"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {loadingEval ? 'Evaluando flota...' : 'Evaluar con Algoritmo'}
                  </button>
                </div>
              </div>

              {/* Patient & Address Card */}
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800 text-xs grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-zinc-400">Datos del Paciente</span>
                  <div className="font-black text-sm text-zinc-950 dark:text-zinc-50">
                    👤 {selectedSol.paciente_nombre || 'Paciente no registrado'}
                    {selectedSol.paciente_edad ? ` · ${selectedSol.paciente_edad} años` : ''}
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-300 font-mono">
                    📞 Tel: <b>{selectedSol.paciente_telefono || 'No registrado'}</b> · Doc: {selectedSol.paciente_documento || 'No aportado'}
                  </div>
                  <div className="text-[10px] text-zinc-500 font-bold uppercase pt-0.5">
                    Afiliación: <span className="text-[#FE1E2E]">{selectedSol.afiliacion || 'EMI_FALCK'}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-bold text-zinc-400">Dirección de la Emergencia</span>
                  <div className="font-bold text-zinc-900 dark:text-zinc-100 flex items-start gap-1">
                    <span className="text-[#FE1E2E] text-sm">📍</span>
                    <span>{selectedSol.direccion_exacta || selectedSol.ref || `${selectedSol.z} (Área Metropolitana)`}</span>
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Barrio: <b>{selectedSol.barrio || 'Centro'}</b> · {selectedSol.mun || 'Medellín'} (Zona {selectedSol.z})
                  </div>
                  {selectedSol.ref && (
                    <div className="text-[10px] text-zinc-400 italic">
                      Ref: {selectedSol.ref}
                    </div>
                  )}
                </div>
              </div>

              {/* Status & Cancellation Alert */}
              {selectedSol.st === 'CANCELADO' && (
                <div className="p-4 rounded-2xl bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 text-xs space-y-1">
                  <div className="font-black text-zinc-700 dark:text-zinc-200 flex items-center gap-2">
                    <Ban className="w-4 h-4 text-rose-500" /> Servicio Cancelado
                  </div>
                  <p className="text-zinc-500">
                    Motivo registrado: <b>{selectedSol.cancellation_reason || 'Desistimiento voluntario'}</b>. La unidad móvil fue liberada y retornó a estado disponible.
                  </p>
                </div>
              )}

              {/* Reclassification History Alert */}
              {selectedSol.reclassification_history && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs space-y-1">
                  <div className="font-black flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5" /> Historial de Reclasificación de Urgencia en Ruta
                  </div>
                  <p className="text-[11px]">
                    El nivel de severidad fue modificado durante el desplazamiento del móvil. El nuevo SLA objetivo se ajustó automáticamente a <b>≤ {OBJ[selectedSol.cls]} min</b>.
                  </p>
                </div>
              )}

              {/* Tracking Link Preview */}
              {selectedSol.tracking_token && selectedSol.st !== 'CANCELADO' && (
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-100 dark:bg-[#1E2226] text-xs text-zinc-600 dark:text-zinc-300">
                  <span className="flex items-center gap-1.5 font-mono text-[11px] truncate">
                    <Link2 className="w-3.5 h-3.5 text-[#FE1E2E]" /> Enlace de seguimiento al paciente: /tracking/{selectedSol.tracking_token}
                  </span>
                  <span className="text-[10px] bg-zinc-200 dark:bg-zinc-800 px-2 py-0.5 rounded font-bold text-zinc-500">Token Seguro</span>
                </div>
              )}

              {/* Anomaly & Vehicle Damage Emergency Alert */}
              {selectedSol.tripState === 'ANOMALIA' && (
                <div className="p-4 rounded-2xl bg-[#FE1E2E]/10 border border-[#FE1E2E]/30 text-[#FE1E2E] text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="font-black flex items-center gap-1.5 text-sm">
                      <AlertCircle className="w-5 h-5 animate-bounce" /> Incidencia Operativa / Daño a Unidad Móvil en Traslado
                    </div>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#FE1E2E] text-white">
                      Reasignación Urgente
                    </span>
                  </div>
                  <div>
                    Móvil {selectedSol.mv} reportó: <b>"{selectedSol.anomaliaMsg}"</b>. El vehículo fue puesto fuera de servicio preventivo.
                  </div>
                  <button
                    onClick={handleEvaluate}
                    disabled={loadingEval}
                    className="w-full py-2.5 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-white font-black text-xs flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {loadingEval ? 'Buscando ambulancia de reemplazo...' : '⚡ Reasignar Ambulancia de Inmediato (Algoritmo)'}
                  </button>
                </div>
              )}

              {/* Assigned Vehicle Card */}
              {selectedSol.st === 'ASIGNADO' && selectedSol.mv && (
                <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-zinc-500">Móvil Asignado Actualmente</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-500">
                      {selectedSol.tripState || 'EN_CAMINO'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-base font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                        🚑 {selectedSol.mv} {fleet[selectedSol.mv]?.label ? `· ${fleet[selectedSol.mv].label}` : ''}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        Tipo: <b>{fleet[selectedSol.mv]?.t || 'TAM'}</b> · Base: <b>{fleet[selectedSol.mv]?.b || 'BAS-01'}</b>
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-black text-[#FE1E2E] font-mono">
                        {selectedSol.eta ? selectedSol.eta.toFixed(1) : '—'} min
                      </span>
                      <span className="block text-[10px] text-zinc-400">ETA estimado</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Algorithmic Recommendation Result */}
              {evaluation && (
                <div className="p-4 rounded-2xl border border-[#FE1E2E]/30 bg-[#FE1E2E]/5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-[#FE1E2E]">
                        Recomendación Algorítmica Oficial
                      </span>
                      <h4 className="text-base font-black text-zinc-950 dark:text-zinc-50">
                        {evaluation.rank && evaluation.rank[0] ? (
                          <>Móvil Óptima: <span className="text-[#FE1E2E]">{evaluation.rank[0].m.id}</span> ({evaluation.rank[0].m.t})</>
                        ) : 'Sin móvil elegible en este momento'}
                      </h4>
                    </div>
                    <span className="text-xs px-2.5 py-1 rounded bg-zinc-200 dark:bg-zinc-800 font-mono font-bold">
                      {evaluation.is_lexicographic ? '⚡ Orden Lexicográfico (ETA Dominante)' : '⚖️ Matriz Ponderada'}
                    </span>
                  </div>

                  {evaluation.rank && evaluation.rank[0] && (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-white dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
                          <span className="text-[10px] text-[#717171] uppercase font-bold">Tiempo ETA</span>
                          <div className="text-lg font-black text-[#FE1E2E] font-mono mt-0.5">
                            {evaluation.rank[0].eta.toFixed(1)} <span className="text-xs">min</span>
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
                          <span className="text-[10px] text-[#717171] uppercase font-bold">Cumplimiento SLA</span>
                          <div className={`text-sm font-black mt-1 ${evaluation.rank[0].meets ? 'text-emerald-500' : 'text-[#FE1E2E]'}`}>
                            {evaluation.rank[0].meets ? '✓ En Objetivo' : '✗ Excede'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
                          <span className="text-[10px] text-[#717171] uppercase font-bold">Puntaje / Score</span>
                          <div className="text-sm font-black mt-1 text-zinc-800 dark:text-zinc-200 font-mono">
                            {evaluation.rank[0].sc.toFixed(1)} pts
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
                          <span className="text-[10px] text-[#717171] uppercase font-bold">Costo Est.</span>
                          <div className="text-sm font-black mt-1 text-zinc-800 dark:text-zinc-200 font-mono">
                            ${Math.round(evaluation.rank[0].cost).toLocaleString('es-CO')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs text-[#717171]">
                          Regla aplicada: <b className="text-zinc-800 dark:text-zinc-200">{evaluation.rule_applied}</b>
                        </span>
                        <button
                          onClick={() => handleAssign(evaluation.rank[0].m.id, evaluation.rank[0].eta, evaluation.rank[0].cost)}
                          disabled={assigning}
                          className="bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-black px-4 py-2 rounded-xl transition-all shadow-sm"
                        >
                          {assigning ? 'Confirmando...' : `Confirmar Asignación (${evaluation.rank[0].m.id})`}
                        </button>
                      </div>
                    </>
                  )}

                  {/* Candidates Table */}
                  {evaluation.rank && evaluation.rank.length > 1 && (
                    <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-zinc-800/80">
                      <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                        Comparativa de otros candidatos evaluados:
                      </span>
                      <div className="overflow-x-auto mt-1.5">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="text-[#717171] text-[10px] uppercase border-b border-zinc-200 dark:border-zinc-800">
                              <th className="py-1">Móvil</th>
                              <th className="py-1">Tipo</th>
                              <th className="py-1">ETA</th>
                              <th className="py-1">SLA</th>
                              <th className="py-1">Costo</th>
                              <th className="py-1">Acción</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/50">
                            {evaluation.rank.slice(1).map((cand) => (
                              <tr key={cand.m.id}>
                                <td className="py-1.5 font-bold">{cand.m.id}</td>
                                <td className="py-1.5">{cand.m.t}</td>
                                <td className="py-1.5 font-mono">{cand.eta.toFixed(1)} min</td>
                                <td className="py-1.5">
                                  {cand.meets ? <span className="text-emerald-500 font-semibold">Cumple</span> : <span className="text-[#FE1E2E]">Excede</span>}
                                </td>
                                <td className="py-1.5 font-mono">${Math.round(cand.cost).toLocaleString('es-CO')}</td>
                                <td className="py-1.5">
                                  <button
                                    onClick={() => handleAssign(cand.m.id, cand.eta, cand.cost)}
                                    className="text-xs text-[#FE1E2E] font-semibold hover:underline"
                                  >
                                    Forzar Asignación
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="p-8 rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#15181B] text-center text-zinc-500 text-xs">
              Seleccione una solicitud para ver los detalles.
            </div>
          )}
        </div>
      </div>

      {/* Cancellation Modal */}
      {showCancelModal && selectedSol && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-md p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-500 font-black text-sm">
              <Ban className="w-5 h-5" /> Cancelar Servicio {selectedSol.id}
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Al cancelar el servicio, la ambulancia asignada <b>{selectedSol.mv || 'en cola'}</b> será liberada inmediatamente y quedará disponible para otras emergencias.
            </p>

            <div className="space-y-1.5 text-xs">
              <label className="block font-bold text-zinc-700 dark:text-zinc-300">Motivo de Cancelación:</label>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-semibold text-zinc-900 dark:text-zinc-100"
              >
                <option value="Paciente se trasladó por sus propios medios">Paciente se trasladó por sus propios medios</option>
                <option value="Desistimiento voluntario del usuario">Desistimiento voluntario del usuario</option>
                <option value="Falsa alarma / Error de llamada / Duplicado">Falsa alarma / Error de llamada / Duplicado</option>
                <option value="Fallecimiento antes de arribo">Fallecimiento antes de arribo</option>
                <option value="Atención resuelta en sitio sin necesidad de traslado">Atención resuelta en sitio sin necesidad de traslado</option>
              </select>
            </div>

            <div className="flex gap-2 text-xs pt-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={canceling}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black transition-all shadow-sm"
              >
                {canceling ? 'Cancelando...' : 'Confirmar Cancelación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reclassification En Route Modal */}
      {showReclassModal && selectedSol && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-amber-600 font-black text-sm">
              <Sliders className="w-5 h-5" /> Reclasificar Urgencia (Móvil en Camino)
            </div>

            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-between">
              <div>
                <span className="text-[10px] text-zinc-400 font-bold uppercase">Estado Actual</span>
                <div className="font-bold">Prioridad {selectedSol.cls} · Móvil: {selectedSol.mv || 'Sin asignar'}</div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-zinc-400 font-bold uppercase">SLA Actual</span>
                <div className="font-mono font-bold text-[#FE1E2E]">≤ {OBJ[selectedSol.cls]} min</div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Nueva Prioridad Triaje Manchester:</label>
                <select
                  value={reclassPriority}
                  onChange={(e) => setReclassPriority(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-black text-zinc-900 dark:text-zinc-100"
                >
                  <option value="01">01 · ROJO · Emergencia Vital (Objetivo SLA: 15 min)</option>
                  <option value="02">02 · NARANJA · Urgencia Médica (Objetivo SLA: 20 min)</option>
                  <option value="07">07 · AMARILLO · Priorizado (Objetivo SLA: 45 min)</option>
                  <option value="03">03 · VERDE · Consulta Domiciliaria (Objetivo SLA: 90 min)</option>
                  <option value="06">06 · AZUL · Consulta No Urgente (Objetivo SLA: 180 min)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Motivo Clínico de la Reclasificación:</label>
                <textarea
                  rows={2}
                  value={reclassReason}
                  onChange={(e) => setReclassReason(e.target.value)}
                  placeholder="Detalle la evolución del paciente reportada en segunda llamada..."
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium text-zinc-900 dark:text-zinc-100"
                />
              </div>

              {/* Capability mismatch alert */}
              {reclassPriority === '01' && selectedSol.mv && fleet[selectedSol.mv]?.t !== 'TAM' && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    <b>Alerta de Compatibilidad:</b> La unidad en camino <b>{selectedSol.mv}</b> es tipo <b>{fleet[selectedSol.mv]?.t}</b>. Para una emergencia vital P01 se requiere soporte médico avanzado TAM (Medicalizada). Considere reasignar o despachar apoyo complementario.
                  </span>
                </div>
              )}
            </div>

            <div className="flex gap-2 text-xs pt-2">
              <button
                type="button"
                onClick={() => setShowReclassModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReclassification}
                disabled={reclassifying}
                className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black transition-all shadow-sm"
              >
                {reclassifying ? 'Reclasificando...' : 'Aplicar Reclasificación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
