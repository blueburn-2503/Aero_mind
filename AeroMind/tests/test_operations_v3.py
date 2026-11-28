"""New V3 tests: actual airport ground graph, gate CSP, search and optimization."""
import pytest
from fastapi.testclient import TestClient
from aeromind.main import app
from aeromind.operations import (
    LEVELS, GATES, build_graph, make_traffic, taxi_search,
    valid_plan, solve_gate_csp, operations_scenario, anneal_schedule,
)

@pytest.mark.parametrize('level',list(LEVELS))
def test_every_difficulty_is_constraint_valid(level):
    data=operations_scenario(level,seed=42,iterations=80)
    assert data['solved']
    assert len(data['flights'])==LEVELS[level]['flights']
    assert len(data['graph']['gates'])==LEVELS[level]['gates']
    assert valid_plan(data['assignment'],data['flights'],data['graph']['gates'],['09L','09R'])
    assert data['annealing']['objective']<=data['annealing']['initial_objective']
    assert all(v['nodes'][0].startswith('EXIT_') and v['nodes'][-1]==data['assignment'][k]['gate']
               for k,v in data['taxi_paths'].items())

@pytest.mark.parametrize('start,goal',[('EXIT_09L','G01'),('EXIT_09L','G11'),('EXIT_09R','G08'),('EXIT_09R','G20')])
def test_taxi_astar_matches_ucs(start,goal):
    g=build_graph(20)
    ucs=taxi_search(g,start,goal,'ucs')
    astar=taxi_search(g,start,goal,'astar')
    greedy=taxi_search(g,start,goal,'greedy')
    assert ucs['complete'] and astar['complete'] and greedy['complete']
    assert abs(ucs['cost']-astar['cost'])<0.00001
    assert greedy['cost']+0.000001>=ucs['cost']
    assert astar['expanded']<=ucs['expanded']

@pytest.mark.parametrize('closed',['09L','09R'])
def test_runway_closure_forces_other_runway(closed):
    result=operations_scenario('busy',seed=42,runway_closed=closed,iterations=70)
    assert result['solved']
    assert all(p['runway']!=closed for p in result['assignment'].values())


def test_gate_pressure_is_real_and_increases():
    easy=operations_scenario('training',seed=42,iterations=50)
    severe=operations_scenario('extreme',seed=42,iterations=50)
    assert severe['metrics']['mean_delay']>easy['metrics']['mean_delay']
    assert severe['metrics']['gates']<easy['metrics']['gates']
    assert severe['metrics']['flights']>easy['metrics']['flights']


def test_deterministic_seed_and_schedule():
    a=operations_scenario('busy',seed=77,iterations=75)
    b=operations_scenario('busy',seed=77,iterations=75)
    assert a['assignment']==b['assignment']
    assert a['flights']==b['flights']


def test_v3_frontend_is_main_project_and_endpoints_work():
    c=TestClient(app)
    assert c.get('/').status_code==200
    assert 'airfieldCanvas' in c.get('/').text
    levels=c.get('/api/operations/levels').json()
    assert len(levels)==5
    result=c.post('/api/operations/generate',json={'level':'training','seed':42,'iterations':100})
    assert result.status_code==200 and result.json()['solved']
    routes=c.post('/api/operations/taxi-compare',json={'level':'training','start':'EXIT_09L','goal':'G04'})
    assert routes.status_code==200
    assert routes.json()['results']['astar']['cost']==routes.json()['results']['ucs']['cost']


def test_old_flight_route_planner_preserved():
    c=TestClient(app)
    resp=c.post('/api/routes/compare',json={'start':'MAA','goal':'DXB','scenario':'clear'})
    assert resp.status_code==200
    data=resp.json()['results']
    assert data['ucs']['cost']==data['astar']['cost']
