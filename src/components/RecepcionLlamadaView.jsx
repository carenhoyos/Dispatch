import React, { useState, useEffect } from 'react';
import { 
  PhoneCall, ShieldAlert, Sparkles, CheckCircle2, AlertTriangle, 
  Clock, ArrowRight, ArrowLeft, Radio, Building2, MapPin, 
  HelpCircle, UserCheck, Flame, Stethoscope, FileText, User, Home
} from 'lucide-react';
import { fetchTriageProtocols, createNewSolicitud } from '../services/api';

const PRIORITY_COLORS = {
  '01': { bg: 'bg-[#FE1E2E]/10', text: 'text-[#FE1E2E]', border: 'border-[#FE1E2E]/30', dot: 'bg-[#FE1E2E]', label: 'P01 · Rojo · Emergencia Vital' },
  '02': { bg: 'bg-amber-500/10', text: 'text-amber-500', border: 'border-amber-500/30', dot: 'bg-amber-500', label: 'P02 · Naranja · Urgencia Médica' },
  '07': { bg: 'bg-yellow-500/10', text: 'text-yellow-500', border: 'border-yellow-500/30', dot: 'bg-yellow-500', label: 'P07 · Amarillo · Priorizado' },
  '03': { bg: 'bg-emerald-500/10', text: 'text-emerald-500', border: 'border-emerald-500/20', dot: 'bg-emerald-500', label: 'P03 · Verde · Consulta Médica' },
  '06': { bg: 'bg-blue-500/10', text: 'text-blue-500', border: 'border-blue-500/20', dot: 'bg-blue-500', label: 'P06 · Azul · No Urgente' },
};

const OBJ = { '01': 15, '02': 20, '07': 45, '03': 90, '06': 180 };
const NM = { '01': 'Emergencia', '02': 'Urgencia', '07': 'Priorizado', '03': 'Consulta', '06': 'No urgente' };
const PREF = {
  '01': 'TAM (Medicalizada / UCI)',
  '02': 'TAB (Básica Asistencial) o TAM',
  '07': 'VMD (Visita Médica Domicilio)',
  '03': 'VMD (Visita Médica Domicilio)',
  '06': 'VMD (Consulta Banal / Teleorientación)'
};

const UPGRADE_MAP = {
  '06': '03',
  '03': '07',
  '07': '02',
  '02': '01',
  '01': '01'
};

export default function RecepcionLlamadaView({ 
  zonas = {}, 
  fleet = {}, 
  onCreated, 
  onNavigateToCAD,
  manualTraffic = 1.0 
}) {
  const [protocols, setProtocols] = useState({ clf: [], nt: {}, mods: [] });
  const [loadingProtocols, setLoadingProtocols] = useState(true);

  // Stepper State
  const [step, setStep] = useState(1);

  // Patient Fields
  const [pacienteNombre, setPacienteNombre] = useState('Carlos Andrés Gómez Restrepo');
  const [pacienteDocumento, setPacienteDocumento] = useState('71.234.567');
  const [pacienteTelefono, setPacienteTelefono] = useState('312 458 9210');
  const [pacienteEdad, setPacienteEdad] = useState('58');
  const [afiliacion, setAfiliacion] = useState('EMI_FALCK');

  // Address & Location Fields
  const [direccionExacta, setDireccionExacta] = useState('Cra 43A # 18 Sur - 125, Apto 502');
  const [barrio, setBarrio] = useState('El Poblado');
  const [mun, setMun] = useState('Medellín');
  const [zona, setZona] = useState('Z-MED-10-01');
  const [refDir, setRefDir] = useState('Frente al parque comercial San Fernando Plaza');
  const [canal, setCanal] = useState('TELEFONO');
  const [callerRef, setCallerRef] = useState('');
  const [minuto, setMinuto] = useState(0);

  // Clinical Triage Fields
  const [motivo, setMotivo] = useState('Dolor torácico');
  const [disc, setDisc] = useState('Shock');
  const [selectedMods, setSelectedMods] = useState([]);
  const [confirmedCls, setConfirmedCls] = useState('01');
  const [observacionesClinicas, setObservacionesClinicas] = useState('Paciente hipertenso de base, refiere dolor opresivo irradiado a mandíbula.');
  const [creating, setCreating] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  // Load clinical triage protocols
  useEffect(() => {
    async function load() {
      try {
        const data = await fetchTriageProtocols();
        setProtocols(data);
      } catch (err) {
        console.error('Error cargando protocolos de triaje:', err);
      } finally {
        setLoadingProtocols(false);
      }
    }
    load();
  }, []);

  // Compute municipalities list from zonas
  const zonaKeys = Object.keys(zonas);
  const municipios = Array.from(new Set(zonaKeys.map(k => zonas[k]?.m || 'Medellín')));

  // Filter zones by current municipality
  const filteredZonas = zonaKeys.filter(k => (zonas[k]?.m || 'Medellín') === mun);

  // Motivos list
  const motivos = Array.from(new Set(protocols.clf.map(x => x[2])));

  // Discriminators for selected motivo
  const discriminators = protocols.clf.filter(x => x[2] === motivo);

  // Current base triage calculation
  const currentMatch = protocols.clf.find(x => x[2] === motivo && x[3] === disc);
  const baseCls = currentMatch ? currentMatch[0] : '02';
  
  // Auto check age modifier if age < 1 or > 75
  useEffect(() => {
    const ageNum = parseInt(pacienteEdad);
    if (!isNaN(ageNum) && (ageNum < 1 || ageNum > 75)) {
      if (!selectedMods.includes(0)) {
        setSelectedMods(prev => [...prev, 0]);
      }
    }
  }, [pacienteEdad]);

  // Suggested triage elevated by modifiers
  const hasModifiers = selectedMods.length > 0;
  const suggestedCls = hasModifiers ? UPGRADE_MAP[baseCls] || baseCls : baseCls;

  // Sync confirmedCls when suggestion changes
  useEffect(() => {
    setConfirmedCls(suggestedCls);
  }, [suggestedCls]);

  const handleSelectDisc = (d) => {
    setDisc(d);
  };

  const toggleModifier = (index) => {
    if (selectedMods.includes(index)) {
      setSelectedMods(selectedMods.filter(i => i !== index));
    } else {
      setSelectedMods([...selectedMods, index]);
    }
  };

  const handleMotivoChange = (newMot) => {
    setMotivo(newMot);
    const firstDisc = protocols.clf.find(x => x[2] === newMot);
    if (firstDisc) {
      setDisc(firstDisc[3]);
    }
  };

  // Quick evaluation of fleet for Step 3
  const activeFleet = Object.values(fleet || {});
  const availableCount = activeFleet.filter(m => m.estado === 'DISPONIBLE' || m.estado === 'RETORNANDO').length;
  const outOfServiceCount = activeFleet.filter(m => m.estado === 'FUERA_SERVICIO').length;
  const compatibleCount = activeFleet.filter(m => {
    if (m.estado === 'FUERA_SERVICIO') return false;
    if (confirmedCls === '01') return m.t === 'TAM' || m.t === 'TAB';
    return true;
  }).length;

  const handleFinishAndDispatch = async () => {
    setCreating(true);
    try {
      const generatedRef = callerRef.trim() || `TEL-${Math.floor(1000 + Math.random() * 9000)}`;
      const payload = {
        canal,
        caller_reference: generatedRef,
        paciente_nombre: pacienteNombre.trim() || 'Paciente sin identificar',
        paciente_edad: parseInt(pacienteEdad) || 45,
        paciente_telefono: pacienteTelefono.trim() || '300 000 0000',
        paciente_documento: pacienteDocumento.trim() || 'CC-NoRegistrado',
        afiliacion,
        direccion_exacta: direccionExacta.trim() || refDir || `${mun} - sector céntrico`,
        barrio: barrio.trim() || mun,
        mun,
        zona,
        ref: refDir || direccionExacta,
        motivo,
        disc: observacionesClinicas ? `${disc} (${observacionesClinicas})` : disc,
        mods: selectedMods,
        cls: confirmedCls,
        min: minuto,
        required_capabilities: confirmedCls === '01' ? ['ADVANCED'] : (confirmedCls === '03' || confirmedCls === '06') ? ['DOCTOR_HOME'] : ['BASIC']
      };

      const res = await createNewSolicitud(payload);
      setCreatedResult(res);

      if (onCreated) {
        onCreated(res.solicitud_id);
      }
    } catch (err) {
      alert('Error registrando solicitud: ' + err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Banner: Protocolo de Recepción emi FALCK */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FE1E2E]/10 flex items-center justify-center text-[#FE1E2E]">
            <PhoneCall className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-[#FE1E2E] text-white">
                Recepción & Triaje CAD
              </span>
              <span className="text-xs font-mono font-bold text-zinc-500">Formulario Oficial emi FALCK</span>
            </div>
            <h2 className="text-lg font-black text-zinc-950 dark:text-zinc-50 mt-0.5">
              Registro Clínico de Llamada y Triaje Manchester
            </h2>
            <p className="text-xs text-[#717171] dark:text-zinc-400">
              Captura estructurada de datos del paciente, dirección de respuesta y clasificación clínica
            </p>
          </div>
        </div>

        {/* Stepper Navigator */}
        <div className="flex items-center gap-1.5 self-center">
          {[
            { num: 1, title: 'Formulario & Triaje' },
            { num: 2, title: 'Clasificación' },
            { num: 3, title: 'Flota & Despacho' },
          ].map((s) => {
            const isActive = step === s.num;
            const isDone = step > s.num;
            return (
              <button
                key={s.num}
                onClick={() => setStep(s.num)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  isActive
                    ? 'bg-[#FE1E2E] text-white shadow-sm'
                    : isDone
                    ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                    : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-400'
                }`}
              >
                <span>{s.num}.</span>
                <span>{s.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: Formulario Completo de Recepción */}
      {step === 1 && (
        <div className="p-6 rounded-3xl bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-6">
          <div className="border-b border-zinc-100 dark:border-zinc-800/80 pb-3 flex items-center justify-between">
            <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#FE1E2E] text-white flex items-center justify-center text-xs">1</span>
              Formulario de Ingreso de Solicitud (Llamada Entrante)
            </h3>
            <span className="text-[11px] text-zinc-400 font-mono">ID sugerido: SOL-AUTO</span>
          </div>

          {/* SECCIÓN A: DATOS DEL PACIENTE Y AFILIACIÓN */}
          <div className="space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#FE1E2E] flex items-center gap-1.5">
              <User className="w-4 h-4" /> A. Identificación del Paciente y Afiliación
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="lg:col-span-2">
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  Nombre Completo del Paciente <span className="text-[#FE1E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Carlos Andrés Gómez Restrepo"
                  value={pacienteNombre}
                  onChange={(e) => setPacienteNombre(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  Cédula / Documento Identidad
                </label>
                <input
                  type="text"
                  placeholder="Ej: 71.234.567"
                  value={pacienteDocumento}
                  onChange={(e) => setPacienteDocumento(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium text-zinc-900 dark:text-zinc-100 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  Edad del Paciente (años) <span className="text-[#FE1E2E]">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  max={110}
                  required
                  placeholder="Ej: 58"
                  value={pacienteEdad}
                  onChange={(e) => setPacienteEdad(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  Teléfono / Móvil de Contacto <span className="text-[#FE1E2E]">*</span>
                </label>
                <input
                  type="tel"
                  required
                  placeholder="Ej: 312 458 9210"
                  value={pacienteTelefono}
                  onChange={(e) => setPacienteTelefono(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Afiliación / Cobertura</label>
                <select
                  value={afiliacion}
                  onChange={(e) => setAfiliacion(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium text-zinc-900 dark:text-zinc-100"
                >
                  <option value="EMI_FALCK">Afiliado Directo emi FALCK</option>
                  <option value="POLIZA_SURAMERICANA">Convenio Póliza Salud Sura</option>
                  <option value="POLIZA_ALLIANZ">Convenio Allianz / AXA</option>
                  <option value="PARTICULAR">Servicio Particular Inmediato</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Canal de Entrada</label>
                <select
                  value={canal}
                  onChange={(e) => setCanal(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium text-zinc-900 dark:text-zinc-100"
                >
                  <option value="TELEFONO">📞 Línea Telefónica (123 / EMI)</option>
                  <option value="APP">📱 App Móvil Paciente</option>
                  <option value="WHATSAPP">💬 Asistente WhatsApp</option>
                  <option value="OTRO">🌐 Convenio Externo</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Ref. Llamada (Opcional)</label>
                <input
                  type="text"
                  placeholder="Ej: TEL-911"
                  value={callerRef}
                  onChange={(e) => setCallerRef(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-mono text-zinc-900 dark:text-zinc-100"
                />
              </div>
            </div>
          </div>

          {/* SECCIÓN B: DIRECCIÓN Y LOCALIZACIÓN */}
          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#FE1E2E] flex items-center gap-1.5">
              <Home className="w-4 h-4" /> B. Dirección Exacta de la Emergencia
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  Dirección Exacta de la Emergencia <span className="text-[#FE1E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Cra 43A # 18 Sur - 125, Apto 502"
                  value={direccionExacta}
                  onChange={(e) => setDireccionExacta(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Barrio / Sector</label>
                <input
                  type="text"
                  placeholder="Ej: El Poblado"
                  value={barrio}
                  onChange={(e) => setBarrio(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Municipio</label>
                <select
                  value={mun}
                  onChange={(e) => {
                    setMun(e.target.value);
                    const firstZ = zonaKeys.find(k => (zonas[k]?.m || 'Medellín') === e.target.value);
                    if (firstZ) setZona(firstZ);
                  }}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100"
                >
                  {municipios.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">
                  Punto de Referencia para la Ambulancia
                </label>
                <input
                  type="text"
                  placeholder="Ej: Frente al parque comercial San Fernando Plaza, portería vehicular"
                  value={refDir}
                  onChange={(e) => setRefDir(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium text-zinc-900 dark:text-zinc-100"
                />
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Zona Operativa CAD</label>
                <select
                  value={zona}
                  onChange={(e) => setZona(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-bold text-zinc-900 dark:text-zinc-100"
                >
                  {filteredZonas.map(zk => (
                    <option key={zk} value={zk}>
                      {zk} · {zonas[zk]?.c || zonas[zk]?.n}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 dark:text-zinc-300 mb-1">Minuto Escenario (Tráfico)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={minuto}
                  onChange={(e) => setMinuto(parseInt(e.target.value) || 0)}
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 font-medium text-zinc-900 dark:text-zinc-100 font-mono"
                />
              </div>
            </div>
          </div>

          {/* SECCIÓN C: TRIAJE CLÍNICO MANCHESTER */}
          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#FE1E2E] flex items-center gap-1.5">
              <Stethoscope className="w-4 h-4" /> C. Triaje Manchester: Motivo Clínico y Discriminadores
            </h4>

            <div>
              <label className="block font-bold text-xs text-zinc-900 dark:text-zinc-100 mb-1">
                Motivo Clínico de Consulta (Protocolo Manchester):
              </label>
              <select
                value={motivo}
                onChange={(e) => handleMotivoChange(e.target.value)}
                className="w-full p-3 rounded-2xl border-2 border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-sm font-black text-zinc-950 dark:text-zinc-50"
              >
                {motivos.map(m => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            {/* Discriminadores with questions */}
            <div className="space-y-2">
              <label className="block font-bold text-xs text-[#717171] uppercase tracking-wide">
                Discriminador de Mayor Gravedad Observado:
              </label>
              <p className="text-[11px] text-zinc-500">
                Seleccione el hallazgo de mayor gravedad reportado. Las notas guían las preguntas clave que el operador debe realizar.
              </p>

              <div className="space-y-2 mt-2">
                {discriminators.map((dItem, idx) => {
                  const dName = dItem[3];
                  const isSelected = disc === dName;
                  const itemKey = `${motivo}|${dName}`;
                  const itemNote = protocols.nt[itemKey] || '';

                  return (
                    <div
                      key={idx}
                      onClick={() => handleSelectDisc(dName)}
                      className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                        isSelected
                          ? 'border-[#FE1E2E] bg-[#FE1E2E]/5 ring-1 ring-[#FE1E2E]/30'
                          : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#111315] hover:border-zinc-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="discriminator"
                          checked={isSelected}
                          onChange={() => handleSelectDisc(dName)}
                          className="text-[#FE1E2E] focus:ring-[#FE1E2E]"
                        />
                        <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100">
                          {dName}
                        </span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold border ${PRIORITY_COLORS[dItem[0]]?.border} ${PRIORITY_COLORS[dItem[0]]?.bg} ${PRIORITY_COLORS[dItem[0]]?.text}`}>
                          {dItem[0]} {dItem[1]}
                        </span>
                      </div>

                      {itemNote && (
                        <div
                          className="mt-2 ml-6 text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed bg-white dark:bg-zinc-900/60 p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800"
                          dangerouslySetInnerHTML={{ __html: itemNote }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modificadores de Prioridad */}
            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 space-y-2">
              <label className="block font-bold text-xs text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-amber-500" />
                Modificadores Generales de Prioridad (Sube un nivel de respuesta):
              </label>

              <div className="space-y-1.5 mt-2">
                {protocols.mods.map((modText, mIdx) => {
                  const isChecked = selectedMods.includes(mIdx);
                  return (
                    <label
                      key={mIdx}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-all ${
                        isChecked
                          ? 'border-amber-500/50 bg-amber-500/10 font-bold text-amber-600 dark:text-amber-400'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111315] text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleModifier(mIdx)}
                        className="rounded text-[#FE1E2E] focus:ring-[#FE1E2E]"
                      />
                      <span>{modText}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Observaciones Clínicas Libres */}
            <div>
              <label className="block font-bold text-xs text-zinc-700 dark:text-zinc-300 mb-1">
                Observaciones Clínicas / Antecedentes Reportados en Llamada:
              </label>
              <textarea
                rows={2}
                value={observacionesClinicas}
                onChange={(e) => setObservacionesClinicas(e.target.value)}
                placeholder="Síntomas específicos, antecedentes patológicos, alergias o situación en escena..."
                className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <button
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-black transition-all shadow-md"
            >
              <span>Continuar a Clasificación de Triaje</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Clasificación de Triaje Manchester */}
      {step === 2 && (
        <div className="p-6 rounded-3xl bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-6">
          <div className="border-b border-zinc-100 dark:border-zinc-800/80 pb-3 flex items-center justify-between">
            <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#FE1E2E] text-white flex items-center justify-center text-xs">2</span>
              Paso 2: Clasificación de Triaje Sugerida vs Confirmada
            </h3>
            <span className="text-[11px] text-zinc-400">Algoritmo Manchester Regulado</span>
          </div>

          {/* Patient Card Preview */}
          <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase font-bold text-zinc-500">Paciente Registrado</span>
              <div className="text-sm font-black text-zinc-900 dark:text-zinc-100">{pacienteNombre} ({pacienteEdad} años)</div>
              <div className="text-[11px] text-zinc-500">{direccionExacta} · {barrio}, {mun}</div>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-zinc-500">Teléfono Contacto</span>
              <div className="font-mono font-bold text-zinc-800 dark:text-zinc-200">{pacienteTelefono}</div>
            </div>
          </div>

          {/* Triaje Calculation Summary Card */}
          <div className="p-5 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold text-zinc-500">Resultado Algorítmico Manchester</span>
                <h4 className="text-base font-black text-zinc-950 dark:text-zinc-50">
                  Triaje Inicial: <span className="text-[#FE1E2E]">{baseCls} ({NM[baseCls]})</span>
                </h4>
              </div>
              <span className={`px-3 py-1 rounded-xl text-xs font-bold border ${PRIORITY_COLORS[suggestedCls]?.border} ${PRIORITY_COLORS[suggestedCls]?.bg} ${PRIORITY_COLORS[suggestedCls]?.text}`}>
                Sugerencia: {suggestedCls}
              </span>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-300">
              Clasificación base por motivo <b>«{motivo} — {disc}»</b>.
              {hasModifiers && (
                <span className="text-amber-600 dark:text-amber-400 font-bold ml-1">
                  Por {selectedMods.length} modificador(es) de riesgo detectado(s), se eleva automáticamente a <b>{suggestedCls} ({NM[suggestedCls]})</b>.
                </span>
              )}
            </p>
          </div>

          {/* Operator Confirmation Dropdown */}
          <div className="p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#15181B] space-y-3">
            <label className="block font-bold text-xs text-zinc-900 dark:text-zinc-100">
              Clasificación Confirmada por el Despachador / Médico Regulador:
            </label>

            <select
              value={confirmedCls}
              onChange={(e) => setConfirmedCls(e.target.value)}
              className="w-full p-3 rounded-2xl border-2 border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-sm font-black text-zinc-900 dark:text-zinc-100"
            >
              {['01', '02', '07', '03', '06'].map(c => (
                <option key={c} value={c}>
                  {c} · {NM[c]} (Objetivo SLA: {OBJ[c]} min)
                </option>
              ))}
            </select>

            {confirmedCls !== suggestedCls && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  <b>Discrepancia registrada:</b> Ha seleccionado <b>{confirmedCls}</b>, distinta de la sugerida por el protocolo ({suggestedCls}). Quedará asentada en la auditoría inmutable del CAD con justificación clínica.
                </span>
              </div>
            )}
          </div>

          {/* KPI Target Indicators */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
              <span className="text-[10px] uppercase font-bold text-zinc-500">Prioridad Definitiva</span>
              <div className="text-xl font-black text-[#FE1E2E] mt-1 font-mono">
                {confirmedCls} · {NM[confirmedCls]}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
              <span className="text-[10px] uppercase font-bold text-zinc-500">Tiempo Objetivo SLA</span>
              <div className="text-xl font-black text-zinc-900 dark:text-zinc-100 mt-1 font-mono">
                ≤ {OBJ[confirmedCls]} <span className="text-xs">minutos</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
              <span className="text-[10px] uppercase font-bold text-zinc-500">Unidad Médica Preferida</span>
              <div className="text-xs font-black text-zinc-900 dark:text-zinc-100 mt-1">
                {PREF[confirmedCls]}
              </div>
            </div>
          </div>

          <div className="pt-4 flex items-center justify-between">
            <button
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Atrás a Formulario</span>
            </button>

            <button
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-black transition-all shadow-md"
            >
              <span>Confirmar y Evaluar Flota</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Resumen y Evaluación de Flota */}
      {step === 3 && (
        <div className="p-6 rounded-3xl bg-white dark:bg-[#15181B] border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-6">
          <div className="border-b border-zinc-100 dark:border-zinc-800/80 pb-3 flex items-center justify-between">
            <h3 className="text-sm font-black text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-[#FE1E2E] text-white flex items-center justify-center text-xs">3</span>
              Paso 3: Resumen de la Solicitud y Disponibilidad de Flota
            </h3>
            <span className="text-[11px] text-zinc-400">Pre-despacho Asistencial</span>
          </div>

          {/* Full Summary Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                <tr>
                  <th className="py-2.5 font-bold text-zinc-500 w-1/3">Paciente:</th>
                  <td className="py-2.5 font-bold text-zinc-900 dark:text-zinc-100">
                    {pacienteNombre} · {pacienteEdad} años · Tel: {pacienteTelefono}
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 font-bold text-zinc-500">Dirección de la Escena:</th>
                  <td className="py-2.5 font-bold text-zinc-900 dark:text-zinc-100">
                    {direccionExacta} ({barrio}, {mun}) · Zona {zona}
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 font-bold text-zinc-500">Motivo & Discriminador:</th>
                  <td className="py-2.5 font-bold text-zinc-900 dark:text-zinc-100">
                    {motivo} — <span className="text-[#FE1E2E]">{disc}</span>
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 font-bold text-zinc-500">Clasificación & SLA:</th>
                  <td className="py-2.5">
                    <span className={`px-2 py-0.5 rounded font-bold border text-xs ${PRIORITY_COLORS[confirmedCls]?.border} ${PRIORITY_COLORS[confirmedCls]?.bg} ${PRIORITY_COLORS[confirmedCls]?.text}`}>
                      Prioridad {confirmedCls} ({NM[confirmedCls]})
                    </span>
                    <span className="ml-2 font-mono text-zinc-600 dark:text-zinc-300 font-bold">
                      Objetivo SLA: ≤ {OBJ[confirmedCls]} min
                    </span>
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 font-bold text-zinc-500">Canal & Afiliación:</th>
                  <td className="py-2.5 font-mono text-zinc-700 dark:text-zinc-300">
                    {canal} · {afiliacion}
                  </td>
                </tr>
                <tr>
                  <th className="py-2.5 font-bold text-zinc-500">Factor de Tráfico:</th>
                  <td className="py-2.5 font-mono text-zinc-700 dark:text-zinc-300">
                    {manualTraffic.toFixed(2)}x (Minuto {minuto})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Quick Fleet Health Banner */}
          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
              <span className="text-[10px] uppercase font-bold text-zinc-500">Ambulancias Compatibles</span>
              <div className="text-xl font-black text-emerald-500 mt-1 font-mono">
                {compatibleCount}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
              <span className="text-[10px] uppercase font-bold text-zinc-500">Disponibles Ahora</span>
              <div className="text-xl font-black text-blue-500 mt-1 font-mono">
                {availableCount}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#111315] border border-zinc-200 dark:border-zinc-800">
              <span className="text-[10px] uppercase font-bold text-zinc-500">Fuera de Servicio / Daño</span>
              <div className="text-xl font-black text-[#FE1E2E] mt-1 font-mono">
                {outOfServiceCount}
              </div>
            </div>
          </div>

          {/* Created Result Confirmation */}
          {createdResult && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs space-y-2">
              <div className="flex items-center gap-2 font-black">
                <CheckCircle2 className="w-4 h-4" />
                ¡Solicitud Registrada con Éxito en el Sistema CAD!
              </div>
              <p>
                Código asignado: <b>{createdResult.solicitud_id}</b> para <b>{pacienteNombre}</b> en <b>{direccionExacta}</b>.
              </p>
              <button
                onClick={onNavigateToCAD}
                className="mt-2 px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs inline-flex items-center gap-2"
              >
                <span>Ir al Despacho CAD para Asignación Inmediata</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="pt-4 flex items-center justify-between">
            <button
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Atrás a Clasificación</span>
            </button>

            {!createdResult && (
              <button
                onClick={handleFinishAndDispatch}
                disabled={creating}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-[#FE1E2E] hover:bg-[#D61826] disabled:opacity-50 text-white text-xs font-black transition-all shadow-lg hover:shadow-xl cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>{creating ? 'Guardando e ingresando...' : 'REGISTRAR SOLICITUD Y ENVIAR A COLA CAD'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
