# AEROMIND V8 - Intelligent Airport Gate Planning and Multi-Leg Flight Route Optimization

**AI with Python - Group Project Report | November 2026 | Educational Simulation**

## 1. Abstract

Modern airports must coordinate limited runway capacity, compatible aircraft parking stands, arrival windows and surface movements while incoming aircraft compete for resources. The same aviation domain also presents a graph-search problem: choosing an efficient flight itinerary through a network of available airports and corridors. AeroMind V8 is a locally runnable, Python-based educational system that represents both tasks using formal AI search and optimization. It integrates Uniform Cost Search (UCS), A* Search, Greedy Best-First Search, Constraint Satisfaction with Backtracking (CSP) and Simulated Annealing. A FastAPI backend computes genuine solutions and step-by-step decision traces. A browser application animates a modeled airfield and flight-route network, exposes constraints and pruning, and persists independent algorithm runs in SQLite for like-for-like comparison. The airport contains two modeled runways and up to 20 physical stands, with five stress levels; the global graph contains 90 airport vertices and 323 modeled corridors. The project is a fictional research simulator, not an operational flight dispatch or air-traffic control system.

## 2. Introduction and practical problem

Airport operations must reconcile competing constraints: a runway cannot accept overlapping landings, a gate cannot simultaneously hold two aircraft, some aircraft need compatible stands, and unexpected demand causes delays. Choosing a route through a changing network also requires a trade-off between planning effort and path quality. These two subproblems are related but have distinct objective functions. The group project therefore includes three integrated workspaces: Gate Planning, Flight Routes and Algorithm Analysis. The last workspace records a single Python algorithm's output per user request, so results remain available when another method is selected.

## 3. Objectives and requirements addressed

- Construct a weighted airport surface graph and a wider intercity air-corridor graph.
- Calculate actual taxi or intercity routes using UCS, A* and Greedy Best-First.
- Allocate runway/arrival/gate triples subject to hard constraints using CSP Backtracking.
- Improve a complete feasible schedule through constraint-preserving Simulated Annealing.
- Animate aircraft approaches, landing, taxi routes, stand occupation, and search decisions.
- Compare independently executed algorithms by actual execution time, explored nodes, generated nodes, result cost, rejections, backtracks and schedule quality as applicable.
- Save experiment context and execution traces in SQLite; replay them later without rerunning the algorithm.
- Provide reproducible scenarios, source code, automated tests, documentation and a locally hosted browser UI.

## 4. Problem formulation: route search

**State space.** A flight route is a walk through a graph `G=(V,E)` with 90 airports in `V` and 323 modeled corridors in `E`. Each corridor is undirected, and can become unavailable in a synthetic weather scenario. Its nonnegative edge cost represents simulated travel minutes, not a published airline schedule. Intercity airport coordinates are approximate real-world locations, but the links and times are fictional.

**Initial state.** The selected departure airport. **Goal state.** The selected destination airport. **Actions.** Travel along any open adjacent corridor and update the accumulated cost. **State record.** The current airport, best-known cost so far, parent pointer, priority and explored/frontier membership. **Objective.** Minimize the sum of edge costs. A planned sequence of `VIA` airports divides the itinerary into ordered mandatory search legs, each solved by the selected method. With no mandatory stops, the algorithm is free to choose intermediate airports.

**Heuristic.** `h(n) = haversine(n, goal) / MAX_KM_PER_MIN`, where the maximum modeled airspeed is 850 km/h. Synthetic edge costs are modeled at least as large as their distance lower bound. The route search heuristic therefore does not overestimate the remaining minimum cost. For A*, `f(n) = g(n) + h(n)`; for UCS the priority is `g(n)`; for Greedy it is `h(n)` alone.

**Constraints.** Unavailable weather corridors are excluded. Routes must traverse graph edges. The departure, destination and mandatory VIA airports must be distinct and valid. The user may select different scenario seeds in the separate ground-operations problem; flight-route comparison instead holds the selected corridor/weather graph fixed.

## 5. Problem formulation: runway and gate allocation

**State space.** A partial assignment of each arriving aircraft `f` to a triple `X_f = (runway, landing_minute, gate)`. **Initial state.** All aircraft requests are unassigned, with preferred landing times, aircraft weight class, turnaround duration and priority. **Goal state.** All aircraft have a legal triple. **Actions.** Assign the next aircraft to a candidate landing slot, open runway and compatible stand, or undo an earlier placement after a dead end.

**Hard constraints.** Every aircraft is assigned once. An aircraft cannot land earlier than its preferred time or later than any optional scenario-specific latest time. A `HEAVY` aircraft must use a `WIDE` stand; closed runways cannot be assigned. Two aircraft on the same runway must satisfy a modeled 4-minute separation, or 5 minutes when a heavy class is involved. Aircraft cannot occupy the same gate at overlapping times, including a modeled 3-minute clearance buffer. Explicit gate restrictions in the backtracking fixture must be respected.

**Soft objective for feasible schedules.** For each aircraft, let `delay = scheduled landing - preferred landing`. Let `taxi_cost` be its shortest computed taxi path from the selected runway exit to its gate. The implementation minimizes:

`J = SUM_f [1.25 * priority_f * delay_f + 5 * taxi_cost_f]`

This objective balances priority-weighted delay against taxi travel on the fictional surface network; it is not a real airline financial metric. A* computes the taxi-cost component from graph edges. CSP constructs any feasible schedule; Simulated Annealing then searches for a lower `J` while always retaining the best feasible schedule found.

## 6. Core algorithms and pseudocode

### 6.1 Uniform Cost Search

`frontier <- priority queue(start, priority 0); g[start] <- 0`

`while frontier is not empty: pop minimum g; if goal: reconstruct; for each open neighbor: if a lower g is found, update parent and enqueue`

Because all edge costs are nonnegative, UCS returns a minimum-cost path. Its trace records expansions, candidate discoveries and candidates pruned because a no-worse path is already known.

### 6.2 A* Search

`frontier <- priority queue(start, priority h(start))`

`while frontier is not empty: pop minimum g+h; if goal: reconstruct; for each neighbor: relax g and enqueue with g+h`

With the admissible, consistent distance/time lower bound, A* preserves minimum modeled route cost while often exploring fewer states. Each trace event includes the current node, its `g`, `h` and priority, plus an explanation of why it was expanded or pruned. The automated tests compare optimality with UCS.

### 6.3 Greedy Best-First Search

`frontier <- priority queue(start, priority h(start))`

`expand the airport with smallest heuristic; on first discovery, record parent and prioritize only by remaining estimate`

Greedy is a heuristic exploration baseline. It can visit fewer nodes but ignores accumulated cost and can return a more expensive route; the MAA-to-SCL case provides a measured example.

### 6.4 CSP Backtracking

`backtrack(partial, next_flight): if all assigned return success; enumerate feasible gate, runway and slot candidates; reject any conflict with an existing assignment; temporarily assign; recurse; if recursion fails: undo assignment and try next choice`

The solver sorts constrained aircraft first, examines available stands and runways, checks temporal conflicts and capacity, and bounds the total candidate search. It records `domain`, `reject`, `assign`, and `backtrack` events. A normal scenario can legitimately have zero backtracks. The project includes a specially constrained three-aircraft fixture in which an early flexible assignment blocks a later restricted aircraft: the solver must **undo** the earlier choice, and that undo is counted rather than invented by the UI.

### 6.5 Simulated Annealing

`start from a CSP-feasible schedule; current <- initial; best <- initial`

`for each iteration: cool temperature T; propose one local runway/gate/time or swap modification; reject infeasible candidates; compute delta J; accept improvements or occasional worse moves with probability exp(-delta/T); keep best valid schedule`

The local-search trace shows the temperature, candidate, current score, best score and decision category. Cooling is geometric. The final returned schedule is the best feasible result encountered, not necessarily the last visited state. Simulated Annealing is stochastic and not a proof of global optimality.

## 7. System architecture and implementation

**Python 3.11+ backend.** FastAPI exposes a bootstrap/network endpoint, route-comparison endpoint, airport-operations generator, single-run experiment endpoint, experiment context endpoint, persisted history/detail/export endpoints and unit-testable algorithm functions. The `search.py`, `itinerary.py`, `operations.py`, and `experiments.py` modules are kept separate. No third-party graph solver performs the main search. The stable graph/data generators support deterministic tests.

**Storage.** A local SQLite database holds each experiment ID, scenario fingerprint, method, context, measured metrics, output solution and event trace. Context fingerprints deliberately exclude the chosen algorithm so algorithms can compare on identical inputs, but include all scenario inputs that affect the problem. Each run executes only the chosen Python method. Users can replay or export previous results; they are not discarded on switching views.

**Visualization.** Native browser HTML/CSS/JavaScript provides a large WebGL airport, optional top-down control, animated aircraft models, gate/stand indicators, taxi paths and a 3D flight-route globe. Animation is handled on browser frames with state interpolation. The browser also provides a Canvas fallback when WebGL cannot initialize. Detailed event playback uses real Python trace records, adjustable speed and a slider. Python execution time is measured separately with `perf_counter` and is not artificially slowed to generate dramatic animations.

**UI structure.** Only three primary workspaces are presented: `Gate Planning`, `Flight Routes`, and `Algorithm Analysis`. Flight Routes uses stable departure/destination/VIA/weather `<select>` controls, not controls destroyed and recreated during animation updates. The unrelated live flight queue is hidden in route mode; the airport occupies the primary visual area. Algorithm Analysis separately exposes route versus scheduling decisions, constraints, rejected choices, backtracking, a saved experiment list and comparison table.

## 8. Experimental methodology

All benchmark values below are produced by `python generate_benchmarks_v5.py`, included with the project. Four route scenarios run UCS, A*, and Greedy under identical starts/goals, mandatory connections and weather. The generator records solution cost, expanded states, generated states, recorded decisions and Python runtime. A gate-scheduling stress series uses seed 42 over all five difficulties and records assignment feasibility, mean delay, CSP examined candidates, rejected candidates, backtracks, initial objective and best annealed objective. A separate three-aircraft conflict fixture measures a guaranteed real backtracking example. Exact wall-clock times depend on the host CPU; animation playback duration is not Python computation time.

## 9. Measured results: flight route search

| Scenario / weather | Solver | Modeled minutes | Expanded states | Trace decisions | Python ms |
|---|---|---:|---:|---:|---:|
| MAA to SCL / clear | UCS | 1315.61 | 89 | 725 | 3.898 |
| MAA to SCL / clear | A* | 1315.61 | 28 | 230 | 0.958 |
| MAA to SCL / clear | Greedy | 1597.56 | 5 | 52 | 0.740 |
| SYD to JFK via LAX, DFW / clear | UCS | 1172.09 | 58 | 444 | 2.957 |
| SYD to JFK via LAX, DFW / clear | A* | 1172.09 | 7 | 37 | 1.445 |
| SYD to JFK via LAX, DFW / clear | Greedy | 1172.09 | 6 | 31 | 1.394 |
| MAA to LHR via BOM, DXB / storm | UCS | 716.18 | 77 | 620 | 2.585 |
| MAA to LHR via BOM, DXB / storm | A* | 716.18 | 18 | 143 | 1.781 |
| MAA to LHR via BOM, DXB / storm | Greedy | 727.74 | 6 | 39 | 1.652 |

The A* and UCS costs agree in these test cases. MAA to SCL illustrates the risk of relying on a heuristic alone: Greedy explored 5 states compared with 28 for A*, but returned a higher route cost. The same graph can yield a Greedy tie with optimal cost on other journeys, demonstrating why conclusions require multiple scenarios.

## 10. Measured results: runway and gate pressure

| Difficulty | Aircraft | Gates | Mean delay (min) | CSP candidates | Rejected | Backtracks | CSP objective | Annealed objective |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Training | 9 | 14 | 0.89 | 9 | 200 | 0 | 158.849 | 158.849 |
| Evening wave | 18 | 11 | 6.67 | 18 | 1506 | 0 | 598.987 | 598.987 |
| Peak pressure | 30 | 8 | 29.33 | 30 | 7010 | 0 | 2397.208 | 2394.942 |
| Gate shortage | 43 | 6 | 81.07 | 43 | 20565 | 0 | 7475.484 | 7470.952 |
| Recovery challenge | 58 | 5 | 169.48 | 58 | 46082 | 0 | 19609.280 | 19593.418 |

At higher traffic pressure, fewer stands create larger mean simulated arrival delays and many more rejected candidate combinations. These deterministic normal scenarios solve without undoing an assignment due to their particular order and available slack. To demonstrate the actual mechanics of backtracking, the separate conflict fixture has **3 aircraft, 2 compatible gates, 4 candidate assignments explored, 3 candidates rejected and 1 real backtrack**. The recorded rejected reasons were 2 runway-separation conflicts and 1 occupied-stand conflict. This trace can be replayed and shown to the examiner.

## 11. V6 visual correctness and route control changes

The flight-route planner starts in automatic mode with **no mandatory stops**. Intermediate airports may still be used when the modeled graph's optimal route requires them. Explicit "REQUIRE STOPS" mode lets users enforce one or two intermediate airports and warns that forcing a distant connection can create major detours. In a deterministic clear-sky example from Madurai (IXM) to Guwahati (GAU), A* returns IXM -> MAA -> CCU -> GAU, costing 165.71 modeled minutes. Forcing Mumbai (BOM) and Dubai (DXB) produces IXM -> CJB -> GOI -> BOM -> DXB -> DEL -> GAU at 486.79 modeled minutes. Both results are optimal given *their different constraints*. This distinction is important in presenting results fairly.

The airport camera transformation was corrected to face the **top** of elevated airport geometry; the previous negative pitch could visually occlude terminals and taxiways under the ground mesh. In the GPU globe, the computed path is displayed as triangulated, high-contrast bands (dark halo, pale edge, orange center), not fragile single-pixel line primitives. In V6, the selected route remained visible during playback. V7 and V8 instead reveal it only after the recorded search completes, while candidate paths are emphasized during exploration. A larger on-map route summary shows all chosen stops, modeled time, and explored states. The Canvas fallback uses thicker route strokes and its own route-fitting zoom. On the ground view, selected aircraft taxi paths also use triangle-based ribbons. These changes affect **visual clarity**, not the algorithmic costs or optimality claims.

## 12. Testing, correctness and performance

A total of **50 automated Python tests passed** during V6 verification, including the V5 suite and new tests for the expanded flight graph, multi-stop itinerary behavior, equal UCS/A* optimal route costs, a Greedy comparison, authentic CSP backtracking events, API route inputs, SQLite scenario isolation and saved run retrieval. Previous releases underwent browser interaction checks. The V6 upgrade passed Python tests, JavaScript syntax checks, and an isolated Node.js geometry/camera regression test. Browser GPU rendering could not be retested in this environment; Node.js is **not** needed to run the application.

The implementation aims for responsive classroom-laptop interaction: static 3D airfield geometry is reused and aircraft positions are interpolated by the browser rather than invoking Python every frame. The interface limits graphic pixel density and supports Canvas fallbacks. **GPU smoothness was not established on every possible device**, and 3D rendering depends on browser graphics support. A large experiment trace may take longer to replay than it did to compute by design; replay speed is a presentation control, not a benchmark measure.

## 13. Limitations, ethical scope and future work

The system models **synthetic aircraft arrivals, airport constraints, weather, corridors, separations, taxi time costs and gate availability**. It cannot predict real aircraft positions, enforce genuine aviation safety regulations, provide real flight plans, or substitute for certified airport systems. The airport geometry is procedural, not satellite photography. The flight graph uses approximate city/airport coordinates but fictional connectivity and travel weights, without altitude, aircraft performance, fuel, airspace authorizations, wind layers or legal flight restrictions. CSP can scale exponentially in unusually constrained cases, and finite search budgets may report an unresolved problem. Simulated Annealing can improve but cannot prove global optimality. Time measurements should not be compared across different CPUs as though they were hardware-independent.

Future extensions could include more realistic turnaround tasks, multiple ground service fleets, time-dependent corridor weights, more scalable CSP heuristics, stronger propagation, interactive runway obstruction editing, digital terrain and opt-in aviation data integration strictly for non-operational education.

## 14. Four-member group responsibilities

**Member 1 (Graph and Search):** global airport-network model, UCS/A*/Greedy implementations, admissible heuristic, route-search tracing and optimality tests.

**Member 2 (Constraints and Optimization):** gate/runway CSP, constraint validation, real conflict/backtracking fixture, schedule objective and Simulated Annealing tests.

**Member 3 (Browser and Visuals):** responsive three-workspace design, 3D airport cameras, aircraft interpolation, globe, route input stability and replay interactions.

**Member 4 (Integration and Evaluation):** FastAPI endpoints, SQLite history/fingerprinting, benchmarks, test automation, written report and final demonstration.

## 15. Conclusion

AeroMind V8 demonstrates how multiple classical AI methods can work as distinct but complementary components of one practical application. UCS and A* provide optimal weighted route search; Greedy illustrates heuristic search efficiency versus solution quality; CSP Backtracking constructs constraint-valid airport allocations; and Simulated Annealing can lower a feasible schedule's delay/taxi objective. Critically, the application exposes each method's authentic decision trace and saves independent experiments to support defensible comparisons. The completed package therefore meets the AI-with-Python course requirements for formal problem representation, multiple implemented AI algorithms, measurable evaluation, interactive visualization, complete source code and a reproducible group demonstration.

## 16. Reproducibility

Start with `py start_here.py` from the extracted project directory on Windows, then open `http://127.0.0.1:8000`. Use `python -m pytest -q` for tests and `python generate_benchmarks_v5.py` to regenerate measured research tables. Complete startup and demo procedures are documented in `RUN_WITHOUT_BAT.md`, `README.md` and `docs/V6_DEMO_GUIDE.md`.


## 17. V7 decision-first visualization and explainability

V7 resolves an important distinction between a solution visualization and an AI algorithm visualization. Previously the final shortest path was visible while small exploration marks appeared. In V7, the browser reconstructs a **partial search state** from the actual Python event prefix, and only reveals the final solution when the event sequence finishes.

For graph search, every event is of type `expand`, `discover`, or `prune`. The replay model tracks discovered predecessor links for the active itinerary leg and reconstructs a visible candidate chain from the departure airport to the airport currently being evaluated. Candidate chains are rendered as high-contrast, thick WebGL triangles (not unreliable one-pixel `GL_LINES`); discoveries and prunes occupy distinct color-coded layers. This reconstruction works on both native WebGL and the Canvas fallback. Mandatory VIA legs remain independent search episodes and already completed legs may stay visible as verified progress.

For runway/gate planning, events of type `domain`, `assign`, `reject`, or `backtrack` update a temporary assignment dictionary. A backtracking event deletes the corresponding earlier assignment. Every candidate runway-to-gate taxi path shown while CSP is progressing is computed by the **Python A*** implementation on the modeled taxiway graph. The complete aircraft plan is withheld until the replay finishes. The event explanations expose rejected constraint reasons instead of merely showing a successful final schedule.

**Experimental integrity.** Algorithm computation times are measured by Python independently of UI playback durations, and stored experiment comparisons continue to use identical scenario fingerprints. No claim is made that an extended replay indicates slow AI computation. WebGL capability depends on the device; the Canvas fallback preserves algorithm meaning but not exact 3D appearance.


## 18. V8 extension: Outbound ground routing and departure slot reservation

The former animation used a shortcut from the gate directly toward the departing aircraft trajectory. V8 corrects this simplified but visibly wrong behavior. After a valid gate/landing assignment is found, the Python system executes `taxi_search(graph, gate, THR_runway, 'astar')` for each aircraft. Its connected node sequence is serialized in `departure_paths`, alongside arrival-to-gate paths. The browser interpolates positions along these real graph nodes. The lifecycle is holding, final, landing, taxi-in, at-gate, pushback, taxi-out, hold-short, line-up, takeoff roll, rotation, and airborne. No aircraft changes altitude into a departure climb before the runway roll.

The backend also assigns each flight a departure takeoff slot after its estimated gate service, pushback, and outbound taxi. The event list includes all preassigned landing times plus subsequently allocated departures. The scheduling pass reserves runway-separated departure slots with a four-minute interval (five minutes when a heavy aircraft is involved). These additional departures are a *post-optimization feasibility stage*: the current Simulated Annealing objective still measures **arrival delay and arrival taxi cost only**; it is not a joint landing/departure optimizer. Actual departure service constraints, runway topology, ATC safety procedures, aircraft performance and real-airport slot coordination are outside this educational model.

## 19. V8 interface: research-grade comparison without visual clutter

For every Flight Routes method, a running search and final itinerary are now separate visual concepts. The main globe animates expansions, discoveries and pruning. After the final trace step, an independent **FINAL PATH ONLY** view plots only the selected route next to the **UCS optimal cost, selected cost and percentage excess cost**. Greedy is explicitly described as potentially suboptimal. A separate final-only globe toggle suppresses unrelated corridors. The final result is not prematurely shown during algorithm replay unless the user explicitly enables that view.

Aircraft labels default to `Flight 1` through `Flight N`; the user can enable the original simulated callsigns when needed. The Gate Planning optimization inspector explicitly contrasts the feasible CSP baseline with the best feasible Simulated Annealing assignment, showing actual objective values, changed flights and iteration-level evidence. Applying either plan updates the airport and subsequent aircraft taxi-route inspection.

## 20. V8 validation and reproducibility

New automated tests check departure paths ending at runway thresholds, departure versus arrival runway separation on all five traffic levels, baseline and optimized schedule validity, and an airplane animation state progression (gate, pushback, taxi-out, line-up, takeoff roll, rotation, airborne). The Python regression suite now includes **54 tests**. JavaScript smoke tests also cover recorded decision replay and progressive 3D geometry.

A reproducible improvement example is Evening wave, seed 22, with 340 annealing iterations. On the author's test run the initial objective was 547.247 and the retained best feasible objective was 542.715 (approximately 0.83% improvement; six flights had some gate/time/runway changes). These are synthetic-scenario values and not generalizable performance claims; CPU execution times vary. Other seeds may produce no improvement, which is explicitly shown.
