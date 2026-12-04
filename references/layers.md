# The six layers in detail

All amounts are 0..1 on `u.layers`. Style values are in logical units (the coordinate space you draw in) and live on
`u.style`. You can override them with `Unslop.create(ctx, { style })`.

## 1. Ink weight (`ink`)

The clean stroke (`cleanStroke`, `cleanWidth` 1.5) cross-fades into an ink line in `ink` colour. The ink line is
drawn one segment at a time, with the width set to `inkWidth + inkVariation × noise`, never below `inkMin`.

- Segment-by-segment stroking needs dense points. `densify(points, closed, step)` with a step of about 4–6 units.
- The line uses round caps, so joins never crack.
- Pitfall: on a thin detail (an eye highlight, a small star), the full width swallows the shape. Draw it bigger, or
  give it its own instance with a smaller `inkWidth`.

## 2. Wobble geometry (`wob`)

Each point moves by `wobble × noise(seed, i × wobbleFreq)` in x and y. Neighbouring points move together, so the
shape bends rather than jitters.

- `wobbleFreq` 0.22 gives a slow bend along the outline. Higher values look like a shaky hand.
- Pitfall: the shape and its fill must use the same wobbled points, or the colour leaks outside the line. `u.shape`
  does this for you.

## 3. Offset fill + shadow (`off`)

The fill is translated by `fillOffset` (2.5, −1.5), and the line stays put: the misregistration of a print. With
`shadow: true`, the shape is filled once more in ink colour at `shadowOffset` (5, 5), behind everything.

- Put shadows on the main masses (body, tail), not on details (fins, eyes, stripes). With a shadow on everything the
  whole drawing goes muddy.
- The offset direction should be the same for the whole film. It's a property of the press, not of the object.

## 4. Paper + grain (`paper`)

- `u.ground(W, H)` fades the clean ground (`cleanGround`) into `paper`, with a ruled grid (`grid`, `gridColor`).
  Set `grid: 0` for blank paper.
- `u.grain(W, H, drawing, res)` multiplies a seeded grain plate over the area. It keeps two plates per size and
  alternates them with the boil. `res` is canvas pixels per logical unit, so the dots stay the same size on screen.
- Draw the grain **last**, over everything. It belongs to the paper. If you draw texture per object, it slides with
  the object, and that is the giveaway of a digital filter.

## 5. Boil on twos (`boil`)

- `u.drawing(t)` returns `floor(t × 12)` when boil is on, and 0 when it's off. Pass it to every `shape` call and to
  `grain`. Each new drawing gets new wobble, ink weight and grain, while the identity of each shape (its `seed`) stays
  the same.
- `u.hold(id, t, sample)` keeps a pose for the length of a drawing, so the motion is on twos too.
- Change `drawingsPerSecond` for ones (24) or threes (8). Fast action often goes on ones and holds go on twos.
- Pitfall: sampling the pose on ones while the marks change on twos gives a slide-then-pop. Hold both.

## 6. Real physics (`phys`)

`Unslop.pendulum({ angle, gravity, damping, stiffness, lagDamping, keepAlive })`:

- `step(dt)` integrates a damped pendulum (`angle`) plus a spring-damped attachment that lags behind it (`lag`), for
  example a fish on a hook or a sign on a chain.
- `push(v)` adds angular velocity.
- `keepAlive` gives a small push when it nearly stops, which suits loops. Set it to 0 for a real settle.

`Unslop.spring({ value, target, stiffness, damping })` is a damped spring for pop-ins, settles and squash.

To demonstrate the layer, blend: `angle = sine + (p.angle - sine) × u.layers.phys`.

- Step once per frame, with `dt = 1 / fps`, in frame order. The renderer guarantees this. A live page should cap
  `dt`, as the playground does (0.05).
- Pitfall: don't put springs on rigid or motor-driven things (a wheel, a piston). Real physics means the right
  physics, not wobble everywhere.

## Picking amounts for a new drawing

At about 300 logical units of height, these defaults read as a brush pen. For a different scale, keep the ratio:

| Style value | Scale with height |
|---|---|
| `wobble` | about height / 120 |
| `inkWidth` | about height / 110 |
| `shadowOffset` | about height / 60 |

Always look at a still at the final size. On a phone, a line that looks right on a laptop can disappear.
