# AeroMind V5 - Real measured benchmarks

Measured by `python generate_benchmarks_v5.py`.
These are algorithm execution times on the machine used to generate this report, not animation durations.

Network: **90 airports / 323 simulated flight corridors**.

## Identical-scenario flight searches

| Case | Via | Weather | Solver | Cost (model min) | Expanded | Decisions | Python ms |
|---|---|---|---|---:|---:|---:|---:|
| MAA → SCL | none | clear | UCS | 1315.61 | 89 | 725 | 3.898 |
| MAA → SCL | none | clear | ASTAR | 1315.61 | 28 | 230 | 0.958 |
| MAA → SCL | none | clear | GREEDY | 1597.56 | 5 | 52 | 0.740 |
| SYD → JFK | LAX / DFW | clear | UCS | 1172.09 | 58 | 444 | 2.957 |
| SYD → JFK | LAX / DFW | clear | ASTAR | 1172.09 | 7 | 37 | 1.445 |
| SYD → JFK | LAX / DFW | clear | GREEDY | 1172.09 | 6 | 31 | 1.394 |
| CJB → GAU | none | monsoon | UCS | 185.66 | 22 | 177 | 0.752 |
| CJB → GAU | none | monsoon | ASTAR | 185.66 | 11 | 89 | 0.627 |
| CJB → GAU | none | monsoon | GREEDY | 239.18 | 4 | 33 | 0.560 |
| MAA → LHR | BOM / DXB | storm | UCS | 716.18 | 77 | 620 | 2.585 |
| MAA → LHR | BOM / DXB | storm | ASTAR | 716.18 | 18 | 143 | 1.781 |
| MAA → LHR | BOM / DXB | storm | GREEDY | 727.74 | 6 | 39 | 1.652 |

## Gate and runway pressure

| Scenario | Flights | Operational gates | Avg delay (min) | CSP explored | Rejected candidates | Backtracks | Initial objective | Optimized objective |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| training | 9 | 14 | 0.89 | 9 | 200 | 0 | 158.849 | 158.849 |
| busy | 18 | 11 | 6.67 | 18 | 1506 | 0 | 598.987 | 598.987 |
| peak | 30 | 8 | 29.33 | 30 | 7010 | 0 | 2397.208 | 2394.942 |
| gridlock | 43 | 6 | 81.07 | 43 | 20565 | 0 | 7475.484 | 7470.952 |
| extreme | 58 | 5 | 169.48 | 58 | 46082 | 0 | 19609.28 | 19593.418 |

## Deliberately constrained backtracking fixture

- Solved: **True**
- Expanded candidate assignments: **4**
- Rejected candidates: **3**
- Actual backtracks: **1**
- Reasons: **{'runway separation': 2, 'gate occupied': 1}**

Constraints and flight opportunities are educational abstractions; not real ATC standards.
The A* and UCS flight route costs should agree. The Greedy result is not guaranteed to be optimal.
The simulated annealing optimizer retains the best valid schedule found.
