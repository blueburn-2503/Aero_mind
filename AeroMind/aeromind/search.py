"""Real, instrumented UCS/A*/Greedy implementations on fictional air corridors."""
from __future__ import annotations
import heapq
from itertools import count
from time import perf_counter
from .data import AIRPORTS, MAX_KM_PER_MIN, haversine, make_network

MAX_TRACE=2600

def search(start:str,goal:str,scenario:str,method:str,extra_closed=())->dict:
    if start not in AIRPORTS or goal not in AIRPORTS: raise ValueError('Unknown airport code')
    if method not in ('ucs','astar','greedy'): raise ValueError('Invalid search algorithm')
    network=make_network(scenario,extra_closed)
    adj={a:[] for a in AIRPORTS}
    for e in network['corridors']:
        if e['blocked']: continue
        for a,b in ((e['a'],e['b']),(e['b'],e['a'])): adj[a].append((b,e['cost']))
    for neighbors in adj.values(): neighbors.sort(key=lambda x:x[0])

    def h(node:str)->float:
        # Admissible and consistent: every edge cost >= great-circle travel time.
        return haversine(AIRPORTS[node],AIRPORTS[goal])/MAX_KM_PER_MIN

    start_time=perf_counter()
    queue=[]; seq=count(); heapq.heappush(queue,(0.0,next(seq),start,0.0))
    dist={start:0.0}; parent={}; expanded_best={}
    visited_order=[]; trace=[]; generated=1; frontier_peak=1
    found=False
    while queue:
        priority,_,node,g=heapq.heappop(queue)
        if g>dist.get(node,float('inf'))+1e-8: continue
        if node in expanded_best and g>=expanded_best[node]-1e-8: continue
        expanded_best[node]=g
        visited_order.append(node)
        if len(trace)<MAX_TRACE:
            trace.append({'event':'expand','node':node,'step':len(visited_order),
                          'g':round(g,2),'h':round(h(node),2),'f':round(priority,2),
                          'frontier':len(queue),'explanation':
                          f'Pop {node} from the priority queue. Compare outgoing flight corridors.'})
        if node==goal:
            found=True; break
        for next_node,cost in adj[node]:
            new_g=g+cost
            if method=='greedy':
                # Greedy uses only heuristic priority, with the first discovered
                # parent for each vertex; it does not optimize weighted path cost.
                if next_node in dist:
                    if len(trace)<MAX_TRACE:trace.append({'event':'prune','node':next_node,'from':node,'g':round(new_g,2),'reason':'Greedy already discovered this airport'})
                    continue
                dist[next_node]=new_g;parent[next_node]=node
                key=h(next_node)
            else:
                if new_g>=dist.get(next_node,float('inf'))-1e-8:
                    if len(trace)<MAX_TRACE:trace.append({'event':'prune','node':next_node,'from':node,'g':round(new_g,2),'reason':'Existing route is no more costly'})
                    continue
                dist[next_node]=new_g;parent[next_node]=node
                key=new_g+(h(next_node) if method=='astar' else 0)
            heapq.heappush(queue,(key,next(seq),next_node,new_g))
            generated+=1
            if len(trace)<MAX_TRACE:
                trace.append({'event':'discover','node':next_node,'from':node,
                              'g':round(new_g,2),'h':round(h(next_node),2),'f':round(key,2),
                              'reason':'Candidate improves the current best-known route' if method!='greedy' else 'First heuristic-guided discovery'})
        frontier_peak=max(frontier_peak,len(queue))
    elapsed=(perf_counter()-start_time)*1000
    path=[]; cost=None
    if found:
        current=goal;path=[current]
        while current!=start:
            current=parent[current]
            path.append(current)
        path.reverse();cost=round(dist[goal],2)
    return {'method':method,'label':{'ucs':'Uniform Cost Search','astar':'A* Search','greedy':'Greedy Best-First'}[method],
            'path':path,'cost':cost,'expanded':len(visited_order),'generated':generated,
            'peak_frontier':frontier_peak,'time_ms':round(elapsed,4),
            'visited_order':visited_order,'trace':trace,'found':found}

def compare(start:str,goal:str,scenario:str,extra_closed=())->dict:
    network=make_network(scenario,extra_closed)  # validate before running any algorithm
    results={method:search(start,goal,scenario,method,extra_closed) for method in ('ucs','astar','greedy')}
    optimal=results['ucs']['cost']
    for r in results.values():
        r['relative_to_optimal_pct']=round((r['cost']/optimal-1)*100,2) if (optimal is not None and optimal>0 and r['cost'] is not None) else 0
    return {'start':start,'goal':goal,'scenario':scenario,
            'results':results,'network':network,'closed_corridors':list(extra_closed)}
