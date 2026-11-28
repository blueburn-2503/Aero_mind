"""Reproduce V5 results with actual Python computations (no stored fabricated metrics)."""
from __future__ import annotations
import json
from datetime import datetime,timezone
from pathlib import Path
from aeromind.data import AIRPORTS, CORRIDORS
from aeromind.itinerary import compare_itinerary
from aeromind.operations import LEVELS, operations_scenario, build_graph, make_backtracking_challenge, solve_gate_csp

root=Path(__file__).resolve().parent/'docs'
route_cases=[('MAA','SCL',[],'clear'),('SYD','JFK',['LAX','DFW'],'clear'),
             ('CJB','GAU',[],'monsoon'),('MAA','LHR',['BOM','DXB'],'storm')]
rows=[]
for origin,goal,via,weather in route_cases:
    result=compare_itinerary(origin,goal,weather,via)
    for algorithm,r in result['results'].items():
        rows.append({'origin':origin,'destination':goal,'via':via,'weather':weather,
                     'algorithm':algorithm,'cost':r['cost'],'explored_states':r['expanded'],
                     'generated_states':r['generated'],'decision_events':len(r['trace']),
                     'time_ms':r['time_ms']})
pressure=[]
for level in LEVELS:
    r=operations_scenario(level,42,None,iterations=140)
    if r['solved']:
        pressure.append({'difficulty':level,'flights':len(r['flights']),'gates':len(r['graph']['gates']),
                         'mean_delay_minutes':r['metrics']['mean_delay'],
                         'csp_expanded':r['csp']['expanded'],
                         'csp_pruned':r['csp']['rejections'],
                         'csp_backtracks':r['csp']['backtracks'],
                         'initial_objective':r['annealing']['initial_objective'],
                         'optimized_objective':r['annealing']['objective']})
    else:
        pressure.append({'difficulty':level,'flights':len(r['flights']),'gates':len(r['graph']['gates']),
                         'solved':False,'reason':r.get('reason')})
graph=build_graph(8)
flights,gates=make_backtracking_challenge(graph)
challenge=solve_gate_csp(flights,gates,['09L','09R'],graph)
result={'created_at':datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'network':{'airports':len(AIRPORTS),'corridors':len(CORRIDORS)},
        'route_cases':rows,'pressure_cases':pressure,
        'backtracking_challenge':{'solved':challenge['solved'],'expanded':challenge['expanded'],
                                  'rejected':challenge['rejections'],'backtracks':challenge['backtracks'],
                                  'pruned_by_reason':challenge['pruned_by_reason']}}
root.mkdir(exist_ok=True)
(root/'MEASURED_V5.json').write_text(json.dumps(result,indent=2))
lines=['# AeroMind V5 - Real measured benchmarks','','Measured by `python generate_benchmarks_v5.py`.',
       'These are algorithm execution times on the machine used to generate this report, not animation durations.',
       '',f"Network: **{len(AIRPORTS)} airports / {len(CORRIDORS)} simulated flight corridors**.",'',
       '## Identical-scenario flight searches','',
       '| Case | Via | Weather | Solver | Cost (model min) | Expanded | Decisions | Python ms |',
       '|---|---|---|---|---:|---:|---:|---:|']
for r in rows:
    lines.append(f"| {r['origin']} → {r['destination']} | {' / '.join(r['via']) or 'none'} | {r['weather']} | {r['algorithm'].upper()} | {r['cost']} | {r['explored_states']} | {r['decision_events']} | {r['time_ms']:.3f} |")
lines.extend(['','## Gate and runway pressure','','| Scenario | Flights | Operational gates | Avg delay (min) | CSP explored | Rejected candidates | Backtracks | Initial objective | Optimized objective |','|---|---:|---:|---:|---:|---:|---:|---:|---:|'])
for r in pressure:
    lines.append(f"| {r['difficulty']} | {r['flights']} | {r['gates']} | {r.get('mean_delay_minutes','—')} | {r.get('csp_expanded','—')} | {r.get('csp_pruned','—')} | {r.get('csp_backtracks','—')} | {r.get('initial_objective','—')} | {r.get('optimized_objective','—')} |")
lines.extend(['','## Deliberately constrained backtracking fixture','',
              f"- Solved: **{challenge['solved']}**",
              f"- Expanded candidate assignments: **{challenge['expanded']}**",
              f"- Rejected candidates: **{challenge['rejections']}**",
              f"- Actual backtracks: **{challenge['backtracks']}**",
              f"- Reasons: **{challenge['pruned_by_reason']}**",'',
              'Constraints and flight opportunities are educational abstractions; not real ATC standards.',
              'The A* and UCS flight route costs should agree. The Greedy result is not guaranteed to be optimal.',
              'The simulated annealing optimizer retains the best valid schedule found.'])
(root/'MEASURED_V5.md').write_text('\n'.join(lines)+'\n')
print('\n'.join(lines[-25:]))
