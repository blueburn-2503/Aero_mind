"""CSP backtracking + simulated annealing for a *fictional* runway schedule.

The teaching model considers separated single-use runway slots, allowed aircraft
weights, declared release/deadline windows and temporary runway closure. Real
aviation separation and flight safety are substantially more complex.
"""
from __future__ import annotations
import math
import random
from time import perf_counter
from .data import RUNWAYS, SCENARIOS, make_flights, minutes_to_clock

MAX_TRACE=250

def separation(a:dict,b:dict,scenario:str)->int:
    baseline=SCENARIOS[scenario]['separation']
    return max(baseline, 10 if (a['weight']=='HEAVY' or b['weight']=='HEAVY') else 5)

def domain(f:dict,scenario:str)->list[tuple[str,int]]:
    closed=set(SCENARIOS[scenario]['runway_closed'])
    return [(r['id'],t) for t in range(f['earliest'],f['latest']+1,5)
            for r in RUNWAYS if r['id'] not in closed and (f['weight']!='HEAVY' or r['heavy'])]

def compatible(f:dict,a:tuple[str,int],other:dict,b:tuple[str,int],scenario:str)->bool:
    return a[0]!=b[0] or abs(a[1]-b[1])>=separation(f,other,scenario)

def valid_assignment(assignment:dict,flights:list[dict],scenario:str)->bool:
    fm={f['id']:f for f in flights}
    for fid,placement in assignment.items():
        if fid not in fm or tuple(placement) not in domain(fm[fid],scenario):return False
    keys=list(assignment)
    return all(compatible(fm[keys[i]],tuple(assignment[keys[i]]),fm[keys[j]],tuple(assignment[keys[j]]),scenario)
               for i in range(len(keys)) for j in range(i+1,len(keys)))

def objective(assignment:dict,flights:list[dict])->float:
    """Lower is better; prioritize lateness, then undesired earliness.

    All placements always remain inside hard release/deadline windows.
    """
    if len(assignment)!=len(flights):return float('inf')
    cost=0.0
    for f in flights:
        runway,slot=assignment[f['id']]
        delta=slot-f['preferred']
        cost+=f['priority']*(max(0,delta)*2.4+max(0,-delta)*0.65)
        if runway=='RWY 18':cost+=0.4  # small illustrative configuration preference
    return round(cost,3)

def csp_solve(flights:list[dict],scenario:str,node_limit:int=65000)->dict:
    started=perf_counter()
    fm={f['id']:f for f in flights}; ids=list(fm)
    domains={fid:domain(fm[fid],scenario) for fid in ids}
    assigned:dict[str,tuple[str,int]]={}
    trace=[]; stats={'explored':0,'rejections':0,'backtracks':0,'peak_depth':0}

    def trace_step(action:str,fid:str,placement=None,reason=None):
        if len(trace)<MAX_TRACE:
            item={'event':action,'flight':fid,'depth':len(assigned)}
            if placement is not None:item['runway'],item['minute']=placement
            if reason:item['reason']=reason
            trace.append(item)

    def allowed(fid:str,p:tuple[str,int])->bool:
        return all(compatible(fm[fid],p,fm[other],pos,scenario) for other,pos in assigned.items())

    def recurse()->bool:
        if len(assigned)==len(ids):return True
        if stats['explored']>=node_limit:return False
        remaining=[fid for fid in ids if fid not in assigned]
        legal={}
        for remaining_fid in remaining:
            possible=[];first_reject=None
            for placement in domains[remaining_fid]:
                if allowed(remaining_fid,placement):
                    possible.append(placement)
                else:
                    stats['rejections']+=1
                    if first_reject is None:first_reject=placement
            legal[remaining_fid]=possible
            # One representative rejection per recursion level keeps playback useful
            # while still exposing real constraint pruning, not invented events.
            if first_reject is not None and remaining_fid==remaining[0]:
                trace_step('prune',remaining_fid,first_reject,'Pairwise runway separation constraint')
        if any(len(v)==0 for v in legal.values()):
            stats['backtracks']+=1
            return False
        # Minimum Remaining Values, then prioritize high-priority/wake-restricted flights.
        fid=min(remaining,key=lambda k:(len(legal[k]),-fm[k]['priority'], k))
        # Try earliest feasible first: a constraint-satisfying baseline, not an optimizer.
        for p in legal[fid]:
            if stats['explored']>=node_limit:break
            stats['explored']+=1
            assigned[fid]=p
            stats['peak_depth']=max(stats['peak_depth'],len(assigned))
            trace_step('assign',fid,p)
            if recurse():return True
            assigned.pop(fid)
            stats['backtracks']+=1
            trace_step('backtrack',fid,p,'Failed forward checking')
        return False

    solved=recurse()
    elapsed=round((perf_counter()-started)*1000,3)
    return {'solved':solved,'assignment':dict(assigned) if solved else {},
            'objective':objective(assigned,flights) if solved else None,
            'time_ms':elapsed,'trace':trace,**stats,
            'explanation':('All hard constraints satisfied.' if solved else 'No feasible complete schedule found within the search budget.')}

def anneal(flights:list[dict],scenario:str,initial:dict,iterations:int=1800,seed:int=42)->dict:
    started=perf_counter();rng=random.Random(seed)
    current=dict(initial); current_cost=objective(current,flights)
    best=dict(current);best_cost=current_cost
    fm={f['id']:f for f in flights}
    options={fid:domain(f,scenario) for fid,f in fm.items()}
    accepted=0;improvements=0;feasible_moves=0;trace=[];history=[]
    improvements_history=[{'iteration':0,'cost':best_cost,'assignment':dict(best)}]
    ids=list(fm)
    for it in range(iterations):
        t=30.0*(0.025/30.0)**(it/max(1,iterations-1))
        candidate=dict(current)
        # Controlled moves: either move a flight or swap two feasible assignments.
        if rng.random()<0.82:
            fid=rng.choice(ids)
            candidate[fid]=rng.choice(options[fid])
        else:
            a,b=rng.sample(ids,2)
            candidate[a],candidate[b]=candidate[b],candidate[a]
        if valid_assignment(candidate,flights,scenario):
            feasible_moves+=1
            new_cost=objective(candidate,flights)
            delta=new_cost-current_cost
            if delta<=0 or rng.random()<math.exp(-delta/max(t,1e-9)):
                current,current_cost=candidate,new_cost
                accepted+=1
                if len(trace)<MAX_TRACE:
                    changes=[f for f in ids if current[f]!=initial.get(f)]
                    trace.append({'event':'accept','iteration':it+1,'cost':new_cost,'temperature':round(t,3),
                                  'changed':len(changes)})
                if current_cost < best_cost-1e-8:
                    best,best_cost=dict(current),current_cost
                    improvements+=1
                    if len(improvements_history)<120:
                        improvements_history.append({'iteration':it+1,'cost':best_cost,'assignment':dict(best)})
                    if len(trace)<MAX_TRACE:
                        trace.append({'event':'improve','iteration':it+1,'cost':best_cost})
        if it%max(1,iterations//100)==0 or it==iterations-1:
            history.append({'iteration':it+1,'best':round(best_cost,2),'current':round(current_cost,2),'temperature':round(t,2)})
    if improvements_history[-1]['cost']!=best_cost:
        improvements_history.append({'iteration':iterations,'cost':best_cost,'assignment':dict(best)})
    elapsed=round((perf_counter()-started)*1000,3)
    return {'assignment':best,'objective':best_cost,'initial_cost':objective(initial,flights),
            'time_ms':elapsed,'iterations':iterations,'accepted':accepted,'feasible_moves':feasible_moves,
            'improvements':improvements,'trace':trace,'history':history,'improvements_history':improvements_history,
            'improvement_pct':round(100*(objective(initial,flights)-best_cost)/max(0.001,objective(initial,flights)),2)}

def serialize_assignment(a:dict)->dict:
    return {fid:{'runway':p[0],'minute':p[1],'time':minutes_to_clock(p[1])} for fid,p in a.items()}

def solve_schedule(scenario:str='clear',count:int=14,seed:int=42,iterations:int=1600)->dict:
    if scenario not in SCENARIOS:raise ValueError('Unknown scenario')
    if not 4<=count<=24:raise ValueError('Flight count must be 4–24')
    if not 100<=iterations<=5000:raise ValueError('Iterations must be 100–5000')
    flights=make_flights(count,seed)
    csp=csp_solve(flights,scenario)
    result={'scenario':scenario,'flights':flights,'runways':RUNWAYS,'csp':{**csp,'assignment':serialize_assignment(csp['assignment'])}}
    if csp['solved']:
        improvement=anneal(flights,scenario,csp['assignment'],iterations,seed)
        result['annealing']={**improvement,'assignment':serialize_assignment(improvement['assignment']),
            'improvements_history':[{**entry,'assignment':serialize_assignment(entry['assignment'])} for entry in improvement['improvements_history']]}
    else:result['annealing']=None
    return result
