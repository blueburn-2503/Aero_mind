# V6 DEMONSTRATION ADDENDUM

Before the main demonstration, select Flight Routes, keep **AUTO / BEST ROUTE** enabled, choose IXM to GAU under clear weather, then demonstrate the route without forced Dubai. Switch to REQUIRE STOPS and add BOM + DXB to show why itinerary constraints matter. Refocus the map with FOCUS ROUTE. In Gate Planning, press TRUE TOP VIEW and choose a flight to display its thick taxi route.

# AeroMind V6 - 10-minute practical demonstration

A four-member AI-with-Python group project demonstration. No slides are needed to prove algorithm execution; the application shows its own evidence and measured results.

## Preparation (2 minutes before the demo)

- In the extracted `AeroMind_Operations_V6` folder run `py start_here.py` (not the blocked `.bat` file).
- Open `http://127.0.0.1:8000` in Chrome or Edge on a laptop with hardware acceleration available if possible.
- Set browser zoom to 90%-100%, maximize the browser. If GPU WebGL cannot initialize, the detailed Canvas backup is available.
- Use difficulty **Evening wave**, seed **42**, no runway closure for the start. Have `docs/PROJECT_REPORT.pdf` available if the examiner wants documentation.

## 00:00-02:00 - Member 1 / the airport and problem

1. Open **Gate Planning** and select **Eagle view** or **Reset top view**. Point out two runways, taxiway connectors, terminal, parking gates and incoming aircraft.
2. Explain: initial state = empty assignments and aircraft arrival requests; goal = all flights receive legal runway slots and compatible gates; actions = assign `(runway, landing minute, stand)`; hard constraints = gate occupancy, runway separation, heavy-aircraft stand fit and closures.
3. Set difficulty from **Training (9 aircraft / 14 gates)** to **Recovery (58 / 5)** and press **Replan**. Discuss how gate scarcity increases delays.
4. Select an aircraft. The highlighted taxi path comes from a Python A* graph search; the moving 3D plane is drawn by the browser.

## 02:00-04:30 - Member 2 / global routing and search

1. Open **Flight Routes**. Show departure, destination, VIA 1, VIA 2, and weather dropdowns. These selectors are editable and remain stable during updates.
2. For a clean algorithm trade-off choose **MAA -> SCL**, no VIA airports, clear skies, and press **Search Flight Routes**. Switch between UCS, A*, and Greedy and replay the expanded/visited airports.
3. Explain `g(n)` = accumulated modeled travel time; `h(n)` = haversine distance divided by maximum modeled speed; `f(n) = g(n)+h(n)` for A*. UCS expands by `g`, Greedy by `h`.
4. Compare recorded benchmark (recompute live on your own machine): UCS and A* agree at 1315.61 model minutes, while Greedy reaches 1597.56 using fewer expanded nodes.
5. Add **BOM** as VIA 1, **DXB** as VIA 2, change destination to **LHR**, and weather to **Storm**. Search again. This generates a *new scenario* where each mandatory connection is solved as a genuine search leg.

## 04:30-07:30 - Member 3 / one algorithm per saved experiment

1. Open **Algorithm Analysis** / **Flight Route**. Set MAA -> SCL, no VIA, clear skies.
2. Choose **Uniform Cost Search** and press **Run Selected Algorithm**. It stores one SQLite result with expanded-state count, generated count, measured Python duration, path cost and decision trace.
3. Choose **A*** and run again. The UCS record persists. Show the matching scenario comparison; both costs should match, expansions differ.
4. Add **Greedy**; show the possible objective penalty. Click any earlier result to replay its authentic recorded events instead of recomputing.
5. Use the trace timeline: explain `EXPAND` (removed from frontier), `DISCOVER` (found improved neighbor), and `PRUNE` (candidate was not better than a known alternative). These are backend Python events. Playback duration is deliberately longer than the computation time so a human can follow the logic.

## 07:30-09:30 - Member 4 / CSP backtracking and optimization

1. Inside Algorithm Analysis switch problem type to **Gate Assignment**.
2. Choose **3-aircraft conflict** then run **CSP Backtracking**. Scrub through the 12 trace events; show that CASE-A is initially placed in a gate that CASE-B later needs, the constraint rejects alternatives, then the solver undoes CASE-A and tries a different stand. This fixture produces **1 genuine backtrack**.
3. Explain that large easy instances may have zero backtracks; the app reports that honestly rather than inventing a reversal. The candidate-rejection counts still expose actual pruning on the large scenarios.
4. Choose **Current airport difficulty** and run CSP. Then run **Simulated Annealing** with the same seed/closures/difficulty. Compare the feasible baseline objective against the best annealed objective; inspect cooling, accepted/rejected feasible moves, constraint rejections, and improvements. Annealing does not guarantee a global optimum.

## 09:30-10:00 - Conclusion

- Python algorithms solve real formal tasks; the browser is for interaction and visualization only.
- The user's chosen inputs change the route or schedule.
- A* and UCS show optimality vs exploration; Greedy trades optimality for fewer expansions; CSP guarantees hard constraints when it solves; annealing improves some feasible schedules.
- Measured performance uses the actual local machine; saved results are stored in SQLite so the examiner can inspect and compare successive runs.
- The system is a **fictional educational aviation simulator**, not actual airline flight planning or ATC software.

## Extra examiner questions

- **Why doesn't an algorithm take 20 seconds?** Python search can finish in milliseconds. The UI plays back the real recorded decisions slowly on purpose; pretending the solver took longer would be dishonest.
- **Why isn't Greedy always optimal?** `h(n)` ignores accumulated `g(n)` so it can pick a cheap-looking but expensive route.
- **Why do some CSP scenarios show zero backtracks?** Candidate ordering and slack can lead to a direct valid solution. The constrained fixture exhibits genuine backtracking and a reasoned trace.
- **Are route and schedule costs comparable?** No. Route results share one route cost objective; schedule results share a different delay-plus-taxi objective. They are separate comparisons.
- **Why 90 airports?** The broader graph generates enough alternative edges and candidate prunes to demonstrate meaningful state-space search while remaining fast enough for a classroom laptop.
- **Does a stop imply a connecting flight automatically?** If no VIA is selected, the algorithm can choose connecting corridors; if VIA is selected, that airport must appear as a mandatory stop in the modeled itinerary.
