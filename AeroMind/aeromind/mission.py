"""End-to-end integration: actual route search informs a flight's departure recommendation;
backtracking and annealing place that mission among other flights at a destination hub.
These are explicitly educational—not real flight dispatch or ATC calculations.
"""
from __future__ import annotations
from .data import AIRPORTS, SCENARIOS, RUNWAYS, make_flights, minutes_to_clock
from .search import compare
from .scheduling import csp_solve, anneal, serialize_assignment


def plan_mission(origin:str='BOM', scenario:str='clear', traffic:int=10,
                 seed:int=42, arrival_minute:int=65, iterations:int=1000)->dict:
    if origin not in AIRPORTS or origin=='MAA':
        raise ValueError('Choose a supported origin other than the destination hub Chennai (MAA)')
    if scenario not in SCENARIOS: raise ValueError('Unknown scenario')
    if not 4 <= traffic <= 20: raise ValueError('Traffic must be between 4 and 20 flights')
    if not 20 <= arrival_minute <= 115: raise ValueError('Arrival time must be 06:20–07:55')
    if not 100 <= iterations <= 5000: raise ValueError('Iterations must be between 100 and 5000')

    routes=compare(origin,'MAA',scenario)
    optimal=routes['results']['astar']
    if not optimal['found']: raise ValueError('No corridor path available from origin to Chennai')
    flights=make_flights(traffic,seed)
    mission_flight={
        'id':'AM-900', 'callsign':'AM900', 'airline':'AeroMind Demonstrator',
        'origin':origin, 'type':'ARR', 'weight':'MEDIUM', 'priority':3,
        'preferred':arrival_minute,
        'earliest':max(0,arrival_minute-15), 'latest':min(140,arrival_minute+35),
    }
    flights.append(mission_flight)
    csp=csp_solve(flights,scenario)
    schedule={'scenario':scenario,'flights':flights,'runways':RUNWAYS,
              'csp':{**csp,'assignment':serialize_assignment(csp['assignment'])},'annealing':None}
    optimized_slot=None
    if csp['solved']:
        optimized=anneal(flights,scenario,csp['assignment'],iterations,seed)
        optimized_slot=optimized['assignment'][mission_flight['id']]
        schedule['annealing']={**optimized,
              'assignment':serialize_assignment(optimized['assignment']),
              'improvements_history':[{**row,'assignment':serialize_assignment(row['assignment'])}
                                      for row in optimized['improvements_history']]}
    flight_minutes=optimal['cost']
    preferred_departure_clock=6*60+arrival_minute-flight_minutes
    slot_departure_clock=6*60+optimized_slot[1]-flight_minutes if optimized_slot else None
    def time_of_day(total):
        if total is None:return None
        value=int(round(total))
        day=value//1440
        return {'clock':f'{(value%1440)//60:02d}:{value%60:02d}', 'day_offset':day}
    return {
      'routes':routes,'schedule':schedule,
      'mission':{
        'flight_id':mission_flight['id'],'callsign':mission_flight['callsign'],
        'origin':origin,'origin_city':AIRPORTS[origin]['city'],
        'destination':'MAA','destination_city':AIRPORTS['MAA']['city'],
        'route':optimal['path'],'flight_minutes':flight_minutes,
        'preferred_arrival':minutes_to_clock(arrival_minute),
        'preferred_departure':time_of_day(preferred_departure_clock),
        'allocated_runway':optimized_slot[0] if optimized_slot else None,
        'allocated_arrival':minutes_to_clock(optimized_slot[1]) if optimized_slot else None,
        'planned_departure':time_of_day(slot_departure_clock),
        'schedule_found':csp['solved'],
        'deviation_minutes':optimized_slot[1]-arrival_minute if optimized_slot else None,
        'other_aircraft':traffic,
        'explanation':('A* computes a modeled minimum-time route. The desired arrival '
                       'defines an inbound flight time window. CSP assigns that arrival '
                       'and competing flights to feasible runway slots. Annealing reduces '
                       'schedule preference costs while preserving every hard constraint.'),
      },
    }
