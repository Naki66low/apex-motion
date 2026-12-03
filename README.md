# APEX//MOTION — Interactive 3D Automotive Configurator & CAD Showcase

> **Indie Fan Project / Educational Portfolio Demo:** APEX//MOTION is an independent, non-commercial automotive tuning configurator and interactive 3D CAD viewer built for educational and portfolio demonstration. No real parts are sold and no payments are processed.

## Overview

**APEX//MOTION** is a full-stack web application combining a real-time **Three.js** procedural 3D hardware inspector with a responsive catalog, telemetry dyno estimator, wheel/tire fitment calculator, bilingual UI (`EN` / `RU`), multi-currency pricing (`USD` / `KZT` / `EUR` / `JPY`), and an optional **Node.js + Express** REST API for persisting build orders.

## Key Features

- **Interactive 3D CAD Viewport (`src/viewer3d.js`):**
  - Real-time Three.js WebGL renderer with `OrbitControls`, PBR materials (`MeshPhysicalMaterial` clearcoat carbon fiber, anodized billet aluminum, forged bronze/gunmetal, rubber compounds, and emissive LED optics), and dynamic theme-reactive accent lighting.
  - **Exploded CAD View & Auto-Spin:** Smoothly animates individual sub-assemblies (e.g., coilover springs/reservoirs, multi-piece wheel barrels/bolts, turbo compressor/turbine housings, bucket seat bolsters, and brake caliper pistons) along radial vectors.
  - **24 Procedural 3D Hardware Models:** Covers Performance (titanium exhaust, 3-way monotube coilover, twin-scroll turbocharger, 6-piston BBK, carbon cold-air intake, front-mount intercooler), Wheels & Hardware (monoblock forged wheels, 3-piece modular step-lip wheel, R-compound tire with sidewall markings, titanium lug nuts, hub-centric spacers), Exterior Aero & Lighting (carbon front splitter, swan-neck GT3 wing, PDLS+ projector headlight, rear diffuser, M-style carbon mirror caps, vented carbon hood), and Interior & Telemetry (D-shaped Alcantara/carbon steering wheel, FIA carbon-Kevlar bucket seat, CAN-Bus OLED gauge display, billet short-shifter, 6-point FIA camlock harness, dry carbon interior trim kit).
- **Engineering & Build Calculators (`src/main.js`):**
  - **Dyno & Power-to-Weight Telemetry:** Computes estimated wheel horsepower (`+WHP`), net weight delta (`kg`), and stage gains across installed build items.
  - **Wheel & Tire Fitment Calculator:** Evaluates offset (`ET`), rim width, poke/inset clearance, and tire sidewall/rolling diameter delta.
  - **Side-by-Side Spec Matrix & Stage Kits:** Compare up to 3 components simultaneously or load curated Stage 1 / Stage 2 / Track packages.
- **Resilient Persistence (`server/index.js` + `localStorage`):**
  - Connects to the Express REST API (`/api/health`, `/api/orders`) when running locally via Node.js, and seamlessly falls back to `localStorage` (`STORAGE: LOCAL MODE`) when deployed as a static frontend on Vercel or GitHub Pages.

## Tech Stack

- **Frontend:** HTML5, CSS3 (Custom Properties, Grid/Flexbox, Responsive Drawers & Modals), Vanilla JavaScript (ES Modules)
- **3D Graphics:** Three.js (`WebGLRenderer`, `OrbitControls`, `LatheGeometry`, `ExtrudeGeometry`, `CatmullRomCurve3`, procedural `CanvasTexture`)
- **Build Tooling:** Vite 5
- **Backend (Optional Local API):** Node.js, Express, CORS, JSON file store (`server/db.json`)

## Project Structure

```text
apex-motion/
├── index.html          # Application shell, modals, drawers & indie project disclaimer
├── package.json        # Dependencies and npm scripts
├── vite.config.js      # Vite dev server & /api proxy configuration
├── vercel.json         # Vercel SPA build & rewrite rules
├── server/
│   ├── index.js        # Express REST API (/api/health, /api/orders)
│   └── db.json         # Lightweight JSON persistence store
└── src/
    ├── main.js         # Catalog data, i18n (EN/RU), currency, dyno/fitment logic & UI state
    ├── viewer3d.js     # Three.js scene manager, PBR materials & 24 procedural CAD builders
    └── style.css       # Theme tokens, layout system & responsive modal/drawer styling
```

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Frontend (Vite Dev Server)
```bash
npm run dev
```
Open `http://localhost:5173` in your browser. (Use `npm run dev -- --host` to test on mobile devices over local Wi-Fi or hotspot.)

### 3. Run Optional Node.js Backend API
In a second terminal:
```bash
npm run server
```
The Express server runs on `http://localhost:3001` and connects automatically through Vite's `/api` proxy.

### 4. Production Build
```bash
npm run build
```
