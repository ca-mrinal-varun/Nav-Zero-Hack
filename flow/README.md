# FLOW: Smart Mobility Jabalpur

A proof-of-concept command centre for urban traffic: adaptive signals, hazard reporting, safe school routes, accident hotspots, emergency green corridors and analytics. Built for a hackathon demonstration.

**All traffic, incident, complaint and signal-health data is simulated demonstration data and is labelled "Demo data" in the app. FLOW does not connect to, and cannot control, any real signal, camera, ambulance, police or municipal system. Most junction coordinates are approximate and must be verified before any official use.**

## Run it

No install and no build. Open `index.html` in a modern browser (Chrome, Edge, Firefox, Safari), or serve the folder with any static server (`python3 -m http.server`). It works offline; street basemap tiles (CARTO/OpenStreetMap) are optional and load only when online. If tiles fail, the schematic network map stays fully usable.

Start with **Launch Live Demo** (top right): a 10-stage guided tour of about two minutes with pause, previous, next and restart.

## Stack, and one honest deviation

Plain HTML, CSS and JavaScript (no framework), custom SVG map and charts, Canvas for the intersection simulator, `localStorage` for persistence. The brief asked for React, TypeScript, Vite, Tailwind, Leaflet and Recharts. The build environment had no package-registry access, so those could not be installed. Logic (`signal`, `sim`, `network`, `routing`, `data`) is separate from views and has no DOM dependency, so a React/TypeScript port is mostly mechanical.

## Structure

```
index.html            shell
css/styles.css        design system (light and dark tokens, no gradients)
js/core.js            utilities, settings, theme, toast, modal
js/data.js            13 locations, graph, schools, hospitals, seeded data
js/signal.js          signal timing config and decision rules
js/sim.js             4-way intersection micro-simulator (IDM), fixed and adaptive controllers
js/network.js         city-wide model, complaint store, congestion estimate and forecast
js/routing.js         A* and Dijkstra, safety score, emergency corridor model
js/ui.js, map.js      icons, charts, SVG map
js/view-*.js          one file per screen
js/assistant.js       local rule-based assistant
js/demo.js            guided demo
tests/                Node tests for sim and routing, Playwright smoke tests
```

## Algorithms

- **Traffic simulation.** Left-hand traffic, four arms. Vehicles follow the Intelligent Driver Model with leader detection; turns follow Bézier paths. A seeded RNG gives both controllers an identical arrival stream, so the comparison is fair. Metrics (average wait including backlog, maximum queue, throughput, idle fuel, CO2) are computed from simulation state.
- **Fixed controller.** 25 s greens, amber and all-red, pedestrian phase on a timer.
- **Adaptive controller.** Next phase = highest pressure (queue plus weighted waiting time). Green = startup + queue × headway, bounded by min 8 s and max 45 s, ended early by gap-out. Anti-starvation after 75 s. Ambulance pre-emption. Pedestrian phase on demand. Every decision is logged in plain language in the UI.
- **Fuel and CO2.** Idle burn per hour: car 0.9 L, motorcycle 0.35, bus 3.2, truck 2.8, ambulance 1.2. CO2 2.31 kg/L petrol, 2.68 kg/L diesel. These are assumptions, shown in the app.
- **Congestion estimate and forecast.** Utilisation ρ raised to 2.2, scaled by weather, event, school and hazard capacity factors. Forecast for 15, 30 and 60 minutes = expected profile + today's deviation decaying with e^(−Δ/25). It is a transparent formula, not a trained model.
- **Routing.** A* (haversine heuristic, admissible) and Dijkstra over a small local graph. Three cost functions: fastest, safest, least congested. Safety score weights congestion, hazards, accident risk, crossings and school proximity. New hazards trigger recalculation.
- **Accident risk.** 100 × (0.35 frequency + 0.30 severity + 0.20 traffic density + 0.15 open hazards).
- **Emergency corridor.** Conflicting traffic cleared 45 to 25 s before arrival, green until 4 s after crossing. The baseline adds expected red-time delay and queue discharge at each signalised junction. Assumptions are listed in the app.

## Screens

Command Centre, Traffic Simulation, Smart Signal Management, Road Hazard Reporting (operator), Safe School Routes, Accident Hotspots, Emergency Corridor, Analytics and Reports (CSV export, print summary), Citizen Portal (report and track), Settings. Light, dark and system themes persist.

## Tests

```
node tests/sim.test.js      # no overlaps, no NaN, adaptive vs fixed over several seeds
node tests/route.test.js    # routing, safety score, emergency model
python3 tests/smoke.py      # needs Playwright and Chrome: every route, light and dark
python3 tests/flows.py      # assistant, report submission, emergency run, CSV, demo
```

## Known limitations

- Prototype, not a production system. No real-world calibration or validation.
- Junction coordinates marked approximate; the road graph is simplified, not surveyed.
- Incident history is a seeded synthetic dataset, not police records.
- Photo attachments are stored as resized data URLs in `localStorage` (limited space).
- Basemap tiles were not verifiable in the build sandbox (no outbound access); the offline schematic map was tested.
- Complaints are per-browser; there is no server or authentication, and the "admin" interface is a demo.
