"""V7: algorithm-first playback and grounded tentative taxi paths."""
from pathlib import Path
from fastapi.testclient import TestClient
from aeromind.main import app
from aeromind.operations import operations_scenario

ROOT=Path(__file__).resolve().parents[1]

def test_candidate_gate_routes_are_real_astar_paths():
    data=operations_scenario('training',seed=42,iterations=12)
    assert data['solved']
    graph=data['graph']
    paths=data['candidate_taxi_paths']
    assert len(paths)==len(graph['gates'])*len(graph['runways'])
    for key,path in paths.items():
        runway,gate=key.split(':')
        assert path[0]=='EXIT_'+runway and path[-1]==gate
        assert all(v in graph['nodes'] for v in path)
        assert all(any(edge['to']==b for edge in graph['edges'][a]) for a,b in zip(path,path[1:]))

def test_v7_ui_exposes_progressive_algorithm_controls():
    client=TestClient(app)
    assert client.get('/api/health').json()['version']=='8.0.0'
    assert client.get('/').status_code==200
    html=client.get('/').text
    for element in ('replay-model.js','routePrev','routeNext','globalSpeed','gateTraceSpeed','gateSearchHud'):
        assert element in html
    model=client.get('/static/replay-model.js')
    assert model.status_code==200 and 'function search(result, count)' in model.text
