"""V5 regression tests for genuine independent searches, constraints and traces."""
from fastapi.testclient import TestClient
from aeromind.data import AIRPORTS, CORRIDORS
from aeromind.main import app
from aeromind.itinerary import itinerary
from aeromind.operations import build_graph, make_backtracking_challenge, solve_gate_csp, valid_plan


def test_world_network_is_meaningfully_larger():
    assert len(AIRPORTS) >= 80
    assert len(CORRIDORS) >= 300


def test_multi_stop_search_cost_and_waypoints():
    origin, destination, via = 'SYD', 'JFK', ['LAX', 'DFW']
    ucs = itinerary(origin, destination, 'clear', 'ucs', via)
    astar = itinerary(origin, destination, 'clear', 'astar', via)
    assert ucs['found'] and astar['found']
    assert len(ucs['legs']) == 3
    assert ucs['waypoints'] == [origin, *via, destination]
    assert all(stop in ucs['path'] for stop in [origin, *via, destination])
    assert ucs['cost'] == astar['cost']
    assert len(ucs['trace']) >= ucs['expanded']
    assert all('leg' in event for event in ucs['trace'])


def test_ucs_and_astar_optimal_and_greedy_can_be_worse():
    results = {algo: itinerary('MAA', 'SCL', 'clear', algo) for algo in ('ucs', 'astar', 'greedy')}
    assert all(r['found'] for r in results.values())
    assert results['ucs']['cost'] == results['astar']['cost']
    assert results['greedy']['cost'] >= results['ucs']['cost']
    assert any(e.get('event') in {'prune','discover','expand'} for e in results['ucs']['trace'])


def test_real_csp_backtrack_exposes_reasoned_trace():
    graph = build_graph(8)
    flights, gates = make_backtracking_challenge(graph)
    result = solve_gate_csp(flights, gates, ['09L','09R'], graph)
    assert result['solved']
    assert result['backtracks'] >= 1
    assert result['rejections'] >= 1
    assert valid_plan(result['assignment'], flights, gates, ['09L','09R'])
    actions = {e.get('event') for e in result['trace']}
    assert 'backtrack' in actions and 'reject' in actions and 'assign' in actions
    assert result['pruned_by_reason']


def test_itinerary_api_and_independent_database_records(tmp_path, monkeypatch):
    monkeypatch.setenv('AEROMIND_EXPERIMENT_DB', str(tmp_path/'v5.sqlite3'))
    c = TestClient(app)
    post = {'start':'SYD', 'goal':'JFK', 'scenario':'clear', 'via':['LAX', 'DFW']}
    route = c.post('/api/routes/compare', json=post)
    assert route.status_code == 200, route.text
    assert route.json()['results']['astar']['cost'] == route.json()['results']['ucs']['cost']
    payload={'domain':'route','start':'SYD', 'goal':'JFK', 'weather':'clear', 'via':['LAX', 'DFW']}
    a=c.post('/api/experiments/run',json={**payload,'algorithm':'astar'})
    u=c.post('/api/experiments/run',json={**payload,'algorithm':'ucs'})
    assert a.status_code==200 and u.status_code==200
    assert a.json()['scenario_key'] == u.json()['scenario_key']
    different=c.post('/api/experiments/context',json={**payload,'algorithm':'astar','via':['LAX']})
    assert different.status_code == 200
    assert different.json()['scenario_key'] != a.json()['scenario_key']
    assert len(c.get('/api/experiments').json()['runs'])==2


def test_backtrack_challenge_experiment_is_separate_from_regular(tmp_path, monkeypatch):
    monkeypatch.setenv('AEROMIND_EXPERIMENT_DB', str(tmp_path/'cases.sqlite3'))
    c=TestClient(app)
    p={'domain':'schedule','algorithm':'csp','level':'training','seed':42}
    normal=c.post('/api/experiments/context',json={**p,'challenge':False})
    challenge=c.post('/api/experiments/run',json={**p,'challenge':True})
    assert normal.status_code==200 and challenge.status_code==200
    assert normal.json()['scenario_key']!=challenge.json()['scenario_key']
    assert challenge.json()['metrics']['backtracks']>0
    assert challenge.json()['metrics']['complete']
    assert any(e['event']=='backtrack' for e in challenge.json()['result']['trace'])
