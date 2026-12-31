# Seventh Vein — Project Rules & Architecture

## Core Vision
Seventh Vein is a grounded, story-driven 3D medieval fantasy browser RPG focused on tactile crafting, world exploration, memorable NPCs, and kingdom consequences. Prioritize gameplay feel, clean silhouettes, and stable performance over bloated procedural shaders.

## Tech Stack & Deployment
- Vite + vanilla JS (ES modules) + Three.js (`three`), bundled cleanly for GitHub Pages (`base: './'`).
- Include `.github/workflows/deploy.yml` so every merge to `main` auto-deploys to GitHub Pages.
- Keep code strictly modular (`src/config/`, `src/world/`, `src/player/`, `src/systems/`, `src/ui/`, `src/audio/`). Never dump the entire game into one file.

## Scalable Performance Architecture (`GraphicsConfig`)
- Central `GraphicsConfig` with `Low` (default), `Medium`, `High`, and `Ultra` presets, a `0.5x-1.0x` Resolution Scale slider, and a toggleable FPS + draw-call + triangle counter.
- **Low Preset Targets (Default — Intel Celeron J4005 / 4 GB RAM / Intel UHD 600, 30+ FPS in Chrome):**
  - `renderer.setPixelRatio(1)`
  - Single directional sun shadow map (`1024x1024`); emissive-only lanterns/forges (no real-time point-light shadows).
  - Under **150 draw calls** and well under **1 GB RAM**. Use `InstancedMesh` + frustum culling for trees, rocks, grass, and props.
  - High detail within ~150-250 m fading smoothly into late-afternoon atmospheric fog. Post-processing OFF.
- **High / Ultra Targets:** Native pixel ratio (capped at 2), `2048-4096` shadows, denser instanced foliage, distance-culled dynamic forge/torch lighting, and optional subtle post-processing.
- **Zone Isolation:** Keep Hell and future regions as completely separate loaded zones; dispose geometries/materials/textures on zone switch.

## Asset & Anti-Slop Art Rules
- **Prefer real CC0 `.glb` models and PBR textures** inside `public/assets/` whenever present (loading via `GLTFLoader` + instancing). If an asset is missing, keep procedural fallbacks clean, low-poly, and stylized-grounded—never neon sphere trees, blinding white spikes, or unshaded black character heads.
- **Visual Style — Horizon-Inspired Crisp Naturalism:** Lush natural greens, warm ochre dirt paths, cool slate cliffs, warm golden late-afternoon sun (~16:30), cool sky-blue shadow fill (never crushed black), and subtle teal-blue aerial perspective haze separating foreground, midground, and Aurelia Castle. Keep stone, wood, bark, plaster, thatch, and dirt strictly matte (`roughness: 0.85-0.96`); reserve low roughness/metalness strictly for mineral ore seams, forged steel, damp riverbank pebbles, and animated river water.
- **Grounded Placement:** Sink all building foundations `0.5-1.0m` into slopes (zero floating edges), strip grass/foliage inside road and building footprints, and place soft contact shadows/AO under trees and walls.
- **Camera & Character:** Default to **First-Person** for tactile mining/forging with a `V` key toggle for Third-Person. Style humanoids around strong medieval clothing silhouettes (tunic, cloak, apron, hood, belt).
- **UI Direction (Ultra-Minimal Dark Parchment — full rollout in PR 3):** Matte translucent dark vellum (`#161411`), 1px bronze hairlines (`#8c7a5b`), bone text (`#eae0c8`), clean SVG icons, zero emojis, zero glowing glassmorphic cards. Target HUD includes a subtle edge-faded top compass, sleek tapered top-left Health/Stamina bars with ghost drain, bottom-left cascading ghost pickup feed (`+1 item` / `-X gold`), `E` inventory overlay, quiet tool draw, and `H` item inspect card (name, durability, attributes, skills, special skills). Keep item text and NPC dialogue dry, concise, and grounded.

## Core Gameplay Rules (All Phases)
- **No QTE/timing-bar minigames** for harvesting.
- **4-Tier Ore Purity:** Impure, Standard, Fine, Pure — visually readable mineral seams embedded in rock outcrops.
- **Height-Pivot Tree Felling:** Swinging an axe splits a trunk cleanly at cut height into a grounded stump and a falling upper log with pooled debris.
- **StructuralImpact Hook:** Tag village and royal structures (`zone: 'village' | 'royal'`, `mat`, durability) so Phase 3 crime, repair fines, and royal penalties plug straight in.

## Milestone Roadmap
- **Phase 1:** `GraphicsConfig`, sculpted valley + river + Millbrook village + Aurelia castle overlook, first-person movement/camera (`V` third-person toggle), ore-vein mining (4-tier purity), tree felling, Web Audio SFX, dark-iron HUD, and live GitHub Pages deploy.
- **Phase 2:** Smelting, tactile blacksmithing/forging, item grading/stats, inventory, and job/skill progression.
- **Phase 3:** Millbrook NPCs with routines/relationships, kingdom economy, reputation/crime, and the Seventh Vein main questline.
- **Phase 4:** Combat feel, mobs, mounts, and Hell as a separate loaded zone.

## Agent Workflow
- Read `STATE.md` at the start of every task and update it after every milestone.
- Run `npm run build` and verify zero console/WebGL errors in the browser preview before opening a PR or finishing a turn.
