# AeroMind V7 — Visual QA checklist

This checklist is for your own Windows Chrome/Edge browser because the automated Chromium in the packaging environment blocks local pages.

1. Launch `py start_here.py` in PowerShell; open `http://127.0.0.1:8000`; hard refresh `Ctrl+Shift+R`.
2. **Flight Routes:** Select IXM -> GAU, AUTO, clear skies, A*. Click **RUN ROUTE SEARCH**. Before playback ends the thick final orange route **must not** be visible. The active path is high-contrast lime/cream, other discoveries purple, prunes red, expansions gold.
3. Pause at decision 5, click **Next** and **Previous**, scrub and change speed. The explanation and candidate path should agree with the current recorded Python event.
4. Replay UCS, then Greedy on the same airports. Their search trajectories should differ; the completed final route should only appear at the end of each replay.
5. **Gate Planning:** Choose Evening wave (18 aircraft/11 gates); click **RUN GATE ALGORITHM**. The completed parked-aircraft plan should not already be shown. Valid tentative stands are green. When a rejected candidate is selected, the stand and its real A* taxi corridor turn red. The HUD shows current flight and decision.
6. Normal gate scenarios may have zero backtracks. To **guarantee a real backtrack**, go to Algorithm Analysis, select Gate Assignment and the 3-aircraft conflict challenge, run CSP and replay its saved trace. One backtrack should remove an earlier provisional placement.
7. At the end of gate replay, the HUD disappears and moving aircraft follow the feasible plan.
8. Open Algorithm Analysis and confirm saved UCS/A*/Greedy or CSP results survive refresh, and comparisons are grouped only for identical scenario parameters.
9. Use a large screen and the map expand button for clarity. WebGL depends on your GPU, so if unavailable, Canvas fallback should retain the same decision colors.

**If V6 appears instead:** stop old server with Ctrl+C, make sure you extracted the V7 folder, run `py start_here.py` from that folder, and hard refresh.
