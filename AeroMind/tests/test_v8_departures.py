"""V8 regression: departures are planned through runways, not teleported out of gates."""
from aeromind.operations import operations_scenario, taxi_search, valid_plan


def test_outbound_taxi_paths_and_runway_slots_for_all_pressure_levels():
    for level in ('training', 'busy', 'peak', 'gridlock', 'extreme'):
        d = operations_scenario(level, seed=42, iterations=40)
        assert d['solved']
        assert len(d['departure_paths']) == len(d['flights'])
        assert len(d['departures']) == len(d['flights'])
        arrivals = [(d['assignment'][f['id']]['landing'], d['assignment'][f['id']]['runway'], f['weight']) for f in d['flights']]
        departures = [(d['departures'][f['id']]['takeoff'], d['departures'][f['id']]['runway'], f['weight']) for f in d['flights']]
        for f in d['flights']:
            fid = f['id']
            a = d['assignment'][fid]
            t = d['departures'][fid]
            route = d['departure_paths'][fid]['nodes']
            assert route[0] == a['gate']
            assert route[-1] == 'THR_' + a['runway']
            assert t['takeoff'] >= t['taxi_ready'] + 1.5
            assert t['pushback'] >= t['parked_at'] + f['service'] - 1e-3
            assert t['runway'] == a['runway']
            assert len(route) > 2
        events = [(minute, runway, weight) for minute, runway, weight in arrivals + departures]
        for i, (t, runway, weight) in enumerate(events):
            for other_t, other_runway, other_weight in events[i + 1:]:
                if runway == other_runway:
                    assert abs(t - other_t) >= (5 if 'HEAVY' in (weight, other_weight) else 4)


def test_baseline_and_optimized_plans_have_individual_departures():
    d = operations_scenario('gridlock', seed=42, iterations=140)
    assert d['annealing']['objective'] <= d['annealing']['initial_objective']
    assert valid_plan(d['assignment'], d['flights'], d['graph']['gates'], ['09L', '09R'])
    assert valid_plan(d['baseline_assignment'], d['flights'], d['graph']['gates'], ['09L', '09R'])
    for f in d['flights']:
        fid = f['id']
        for assignment, departures, taxi in ((d['baseline_assignment'], d['baseline_departures'], d['baseline_departure_paths']), (d['assignment'], d['departures'], d['departure_paths'])):
            assert taxi[fid]['nodes'][0] == assignment[fid]['gate']
            assert taxi[fid]['nodes'][-1] == 'THR_' + assignment[fid]['runway']
            assert departures[fid]['runway'] == assignment[fid]['runway']
