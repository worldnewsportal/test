# WILDLANDS — Mobile Open World

A touch-first, browser-playable 3D exploration prototype built with **Three.js + TypeScript + Vite**.

## Play locally

```bash
npm install
npm run dev
```

Open the Vite URL on your phone or desktop. For a phone on the same Wi-Fi, use the LAN URL printed by Vite.

## Controls

- **Left virtual stick:** move.
- **Drag the world:** rotate the third-person camera.
- **JUMP:** jump.
- **RUN:** hold to sprint.
- **HD / MID / ECO:** switch rendering quality.
- **Ⅱ:** pause / resume.
- Desktop: WASD or arrow keys, Shift to sprint, Space to jump, drag to look, Esc to pause.

## World technology

- Deterministic procedural height field using multi-octave value noise.
- Chunked terrain generation around the player; distant chunks are removed.
- Instanced vegetation and rocks to reduce draw calls.
- Vertex-coloured terrain, fog, hemisphere and directional lighting, shadows, water plane, moving cloud clusters.
- Adaptive render resolution and three graphics presets for mobile GPUs.
- No paid assets, API keys, backend, or account required.

## GitHub Pages

The workflow in `.github/workflows/deploy-world.yml` builds the `world/` Vite project and deploys it to GitHub Pages. Enable Pages with **GitHub Actions** as the build source in repository settings if it is not already enabled.

## Scope and limitations

This is a playable exploration prototype, not a finished AAA game. The world is procedurally generated and effectively extends as the player explores, but it does not yet include quests, combat, save slots, multiplayer, authored story content, or production-grade character animation. WebGL 2 is used for broad mobile-browser compatibility; WebGPU is not required.

## Performance notes

The default HIGH preset is intentionally conservative for mobile. If the device heats up or drops frames, choose MID or ECO. Performance depends on the phone, browser, graphics driver, and thermal state.
