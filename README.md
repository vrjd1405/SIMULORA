# SIMULORA AI

Scientific Digital Twin Platform built with React, TypeScript, Vite, Tailwind CSS, Three.js / React Three Fiber, MapLibre GL JS, Recharts, and Node.js.

## Models
1. **01 Urban Intersection Twin** — Multi-lane 3D urban intersection with procedural buildings, cantilever signals, smooth vehicle dynamics, congestion heatmaps, and adaptive signal control.
2. **02 Wildfire Terrain Twin** — Seeded stochastic cellular spread over a 3D displaced elevation & fuel mesh with animated fire plumes, affected-area boundaries, wind vector overlay, and interactive firebreak placement (educational only).
3. **03 Agro-Hydrology Twin** — 3D agricultural parcel with crop rows (`maize`, `rice`, `wheat`), soil moisture heatmap, precipitation curtain, and `drip` / `sprinkler` / `flood` irrigation infrastructure.

## Setup & Run
Requires Node.js 20+.

```bash
npm install
npm run build
npm start
```

Open http://localhost:3000.

For development mode (Vite HMR + API proxy):
```bash
npm run dev
```

For Gemini AI interpretation, copy `.env.example` to `.env`, set `GEMINI_API_KEY`, and start with:
```bash
node --env-file=.env server.mjs
```
Without a Gemini key, `/api/analyze` uses the deterministic rule-based summary.

## Verification
- `npm test` runs deterministic simulation tests (`test.mjs`).
- `npm run build` runs TypeScript checks (`tsc -b`) and builds `dist/`.

## Model Limitations
Traffic uses discrete seeded vehicle dynamics rather than calibrated microsimulation. Wildfire uses a stochastic seeded propagation grid and must never be used for emergency or operational decisions. Agricultural water uses synthetic moisture and water units rather than field-calibrated agronomic forecasts. Current weather is fetched for Chennai (`13.08°N, 80.27°E`) from Open-Meteo. No user accounts, databases, or persistent storage are used.
