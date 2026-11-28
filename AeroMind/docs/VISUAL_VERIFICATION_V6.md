# Local visual QA checklist — AeroMind V6

This release modifies actual rendering code, not a mock screenshot. Browser GPUs are different. On your own Chrome/Edge laptop, run `py start_here.py` and check:

1. Gate Planning -> TRUE TOP VIEW: terminal, both runway strips, gate apron and taxiways should be visible from above rather than disappearing behind a solid ground surface.
2. Select an aircraft: its computed taxi route is a thick highlighted band; its gate and selected marker are visible.
3. Flight Routes -> AUTO / BEST ROUTE, IXM to GAU, clear: route IXM -> MAA -> CCU -> GAU; Dubai must not appear.
4. View the 3D globe: a thick orange ribbon with pale edging shows the chosen route even before search replay reaches its final step. Background corridors are much quieter.
5. Rotate the map, then click FOCUS ROUTE: it returns to the chosen itinerary.
6. Select REQUIRE STOPS -> BOM, DXB -> search: these airports now appear in the path. Choose AUTO to remove forced stops.
7. Disable GPU acceleration or use a machine with no WebGL: 2D Canvas fallback should still show the selected route as thick orange arcs with a moving marker.
8. Algorithm Analysis -> independently run A*, UCS, Greedy, then revisit saved runs; use the gate conflict fixture for an actual backtrack.

If your GPU shows bad WebGL output, record the Chrome version, Windows graphics settings, graphics driver, browser zoom and screenshot. Check browser DevTools Console for JavaScript errors.
