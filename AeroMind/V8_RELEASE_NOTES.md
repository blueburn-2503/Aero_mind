# AeroMind V8 — Runway Departures, Optimization Comparison, Clean Route Result

## Requested changes implemented

### 1. Planes no longer leave a gate and immediately fly away

An aircraft now follows a connected, **Python A*-computed outbound taxi route** from its assigned gate to the **threshold of its assigned open runway**. Its modeled animation phases are HOLDING → FINAL → LANDING → TAXI IN → AT GATE → PUSHBACK → TAXI OUT → HOLD SHORT → LINE UP → TAKEOFF ROLL → ROTATING → AIRBORNE.

The backend reserves departure runway slots *after* the aircraft completes service and outbound taxi. For each runway, its departure slots are separated from both other modeled departures and all planned landings by four minutes, or five when either aircraft is HEAVY. The route is always through connected graph edges. The selected aircraft shows **lime inbound taxi** and **cyan outbound taxi** separately on the 3D airfield.

This is an educational scheduling model. It does not model certified clearance, runway incursion protection, full ATC ground control, wind-dependent runway direction, or real takeoff performance.

### 2. Optimization explained and made interactive

CSP Backtracking creates an initial **valid** landing/runway/gate schedule. Simulated Annealing seeks a **lower-cost valid** schedule by proposing alternatives in gate assignments, runway choices, arrival slots and some gate swaps. Invalid plans are rejected. The exact measured objective is:

`J = Σ[1.25 × priority × arrival-delay-minutes + 5 × A*-taxi-path-cost]`

The **OPTIMIZATION** inspector shows baseline cost, best final cost, improvement %, count of flights with changed assignments, temperature and best-score history, iteration decisions, and which flights changed. Click **VIEW CSP BASELINE** or **APPLY OPTIMIZED SCHEDULE** to compare the actual plans on the airfield; it also refreshes selected aircraft taxi search. The default sample seed **22** (evening wave) produces an actual modest improvement in the tested environment. Other seeds can show zero improvement honestly—Simulated Annealing is not guaranteed to improve a particular starting schedule.

Important: Optimization does **not** currently minimize departure taxi delay, takeoff times, total elapsed flight time or fuel burn. Departure slots are assigned afterward as a separate modeled feasibility pass.

### 3. Numbered aircraft display with optional original callsigns

Gate Planning defaults to **Flight 1, Flight 2, ... Flight N**, with compact **#1, #2, ...** map labels. Toggle **CALLSIGNS** to display LH210 / BA217 / etc. The choice is remembered in local browser storage where supported. A selected aircraft's inspection still includes the original callsign for reference.

### 4. Final path without search clutter, next to UCS optimal reference

Flight Routes retains its large replay globe for discovered, pruned, rejected and selected search branches. Once a method completes, the decision panel additionally displays a separate **FINAL PATH ONLY** diagram containing just the chosen itinerary and airport labels, alongside the same-scenario **UCS optimal cost**, selected algorithm cost, and excess-cost percentage. The globe also has a **FINAL PATH ONLY** toggle that hides unrelated corridor lines and search branches. Switching back preserves replay control.

## How to demonstrate in class

1. On **Gate Planning**, use default `Evening wave`, seed `22`; press `RUN GATE ALGORITHM`.
2. Observe real CSP assignment/reject events. After replay, use **AIRCRAFT**, pick Flight 1, scrub from landing through gate, outbound cyan taxi route, lineup and takeoff on the runway.
3. Open **OPTIMIZATION**. Compare the objective before and after, replay iterations, then switch between the original CSP plan and the annealing best plan. This shows what was actually changed.
4. Toggle **FLIGHT 1–N / CALLSIGNS** to show the simplified numbering.
5. Open **Flight Routes**, choose airports and click `RUN ROUTE SEARCH`. Play UCS and A* replay, let the selected route finish, and compare the clean result beside UCS optimal cost. Toggle **FINAL PATH ONLY** on the globe to remove explored branches.
6. Open **Algorithm Analysis** to save independent runs and compare like-for-like statistics on identical scenarios.

## Testing and limits

Automated tests cover: all five pressure levels, runway departure slot separation against arrivals and other departures, A* taxi path start/end nodes, valid baseline and optimized schedules, actual aircraft movement-phase states, all earlier search/CSP/route regressions, progressive WebGL geometry and replay.

Browser layout controls were smoke-tested using an **offline injected browser harness with real Python-generated API JSON**, because Chromium in this environment blocks navigating to local URLs. Browser GPU hardware and 60 FPS cannot be guaranteed on your PC. The screenshots in `docs/screenshots` come from that test and may show the Canvas fallback.
