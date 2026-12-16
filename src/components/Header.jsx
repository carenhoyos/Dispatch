import React from 'react';
import { Sun, Moon, RefreshCw, Smartphone, ArrowLeft, Users, Shield, Headphones } from 'lucide-react';

export default function Header({ 
  currentScenario, 
  escenarios = [], 
  onScenarioChange, 
  darkMode, 
  setDarkMode, 
  isConnected,
  isMobilePreview,
  setIsMobilePreview,
  userRole = 'all',
  onRoleChange
}) {
  const roles = [
    { id: 'all', label: 'Todos los Roles (Global)', icon: Users, badge: 'Omnicanal' },
    { id: 'operador', label: 'Operador de Triaje (Llamadas)', icon: Headphones, badge: 'Centro Experiencia' },
    { id: 'despacho', label: 'Despachador CAD (Flota)', icon: Shield, badge: 'Regulador' },
    { id: 'tripulacion', label: 'Tripulación / Móvil (Waze)', icon: Smartphone, badge: 'Ambulancia' },
    { id: 'usuario', label: 'Paciente / Solicitante (Uber)', icon: Users, badge: 'Tracking' },
    { id: 'auditoria', label: 'Supervisor / Auditoría', icon: Shield, badge: 'Calidad' }
  ];

  return (
    <header className="border-b border-[#E5E7EB] dark:border-zinc-800 bg-white dark:bg-[#15181B] sticky top-0 z-50 shadow-sm transition-colors">
      <div className="max-w-[1600px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand with Official Logo */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center p-1 border border-[#E5E7EB] shadow-sm">
            <img
              src="/logo_emi_falck.png"
              alt="Logo emi FALCK"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-black tracking-tight flex items-center">
                <span className="text-[#717171] lowercase text-lg font-black tracking-tight">emi</span>
                <span className="text-[#FE1E2E] font-black uppercase tracking-wider text-base ml-1.5">FALCK</span>
                <span className="text-xs font-semibold text-[#717171] ml-2 hidden sm:inline">· Despacho y Asistencia</span>
              </h1>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                isConnected 
                  ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20' 
                  : 'bg-zinc-500/10 text-zinc-500 border border-zinc-500/20'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-500'}`} />
                {isConnected ? 'En Vivo' : 'Offline'}
              </span>
            </div>
            <p className="text-[11px] text-[#717171] hidden sm:block">
              Plataforma Integral Multiusuario: Triaje Telefónico, Centro CAD, Waze Móvil y Tracking Uber
            </p>
          </div>
        </div>

        {/* User Role Switcher */}
        <div className="flex items-center gap-1 bg-[#F4F5F7] dark:bg-[#1E2226] border border-[#E5E7EB] dark:border-zinc-700 rounded-2xl p-1 shadow-inner">
          <span className="text-[10px] font-black uppercase tracking-wider text-zinc-500 px-2 hidden lg:inline">
            Perfil de Usuario:
          </span>
          <select
            value={userRole}
            onChange={(e) => onRoleChange && onRoleChange(e.target.value)}
            className="bg-transparent text-xs font-black text-zinc-900 dark:text-zinc-100 focus:outline-none cursor-pointer py-1 px-2 rounded-xl hover:bg-white dark:hover:bg-zinc-800 transition-colors"
          >
            {roles.map(r => (
              <option key={r.id} value={r.id} className="text-zinc-900 dark:text-zinc-100 dark:bg-zinc-900 font-semibold">
                👤 {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2">
          {/* Mobile Preview Toggle Button */}
          <button
            onClick={() => setIsMobilePreview(!isMobilePreview)}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all border ${
              isMobilePreview
                ? 'bg-[#FE1E2E] text-white border-[#FE1E2E] shadow-md ring-2 ring-[#FE1E2E]/30'
                : 'bg-white dark:bg-[#1E2226] text-[#717171] border-[#E5E7EB] dark:border-zinc-700 hover:text-[#FE1E2E]'
            }`}
            title="Alternar simulador de vista móvil (Smartphone App)"
          >
            {isMobilePreview ? <ArrowLeft className="w-3.5 h-3.5 text-white" /> : <Smartphone className="w-3.5 h-3.5 text-[#FE1E2E]" />}
            <span>{isMobilePreview ? '← Salir de Vista Móvil' : 'Simular Móvil'}</span>
          </button>

          {/* Scenario Selector */}
          <div className="flex items-center gap-1.5 bg-[#F4F5F7] dark:bg-[#1E2226] border border-[#E5E7EB] dark:border-zinc-700 rounded-xl px-2.5 py-1">
            <span className="text-[11px] font-bold text-[#717171] hidden md:inline">Escenario:</span>
            <select
              value={currentScenario}
              onChange={(e) => onScenarioChange(e.target.value)}
              className="bg-transparent text-xs font-bold text-[#1A1D20] dark:text-zinc-100 focus:outline-none cursor-pointer"
            >
              {escenarios.map((esc) => (
                <option key={esc.id} value={esc.id} className="text-[#1A1D20] dark:text-zinc-100 dark:bg-zinc-900">
                  {esc.id} · {esc.n}
                </option>
              ))}
            </select>
          </div>

          {/* Reset Scenario */}
          <button
            onClick={() => onScenarioChange(currentScenario)}
            title="Reiniciar Escenario"
            className="p-1.5 rounded-xl border border-[#E5E7EB] dark:border-zinc-700 bg-white dark:bg-[#1E2226] hover:bg-[#F4F5F7] text-[#717171] hover:text-[#FE1E2E] transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {/* Theme Toggle */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            title="Cambiar modo Claro / Oscuro"
            className="p-1.5 rounded-xl border border-[#E5E7EB] dark:border-zinc-700 bg-white dark:bg-[#1E2226] hover:bg-[#F4F5F7] text-[#717171] hover:text-[#FE1E2E] transition-colors"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-[#717171]" />}
          </button>
        </div>
      </div>
    </header>
  );
}