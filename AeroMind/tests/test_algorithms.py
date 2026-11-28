from aeromind.data import AIRPORTS, SCENARIOS, make_network, make_flights
from aeromind.search import search, compare
from aeromind.scheduling import solve_schedule, valid_assignment, domain, objective, anneal, csp_solve


def test_airport_network_scenarios():
    assert len(AIRPORTS)>=20
    for scenario in SCENARIOS:
        g=make_network(scenario)
        assert all(e['cost']>0 for e in g['corridors'])


def test_astar_is_optimal_against_ucs():
    for scenario in SCENARIOS:
        for a,b in [('MAA','DXB'),('TRV','GAU'),('BOM','BKK'),('DEL','CMB'),('SIN','CCU')]:
            result=compare(a,b,scenario)['results']
            assert result['ucs']['found']
            assert abs(result['ucs']['cost']-result['astar']['cost'])<0.011
            assert result['greedy']['cost']>=result['ucs']['cost']-0.011
            assert result['astar']['path'][0]==a
            assert result['astar']['path'][-1]==b


def test_start_equals_goal():
    for method in ('ucs','astar','greedy'):
        result=search('MAA','MAA','clear',method)
        assert result['path']==['MAA'] and result['cost']==0


def test_csp_assignments_are_valid():
    for count in [8,14,20]:
        result=solve_schedule('clear',count,42,300)
        assert result['csp']['solved']
        flights=result['flights']
        csp={k:(v['runway'],v['minute']) for k,v in result['csp']['assignment'].items()}
        best={k:(v['runway'],v['minute']) for k,v in result['annealing']['assignment'].items()}
        assert valid_assignment(csp,flights,'clear')
        assert valid_assignment(best,flights,'clear')
        assert result['annealing']['objective']<=result['csp']['objective']


def test_closed_runway_honored():
    result=solve_schedule('storm',8,42,200)
    if result['csp']['solved']:
        assert all(row['runway']!='RWY 27' for row in result['csp']['assignment'].values())


def test_reproducible_flights():
    assert make_flights(10,42)==make_flights(10,42)
    assert make_flights(10,42)!=make_flights(10,43)


def test_greedy_trap_demonstrates_suboptimality():
    result=compare('MAA','SCL','clear')['results']
    assert result['greedy']['cost']>result['astar']['cost']


def test_ground_stop_can_be_infeasible():
    result=solve_schedule('groundstop',10,42,100)
    assert not result['csp']['solved']
    assert result['csp']['backtracks']>0
    assert result['annealing'] is None


def test_recorded_annealing_improvements_remain_feasible():
    result=solve_schedule('clear',10,42,600)
    history=result['annealing']['improvements_history']
    assert history[0]['iteration']==0
    assert history[-1]['cost']==result['annealing']['objective']
    for frame in history:
        placements={k:(v['runway'],v['minute']) for k,v in frame['assignment'].items()}
        assert valid_assignment(placements,result['flights'],'clear')
    assert all(history[i+1]['cost']<=history[i]['cost'] for i in range(len(history)-1))
