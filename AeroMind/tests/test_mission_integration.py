"""Cross-module correctness tests for the integrated flight-planning workflow."""
from fastapi.testclient import TestClient
from aeromind.main import app
from aeromind.data import CORRIDORS, make_network
from aeromind.search import compare
from aeromind.mission import plan_mission
from aeromind.scheduling import valid_assignment, objective

client = TestClient(app)


def test_manual_corridor_closure_causes_real_reroute():
    baseline = compare('MAA', 'DXB', 'clear')
    chosen = 'BOM-MAA'
    disrupted = compare('MAA', 'DXB', 'clear', [chosen])
    assert disrupted['closed_corridors'] == [chosen]
    assert chosen in {e['id'] for e in disrupted['network']['corridors'] if e['blocked']}
    assert disrupted['results']['astar']['cost'] > baseline['results']['astar']['cost']
    assert disrupted['results']['astar']['path'] != baseline['results']['astar']['path']
    assert disrupted['results']['astar']['cost'] == disrupted['results']['ucs']['cost']


def test_invalid_corridor_is_rejected_not_silently_ignored():
    response = client.post('/api/routes/compare', json={
        'start':'MAA', 'goal':'DXB', 'scenario':'clear', 'closed_corridors':['FAKE-AIR']
    })
    assert response.status_code == 422
    assert 'corridor' in response.json()['detail'].lower()


def test_all_user_closed_corridors_are_effective():
    ids = [c['id'] for c in CORRIDORS[:3]]
    modified = make_network('clear', ids)
    edges = {c['id']:c for c in modified['corridors']}
    for corridor_id in ids:
        assert edges[corridor_id]['blocked'] is True
    assert len(modified['corridors']) == len(CORRIDORS)


def test_mission_route_and_allocated_airport_slot_are_connected():
    result = plan_mission('DXB','clear',10,42,65,500)
    m = result['mission']
    assert m['schedule_found']
    assert m['route'][0] == 'DXB'
    assert m['route'][-1] == 'MAA'
    assert m['flight_minutes'] == result['routes']['results']['ucs']['cost']
    csp = result['schedule']['csp']
    annealing = result['schedule']['annealing']
    assert len(result['schedule']['flights']) == 11
    assert 'AM-900' in csp['assignment']
    assert 'AM-900' in annealing['assignment']
    aa = {f: (a['runway'],a['minute']) for f,a in annealing['assignment'].items()}
    assert valid_assignment(aa,result['schedule']['flights'],'clear')
    assert abs(objective(aa,result['schedule']['flights']) - annealing['objective']) < 1e-6
    assert annealing['objective'] <= csp['objective']
    assert m['allocated_arrival'] == annealing['assignment']['AM-900']['time']
    assert m['allocated_runway'] == annealing['assignment']['AM-900']['runway']
    assert m['planned_departure']['clock'] is not None


def test_groundstop_mission_does_not_invent_feasible_result():
    result = plan_mission('BLR', 'groundstop', 10, 42, 65, 300)
    m = result['mission']
    assert not m['schedule_found']
    assert m['allocated_runway'] is None
    assert result['schedule']['annealing'] is None
    assert result['schedule']['csp']['assignment'] == {}


def test_mission_api_contract_and_validation():
    response = client.post('/api/mission/plan',json={
        'origin':'BOM','scenario':'clear','traffic':8,'arrival_minute':65,'iterations':200
    })
    assert response.status_code == 200
    body = response.json()
    assert set(body) == {'mission','routes','schedule'}
    assert body['mission']['destination'] == 'MAA'
    assert body['mission']['schedule_found']
    bad = client.post('/api/mission/plan',json={
        'origin':'MAA','scenario':'clear','traffic':8,'arrival_minute':65,'iterations':200
    })
    assert bad.status_code == 422


def test_mission_reproducibility_except_measurement_time():
    a = plan_mission('BOM','clear',8,91,55,300)
    b = plan_mission('BOM','clear',8,91,55,300)
    for name in ('route','flight_minutes','allocated_runway','allocated_arrival','planned_departure'):
        assert a['mission'][name] == b['mission'][name]
    assert a['schedule']['annealing']['objective'] == b['schedule']['annealing']['objective']
