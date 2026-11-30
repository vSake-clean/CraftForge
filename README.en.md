# CraftForge

[Polski](README.md) | **English**

A desktop 3D assembly editor for designing structures such as an electric scooter or a light electric motorcycle.
Load ready-made models (motor, controller, wheels, battery), add frame profiles, set dimensions to the millimeter,
and join parts with welds and bolts. The program calculates mass live and generates a bill of materials.

## Screenshots

![Assembly](docs/screenshot.png)

![Bill of materials](docs/bom.png)

## Running

```bash
npm install          # first time
npm run dev          # dev mode (Vite + Electron, live reload)
npm run build && npm start   # production build
npm run dist         # AppImage package in release/
npm run test:smoke   # automated test (Electron in xvfb, screenshots in test-output/)
```

Requires Node 20+. Electron 39 is the last version compatible with Node 20; newer ones require Node 22.

## Features

- **Model import**: STEP/STP, IGES (OpenCascade in WebAssembly) and STL, OBJ, GLB/glTF. Files can also be dragged onto the window.
  On import you choose the file unit and vertical axis, and the program shows dimensions in mm right away.
- **Parametric profiles**: plate, bar, round tube, rectangular tube, angle. Dimensions are edited in mm and mass is computed analytically.
- **Dimensions and placement**: position, rotation and bounding box size in mm, with or without locked proportions. Fields accept expressions, e.g. `450+2*15`.
- **Gizmo**: move (W) and rotate (E) with grid and angle snapping, in global or local axes (Q).
- **Mate (A)**: places a face of one part against a face of another (contact or flush, optional offset).
- **Weld (J)**: fillet, butt or circumferential weld. A tube welded by its end automatically gets a circumferential weld.
- **Bolt (B)**: goes through a stack of plates along the normal, measures its thickness and picks a standard bolt length
  (ISO 4017 + ISO 4032 nut + ISO 7089 washers, M4-M16).
- **Assemblies**: parts joined by welds or bolts move together.
- **Measure (M)**: distance between points with Δx/Δy/Δz. Picking can snap to a vertex or edge midpoint.
- **Mass and BOM**: mesh volume × material density, or a manually entered mass (for purchased components).
  The list includes parts, fasteners and weld lengths. CSV export (Excel, semicolons).
- **Project** `.cforge` (single file with embedded models), undo and redo (100 steps).
- **Export**: STL, OBJ, GLB (everything or the selected assembly) and PNG screenshot.

Coordinates: 1 unit = 1 mm, Z axis up (like CAD programs).

## Structure

```
electron/        main process (windows, file dialogs, app:// protocol, CSP) and preload
public/          STEP worker (OpenCascade copied here on npm install)
src/store.ts     document state, history, rigid assemblies
src/actions.ts   operations: import, mate, weld, bolt, save, export
src/lib/         geometry, importers, exporters, BOM, bolt standards, materials
src/components/  UI (3D view, toolbar, tree, inspector, BOM)
scripts/         dev mode, smoke test, test STEP generator
```
