const API_BASE = window.location.origin.includes('http') && !window.location.origin.includes('file') 
  ? window.location.origin 
  : 'http://127.0.0.1:8055';

export async function fetchState() {
  const res = await fetch(`${API_BASE}/api/state`);
  return res.json();
}

export async function changeScenario(scenarioId) {
  const res = await fetch(`${API_BASE}/api/scenario/${scenarioId}`, { method: 'POST' });
  return res.json();
}

export async function evaluateSolicitud(solicitudId) {
  const res = await fetch(`${API_BASE}/api/evaluate/${solicitudId}`);
  return res.json();
}

export async function assignSolicitud(payload) {
  const res = await fetch(`${API_BASE}/api/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

export async function crewAction(action, solicitudId, payload = {}) {
  let url = `${API_BASE}/api/crew/${action}`;
  let options = { method: 'POST', headers: { 'Content-Type': 'application/json' } };
  
  if (action === 'accept' || action === 'start' || action === 'arrive' || action === 'complete') {
    url = `${API_BASE}/api/crew/${action}/${solicitudId}`;
  } else {
    options.body = JSON.stringify({ solicitud_id: solicitudId, ...payload });
  }
  const res = await fetch(url, options);
  return res.json();
}

export async function createNewSolicitud(payload) {
  const res = await fetch(`${API_BASE}/api/solicitud/new`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

export async function fetchTracking(token) {
  const res = await fetch(`${API_BASE}/tracking/${token}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Error de servidor' }));
    throw new Error(err.detail || 'Token no válido o expirado');
  }
  return res.json();
}

export async function fetchEvents() {
  const res = await fetch(`${API_BASE}/events`);
  if (!res.ok) throw new Error('Error al consultar eventos');
  return res.json();
}

export async function dispatchToVehicle(vehicleId) {
  const res = await fetch(`${API_BASE}/api/dispatch-to-vehicle/${vehicleId}`, { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Error despachando' }));
    throw new Error(err.detail || 'Error en despacho a móvil');
  }
  return res.json();
}

export async function autoDispatchAll() {
  const res = await fetch(`${API_BASE}/api/auto-dispatch`, { method: 'POST' });
  return res.json();
}

export async function updateCrewLocation(payload) {
  const res = await fetch(`${API_BASE}/api/crew/location`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

export async function fetchTriageProtocols() {
  const res = await fetch(`${API_BASE}/api/triage/protocols`);
  if (!res.ok) throw new Error('Error al cargar protocolos de triaje');
  return res.json();
}

export async function cancelSolicitud(solicitudId, payload = {}) {
  const res = await fetch(`${API_BASE}/api/solicitud/cancel/${solicitudId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Error cancelando servicio');
  return res.json();
}

export async function reclassifySolicitud(payload) {
  const res = await fetch(`${API_BASE}/api/solicitud/reclassify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Error reclasificando solicitud');
  return res.json();
}

export async function batchSimulateSolicitudes(count = 5) {
  const res = await fetch(`${API_BASE}/api/solicitudes/batch-simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count })
  });
  if (!res.ok) throw new Error('Error generando oleada simultánea');
  return res.json();
}

export async function reportVehicleDamage(payload) {
  const res = await fetch(`${API_BASE}/api/crew/vehicle-damage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error('Error reportando daño de móvil');
  return res.json();
}

export function subscribeWebSocket(onMessage) {
  const wsUrl = (API_BASE.startsWith('https') ? 'wss://' : 'ws://') + API_BASE.replace(/^https?:\/\//, '') + '/ws';
  let ws = null;
  try {
    ws = new WebSocket(wsUrl);
    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        onMessage(data);
      } catch (e) {}
    };
  } catch (err) {}
  return ws;
}
