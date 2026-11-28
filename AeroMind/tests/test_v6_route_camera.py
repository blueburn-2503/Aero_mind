"""V6 fixes for unintended required stops and route-view visibility."""
from pathlib import Path
from fastapi.testclient import TestClient
from aeromind.main import app
from aeromind.itinerary import itinerary

ROOT = Path(__file__).resolve().parents[1]


def test_ixm_gau_automatic_not_via_dubai():
    direct = itinerary('IXM', 'GAU', 'clear', 'astar', [])
    forced = itinerary('IXM', 'GAU', 'clear', 'astar', ['BOM', 'DXB'])
    assert direct['found'] and forced['found']
    assert direct['waypoints'] == ['IXM', 'GAU']
    assert direct['path'][0] == 'IXM' and direct['path'][-1] == 'GAU'
    assert 'DXB' not in direct['path']
    assert 'DXB' in forced['path']
    assert forced['cost'] > direct['cost']


def test_v6_api_route_modes():
    client = TestClient(app)
    automatic = client.post('/api/routes/compare', json={'start':'IXM','goal':'GAU','scenario':'clear','via':[]})
    mandatory = client.post('/api/routes/compare', json={'start':'IXM','goal':'GAU','scenario':'clear','via':['BOM','DXB']})
    assert automatic.status_code == mandatory.status_code == 200
    auto = automatic.json()['results']
    manual = mandatory.json()['results']
    assert auto['astar']['cost'] == auto['ucs']['cost']
    assert manual['astar']['cost'] == manual['ucs']['cost']
    assert 'DXB' not in auto['astar']['path']
    assert 'DXB' in manual['astar']['path']


def test_visible_route_and_top_view_components_exist():
    gl = (ROOT/'aeromind/static/webgl.js').read_text()
    air = (ROOT/'aeromind/static/ops3d.js').read_text()
    html = (ROOT/'aeromind/static/ops.html').read_text()
    js = (ROOT/'aeromind/static/ops.js').read_text()
    assert 'gl.TRIANGLES' in gl and 'activeHalo' in gl and 'finished' in gl and 'rejected' in gl
    assert 'this.pitch=1.545' in air  # top-down camera faces the top surface, not underneath
    assert 'taxiRibbon' in air
    for marker in ('routeAuto', 'routeManual', 'routeMapCard', 'routeViaGroup'):
        assert marker in html and marker in js
