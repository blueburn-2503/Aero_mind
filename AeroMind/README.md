# AEROMIND V8 - Airport Gate Planning, Flight Routes & Algorithm Analysis

**V8 release: departure runway routing, clear optimization comparison, numbered aircraft labels, final-route-only result plus decision-first route-search and gate-CSP playback. Watch the algorithm explore real candidate paths, reject edges, assign gates, undo decisions, and only then reveal the completed route/airport plan.**

**A complete Python AI-course group project with an interactive aviation simulation.** This is not a slideshow or a prerecorded video. The algorithms execute in Python; the browser renders the resulting airport state and recorded decision traces. The airport, aircraft schedules, weather and flight corridors are **fictional educational scenarios**, not real ATC data or operational guidance.


## V8: Aircraft departure and experiment clarity

This release fixes aircraft departing vertically from a gate: **each aircraft taxis from its stand to a departure runway threshold on a Python A* path**, waits for a conflict-separated runway slot, lines up, accelerates on the runway and then climbs. Arrival taxi uses a **lime** ribbon; departure taxi uses a **cyan** ribbon. The **FLIGHT 1-N / CALLSIGNS** switch defaults to simple numbers.

**What Optimization actually does:** Gate CSP finds a legal initial assignment. Simulated Annealing tests legal alternative assignments, runways and landing slots to reduce `1.25 * priority * arrival delay + 5 * measured A* taxi cost`. The inspector shows **before vs after**, percent improvement, flights changed, temperature/history and a switch to preview the **CSP baseline** or **optimized best result** on the same airport. Some seeds do not improve. Seed **22** is the reproducible built-in improvement example. The optimizer does not optimize departure takeoff scheduling, which is a separate feasibility step.

**Final result next to optimality:** The Flight Routes decision panel includes an independent **FINAL PATH ONLY** diagram with just the itinerary, alongside **UCS optimal/reference cost**, selected-method cost and percentage overhead. A **FINAL PATH ONLY** switch also cleans the main globe. This stays separate from the replay of discovered/rejected alternatives.

Full technical details and classroom demo: **`V8_RELEASE_NOTES.md`**.

## Launch on Windows - no .bat file required

1. Install **Python 3.11+**.
2. Extract the ZIP and open the `AeroMind_Operations_V8` folder.
3. In File Explorer's address bar, type `powershell` and press Enter.
4. Run **`py start_here.py`** (or `python start_here.py`). The first run builds `.venv` and installs required Python packages.
5. Open **http://127.0.0.1:8000** in your desktop browser. Keep PowerShell open; Ctrl+C stops the server.

The original `.bat` launcher is **not required**. If Windows Smart App Control previously blocked it, follow the Python command above; you do not need to disable security controls. See **`RUN_WITHOUT_BAT.md`** for manual commands and troubleshooting.

On later launches `py start_here.py` reuses the existing environment. This works offline after packages have been installed. No Node.js, npm, map API key, account, or paid services required.

## The three actual working areas

### 1. GATE PLANNING - live airport

An overhead, interactive airport model shows a terminal, stand markings, jet bridges, connected taxiway grid, 2 runways, selected aircraft paths, and animated aircraft that approach, land, taxi, park and depart at simulated times. **Eagle view** has corrected overhead orientation (not an underside camera); **Reset top view** recovers that view after orbiting. The browser uses native WebGL and falls back to a more detailed 2D airport drawing if GPU WebGL is unavailable.

Difficulty levels create real, deterministic problems with rising contention:

| Scenario | Aircraft | Available gates |
|---|---:|---:|
| Training shift | 9 | 14 |
| Evening wave | 18 | 11 |
| Peak hour | 30 | 8 |
| Gate shortage | 43 | 6 |
| Recovery challenge | 58 | 5 |

Choose the scenario seed, close a runway, replan, select aircraft, and inspect its assigned runway, parking gate, and computed taxi path. CSP Backtracking assigns feasible runway/stand/time combinations; A* computes taxi routes. Simulated Annealing can improve the feasible initial schedule. Live movement interpolates the Python-computed plan and **does not** fake long algorithm computation time.

### 2. FLIGHT ROUTES - large world network

Select the **departure airport**, **destination airport**, automatic or mandatory-stop mode, and simulated weather. The default route is Madurai (IXM) to Guwahati (GAU) with **no mandatory stops**. If REQUIRE STOPS is selected, one or two VIA airports become hard constraints; long detours are therefore possible and explicitly labeled. The selectors are **stable DOM controls**: changing a selector does not close it on the next animation frame. Click **RUN ROUTE SEARCH** to compute UCS, A* and Greedy on the same scenario and automatically replay the chosen method from its first recorded event. Choose another method to replay its own search. You can pause, move one event forward/back, scrub, or change playback speed. The 3D globe shows a thick, high-contrast selected route, a highlighted itinerary card, route-focused camera positioning and the recorded search replay. During the search, the *current tentative candidate path* is shown as a thick fluorescent lime ribbon, discovered alternatives in purple, and rejected candidates in red. The final thick orange route is shown **only after search playback reaches the goal**; background corridors are dimmed. A Canvas fallback renders thick route arcs with an animated progress marker. The network has **90 airports and 323 modeled, undirected flight corridors**.

Mandatory VIA airports split the journey into search legs and are deliberately included in the objective; they are *not* the same as automatically chosen shortest-path connecting airports. When VIA selectors are empty, the solver is free to select connecting airports. The graphical scene can be panned/orbited and the viewport enlarged.

- **Uniform Cost Search (UCS):** expands the cheapest accumulated travel cost, finds a minimum-weight route on the nonnegative graph.
- **A* Search:** uses cost so far plus an admissible straight-line travel-time lower bound. On supported inputs, it matches UCS optimum but may expand fewer airports.
- **Greedy Best-First:** orders by heuristic alone. May expand fewer airports, but the chosen route can be more costly.

### 3. ALGORITHM ANALYSIS - independent, saved experiments

This is the project-evaluation workstation, *not* a film player. Choose either **Flight Route** or **Gate Assignment**, select one algorithm, press **RUN SELECTED ALGORITHM**, then inspect real Python decisions on the large map. Change algorithms and run again without losing old measurements. Records are saved to **SQLite** and stay available after the browser refreshes or the server restarts.

The flight-route experiment exposes **priority queue expansion**, candidate discovery, cost improvements and **pruned corridor candidates**, including `g`, `h`, and `f` scores where relevant. It supports origin, goal, two optional VIA stops, and weather.

Gate Assignment exposes CSP **domain filtering**, feasible assignment, rejection reasons, and *genuine backtracking*. Choose **3-aircraft conflict** to see a demonstrable rejected assignment, an actual undo/backtrack, and a repaired allocation. Normal large instances often solve without backtracking, which is honestly reported instead of pretending every schedule backtracked. Run **Simulated Annealing** against the same scheduling scenario to see measured feasible neighborhood trials, acceptance/rejection, best-so-far objective, cooling, and improvements. CSP and annealing solve different roles; compare their **feasible objective** on the same scenario rather than treating their expanded-state counts as the same metric.

Saved record includes domain, scenario fingerprint, selected algorithm, actual Python execution time, states expanded / assignments considered, route cost or schedule objective, saved trace, and context. The app groups comparable runs by a deterministic fingerprint of the **same network, route, VIA stops, weather, traffic, seed, runway closure, and challenge choice** where relevant. Export JSON. Delete a run when no longer needed.

### Why animations last longer than computation

A fast 1-5ms Python search can produce hundreds of actual recorded decisions. The UI **replays** those decisions step-by-step at a user-selected speed. The displayed `Python ms` is the measured search time, not the replay's duration. You can pause, scrub, step back/forward, or compare the stored traces.

## Algorithm formulation

**Flight route:** state = current airport plus previous route; initial = departure; goal = destination (or each mandatory VIA leg); action = traverse an available adjacent corridor; nonnegative edge cost = simulated minutes adjusted by congestion/weather; admissible A* heuristic = haversine distance / maximum modeled travel speed; objective = minimum sum of corridor costs.

**Gate planning:** state = partial runway, landing slot and gate assignments to ordered flights; action = place one unassigned aircraft into a compatible free stand/runway/time candidate; constraints = gate availability and occupancy separation, heavy aircraft stand compatibility, runway time separation, and optional forced assignments/availability; goal = assign all flights feasibly; CSP backtracking searches and undoes decisions. The optimizer then locally adjusts feasible assignments, choosing a better weighted delay/taxi objective using Simulated Annealing with probabilistic acceptance and a cooling schedule.

## Verification and real benchmark numbers

From `python generate_benchmarks_v5.py` on the developer test environment:

| Flight search case | UCS cost / expanded | A* cost / expanded | Greedy cost / expanded |
|---|---|---|---|
| MAA to SCL (clear) | 1315.61 / 89 | 1315.61 / 28 | 1597.56 / 5 |
| MAA to LHR via BOM, DXB (storm) | 716.18 / 77 | 716.18 / 18 | 727.74 / 6 |

On a deterministic gate challenge, CSP solved 3 aircraft with **4 candidate assignments, 3 rejected candidates and 1 actual backtrack**. On the high-pressure test there were **58 aircraft and just 5 gates**. See `docs/MEASURED_V5.md` / `docs/MEASURED_V5.json` for all measured results. **Execution times will differ on your PC.** The benchmark generator recomputes the data.

Run **all 54 Python tests** (verified in V8) with:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

The previous UI passed an automated browser interaction walkthrough. V6 additionally passed Node.js shader-geometry/camera tests; its hardware rendering should be checked in your own browser. Reproduce the main interactions manually with `docs/V6_DEMO_GUIDE.md`; the installed application has no browser automation dependency.

## Project files

```text
AeroMind_Operations_V8/
  start_here.py                Recommended Windows launcher (no BAT)
  RUN_WITHOUT_BAT.md           Manual installation and launch
  run.py                       Local web server, localhost:8000
  requirements.txt             Python runtime and test packages
  aeromind/
    main.py                    FastAPI endpoints
    data.py                    90-airport, 323-corridor fictional world
    search.py                  UCS, A*, Greedy + decision traces
    itinerary.py               Optional VIA airports; sequential search legs
    operations.py              Airport graph, CSP, taxi search, annealing
    experiments.py             Independent runs and SQLite persistence
    static/
      ops.html                 3-workspace application
      ops.css                  Visual style and desktop layouts
      ops.js                   Input controls + airport/route playback
      lab.js                   Saved experiments + explanatory replay
      ops3d.js                 Native WebGL airport + fallback
      webgl.js                 WebGL globe
      globe-fallback.js        Canvas fallback for route network
  experiments/                 SQLite saved runs created on first run
  docs/
    PROJECT_REPORT.pdf/.md     Coursework report
    MEASURED_V5.json/.md       Reproducible actual benchmarks
    V6_DEMO_GUIDE.md           4-member 10-minute presentation plan
    screenshots/              Browser previews
  tests/                       Python algorithm and API tests
```

## Scope, assumptions, and limitations

- Not real-world live air traffic, NOTAM, certified dispatch, traffic prediction, airfield geometry, satellite imagery, airport regulations or ATC guidance. Runway and gate rules are simplified educational constraints.
- Weather and congestion are deterministic synthetic multipliers. Corridors are modeled as undirected edges. Flight routing is a graph exercise; it is not a real IFR airway plan, nor does it simulate altitude constraints or fuel.
- Exact CSP may become exponential for pathological problems. The demo uses candidate pruning and time windows; very large arbitrary cases are outside the supported scope. Simulated Annealing does **not** prove global optimality.
- Rendering quality and GPU performance depend on the browser/device. The 2D fallback is functional but not photorealistic; no frame-rate guarantee is made.
- For objective comparisons, keep the scenario identical. A changing airport seed or mandatory VIA makes it a **different** experiment.

## Suggested group task split

**Member 1** — weighted graph + UCS/A*/Greedy correctness and heuristic proof. **Member 2** — CSP constraints, backtracking trace, annealing optimizer. **Member 3** — airport/WebGL interaction, simulation and animations. **Member 4** — FastAPI, SQLite experiment store, validation, benchmarking, report and demonstration. Each member should explain their algorithms, tests, and limitations.


## V6: How to demonstrate the corrected route

1. Open **Flight Routes**. The default is `IXM / Madurai` to `GAU / Guwahati` in **AUTO / BEST ROUTE** mode.
2. Press **SEARCH FLIGHT ROUTES**. The simulator should show `IXM -> MAA -> CCU -> GAU` with no detour through Dubai (clear skies).
3. Click **REQUIRE STOPS**, select Mumbai and Dubai, and search again. The new route includes both cities because the user explicitly requires them, and the estimated simulated cost increases.
4. Press **AUTO / BEST ROUTE** to remove the mandatory constraints and restore the shorter option.
5. Use **FOCUS ROUTE** to refocus the globe after manually rotating it. The computed path should be a large bright orange ribbon with pale edges.
6. On **Gate Planning**, press **TRUE TOP VIEW** and select an aircraft. You should now see the airfield from above and its wide highlighted taxi ribbon.
7. Use **Algorithm Analysis** to save independent UCS / A* / Greedy runs under an identical scenario, then inspect CSP backtracking separately.

**Important:** `ModuleNotFoundError` during the first boot used to be printed before the auto-installer ran. The V6 launcher checks dependencies quietly and installs them when necessary. Successful `pip install` output means it is ready to start. No Windows security feature needs disabling.

**Verification caveat:** 50 Python tests and Node.js shader/camera checks pass here. Browser GPU rendering is hardware-dependent and could not be independently exercised in this runtime because the Chromium test browser blocked local URLs.


## V7: Watch the algorithm *before* its answer

### Flight-route playback (UCS, A*, Greedy)

1. Open **02 Flight Routes**. Choose departure/destination, any mandatory VIA airports and weather.
2. Select **UCS**, **A***, or **Greedy** and click **RUN ROUTE SEARCH**. Playback begins automatically at decision zero.
3. The **large lime + cream 3D corridor** tracks the current parent-chain candidate being evaluated. **Purple** trails mark recently discovered candidate edges; **red** lines are real pruned/rejected edges. Expanded airports are shown with bright gold markers.
4. The on-map evidence card and inspection panel explain each recorded queue expansion, discovery, or prune. The final route is deliberately hidden until the last Python trace event, when the **thick orange final solution** appears.
5. Pause, step backward/forward, scrub and change speed in the left panel. Switch method to restart that method's trace; the scenario stays unchanged.
6. Python execution time is measured separately from animation playback time. The API calculates the solution quickly and the client reconstructs each decision in order—**the app is not claiming the Python algorithm took several seconds**.

### Airport gate CSP playback

1. Open **01 Gate Planning**, choose difficulty and press **RUN GATE ALGORITHM**.
2. During playback, only temporary assigned gates light up. Current viable decisions glow green; rejected candidates glow red and explain why the runway or stand is unavailable. A candidate gate's bright highlighted taxiway is derived from a **real Python A* path** on the airport graph.
3. A backtrack removes the earlier temporary gate assignment. In ordinary high-pressure scenarios a feasible first sequence can require no backtracks: this is accurately reported. In **03 Algorithm Analysis**, use the special **3-aircraft conflict** challenge to demonstrate a genuine backtracking event.
4. When all recorded CSP decisions have been played, the valid schedule is committed, the HUD clears and the animated aircraft operations simulation starts.
5. Gate and route playback have separate speed controls. The Python scheduling/route algorithms are still real, not JavaScript solvers.

### Regression testing

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Optional if Node.js is available (not required to run the application):

```powershell
node tests/replay_v7.test.js
node tests/webgl_v6.test.js
```

V7 tests verify that the completed orange route is not rendered at step zero, that the current solution candidate is thick 3D geometry, that a pruned corridor is visible, that a CSP backtrack removes a temporary assignment, and that the computed candidate taxi paths connect valid graph nodes. Hardware GPU smoothness must still be tested on your own browser; the fallback Canvas mode remains available.
