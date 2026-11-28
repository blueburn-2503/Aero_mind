"""Multi-leg flight connection search. Each mandatory waypoint defines a real search segment.

The optimizer sums segment costs; the same mandatory stops and weather apply to every
algorithm. Flight corridors and costs are fictional educational inputs.
"""
from __future__ import annotations
from time import perf_counter
from .data import AIRPORTS, make_network
from .search import search


def itinerary(start: str, goal: str, weather: str, method: str, via=(), closed_corridors=()):
    start, goal = start.upper(), goal.upper()
    stops = [str(x).upper() for x in (via or ()) if x]
    if len(stops) > 3:
        raise ValueError('Up to three mandatory connection airports supported')
    waypoints = [start, *stops, goal]
    if any(code not in AIRPORTS for code in waypoints):
        raise ValueError('Unknown airport in journey')
    if any(a == b for a, b in zip(waypoints, waypoints[1:])):
        raise ValueError('Consecutive itinerary airports must be different')
    if len(set(waypoints)) != len(waypoints):
        raise ValueError('A connection airport cannot repeat within a journey')
    t0=perf_counter()
    legs = []
    merged_path=[]
    visited=[]
    trace=[]
    total=0.0
    generated=expanded=0
    peak_frontier=0
    for idx,(a,b) in enumerate(zip(waypoints,waypoints[1:]),start=1):
        result=search(a,b,weather,method,closed_corridors)
        legs.append({'index':idx,'start':a,'goal':b,'path':result['path'],
                     'cost':result['cost'],'expanded':result['expanded'],'time_ms':result['time_ms']})
        expanded+=result['expanded']
        generated+=result['generated']
        peak_frontier=max(peak_frontier,result['peak_frontier'])
        visited.extend(result['visited_order'])
        trace.extend([{**event,'leg':idx,'leg_start':a,'leg_goal':b} for event in result['trace']])
        if not result['found']:
            return {'method':method,'label':result['label'],'path':[], 'cost':None,
                    'found':False,'legs':legs,'waypoints':waypoints,'expanded':expanded,
                    'generated':generated,'peak_frontier':peak_frontier,
                    'visited_order':visited,'trace':trace,
                    'time_ms':round((perf_counter()-t0)*1000,4)}
        total+=result['cost']
        merged_path.extend(result['path'] if idx==1 else result['path'][1:])
    return {'method':method,'label':legs and {'ucs':'Uniform Cost Search','astar':'A* Search','greedy':'Greedy Best-First'}[method],
            'path':merged_path,'cost':round(total,2),'found':True,
            'legs':legs,'waypoints':waypoints,'expanded':expanded,'generated':generated,
            'peak_frontier':peak_frontier,'visited_order':visited,'trace':trace,
            'time_ms':round((perf_counter()-t0)*1000,4)}


def compare_itinerary(start,goal,weather,via=(),closed_corridors=()):
    network=make_network(weather,closed_corridors)
    results={name:itinerary(start,goal,weather,name,via,closed_corridors)
             for name in ('ucs','astar','greedy')}
    optimal=results['ucs']['cost']
    for r in results.values():
        r['relative_to_optimal_pct']=(round(100*(r['cost']/optimal-1),2)
                                       if r['cost'] is not None and optimal and optimal>0 else None)
    return {'start':start,'goal':goal,'via':list(via),'scenario':weather,
            'results':results,'network':network,'closed_corridors':list(closed_corridors)}
