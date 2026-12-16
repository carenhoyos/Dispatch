import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import KpiBar from './components/KpiBar';
import DespachoView from './components/DespachoView';
import RecepcionLlamadaView from './components/RecepcionLlamadaView';
import TripulacionView from './components/TripulacionView';
import UsuarioView from './components/UsuarioView';
import MapaView from './components/MapaView';
import EventsView from './components/EventsView';
import ErrorBoundary from './components/ErrorBoundary';
import { fetchState, changeScenario, subscribeWebSocket } from './services/api';
import { 
  LayoutDashboard, Truck, User, Map, FileText, AlertCircle, 
  Smartphone, Monitor, Radio, ArrowLeft, ChevronLeft, PhoneCall 
} from 'lucide-react';

export default function App() {
  const [state, setState] = useState({
    current_scenario: 'ESC-01',
    fleet: {},
    solicitudes: [],
    escenarios: [],
    zonas: {},
    bases: [],
    reassignments: 0,
    log: []
  });

  const [activeTab, setActiveTab] = useState('recepcion');
  const [userRole, setUserRole] = useState('all');
  const [selectedSolId, setSelectedSolId] = useState(null);
  const [activeMovilId, setActiveMovilId] = useState('MOV-001');
  // Default to false for the pristine Light Theme representing the image!
  const [darkMode, setDarkMode] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isMobilePreview, setIsMobilePreview] = useState(false);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const loadData = async () => {
    try {
      const data = await fetchState();
      setState(data);
      setIsConnected(true);
      if (data.solicitudes?.length && !selectedSolId) {
        setSelectedSolId(data.solicitudes[0].id);
      }
    } catch (err) {
      setIsConnected(false);
    }
  };

  useEffect(() => {
    loadData();

    const ws = subscribeWebSocket((msg) => {
      if (msg.type === 'STATE_UPDATE' || msg.type === 'INIT') {
        setState(msg.data);
        setIsConnected(true);
      }
    });

    const interval = setInterval(loadData, 4000);
    return () => {
      clearInterval(interval);
      if (ws) ws.close();
    };
  }, []);

  const handleScenarioChange = async (scenId) => {
    try {
      await changeScenario(scenId);
      const data = await fetchState();
      setState(data);
      if (data.solicitudes?.length) {
        setSelectedSolId(data.solicitudes[0].id);
      }
      if (data.fleet) {
        const firstM = Object.keys(data.fleet)[0];
        if (firstM) setActiveMovilId(firstM);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleRoleChange = (role) => {
    setUserRole(role);
    if (role === 'operador') setActiveTab('recepcion');
    else if (role === 'despacho') setActiveTab('despacho');
    else if (role === 'tripulacion') setActiveTab('tripulacion');
    else if (role === 'usuario') setActiveTab('usuario');
    else if (role === 'auditoria') setActiveTab('events');
  };

  const tabs = [
    { id: 'recepcion', label: 'Recepción & Triaje Clínico', shortLabel: 'Triaje Llamadas', icon: PhoneCall },
    { id: 'despacho', label: 'Centro Despacho CAD', shortLabel: 'Despacho CAD', icon: LayoutDashboard },
    { id: 'tripulacion', label: 'App Conductor (Waze)', shortLabel: 'Conductor Waze', icon: Truck },
    { id: 'usuario', label: 'Tracking Paciente (Uber)', shortLabel: 'Paciente Uber', icon: User },
    { id: 'mapa', label: 'Google Maps Flota', shortLabel: 'Mapa Flota', icon: Map },
    { id: 'events', label: 'Auditoría & Eventos', shortLabel: 'Auditoría', icon: FileText },
  ];

  const anomaliaCount = (state.solicitudes || []).filter(s => s.tripState === 'ANOMALIA').length;

  // View Content Renderer
  const renderCurrentView = () => {
    switch (activeTab) {
      case 'recepcion':
        return (
          <RecepcionLlamadaView
            zonas={state.zonas}
            fleet={state.fleet}
            manualTraffic={state.manual_traffic}
            onCreated={(newId) => {
              setSelectedSolId(newId);
              loadData();
            }}
            onNavigateToCAD={() => {
              setActiveTab('despacho');
            }}
          />
        );
      case 'despacho':
        return (
          <DespachoView
            solicitudes={state.solicitudes || []}
            fleet={state.fleet || {}}
            selectedSolId={selectedSolId}
            onSelectSol={setSelectedSolId}
            zonas={state.zonas}
            onRefresh={loadData}
            onNavigateToRecepcion={() => setActiveTab('recepcion')}
          />
        );
      case 'tripulacion':
        return (
          <TripulacionView
            fleet={state.fleet || {}}
            solicitudes={state.solicitudes || []}
            activeMovilId={activeMovilId}
            onSelectMovil={setActiveMovilId}
            zonas={state.zonas}
            darkMode={darkMode}
            onRefresh={loadData}
          />
        );
      case 'usuario':
        return (
          <UsuarioView
            solicitudes={state.solicitudes || []}
            fleet={state.fleet || {}}
            activeSolId={selectedSolId}
            onSelectSol={setSelectedSolId}
            zonas={state.zonas}
            darkMode={darkMode}
            onRefresh={loadData}
          />
        );
      case 'mapa':
        return (
          <MapaView
            fleet={state.fleet}
            solicitudes={state.solicitudes}
            bases={state.bases}
            zonas={state.zonas}
            darkMode={darkMode}
          />
        );
      case 'events':
        return <EventsView />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0C0E10] text-[#1A1D20] dark:text-zinc-50 flex flex-col font-['DM_Sans',sans-serif] transition-colors">
      <Header
        currentScenario={state.current_scenario}
        escenarios={state.escenarios || []}
        onScenarioChange={handleScenarioChange}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        isConnected={isConnected}
        isMobilePreview={isMobilePreview}
        setIsMobilePreview={setIsMobilePreview}
        userRole={userRole}
        onRoleChange={handleRoleChange}
      />

      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-4 py-4 sm:py-6">
        {/* KPI Summary (Hidden when in smartphone simulation preview or on very small screens) */}
        {!isMobilePreview && (
          <div className="hidden sm:block">
            <KpiBar
              fleet={state.fleet}
              solicitudes={state.solicitudes}
              reassignments={state.reassignments}
            />
          </div>
        )}

        {/* Desktop Navigation Tabs */}
        {!isMobilePreview && (
          <div className="hidden md:flex border-b border-[#E5E7EB] dark:border-zinc-800 mb-6 gap-2 overflow-x-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-2.5 font-black text-xs border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'border-[#FE1E2E] text-[#FE1E2E] bg-[#FE1E2E]/5 rounded-t-xl shadow-sm'
                      : 'border-transparent text-[#717171] hover:text-[#1A1D20] dark:hover:text-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                  {tab.id === 'despacho' && anomaliaCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-[#FE1E2E] text-white animate-pulse">
                      {anomaliaCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Mobile Preview Frame (For testing mobile experience on desktop) */}
        {isMobilePreview ? (
          <div className="py-2 flex flex-col items-center justify-center">
            {/* Prominent Exit Floating Controls */}
            <div className="w-[390px] mb-3 flex items-center justify-between px-1">
              <button
                onClick={() => setIsMobilePreview(false)}
                className="px-4 py-2 rounded-2xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-black flex items-center gap-1.5 shadow-lg transition-all active:scale-95"
              >
                <ArrowLeft className="w-4 h-4" /> Volver a Escritorio
              </button>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold text-[#717171] uppercase tracking-wider bg-white dark:bg-[#15181B] px-2.5 py-1 rounded-xl border border-[#E5E7EB] dark:border-zinc-800 shadow-sm">
                  iPhone 15 Pro
                </span>
                <button
                  onClick={() => setIsMobilePreview(false)}
                  className="p-1.5 rounded-xl bg-white dark:bg-[#15181B] border border-[#E5E7EB] dark:border-zinc-800 text-zinc-500 hover:text-[#FE1E2E] text-xs font-black transition-colors"
                  title="Cerrar vista móvil"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Smartphone Shell */}
            <div className="w-[390px] h-[780px] bg-black rounded-[50px] p-3 shadow-2xl border-4 border-zinc-800 relative flex flex-col overflow-hidden">
              {/* Dynamic Island / Notch */}
              <div className="absolute top-4 left-1/2 -translate-x-1/2 w-28 h-5 bg-black rounded-full z-50 flex items-center justify-center">
                <div className="w-2.5 h-2.5 rounded-full bg-zinc-900 border border-zinc-800 mr-2" />
                <div className="w-2 h-2 rounded-full bg-zinc-900" />
              </div>

              {/* Mobile Screen Container */}
              <div className="flex-1 bg-[#F8F9FA] dark:bg-[#0C0E10] rounded-[40px] overflow-y-auto pt-7 pb-16 px-3 relative flex flex-col">
                {/* Top In-App Header with Back Button */}
                <div className="flex items-center justify-between px-2 pt-1 pb-2 border-b border-[#E5E7EB] dark:border-zinc-800 mb-2.5">
                  <button
                    onClick={() => setIsMobilePreview(false)}
                    className="flex items-center gap-1 text-xs font-black text-[#FE1E2E] hover:underline"
                    title="Salir del simulador y regresar a vista de escritorio"
                  >
                    <ChevronLeft className="w-4 h-4" /> Escritorio
                  </button>
                  <div className="flex items-center gap-1 text-[11px] font-black text-[#1A1D20] dark:text-zinc-200">
                    <span className="text-[#717171]">emi</span>
                    <span className="text-[#FE1E2E]">FALCK</span>
                  </div>
                  <span className="text-[10px] font-bold text-[#717171] font-mono">9:41</span>
                </div>

                <ErrorBoundary key={`frame-${activeTab}`}>
                  {renderCurrentView()}
                </ErrorBoundary>

                {/* Mobile Bottom Bar Inside Frame */}
                <div className="absolute bottom-0 left-0 right-0 bg-white/95 dark:bg-[#15181B]/95 backdrop-blur-md border-t border-[#E5E7EB] dark:border-zinc-800 px-2 py-1.5 flex justify-around items-center z-40">
                  {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex flex-col items-center justify-center py-1 px-1.5 rounded-xl transition-colors ${
                          isActive
                            ? 'text-[#FE1E2E] font-black'
                            : 'text-[#717171] hover:text-[#1A1D20]'
                        }`}
                      >
                        <Icon className="w-4 h-4 mb-0.5" />
                        <span className="text-[9px] font-bold leading-none">{tab.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bottom Home Indicator */}
              <div 
                onClick={() => setIsMobilePreview(false)}
                title="Tocar barra de inicio para salir del simulador móvil"
                className="w-32 h-1 bg-zinc-600 rounded-full mx-auto my-1.5 cursor-pointer hover:bg-zinc-400 transition-colors" 
              />
            </div>
          </div>
        ) : (
          /* Normal Responsive View */
          <div className="w-full">
            <ErrorBoundary key={`normal-${activeTab}`}>
              {renderCurrentView()}
            </ErrorBoundary>
          </div>
        )}
      </main>

      {/* Real Mobile Bottom Navigation Bar (Visible on phones & tablets <= 768px) */}
      {!isMobilePreview && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-[#15181B]/95 backdrop-blur-md border-t border-[#E5E7EB] dark:border-zinc-800 px-2 py-2 flex justify-around items-center z-50 shadow-lg safe-area-pb">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition-all ${
                  isActive
                    ? 'text-[#FE1E2E] font-black scale-105'
                    : 'text-[#717171] hover:text-[#1A1D20]'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5 mb-0.5" />
                  {tab.id === 'despacho' && anomaliaCount > 0 && (
                    <span className="absolute -top-1 -right-1.5 w-2.5 h-2.5 rounded-full bg-[#FE1E2E] animate-ping" />
                  )}
                </div>
                <span className="text-[10px] font-bold">{tab.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}