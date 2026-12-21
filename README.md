# poulerik.dk — 3D Voxel SkiFree

A browser-native, mobile-friendly 3D voxel reimagining of the 1991 Windows classic **SkiFree**, built with Three.js, TypeScript, and Vite.

## Features

- **Chunky Voxel 3D Engine (Mobile-First)**: Merged vertex-colored voxel geometries with baked directional face shading, GPU `InstancedMesh` obstacle pooling (<25 draw calls/frame), adaptive DPR & shadow resolution, and floating-origin rebasing for jitter-free endless slopes.
- **First-Person & Third-Person Cameras**: Toggle seamlessly mid-run (`V` or HUD `3RD / 1ST CAM` button) with comfort-clamped banking, dedicated 1st-person ski tips & poles viewmodel, dynamic portrait/landscape FOV adaptation, and a quick **Look Back (`B`)** view during Yeti chases.
- **All 3 Classic SkiFree Modes**:
  - **Freestyle**: Endless mountain with rainbow jump ramps, mid-air tricks (`360° Spin`, `Spread Eagle`, `Backflip`, `Daffy`, `Super Tuck 720°`), Style points, burning-tree easter egg, wandering dogs (yellow snow!), rival skiers/snowboarders, and an overhead ski lift.
  - **Slalom**: 18 alternating red/blue gates with timed finish and `+5s` penalties for missed gates.
  - **Tree Slalom**: Timed 18-gate course woven through dense alpine forest.
- **The Abominable Snowman**: Articulated chunky-voxel Yeti that ambushes from the treeline at **2,000 m**, smashes trees in his path, leaves deep footprints, and requires **Fast Mode (`F` / FAST)** to outrun—complete with chomp animation, joyful SkiFree victory hops, and toothpick.
- **Procedural Web Audio**: Zero external audio files—synthesized alpine wind, snow carving, jump whooshes, trick chimes, dog barks, and Yeti roars/stomps.

## Controls

| Action | Desktop | Mobile |
| :--- | :--- | :--- |
| **Carve / Steer** | Mouse position or `A`/`D` / `←`/`→` | Drag horizontally (or toggle **TILT**) |
| **Jump / Mid-Air Trick** | `Space` or Left Click | Tap canvas / Swipe up / **JUMP** pad |
| **Fast / Tuck Boost** | Hold `F`, `Shift`, or `S`/`↓` | Hold **FAST** pad |
| **Brake / Snowplow** | `W` or `↑` | — |
| **Switch 1st / 3rd Person** | `V` or `C` | **CAM** button |
| **Glance Back (1st Person)** | Hold `B` | Hold **LOOK BACK** during Yeti chase |
| **Restart / Mute** | `R` / `M` | HUD buttons |

## Development & Static Build

```bash
npm install
npm run dev      # local dev server
npm run build    # outputs static site into dist/
```

The built `dist/` folder uses relative asset paths (`base: './'`) and can be uploaded directly to static hosting on `poulerik.dk`.
