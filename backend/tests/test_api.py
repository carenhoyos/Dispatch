import pytest
from fastapi.testclient import TestClient
from backend.main import app, load_scenario_db

client = TestClient(app)

@pytest.fixture(autouse=True)
def reset_database_scenario():
    load_scenario_db('ESC-01')

def test_health():
    response = client.get('/health')
    assert response.status_code == 200
    assert response.json()['mode'] == 'SIMULATION'

def test_vehicles_list():
    response = client.get('/vehicles')
    assert response.status_code == 200
    assert len(response.json()) > 0

def test_request_recommendation_and_assignment_flow():
    created = client.post('/requests', json={
        'caller_reference': 'TEST-DEMO-001', 'priority': '01',
        'location': {'latitude': 6.245, 'longitude': -75.575},
        'required_capabilities': ['BASIC']
    })
    assert created.status_code == 201
    data = created.json()
    assert 'tracking_url' in data
    request_id = data['request']['id']

    recommendation = client.post(f'/requests/{request_id}/recommendations')
    assert recommendation.status_code == 200
    assert recommendation.json()['is_lexicographic'] == True
    vehicle_id = recommendation.json()['recommended_vehicle_id']
    assert vehicle_id is not None

    assignment = client.post('/assignments', json={'request_id': request_id, 'vehicle_id': vehicle_id})
    assert assignment.status_code == 201
    assignment_id = assignment.json()['id']

    assert client.post(f'/assignments/{assignment_id}/accept').status_code == 200
    assert client.post(f'/assignments/{assignment_id}/start').status_code == 200
    assert client.post(f'/assignments/{assignment_id}/arrive').status_code == 200

def test_assignment_rejection_flow():
    created = client.post('/requests', json={
        'caller_reference': 'TEST-REJECT-001', 'priority': '02',
        'location': {'latitude': 6.25, 'longitude': -75.57},
        'required_capabilities': ['BASIC']
    })
    req_id = created.json()['request']['id']
    rec = client.post(f'/requests/{req_id}/recommendations').json()
    veh_id = rec['recommended_vehicle_id']

    asig = client.post('/assignments', json={'request_id': req_id, 'vehicle_id': veh_id}).json()
    asig_id = asig['id']

    reject_res = client.post(f'/assignments/{asig_id}/reject', json={'reason': 'Tripulación ocupada en novedad técnica'})
    assert reject_res.status_code == 200
    assert reject_res.json()['status'] == 'REASSIGNMENT_REQUIRED'

def test_incident_reporting():
    created = client.post('/requests', json={
        'caller_reference': 'TEST-INCIDENT-001', 'priority': '01',
        'location': {'latitude': 6.25, 'longitude': -75.57},
        'required_capabilities': ['BASIC']
    })
    req_id = created.json()['request']['id']
    veh_id = client.post(f'/requests/{req_id}/recommendations').json()['recommended_vehicle_id']
    asig_id = client.post('/assignments', json={'request_id': req_id, 'vehicle_id': veh_id}).json()['id']
    client.post(f'/assignments/{asig_id}/accept')

    incident_res = client.post(f'/assignments/{asig_id}/incident', json={
        'incident_type': 'Falla mecánica grave',
        'description': 'Avería de motor en avenida principal',
        'vehicle_can_continue': False
    })
    assert incident_res.status_code == 200
    assert incident_res.json()['dispatcher_alert'] == True
    assert incident_res.json()['reassignment_required'] == True

def test_public_tracking_endpoint():
    created = client.post('/requests', json={
        'caller_reference': 'TRACK-001', 'priority': '02',
        'location': {'latitude': 6.255, 'longitude': -75.585},
        'required_capabilities': ['BASIC']
    })
    token = created.json()['tracking_token']
    res = client.get(f'/tracking/{token}')
    assert res.status_code == 200
    assert res.json()['priority'] == '02'

def test_events_list():
    res = client.get('/events')
    assert res.status_code == 200
    assert isinstance(res.json(), list)
    assert len(res.json()) > 0

def test_dispatch_to_vehicle_and_crew_flow():
    # Dispatch pending call directly to MOV-002
    res = client.post('/api/dispatch-to-vehicle/MOV-002')
    assert res.status_code == 200
    data = res.json()
    assert data['vehicle_id'] == 'MOV-002'
    req_id = data['request_id']

    # Update crew location
    loc_res = client.post('/api/crew/location', json={
        'vehicle_id': 'MOV-002',
        'lat': 6.2520,
        'lon': -75.5640,
        'progress': 25,
        'speed': 50
    })
    assert loc_res.status_code == 200

    # Accept crew action
    acc_res = client.post(f'/api/crew/accept/{req_id}')
    assert acc_res.status_code == 200

    # Start crew trip
    start_res = client.post(f'/api/crew/start/{req_id}')
    assert start_res.status_code == 200

    # Arrive crew trip
    arr_res = client.post(f'/api/crew/arrive/{req_id}')
    assert arr_res.status_code == 200

    # Complete crew trip
    comp_res = client.post(f'/api/crew/complete/{req_id}')
    assert comp_res.status_code == 200

def test_triage_protocols_endpoint():
    res = client.get('/api/triage/protocols')
    assert res.status_code == 200
    data = res.json()
    assert len(data['clf']) > 0
    assert len(data['mods']) == 5
    assert 'Dolor torácico|Shock' in data['nt']

def test_service_cancellation_after_assignment():
    # Dispatch service to vehicle
    disp = client.post('/api/dispatch-to-vehicle/MOV-001')
    assert disp.status_code == 200
    req_id = disp.json()['request_id']

    # Cancel service
    cancel_res = client.post(f'/api/solicitud/cancel/{req_id}', json={
        'reason': 'Paciente se trasladó por sus propios medios',
        'cancelled_by': 'DESPACHADOR_CAD'
    })
    assert cancel_res.status_code == 200
    data = cancel_res.json()
    assert data['status'] == 'CANCELLED'
    assert data['vehicle_freed'] == 'MOV-001'

    # Check vehicle is free
    veh_res = client.get('/vehicles').json()
    mov1 = next(v for v in veh_res if v['id'] == 'MOV-001')
    assert mov1['estado_emi'] == 'DISPONIBLE'

def test_reclassification_en_route():
    # Assign request
    disp = client.post('/api/dispatch-to-vehicle/MOV-001')
    req_id = disp.json()['request_id']

    # Start moving
    client.post(f'/api/crew/start/{req_id}')

    # Reclassify to P01 with clinical reason
    reclass_res = client.post('/api/solicitud/reclassify', json={
        'solicitud_id': req_id,
        'new_cls': '01',
        'reason': 'Paciente entra en paro cardiorrespiratorio en segunda llamada',
        'new_motivo': 'Paro / colapso',
        'new_disc': 'Sin pulso'
    })
    assert reclass_res.status_code == 200
    data = reclass_res.json()
    assert data['status'] == 'RECLASSIFIED'
    assert data['to'] == '01'

def test_batch_simulate_concurrent_requests():
    res = client.post('/api/solicitudes/batch-simulate', json={'count': 5})
    assert res.status_code == 200
    data = res.json()
    assert data['generated_count'] == 5
    assert len(data['ids']) == 5

def test_vehicle_damage_in_transit():
    # Dispatch to MOV-003
    disp = client.post('/api/dispatch-to-vehicle/MOV-003')
    req_id = disp.json()['request_id']

    # Report damage
    damage_res = client.post('/api/crew/vehicle-damage', json={
        'vehicle_id': 'MOV-003',
        'damage_type': 'Colisión con impacto frontal en cruce vial',
        'severity': 'GRAVE_INMOVILIZADO',
        'description': 'Vehículo siniestrado, requiere grúa urgente y móvil de reemplazo',
        'requires_tow': True,
        'patient_on_board': False
    })
    assert damage_res.status_code == 200
    data = damage_res.json()
    assert data['status'] == 'DAMAGED_OUT_OF_SERVICE'
    assert data['requires_reassignment'] == True
    assert data['affected_solicitud'] == req_id

