"""V4 persistent experiment history and independent selected algorithms."""
from fastapi.testclient import TestClient
from aeromind.main import app


def test_independent_algorithms_persist_and_only_matching_scenarios_compare(tmp_path, monkeypatch):
    monkeypatch.setenv('AEROMIND_EXPERIMENT_DB', str(tmp_path/'saved_runs.sqlite3'))
    c=TestClient(app)
    base={'domain':'taxi','level':'training','start':'EXIT_09L','goal':'G04'}
    before=c.post('/api/experiments/context',json={**base,'algorithm':'astar'})
    assert before.status_code==200 and before.json()['runs']==[]
    astar=c.post('/api/experiments/run',json={**base,'algorithm':'astar'})
    assert astar.status_code==200
    a=astar.json()
    assert a['algorithm']=='astar' and a['metrics']['complete']
    assert 'trace' in a['result'] and a['result']['trace']
    assert len(c.get('/api/experiments').json()['runs'])==1  # not precomputed UCS or Greedy
    ucs=c.post('/api/experiments/run',json={**base,'algorithm':'ucs'})
    assert ucs.status_code==200
    u=ucs.json()
    assert u['scenario_key']==a['scenario_key']
    assert u['metrics']['cost']==a['metrics']['cost']
    assert len(c.post('/api/experiments/context',json={**base,'algorithm':'greedy'}).json()['runs'])==2
    another=c.post('/api/experiments/context',json={**base,'algorithm':'astar','goal':'G05'}).json()
    assert another['scenario_key']!=a['scenario_key'] and another['runs']==[]
    # Data comes back even if a new client/reload is created.
    c2=TestClient(app)
    saved=c2.get('/api/experiments/'+a['id']).json()
    assert saved['result']['path']==a['result']['path']
    assert len(c2.get('/api/experiments/export',params={'scenario_key':a['scenario_key']}).json()['runs'])==2
    assert c2.delete('/api/experiments/'+a['id']).status_code==200
    assert len(c2.get('/api/experiments',params={'scenario_key':a['scenario_key']}).json()['runs'])==1


def test_global_routes_are_independent_and_replayable(tmp_path, monkeypatch):
    monkeypatch.setenv('AEROMIND_EXPERIMENT_DB', str(tmp_path/'global.sqlite3'))
    c=TestClient(app)
    p={'domain':'route','start':'MAA','goal':'DXB','weather':'clear'}
    a=c.post('/api/experiments/run',json={**p,'algorithm':'astar'}).json()
    u=c.post('/api/experiments/run',json={**p,'algorithm':'ucs'}).json()
    assert a['scenario_key']==u['scenario_key']
    assert a['metrics']['cost']==u['metrics']['cost']
    assert a['result']['visited_order']
    assert a['result']['network']['airports']


def test_schedule_csp_vs_anneal_same_input_and_constraints(tmp_path, monkeypatch):
    monkeypatch.setenv('AEROMIND_EXPERIMENT_DB', str(tmp_path/'schedule.sqlite3'))
    c=TestClient(app)
    p={'domain':'schedule','level':'training','seed':42,'runway_closed':None}
    baseline=c.post('/api/experiments/run',json={**p,'algorithm':'csp'})
    improved=c.post('/api/experiments/run',json={**p,'algorithm':'anneal','iterations':70})
    assert baseline.status_code==200, baseline.text
    assert improved.status_code==200, improved.text
    b,i=baseline.json(),improved.json()
    assert b['scenario_key']==i['scenario_key']
    assert b['metrics']['complete'] and i['metrics']['complete']
    assert i['metrics']['constraint_valid']
    assert i['metrics']['objective']<=b['metrics']['objective']
    assert i['metrics']['baseline_objective']==b['metrics']['objective']
    assert b['result']['trace']
    assert i['result']['history'] and i['result']['snapshots']
    assert len(c.post('/api/experiments/context',json={**p,'algorithm':'csp'}).json()['runs'])==2


def test_invalid_cross_domain_method_rejected(tmp_path, monkeypatch):
    monkeypatch.setenv('AEROMIND_EXPERIMENT_DB', str(tmp_path/'invalid.sqlite3'))
    c=TestClient(app)
    bad=c.post('/api/experiments/run',json={'domain':'taxi','algorithm':'anneal'})
    assert bad.status_code==422
