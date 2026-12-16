import React, { useEffect, useState } from 'react';
import { 
  FileText, RefreshCw, Filter, Search, Download, 
  ChevronDown, ChevronRight, ShieldAlert, CheckCircle, Clock 
} from 'lucide-react';
import { fetchEvents } from '../services/api';

const ENTITY_BADGES = {
  solicitud: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  assignment: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  vehicle: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  system: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
};

export default function EventsView() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterType, setFilterType] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRows, setExpandedRows] = useState({});

  const loadEventsList = async () => {
    setLoading(true);
    try {
      const data = await fetchEvents();
      setEvents(data);
    } catch (err) {
      console.error('Error fetching events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEventsList();
    const interval = setInterval(loadEventsList, 5000);
    return () => clearInterval(interval);
  }, []);

  const toggleRow = (id) => {
    setExpandedRows(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredEvents = events.filter(evt => {
    if (filterType !== 'ALL' && evt.entity_type !== filterType) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const actionName = (evt.event_name || evt.action || '').toLowerCase();
      const matchAction = actionName.includes(q);
      const matchEntity = (evt.entity_id || '').toLowerCase().includes(q);
      const matchPayload = JSON.stringify(evt.payload || {}).toLowerCase().includes(q);
      return matchAction || matchEntity || matchPayload;
    }
    return true;
  });

  const exportToJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(events, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `audit_log_emi_falck_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="space-y-4">
      {/* Top Header Card */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-[#FE1E2E]/10 text-[#FE1E2E]">
              <FileText className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-sm font-black tracking-tight text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                <span>Bitácora Inmutable de Auditoría Operativa</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[#717171]">
                  RFC-10 Standard
                </span>
              </h2>
              <p className="text-xs text-[#717171]">
                Registro cronológico inalterable de decisiones algorítmicas, estados de flota y eventos del sistema.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadEventsList}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            onClick={exportToJson}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-xs font-bold text-white transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar JSON</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-3.5 rounded-2xl bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
          {['ALL', 'solicitud', 'assignment', 'vehicle', 'system'].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                filterType === t
                  ? 'bg-[#FE1E2E] text-white shadow-sm'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-[#717171] hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              {t === 'ALL' ? 'Todos los Eventos' : t.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <input
            type="text"
            placeholder="Buscar por ID, acción o contenido..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-zinc-50 dark:bg-[#0C0E10] border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5 pl-8 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500"
          />
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
        </div>
      </div>

      {/* Events Table */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#15181B] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 dark:bg-[#0C0E10] text-[#717171] uppercase text-[10px] tracking-wider border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="py-3 px-4 w-12">#</th>
                <th className="py-3 px-4">Fecha y Hora</th>
                <th className="py-3 px-4">Entidad</th>
                <th className="py-3 px-4">Acción / Evento</th>
                <th className="py-3 px-4">ID Referencia</th>
                <th className="py-3 px-4 text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-500">
                    No se encontraron registros de eventos para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((evt) => {
                  const isExpanded = !!expandedRows[evt.id];
                  const actionName = evt.event_name || evt.action || 'EVENT';
                  const isIncident = actionName.includes('INCIDENT') || actionName.includes('ANOMALIA');

                  return (
                    <React.Fragment key={evt.id}>
                      <tr 
                        onClick={() => toggleRow(evt.id)}
                        className={`cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                          isIncident ? 'bg-[#FE1E2E]/5' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-zinc-400">{evt.id}</td>
                        <td className="py-3 px-4 font-mono text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                          {evt.timestamp ? evt.timestamp.replace('T', ' ').slice(0, 19) : '--'}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${ENTITY_BADGES[evt.entity_type] || 'border-zinc-500'}`}>
                            {evt.entity_type}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-zinc-900 dark:text-zinc-100">
                          <div className="flex items-center gap-1.5">
                            {isIncident && <ShieldAlert className="w-3.5 h-3.5 text-[#FE1E2E]" />}
                            <span className={isIncident ? 'text-[#FE1E2E]' : ''}>{actionName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-zinc-700 dark:text-zinc-300 font-semibold">
                          {evt.entity_id}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button className="p-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-zinc-50 dark:bg-[#0C0E10]">
                          <td colSpan={6} className="py-3 px-6">
                            <div className="p-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-[11px] overflow-x-auto text-zinc-800 dark:text-zinc-200">
                              <div className="font-bold text-[#717171] mb-1">Payload JSON:</div>
                              <pre>{JSON.stringify(evt.payload, null, 2)}</pre>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}