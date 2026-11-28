# AeroMind V6 - Route Visibility and Camera Correction

## Verified fixes

- Corrected the 3D airfield camera sign: the camera now faces the top of the terminal, gates, taxiways and runway surfaces instead of looking upward through the terrain. Camera reset is now labelled **TRUE TOP VIEW**.
- Replaced the selected globe route's 1px `GL_LINES` with three layers of triangulated world-space geometry: dark halo, pale border, vivid orange center. It stays visible during exploration; background corridors are dimmed.
- Selected aircraft ground taxi routes are also rendered as wide ribbons instead of only GL_LINES.
- Globe camera now attempts to focus the computed journey automatically; manual orbiting can be reset with **FOCUS ROUTE**.
- Canvas fallback zooms to the computed route, uses thick route arcs, and shows a moving progress marker.
- Flight Routes now starts in **AUTO / BEST ROUTE** mode, with NO required VIA cities. Forcing a stop is a distinct **REQUIRE STOPS** action that warns about detours.
- The on-map route card always lists the chosen airports, cost and how many connections were used.
- Quiet first-install dependency check avoids printing an alarming `ModuleNotFoundError` before automatic installation.
- 50 Python tests pass; isolated JS route mesh/camera test passes; JavaScript syntax checks pass.

## Regression example

Clear weather, IXM (Madurai) to GAU (Guwahati):

- Automatic A*: IXM -> MAA -> CCU -> GAU, 165.71 simulated min.
- Mandatory BOM + DXB A*: IXM -> CJB -> GOI -> BOM -> DXB -> DEL -> GAU, 486.79 simulated min.

These are fictional modeled corridor costs and transfer choices, NOT real commercial flight schedules.

## Limitations

The sandboxed Chromium browser refused local navigation, so this release was verified by API/Python tests, JS syntax checks and a Node WebGL geometry/camera unit test. Inspect visuals in your own Chrome/Edge with the local app running. GPU-dependent frame rate cannot be guaranteed for every device. The existing measured benchmark data remain from the same unchanged V5 algorithm engines and are marked as historical measurements.
