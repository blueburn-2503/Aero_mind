from fastapi.testclient import TestClient
from aeromind.main import app

client=TestClient(app)

def test_site_and_bootstrap():
    response=client.get('/')
    assert response.status_code==200
    assert 'AEROMIND' in response.text
    data=client.get('/api/bootstrap').json()
    assert len(data['network']['airports'])>=20
    assert 'scenarios' in data


def test_route_endpoint():
    r=client.post('/api/routes/compare',json={'start':'MAA','goal':'DXB','scenario':'clear'})
    assert r.status_code==200
    d=r.json()['results']
    assert d['ucs']['cost']==d['astar']['cost']
    assert len(d['astar']['visited_order'])>0
    assert isinstance(d['astar']['trace'],list)


def test_schedule_endpoint():
    response=client.post('/api/schedule/solve',json={'scenario':'clear','count':8,'seed':42,'iterations':200})
    assert response.status_code==200
    d=response.json()
    assert d['csp']['solved']
    assert len(d['csp']['assignment'])==8
    assert d['annealing']['objective']<=d['csp']['objective']
    assert d['annealing']['improvements_history']


def test_invalid_route():
    r=client.post('/api/routes/compare',json={'start':'XXX','goal':'DXB','scenario':'clear'})
    assert r.status_code==422


def test_report_and_assets():
    assert client.get('/api/report').status_code==200
    assert client.get('/static/ops.js').status_code==200
    assert client.get('/static/ops3d.js').status_code==200
    assert client.get('/static/ops.html').status_code==200
    assert client.get('/static/webgl.js').status_code==200


def test_benchmarks_api():
    r=client.get('/api/benchmarks')
    assert r.status_code==200
    d=r.json()
    assert len(d['routes'])==36
    assert len(d['schedules'])==3
