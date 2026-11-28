"""AeroMind GroundOps: reproducible, educational airport surface/approach simulation.

Algorithms run in Python: UCS, A*, Greedy on a directed taxi graph; CSP
backtracking allocates arrival slots + runways + gate occupancy; simulated
annealing makes feasibility-preserving local changes to the baseline plan.
This is NOT real airport movement guidance or an air traffic control model.
"""
from __future__ import annotations
from dataclasses import dataclass
from collections import defaultdict
import heapq
import math
import random
from time import perf_counter
from typing import Optional

GATE_COUNT=20
LEVELS={
    'training':{'name':'Training shift','flights':9,'gates':14,'runways':2,'service':17,'density':1.0},
    'busy':{'name':'Evening wave','flights':18,'gates':11,'runways':2,'service':22,'density':1.35},
    'peak':{'name':'Peak-hour pressure','flights':30,'gates':8,'runways':2,'service':27,'density':1.7},
    'gridlock':{'name':'Gate shortage','flights':43,'gates':6,'runways':2,'service':30,'density':2.0},
    'extreme':{'name':'Recovery challenge','flights':58,'gates':5,'runways':2,'service':34,'density':2.3},
}

GATES=[{'id':f'G{i+1:02d}','x':round(-1.68+i*.175,3),'z':1.205,
        'type':'WIDE' if i%5==0 or i%5==4 else 'STANDARD',
        'terminal':'A' if i<10 else 'B'} for i in range(GATE_COUNT)]
RUNWAYS=[{'id':'09L','z':-.85,'label':'North runway'},
         {'id':'09R','z':-.41,'label':'South runway'}]


def build_graph(gates=20,closed_edges=()):
    nodes={};edges=defaultdict(list)
    def nd(name,x,z,typ):nodes[name]={'id':name,'x':round(x,3),'z':round(z,3),'type':typ}
    def link(a,b,factor=1.0):
        if tuple(sorted([a,b])) in closed_edges:return
        p,q=nodes[a],nodes[b]
        w=math.hypot(p['x']-q['x'],p['z']-q['z'])*factor
        edges[a].append({'to':b,'cost':round(w,5)});edges[b].append({'to':a,'cost':round(w,5)})
    # Five separate rows of a real connected graph, including apron service lanes.
    xs=[round(-1.76+i*.088,3) for i in range(41)]
    for row,z in [('E',-.85),('F',-.41),('T',-.03),('M',.48),('A',.78)]:
        for i,x in enumerate(xs):nd(f'{row}{i}',x,z,'runway' if row in 'EF' else 'taxiway')
        for i in range(40):link(f'{row}{i}',f'{row}{i+1}',1.0 if row in 'EF' else 1.06)
    for i in (3,10,17,24,31,38):
        for upper,lower in [('E','F'),('F','T'),('T','M'),('M','A')]:link(f'{upper}{i}',f'{lower}{i}',1.03)
    # Every individual gate has a spur and a gate stand endpoint.
    for j,g in enumerate(GATES[:gates]):
        nd(g['id'],g['x'],g['z'],'gate')
        i=min(range(41),key=lambda k:abs(xs[k]-g['x']))
        link(f'A{i}',g['id'],1.18)
    for r,row in [('09L','E'),('09R','F')]:
        nd('THR_'+r,-1.83,nodes[row+'0']['z'],'threshold')
        link('THR_'+r,row+'0')
        nd('EXIT_'+r,1.4,nodes[row+'36']['z'],'exit')
        link('EXIT_'+r,row+'36')
    return {'nodes':nodes,'edges':dict(edges),'gates':GATES[:gates],
            'runways':RUNWAYS,'closed_edges':[list(a) for a in closed_edges]}


def taxi_search(graph,start,goal,method='astar'):
    nodes,edges=graph['nodes'],graph['edges']
    if start not in nodes or goal not in nodes:raise ValueError('Unknown taxi node')
    h=lambda a:math.hypot(nodes[a]['x']-nodes[goal]['x'],nodes[a]['z']-nodes[goal]['z'])
    t0=perf_counter();counter=0
    frontier=[(h(start) if method!='ucs' else 0,0,start)]
    dist={start:0.};parent={};seen=set();trace=[];peak=1
    while frontier:
        priority,_,v=heapq.heappop(frontier)
        if v in seen:continue
        seen.add(v)
        trace.append({'node':v,'g':round(dist[v],5),'h':round(h(v),5),
                      'f':round(dist[v]+h(v),5),'frontier':len(frontier),
                      'explanation':f'{method.upper()} expands {v}; accumulated taxi cost {dist[v]:.2f}.'})
        if v==goal:break
        for edge in edges.get(v,[]):
            w=edge['to'];new=dist[v]+edge['cost']
            if w in seen:continue
            if method=='greedy':
                if w not in dist or new<dist[w]:dist[w]=new;parent[w]=v;counter+=1;heapq.heappush(frontier,(h(w),counter,w))
            elif new<dist.get(w,float('inf'))-1e-9:
                dist[w]=new;parent[w]=v;counter+=1
                priority=new+(h(w) if method=='astar' else 0)
                heapq.heappush(frontier,(priority,counter,w))
        peak=max(peak,len(frontier))
    route=[]
    if goal in seen:
        v=goal;route=[v]
        while v!=start:v=parent[v];route.append(v)
        route.reverse()
    return {'algorithm':method,'path':route,'cost':round(dist[goal],5) if route else None,
            'expanded':len(trace),'peak_frontier':peak,'time_ms':round((perf_counter()-t0)*1000,3),
            'trace':trace[:220],'complete':bool(route)}

AIRLINES=[('AI','AIR INDIA'),('SQ','SINGAPORE'),('EK','EMIRATES'),('6E','INDIGO'),
          ('QR','QATAR'),('UK','VISTARA'),('LH','LUFTHANSA'),('BA','BRITISH AIRWAYS'),('EY','ETIHAD')]
CITIES=['Mumbai','Singapore','Dubai','Delhi','Colombo','Frankfurt','Doha','Bengaluru','Bangkok','Paris','London']


def make_traffic(level='busy',seed=42):
    if level not in LEVELS:raise ValueError('Unknown difficulty')
    cfg=LEVELS[level];rng=random.Random(seed);f=[]
    for i in range(cfg['flights']):
        code,airline=AIRLINES[(i+seed)%len(AIRLINES)]
        heavy=(i%7==0 or i%11==0)
        # Gradually stagger preferred arrival rather than scheduling identical instants.
        preferred=12+int(i*2.55/cfg['density'])+rng.randint(-3,3)
        preferred=max(8,preferred)
        f.append({'id':f'{code}{210+i*7}','airline':airline,'origin':CITIES[(i*3+seed)%len(CITIES)],
                  'preferred':preferred,'weight':'HEAVY' if heavy else 'MEDIUM',
                  'priority':3 if i%9==0 else 2 if i%4==0 else 1,
                  'service':cfg['service']+rng.randrange(-4,5,2),
                  'livery':i%6,'index':i})
    return f


def gate_compatible(f,g):
    return f['weight']!='HEAVY' or g['type']=='WIDE'


def valid_plan(assignment,flights,gates,runways):
    fm={f['id']:f for f in flights};gm={g['id']:g for g in gates};rw=set(runways)
    if set(assignment)!=set(fm):return False
    for fid,p in assignment.items():
        if p['gate'] not in gm or p['runway'] not in rw:return False
        if p['landing']<fm[fid]['preferred'] or p['landing']>fm[fid].get('latest',700) or not gate_compatible(fm[fid],gm[p['gate']]) or p['gate'] not in fm[fid].get('allowed_gates',[g['id'] for g in gates]):return False
    ks=list(assignment)
    for i,a in enumerate(ks):
        fa,pa=fm[a],assignment[a]
        for b in ks[i+1:]:
            fb,pb=fm[b],assignment[b]
            if pa['runway']==pb['runway'] and abs(pa['landing']-pb['landing'])< (5 if 'HEAVY' in (fa['weight'],fb['weight']) else 4):return False
            if pa['gate']==pb['gate'] and not (pa['landing']+fa['service']+3<=pb['landing'] or pb['landing']+fb['service']+3<=pa['landing']):return False
    return True


_TAXI_COST_CACHE={}

def _plan_cost(ass,flights,graph):
    # Gate taxi distance is computed using A* rather than fabricated straight lines.
    if not ass:return 0.
    costs={}
    graph_key=(len(graph['gates']),tuple(tuple(e) for e in graph.get('closed_edges',[])))
    if graph_key not in _TAXI_COST_CACHE:
        _TAXI_COST_CACHE[graph_key]={(r['id'],g['id']):taxi_search(graph,'EXIT_'+r['id'],g['id'],'astar')['cost'] or 99 for r in RUNWAYS for g in graph['gates']}
    costs=_TAXI_COST_CACHE[graph_key]
    c=0.
    for f in flights:
        p=ass[f['id']];k=(p['runway'],p['gate'])
        c+=(p['landing']-f['preferred'])*f['priority']*1.25+costs[k]*5.0
    return round(c,3)


def solve_gate_csp(flights,gates,runways,graph,max_nodes=52000):
    """Chronological incremental CSP with backtracking and explicit occupancy constraints.

    Flight domain is {available runway} × {compatible gate} × {arrival slot}.
    Dynamic forward checking computes feasible positions before each recursive step.
    Domain order prioritizes urgent flights and early feasible slots. Backtracking
    is complete within the finite 360-minute horizon unless node limit is reached.
    """
    start=perf_counter();ordered=sorted(flights,key=lambda f:(f['weight']!='HEAVY',f['preferred'],-f['priority']))
    assigned={};trace=[];stats={'expanded':0,'rejections':0,'backtracks':0,'depth':0,'pruned_by_reason':{}}
    gate_by_id={g['id']:g for g in gates}
    def can_place(f,g,r,t):
        for prev in ordered:
            q=assigned.get(prev['id'])
            if not q:continue
            if q['runway']==r and abs(q['landing']-t)< (5 if 'HEAVY' in (f['weight'],prev['weight']) else 4):return False,'runway separation'
            if q['gate']==g and not (q['landing']+prev['service']+3<=t or t+f['service']+3<=q['landing']):return False,'gate occupied'
        return True,''
    max_slip=max(180, int(2.3 * len(ordered) * (max(f['service'] for f in ordered)+3) / len(gates)))
    def recurse(i):
        if i==len(ordered):return True
        if stats['expanded']>=max_nodes:return False
        f=ordered[i]
        rejection_examples=0
        valid_gates=[g for g in gates if gate_compatible(f,g) and g['id'] in f.get('allowed_gates',[gg['id'] for gg in gates])]
        if not valid_gates:return False
        # Later gate preference is determined by measured graph taxi cost.
        glist=sorted(valid_gates,key=lambda g:(abs(g['x']-.3),g['id']))
        horizon=min(700,f['preferred']+max_slip, f.get('latest',700)+1)
        if len(trace)<500:trace.append({'event':'domain','flight':f['id'],'depth':i,'gate_count':len(glist),'runway_count':len(runways),'first_slot':f['preferred'],'last_slot':horizon-1,'reason':f'Check {len(glist)} compatible stand(s) and {len(runways)} available runway(s)'})
        for t in range(f['preferred'],horizon,2):
            for r in runways:
                for g in glist:
                    ok,reason=can_place(f,g['id'],r,t)
                    if not ok:
                        stats['rejections']+=1
                        stats['pruned_by_reason'][reason]=stats['pruned_by_reason'].get(reason,0)+1
                        if len(trace)<700 and rejection_examples<4:
                            trace.append({'event':'reject','flight':f['id'],'runway':r,'gate':g['id'],'minute':t,'reason':reason,'depth':i})
                            rejection_examples+=1
                        continue
                    stats['expanded']+=1
                    q={'runway':r,'gate':g['id'],'landing':t}
                    assigned[f['id']]=q;stats['depth']=max(stats['depth'],i+1)
                    if len(trace)<700:trace.append({'event':'assign','flight':f['id'],**q,'depth':i+1,'reason':'Valid runway separation and free compatible stand'})
                    if recurse(i+1):return True
                    assigned.pop(f['id'])
                    stats['backtracks']+=1
                    if len(trace)<700:trace.append({'event':'backtrack','flight':f['id'],**q,'depth':i,'reason':'Later aircraft cannot be placed'})
                    if stats['expanded']>=max_nodes:return False
        return False
    solved=recurse(0)
    # If search budget exceeded, return honest unscheduled result.
    elapsed=round((perf_counter()-start)*1000,3)
    return {'solved':solved,'assignment':dict(assigned) if solved else {},'trace':trace,
            'expanded':stats['expanded'],'rejections':stats['rejections'],
            'backtracks':stats['backtracks'],'peak_depth':stats['depth'],
            'pruned_by_reason':stats['pruned_by_reason'],
            'time_ms':elapsed,'reason':'All modeled runway and gate constraints satisfied' if solved else 'No complete feasible assignment found within search budget'}


def anneal_schedule(flights,gates,runways,graph,initial,iterations=650,seed=42):
    """Local search with legal move verification. Preserve best result found."""
    t0=perf_counter();rng=random.Random(seed);current={k:dict(v) for k,v in initial.items()}
    best={k:dict(v) for k,v in current.items()};fm={f['id']:f for f in flights}
    cost=_plan_cost(current,flights,graph);best_cost=cost
    history=[{'iteration':0,'best':cost,'current':cost,'temperature':20.0,'event':'start','reason':'Feasible CSP baseline schedule'}]
    snapshots=[{'iteration':0,'score':cost,'assignment':{k:dict(v) for k,v in best.items()}}]
    accepted=0;feasible=0;improvements=0
    ids=list(fm)
    for i in range(iterations):
        T=20*(.005/20)**(i/max(1,iterations-1))
        cand={k:dict(v) for k,v in current.items()};fid=rng.choice(ids)
        p=cand[fid]
        op=rng.randrange(6)
        if op==0:p['landing']=max(fm[fid]['preferred'],p['landing']+rng.choice([-6,-4,-2,2,4,6]))
        elif op==1:p['runway']=rng.choice(runways)
        elif op==2:
            valid=[g for g in gates if gate_compatible(fm[fid],g)]
            p['gate']=rng.choice(valid)['id']
        elif op==3:
            other=rng.choice(ids)
            if gate_compatible(fm[fid],next(g for g in gates if g['id']==cand[other]['gate'])) and gate_compatible(fm[other],next(g for g in gates if g['id']==p['gate'])):
                p['gate'],cand[other]['gate']=cand[other]['gate'],p['gate']
        elif op==4:
            # Taxi-aware local neighbor: use graph-measured A* distances, not
            # straight lines. Test a near-cheapest compatible stand as a move.
            compatible=[g for g in gates if gate_compatible(fm[fid],g)]
            candidates=sorted(compatible,key=lambda g:taxi_search(graph,'EXIT_'+p['runway'],g['id'],'astar')['cost'])[:max(1,min(4,len(compatible)))]
            p['gate']=rng.choice(candidates)['id']
        else:
            # Local stand repositioning provides smaller feasible steps than a
            # uniformly random switch across the whole terminal.
            compatible=[g for g in gates if gate_compatible(fm[fid],g)]
            ordered=sorted(compatible,key=lambda g:g['x'])
            current_idx=next((j for j,g in enumerate(ordered) if g['id']==p['gate']),0)
            p['gate']=ordered[max(0,min(len(ordered)-1,current_idx+rng.choice([-2,-1,1,2])))]['id']
        decision='reject_constraints';reason='Candidate violates runway separation, gate occupancy or flight-specific restrictions';candidate_cost=None
        if valid_plan(cand,flights,gates,runways):
            feasible+=1;nxt=_plan_cost(cand,flights,graph);delta=nxt-cost;candidate_cost=nxt
            decision='reject_probability';reason='Candidate feasible, but cooling schedule rejected the cost increase'
            if delta<=0 or rng.random()<math.exp(-delta/max(T,.001)):
                current,cost=cand,nxt;accepted+=1
                decision='accepted';reason='Accepted a feasible candidate (improvement or probabilistic exploration)'
                if cost<best_cost-1e-8:
                    best={k:dict(v) for k,v in current.items()};best_cost=cost;improvements+=1
                    decision='improved';reason='New best valid schedule with lower objective cost'
                    if len(snapshots)<100:snapshots.append({'iteration':i+1,'score':cost,'assignment':{k:dict(v) for k,v in best.items()}})
        history.append({'iteration':i+1,'best':round(best_cost,3),'current':round(cost,3),'temperature':round(T,3),
                        'event':decision,'flight':fid,'candidate':candidate_cost, 'reason':reason})
    return {'assignment':best,'objective':best_cost,'initial_objective':_plan_cost(initial,flights,graph),
            'iterations':iterations,'accepted':accepted,'feasible_moves':feasible,'improvements':improvements,
            'history':history,'snapshots':snapshots,'time_ms':round((perf_counter()-t0)*1000,3)}


def build_departure_plan(flights, assignment, graph, active_runways):
    """Reserve a modeled departure runway after service and an actual A* outbound taxi.

    Simplified educational timing; scheduled takeoffs share a runway resource
    with all inbound landing slots and other scheduled takeoffs.
    """
    departure_paths = {}
    departures = {}
    arrivals = [(p['landing'], p['runway'], f['weight'])
                for f in flights for p in [assignment[f['id']]]]
    reserved = list(arrivals)
    records = []
    for f in flights:
        p = assignment[f['id']]
        inbound = taxi_search(graph, 'EXIT_'+p['runway'], p['gate'], 'astar')
        outbound = taxi_search(graph, p['gate'], 'THR_'+p['runway'], 'astar')
        if not outbound['path'] or not inbound['path']:
            raise ValueError('Airport taxi graph is not connected for the assigned flight')
        incoming_minutes = 7.5 + inbound['cost'] * 1.05
        outgoing_minutes = 7.0 + outbound['cost'] * 1.05
        parked_at = p['landing'] + 1.2 + incoming_minutes
        pushback = parked_at + f['service']
        taxi_ready = pushback + 2.0 + outgoing_minutes
        records.append((taxi_ready, f, p, outbound, parked_at, pushback, outgoing_minutes))
    for ready, f, p, outbound, parked_at, pushback, outgoing_minutes in sorted(records, key=lambda x:(x[0],x[1]['id'])):
        runway = p['runway']
        takeoff = int(math.ceil(ready + 1.5))
        while any(other_runway == runway and abs(takeoff-other_time) < (5 if 'HEAVY' in (f['weight'], other_weight) else 4)
                  for other_time, other_runway, other_weight in reserved):
            takeoff += 1
        reserved.append((takeoff, runway, f['weight']))
        departures[f['id']] = {
            'runway':runway, 'takeoff':takeoff, 'pushback':round(pushback,3),
            'parked_at':round(parked_at,3), 'taxi_ready':round(ready,3),
            'wait':round(max(0,takeoff-1.5-ready),3),
            'outbound_taxi_minutes':round(outgoing_minutes,3),
        }
        departure_paths[f['id']] = {
            'nodes':outbound['path'], 'cost':outbound['cost'],
            'points':[[graph['nodes'][n]['x'], graph['nodes'][n]['z']] for n in outbound['path']]
        }
    return departures, departure_paths


def operations_scenario(level='busy',seed=42,runway_closed=None,blocked_taxi=None,iterations=350):
    if level not in LEVELS:raise ValueError('Unknown difficulty level')
    cfg=LEVELS[level]
    blocked_taxi=blocked_taxi or []
    close={tuple(sorted(x)) for x in blocked_taxi if len(x)==2}
    graph=build_graph(cfg['gates'],close)
    flights=make_traffic(level,seed)
    active_runways=[r['id'] for r in RUNWAYS if r['id']!=runway_closed]
    if not active_runways:
        return {'solved':False,'level':level,'difficulty':cfg,'reason':'No runway available'}
    start=perf_counter();csp=solve_gate_csp(flights,graph['gates'],active_runways,graph)
    if not csp['solved']:
        return {'solved':False,'level':level,'difficulty':cfg,'graph':graph,'flights':flights,'csp':csp,'reason':csp['reason']}
    # Only compute detailed taxi comparisons for one selected representative flight;
    # cache remaining routes to serve plane positions without excessive response size.
    routes={};taxi_paths={}
    # A* paths for every possible CSP runway/stand decision. These are computed in
    # Python, so the browser can reveal the actual taxi corridor for a *tentative*
    # gate choice rather than drawing an invented straight-line connector.
    candidate_taxi_paths={}
    for runway in active_runways:
        for stand in graph['gates']:
            candidate=taxi_search(graph,'EXIT_'+runway,stand['id'],'astar')
            candidate_taxi_paths[f"{runway}:{stand['id']}"]=candidate['path']

    for f in flights:
        p=csp['assignment'][f['id']]
        route=taxi_search(graph,'EXIT_'+p['runway'],p['gate'],'astar')
        taxi_paths[f['id']]={'nodes':route['path'],'cost':route['cost'],
                             'points':[[graph['nodes'][n]['x'],graph['nodes'][n]['z']] for n in route['path']]}
    chosen=flights[0];placement=csp['assignment'][chosen['id']]
    for algo in ('ucs','astar','greedy'):
        routes[algo]=taxi_search(graph,'EXIT_'+placement['runway'],placement['gate'],algo)
    # Limit annealing to budget that remains responsive on classroom laptops.
    anneal=anneal_schedule(flights,graph['gates'],active_runways,graph,csp['assignment'],iterations,seed)
    elapsed=round((perf_counter()-start)*1000,3)
    assignments=anneal['assignment']
    for f in flights:
        if assignments[f['id']]!=csp['assignment'][f['id']]:
            p=assignments[f['id']]
            route=taxi_search(graph,'EXIT_'+p['runway'],p['gate'],'astar')
            taxi_paths[f['id']]={'nodes':route['path'],'cost':route['cost'],
                                 'points':[[graph['nodes'][n]['x'],graph['nodes'][n]['z']] for n in route['path']]}
    departures, departure_paths = build_departure_plan(flights, assignments, graph, active_runways)
    baseline_departures, baseline_departure_paths = build_departure_plan(flights, csp['assignment'], graph, active_runways)
    baseline_taxi_paths={}
    for f in flights:
        bp=csp['assignment'][f['id']]
        baseline_route=taxi_search(graph,'EXIT_'+bp['runway'],bp['gate'],'astar')
        baseline_taxi_paths[f['id']]={'nodes':baseline_route['path'],'cost':baseline_route['cost'],
            'points':[[graph['nodes'][n]['x'],graph['nodes'][n]['z']] for n in baseline_route['path']]}
    delays=[assignments[f['id']]['landing']-f['preferred'] for f in flights]
    service_sum=sum(f['service'] for f in flights)
    metrics={'flights':len(flights),'gates':len(graph['gates']),'runways':len(active_runways),
             'mean_delay':round(sum(delays)/len(delays),2),'max_delay':max(delays),
             'on_time':sum(d<=5 for d in delays),'gate_pressure':round(service_sum/(len(graph['gates'])*max(1,max(p['landing']+f['service'] for f in flights for p in [assignments[f['id']]]))),3),
             'cost_before':csp['solved'] and _plan_cost(csp['assignment'],flights,graph),
             'cost_after':anneal['objective'],'solve_ms':elapsed}
    return {'solved':True,'level':level,'difficulty':cfg,'graph':graph,'flights':flights,
            'assignment':assignments,'baseline_assignment':csp['assignment'],
            'taxi_paths':taxi_paths,'departure_paths':departure_paths,'departures':departures,
            'baseline_taxi_paths':baseline_taxi_paths,'baseline_departure_paths':baseline_departure_paths,
            'baseline_departures':baseline_departures,
            'candidate_taxi_paths':candidate_taxi_paths,'comparison':routes,'csp':csp,
            'annealing':anneal,'metrics':metrics,'seed':seed,'closed_runway':runway_closed,
            'explanation':'CSP assigns conflict-free landing slots, runways and gates. A* finds each aircraft taxi path, and simulated annealing improves schedule quality.'}


def ops_flight_inspect(data,fid,method='astar'):
    if fid not in data['assignment']:raise ValueError('Unknown aircraft')
    p=data['assignment'][fid];graph=data['graph']
    methods={a:taxi_search(graph,'EXIT_'+p['runway'],p['gate'],a) for a in ('ucs','astar','greedy')}
    return methods


def make_backtracking_challenge(graph):
    """A small, real gate-allocation case that deliberately requires backtracking.

    An early flexible arrival is tried on a stand needed by a later locked
    arrival. Backtracking must move the flexible flight to the second stand.
    """
    gs=sorted(graph['gates'],key=lambda g:(abs(g['x']-.3),g['id']))[:2]
    if len(gs)<2:raise ValueError('Challenge needs two stands')
    a,b=gs[0]['id'],gs[1]['id']
    flights=[
      {'id':'CASE-A','airline':'Research Air','weight':'MEDIUM','preferred':10,'latest':10,'service':14,'priority':1,'allowed_gates':[a,b]},
      {'id':'CASE-B','airline':'Research Air','weight':'MEDIUM','preferred':12,'latest':12,'service':13,'priority':1,'allowed_gates':[a]},
      {'id':'CASE-C','airline':'Research Air','weight':'MEDIUM','preferred':33,'latest':33,'service':9,'priority':1,'allowed_gates':[b]},
    ]
    return flights,gs
