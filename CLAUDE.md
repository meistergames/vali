# Notes for Claude

Owner: Mehmet (Germany). Talk to him in **Turkish**. References: City Life (main axis: districts, population groups, happiness) and
Transport Giant (resources, logistics, decade projects). He finds SimCity mobile boring because balance breaks, storage blocks
everything and fantasy elements creep in — so: realistic buildings only, no timers, no premium currency, no punishing storage,
numbers close to historical reality. Landscape only, phone first, stylised 3D. Design doc lives in Claude Docs ("Vali — Oyun Tasarım Belgesi").

## Architecture
- `src/engine.js`: all rules, map generation, simulation. Plain JSON state `G` (saved to localStorage as-is; keep it serialisable).
  Derived data (road network, water coverage, zone lists) lives in a WeakMap cache; call `touch(G)` after changing tiles.
  Balance numbers only in the `B` table. Jobs are counted in "people supported" (worker + family).
- `src/view.js`: Three.js scene. Reads `G`, never writes it. Instanced pools for trees, buildings, agents.
- `src/ui.js`: HUD, panels, touch input (`pointer*` on the canvas), game loop (1x = 2 s per game day, 30 days per month).
- `tools/build.py` inlines css/engine/view/ui into `web/index.html`; Three.js is loaded from `web/vendor/` via an import map.
- Look: shader extras live at the end of `view.js` (`dress(mat, U, kind)`, `waterMaterial`); day/night, seasons and fog in `sky3`. No post-processing (phone GPU).
- `src/models.js`: merged low-poly models for buildings (`BUILDINGS`), vehicles and people (`MOVERS`); material codes are listed at its top.
  `bmodel()` adds a building to the list `BL`; `packBuildings()` sends only visible ones to the GPU, far ones as the lite variant (`name~`).
- `src/sound.js`: all audio is synthesised (WebAudio, no files); `Ses` is the glue, `soundScene()` in `ui.js` describes what the camera sees.
- Every construction price shown or paid must go through `priceOf(G, base)`; building output/upkeep in panels must include wear (`wOut`, `wRad`, `wUp`).
- Quarters: `quarters(G)` is the only source for "who lives where"; totals always equal `G.grp`. `feel()` computes happiness factors for the city and for one quarter.
- Traffic in `view.js` (`syncAgents`/`stepAgents`): vehicle count per road tile comes from the engine's `c.jam` (same number as the traffic layer), lanes from the road class.
- `public/thumbs.webp` (building cards) is rendered from the game itself: after adding a building or changing its model run
  `node tools/thumbs.js` (needs `web/` served on localhost:8765), then build again. Order = `THUMBS` in `ui.js`.
- `public/demo.json` is the city behind the main menu for players without a save. UI: `#tools` is the bottom dock, `#flyout` the card strip.
- `self.__vali` exposes hooks for tests (`paint`, `step`, `setTool`, …).

## Workflow
- After balance changes also run `node tests/play.js 2100 <map> <seed>` (a bot that plays like a real player) and check treasury, happiness and population over the decades.
- After rule changes run `node tests/sim.js 15` and read the table; `npm test` must pass.
- After UI changes run `python3 tools/build.py && python3 tests/smoke.py <shots-dir>` and look at the screenshots (844×390).
  Locally set `CHROME=/usr/bin/google-chrome` if Playwright's own Chromium is missing.
- Commit to `main` only when tests pass; CI deploys to GitHub Pages.
