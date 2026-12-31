# Public Assets

Drop CC0 `.glb` models into `models/` and PBR textures into `textures/`, then list them in the matching `manifest.json`.

`src/world/AssetLoader.js` reads both manifests on boot:
- Models (`manifest.json` -> `models: [{ "key": "tree_pine", "file": "tree_pine.glb", "scale": 1 }]`) override the matching procedural fallback automatically.
- Textures (`manifest.json` -> `textures: [{ "key": "bark", "file": "bark_albedo.jpg", "repeat": [2, 2], "srgb": true }]`) override the matching procedural surface texture automatically.

When either list is empty or a file is missing, Seventh Vein falls back cleanly to grounded, matte, low-poly procedural geometry and canvas textures.
