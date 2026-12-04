---
name: unslop-ai-animations
description: Turn clean, generic-looking code animation ("AI slop" motion such as thin uniform strokes, perfect shapes, flat backgrounds and sine-wave wiggles) into hand-drawn animation with six switchable layers. The layers are ink weight, wobble geometry, offset fill and shadow, paper and grain, boil on twos, and real physics. Also renders a before/after social video (clean next to hand-drawn, then each layer switched on one at a time). Use when someone wants canvas or SVG animation to feel hand-made, asks to "unslop", "make it look hand-drawn", "less vector", "less AI-looking", or wants a before/after or "how it's made" clip of an animation.
---

# Unslop AI Animations

Clean vector animation reads as generated: every line is the same width, every curve is perfect, the background is
flat, and things wiggle on a sine wave. A hand-drawn film differs in six specific ways. This skill adds them as
layers, each an amount from 0 to 1, so they can be switched on one at a time and shown.

| Layer | Key | What it changes | Why it reads as hand-made |
|---|---|---|---|
| Ink weight | `ink` | A thin uniform stroke becomes a dark ink line whose width swells and thins | Pen pressure is never constant |
| Wobble geometry | `wob` | Seeded noise moves each point a little | Nobody draws a perfect ellipse |
| Offset fill + shadow | `off` | The colour sits a few units off the line, with a hard ink shadow behind | Print misregistration; a cut-paper drop shadow |
| Paper + grain | `paper` | A tinted, ruled ground, and a grain plate multiplied over everything | The drawing sits on a physical surface |
| Boil on twos | `boil` | Drawings change 12 times a second, and each new drawing gets new marks | Every frame was redrawn by hand |
| Real physics | `phys` | A simulated pendulum or spring replaces the scripted sine | Weight, lag, overshoot and settle |

`references/layers.md` has the details, parameters and pitfalls for each layer.

## Files

- `assets/unslop.js`: the library, a plain script that defines `window.Unslop`, with no build step and no
  dependencies. Copy it next to the page.
- `examples/playground.html`: one drawing with a live checkbox for each layer. Open it in a browser.
- `examples/before-after.html`: the social video composition. It takes any aspect (`?ar=16:9|1:1|4:5|9:16`) and its
  text can be set from the URL.
- `scripts/render.mjs`: renders a frame-by-frame canvas page to MP4, or to PNG stills for checking.

## Workflow A: unslop someone's existing animation

1. **Read their drawing code.** List every shape, where it is stroked and filled, the background, and how motion is
   driven (a sine, a tween, a timer).
2. **Convert shapes to point lists.** Use `Unslop.ellipse`, `polygon`, `line`, `rect` and `star`, or `densify` for
   any path. Wobble and ink weight need points every few units: a 4-point rectangle can't wobble.
3. **Draw through the library.** Create one instance with `const u = Unslop.create(ctx)`, then each frame:
   - `u.ground(W, H)` first;
   - `u.shape(points, { closed, fill, seed, shadow, drawing: u.drawing(t) })` for each shape;
   - `u.grain(W, H, u.drawing(t), pixelsPerUnit)` last.

   Give every element its own stable `seed` (an id). Only `drawing` should change it, never `Math.random()` or the
   frame number.
4. **Put poses on twos.** Wrap pose sampling in `u.hold(id, t, () => pose)`. A held drawing keeps its marks and its
   pose, so the boil and the motion change together. Keep camera moves, if any, on ones.
5. **Replace scripted wiggles with physics** wherever something has weight: `Unslop.pendulum()` for hanging things,
   `Unslop.spring()` for pop-ins and settles. Step them once per frame with a fixed `dt`. Blend with
   `u.layers.phys` if the layer is being demonstrated.
6. **Tune the style to their palette.** Pass `Unslop.create(ctx, { style: {...} })` with their ink colour, paper
   colour and grid step. Pick a wobble that suits the scale: at about 300 logical units of height, 2–3 units reads as
   hand-made; 6 or more reads as broken.
7. **Check it, don't assume it.**
   - Render stills with `--only` and look at them at full size.
   - Check that held drawings hold (no shimmer between the two frames of a drawing).
   - Check that the texture stays on the paper, not on the moving object.
   - Check that line weight looks the same at the size shown.

## Workflow B: make a before/after video

1. Copy `examples/before-after.html` and replace the `SUBJECT` block with their drawing:
   - `height`: the logical height of the scene;
   - `create()`: its motion state;
   - `pose(state, t, phys)`: advance one frame and return the pose;
   - `draw(u, W, H, pose, drawing)`: draw it.

   Leave the layout and timeline alone; they adapt to any 16:9 subject.
2. Set the text in `CONFIG` or the URL: `title` (opening and closing), `build` (during the build) and `sub`.
3. Pick the aspect for the platform:

   | Aspect | Use for |
   |---|---|
   | `16:9` | LinkedIn and YouTube in landscape |
   | `1:1` or `4:5` | the feed |
   | `9:16` | Reels, Shorts and TikTok |

   The panels inside always stay 16:9. Two panels stack when the frame is tall.
4. Install the renderer and check stills first:

   ```bash
   npm install
   node scripts/render.mjs examples/before-after.html --query "ar=16:9" --only 24,70,100,260,320
   ```

   Look at the opening (about frame 24), the merge (about 60), the first layer (about 100), the full hand-drawn shot
   and the closing split.
5. Render: `node scripts/render.mjs examples/before-after.html --query "ar=16:9&title=..." --out out/video.mp4`.
6. Verify the output: duration, size and that the file decodes:

   ```bash
   ffprobe -v error -show_entries format=duration out/video.mp4
   ffmpeg -v error -i out/video.mp4 -f null -
   ```

   Say plainly which parts you checked only as stills.

The default timeline (15 s at 24 fps):

| Time | What happens |
|---|---|
| 0–2 s | Side by side: clean vector and hand-drawn. The value comes first. |
| 2–2.8 s | The clean panel grows into the big card, the other slides out, and the chips untick. |
| 2.8–3.6 s | The build title appears. |
| 3.6–10.5 s | The six layers switch on one by one. A tag on the card names each layer. |
| 10.5–12.6 s | The finished hand-drawn shot holds. |
| 12.6–15 s | Back to side by side. The last frame matches the first, so it loops. |

## Rules that keep it from looking like a filter

- **Seeds are per element and per drawing,** never per output frame. If the marks change on every frame, the drawing
  shimmers instead of boiling.
- **The grain belongs to the paper.** Draw it once over the whole area in screen space, not on each object.
- **Ink sits on top of the fill.** The fill is offset, the line isn't. The shadow uses the ink colour and goes only
  on the main forms; small details don't get shadows.
- **Physics needs a fixed timestep** and frames rendered in order, which `render.mjs` does. Don't add a spring to
  something motor-driven or rigid.
- **Ease every layer in** (about 0.45 s) rather than popping it, unless the pop is the point.
- **Don't push the amounts past believable.** The goal is "drawn by a person", not "drawn by a person on a train".

## Requirements

Rendering needs Node 18+, Google Chrome or Chromium (or `CHROME=/path`) and ffmpeg. The library itself has no
dependencies.
