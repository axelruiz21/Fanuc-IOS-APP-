# Realism pass (2026-12-28)

Second graphics pass on the LR Mate 200iD cell, on top of the 2026-11-15 cell
graphics pass. Goal: move the viewport from "lit studio product shot" toward a
photographed shop floor, without touching kinematics, the IK solver, lesson
logic, or the native/web split.

## Problem

After pass 1 the frame still read as CG: a black void behind the fence, a
floor that looked like dark tiles, an alpha-cutout fence that resolved to dark
slabs, an RGB debug triad on the flange, a bare box for a controller, and no
fine detail (labels, bolts, hoses, signage). Depth cues were flat: no depth of
field, no grain, uniform fog colour.

## Decisions

| Axis | Decision | Why |
| --- | --- | --- |
| Bay | Painted block walls (running bond, tinted dado, curb), corrugated ceiling deck, conduit run + distribution panel, lighter fog starting at 12 m | The eye judges "real" first by the global tone distribution; a lit room beats a void. All maps procedural (`proceduralMaps.ts`), no image assets. |
| Floor | Tiling sealed concrete at 8 m repeat over a 14 m slab, 2 m saw-cut joints, aggregate speckle, wear ring, cart scuffs, oil stain under the cabinet; normal map; reflector `mirror 0.26` modulated by roughness | Concrete joints are metres apart, not 1 m tiles. Tape moved out of the concrete map into geometry so the concrete tiles freely. |
| Tape | Four 80 mm strips as geometry with chipped-edge alpha | Real floor tape is 50–100 mm and wears at the edges. |
| Fence | Instanced 4 mm wire on a 50 × 100 mm grid inside a 25 mm frame; yellow posts with floor plates | Welded mesh is geometry; alpha cutouts mip to slabs. Troax/Axelent cells use yellow posts and black mesh. |
| Controller | Door handle, vent slots, mode selector, three-tier stack light (green lit), teach pendant on a hook with screen, key grid, E-stop and a coiled cord to a gland | The subject of the app is the pendant; a cell without one is wrong. |
| Safety | E-stop station on the opening post, two ISO-style warning signs (one faces the hero camera from the back run) | Standard R15.06 dressing; also gives the fence a reason to be there. |
| Robot | Base casting yellow like the 200iD; glossier powder coat (`clearcoat 0.7 / 0.22`); nameplate decals on both faces of J2 and a warning decal on J4 via `DecalGeometry` in link-local space; adapter plate with ISO 31.5 mm bolt circle; parallel gripper with fittings and hoses that terminate on the plate | Labels and hardware are what make a casting read as a machine. Decals are children of the link mesh so they ride the joints. Hoses stay on link 6 so nothing has to cross a joint. |
| Tool frame | Small matte triad at the fingertips | The emissive 100 mm RGB triad was the loudest "debug viewport" cue. |
| Light | Exposure 1.0, hemisphere bounce up to 0.24, key frustum ±3 m, fixture spot casts a second soft shadow | Lighter surfaces return bounce; a lit shop floor shows more than one shadow. |
| Post | N8AO → ChromaticAberration → (DepthOfField + Bloom + ACES + grain + vignette) → SMAA, half-float | Subtle DoF on the arm, film grain in OVERLAY, sub-pixel fringing at the frame edge. |
| Lens | `fovForAspect`: constant horizontal field below the 1.6 design aspect, capped at 58° | A portrait strip pulls back instead of cropping the elbow. |

## The pass-order trap

postprocessing's depth texture belongs to the composer's first buffer. Every
swapping pass flips which buffer the next pass writes. N8AO swaps, so a
depth-reading pass (DepthOfField) placed straight after it writes into the
buffer whose depth it samples — WebGL raises "feedback loop formed between
framebuffer and active texture" on every fullscreen draw and the frame is
blank. ChromaticAberration is a convolution effect and always gets its own
pass, so inserting it between N8AO and the DoF group restores even parity.
This is documented in `RobotEffects.tsx` and verified by the web capture.

## Verification

- `npx tsc --noEmit` clean; `npx jest` green (17 suites). New headless tests:
  `armDressing.test.ts`, extended `cellLayout`, `proceduralMaps`, `orbit`.
- Headless Chrome captures via `scripts/web-shot.mjs` at 1× and 2× (HOME and
  the Lesson 1 end pose). The Browser pane was used only after it was shown
  (a hidden pane pauses rAF and renders black).
- Live pane: 60 fps at DPR 1.75, `gl.getError() === 0`, 145 scene draw calls.

## Out of scope

- Native (expo-gl) look on hardware: same geometry and materials ship, with
  procedural label fallbacks instead of canvas text, and no reflector or post.
- A dress pack along the arm (would need per-frame deformation across joints).
- Image-based textures or a scanned HDR of a real cell.
