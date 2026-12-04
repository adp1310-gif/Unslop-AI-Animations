# Unslop AI Animations

**A skill to unslop your AI animation.** Clean code animation looks generated: every line is the same width, every
curve is perfect, the background is flat, and things wiggle on a sine wave. This skill adds the six things a
hand-drawn film has, as layers you can switch on one at a time:

**ink weight · wobble geometry · offset fill + shadow · paper + grain · boil on twos · real physics**

![The same fish, clean vector next to hand-drawn, then each layer switched on one at a time](media/before-after.gif)

The same fish, drawn by the same code. First clean vector next to hand-drawn, then the six layers switched on one at
a time. The full-quality video is [`media/before-after-16x9.mp4`](media/before-after-16x9.mp4) (1920×1080, 15 s).

| Layer | Clean vector | Hand-drawn |
|---|---|---|
| Ink weight | thin, even grey stroke | dark ink line that swells and thins like pen pressure |
| Wobble geometry | perfect curves | seeded, slightly uneven shapes that bend, not jitter |
| Offset fill + shadow | colour exactly inside the line | colour misregistered off the line, with a hard ink shadow |
| Paper + grain | flat background | tinted, ruled paper with grain over the whole frame |
| Boil on twos | identical frames | 12 new drawings a second, each with fresh marks |
| Real physics | sine-wave wiggle | a simulated swing with weight, lag and settle |

## What's inside

| Path | What it is |
|---|---|
| `SKILL.md` | The skill: when to use it and the two workflows (unslop an animation, make a before/after video) |
| `assets/unslop.js` | The library: one plain script, no dependencies, defines `window.Unslop` |
| `examples/playground.html` | One drawing with a live toggle for each layer. Open it in a browser. |
| `examples/before-after.html` | The before/after social video. Swap in your own drawing. |
| `scripts/render.mjs` | Renders a canvas page frame by frame to MP4, or to PNG stills |
| `references/layers.md` | Each layer in detail: parameters and pitfalls |

## Use it as a Claude Code skill

```bash
git clone https://github.com/adp1310-gif/Unslop-AI-Animations ~/.claude/skills/unslop-ai-animations
```

Then ask Claude to "unslop this animation", "make it look hand-drawn" or "make a before/after video of my animation".
The skill also works with any agent that reads `SKILL.md` skills.

## Use the library directly

```html
<canvas id="c" width="1280" height="720"></canvas>
<script src="assets/unslop.js"></script>
<script>
  const ctx = document.getElementById('c').getContext('2d');
  const u = Unslop.create(ctx);                   // all six layers on; u.layers.ink = 0 … 1 to change
  const blob = Unslop.ellipse(320, 180, 90, 60);  // shapes are point lists
  const swing = Unslop.pendulum({ angle: .5 });

  function frame(t) {
    const d = u.drawing(t);                       // boil: a new drawing 12 times a second
    swing.step(1 / 60);
    const pose = u.hold('blob', t, () => swing.angle);   // pose held on twos, too
    ctx.setTransform(2, 0, 0, 2, 0, 0);           // 2 px per logical unit
    u.ground(640, 360);
    ctx.save(); ctx.translate(320, 0); ctx.rotate(pose * .3); ctx.translate(-320, 0);
    u.shape(blob, { closed: true, fill: '#F2B33D', seed: 1, shadow: true, drawing: d });
    ctx.restore();
    u.grain(640, 360, d, 2);                      // grain last: it belongs to the paper
  }
  (function loop(now) { frame(now / 1000); requestAnimationFrame(loop); })(0);
</script>
```

## Render the before/after video

Rendering needs Node 18+, Google Chrome or Chromium, and ffmpeg.

```bash
npm install
node scripts/render.mjs examples/before-after.html --out out/before-after.mp4
node scripts/render.mjs examples/before-after.html --query "ar=9:16&title=Unslop%20your%20animation" --out out/reel.mp4
node scripts/render.mjs examples/before-after.html --only 24,100,300     # stills to check first
```

`ar` accepts `16:9` (default), `1:1`, `4:5` or `9:16`. The pictures inside always stay 16:9: in tall frames they
stack instead of sitting side by side. To show your own drawing, replace the `SUBJECT` block at the top of
`examples/before-after.html`.

## Licence

MIT
