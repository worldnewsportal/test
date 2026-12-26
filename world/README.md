# WILDLANDS — The Living Frontier

A mobile-first, browser-playable 3D exploration world built with Three.js, TypeScript and Vite.

## Play locally

Run npm install, then npm run dev.

## Controls

- Left virtual stick: move.
- Drag the 3D world: rotate the third-person camera.
- JUMP: jump.
- Hold RUN: sprint.
- HD / MID / ECO: switch rendering quality.
- Pause button: pause and resume.
- Desktop: WASD or arrow keys, Shift to sprint, Space to jump, drag to look, Escape to pause.

## Rendering and world systems

- Deterministic, domain-warped multi-octave terrain with hills, ridgelines, elevation bands and streamed chunks.
- Textured, vertex-coloured ground with procedural micro-detail.
- Instanced pine and broadleaf trees, layered canopies, rocks and dense 3D grass.
- Procedural remote cabins as points of interest in the frontier.
- Procedural atmospheric sky gradient, sun glow, moving cloud banks, distance fog and physical water material.
- ACES filmic tone mapping, directional sunlight, hemisphere fill light and configurable shadow maps.
- More detailed third-person explorer model with layered clothing, face, backpack, boots and procedural walk/run cycles.
- Touch-first controls, keyboard fallback, adaptive render resolution and three quality presets.

## Deployment

The repository workflow builds this Vite project and deploys the generated world directory to GitHub Pages. Set Pages build source to GitHub Actions and permit the feat/mobile-open-world-threejs branch in the github-pages environment deployment rules.

## Honest scope

This remains an evolving browser game prototype, not a finished AAA production. The environment and character are generated from procedural geometry; professionally sculpted character assets, scanned photogrammetry, authored animation rigs, quests, combat, save system and multiplayer are not included yet. Visual quality and performance depend on the phone, browser, GPU driver and thermal state. HIGH is intended for capable devices; use MID or ECO if frame rate drops or the phone heats up.

No paid assets, API keys, account, server or backend are required. WebGL is used for broad browser compatibility.
