# AeroMind V7 — Decision-first Algorithm Visualization

**What's different from V6:** The final solution is no longer presented as if it were the search process. The user watches Python algorithm decisions first, then gets the completed result.

- **Flight routes:** UCS / A* / Greedy automatically replay after clicking RUN ROUTE SEARCH. Lime candidate paths, purple discovered corridors, red pruned edges and gold expansions update dynamically. The final orange ribbon appears only after the recorded trace completes.
- **Gate CSP:** Clicking RUN GATE ALGORITHM starts real assignment/rejection/undo replay. Gate boxes and candidate A* taxi ribbons appear during search; the complete aircraft simulation starts when the trace finishes.
- **Interactive pacing:** Route playback has play/pause, previous, next, timeline and 5–60 events per second. Gate playback has its own rate selector.
- **Performance:** The custom WebGL scene uses thick triangulated paths and releases transient per-frame vertex buffers. Canvas fallback has the same color-coded decision semantics.
- **Tests:** Python algorithm/API suite and Node algorithm-trace/geometry tests; results are hardware dependent.
- **Unchanged:** 90 airports, 323 modeled corridors, five escalating traffic difficulties, independent saved SQLite experiments, report, manual VIA airport choice, automatic routing default, corrected overhead camera, and no BAT requirement.

**Launch:** Extract archive; open PowerShell in `AeroMind_Operations_V7`; run `py start_here.py`; visit `http://127.0.0.1:8000`.

**Note:** Backend computes complete algorithms immediately; the browser plays back recorded genuine decisions to make the search understandable. The result isn't a real-world certified airline or ATC plan.
