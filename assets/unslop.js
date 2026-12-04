/*!
 * unslop.js: six layers that turn clean vector canvas drawing into hand-drawn animation.
 *
 *   ink    ink weight: pressure-varying outline instead of a thin uniform stroke
 *   wob    wobble geometry: seeded, slightly uneven shapes
 *   off    offset fill + shadow: colour misregistered from the line, a hard offset shadow
 *   paper  paper + grain: a tinted, ruled ground and a grain plate multiplied over the frame
 *   boil   boil on twos: drawings change 12 times a second; every new drawing gets new marks
 *   phys   real physics: simulated motion (pendulum, spring) instead of a sine wiggle
 *
 * Every layer is an amount from 0 to 1, so it can be eased in rather than switched on.
 * Plain script (no modules), so it also works from file:// pages: it defines window.Unslop.
 * MIT licence.
 */
(function (root) {
  'use strict';

  // ---------- deterministic noise ----------
  const hash = (s, i) => { const v = Math.sin(s * 127.1 + i * 311.7) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  const noise = (s, x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(s, i) * (1 - u) + hash(s, i + 1) * u; };
  function rng(seed = 1) { let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  // ---------- geometry helpers (return arrays of [x, y]) ----------
  const ellipse = (cx, cy, rx, ry, n = 40) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
  // Adds points along each segment so the wobble and ink weight have something to work on.
  function densify(points, closed = false, step = 6) {
    const out = [], m = closed ? points.length : points.length - 1;
    for (let i = 0; i < m; i++) {
      const a = points[i], b = points[(i + 1) % points.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
    }
    if (!closed) out.push(points[points.length - 1]);
    return out;
  }
  const polygon = (pts, step) => densify(pts, true, step);
  const line = (pts, step) => densify(pts, false, step);
  const star = (cx, cy, r, points = 4, inner = .3) => densify(Array.from({ length: points * 2 }, (_, i) => { const a = i / (points * 2) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * inner : r; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; }), true, 4);
  const rect = (x, y, w, h, step) => densify([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, step);

  // ---------- easing ----------
  const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const ease = x => { x = clamp01(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

  const DEFAULT_STYLE = {
    ink: '#1f1a17',            // line colour for the hand-drawn look
    cleanStroke: '#3a3a3a',    // the clean vector outline it replaces
    cleanWidth: 1.5,
    inkWidth: 2.7,             // mean ink width (logical units)
    inkVariation: 1.7,         // how much the width swells and thins
    inkMin: .8,
    wobble: 2.6,               // wobble amplitude (logical units)
    wobbleFreq: .22,
    fillOffset: [2.5, -1.5],   // how far the colour sits off the line
    shadowOffset: [5, 5],
    cleanGround: '#F4F4F2',
    paper: '#EBDDBF',
    grid: 24,                  // ruled grid step (0 = none)
    gridColor: 'rgba(90,70,40,.13)',
    grainAlpha: .55,
    grainDensity: 1 / 60,      // dots per pixel of the grain plate
    drawingsPerSecond: 12,     // "on twos" at 24 fps
  };

  /**
   * const u = Unslop.create(ctx, { layers: { ink: 1, wob: 1, ... }, style: {...}, seed: 7 })
   * u.layers is live: change an amount any time (0..1).
   */
  function create(ctx, opts = {}) {
    const layers = Object.assign({ ink: 1, wob: 1, off: 1, paper: 1, boil: 1, phys: 1 }, opts.layers);
    const style = Object.assign({}, DEFAULT_STYLE, opts.style);
    const plates = new Map();

    function trace(P, closed) { ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) ctx.lineTo(P[i][0], P[i][1]); if (closed) ctx.closePath(); }

    /**
     * Draw one shape. points: densified [x, y] list.
     * o: { closed, fill, seed, shadow, drawing } (drawing = the boil index from u.drawing(t)).
     * The seed should be stable per element (an id); the drawing index changes it 12 times a second.
     */
    function shape(points, o = {}) {
      const L = layers, closed = !!o.closed, s = (o.drawing || 0) * 13 + (o.seed || 0);
      const P = L.wob > 0 ? points.map((q, i) => [q[0] + style.wobble * L.wob * noise(s, i * style.wobbleFreq), q[1] + style.wobble * L.wob * noise(s + 17, i * style.wobbleFreq)]) : points;
      if (o.fill) {
        if (L.off > 0 && o.shadow) { ctx.save(); ctx.translate(style.shadowOffset[0] * L.off, style.shadowOffset[1] * L.off); ctx.globalAlpha *= L.off; trace(P, closed); ctx.fillStyle = style.ink; ctx.fill(); ctx.restore(); }
        ctx.save(); ctx.translate(style.fillOffset[0] * L.off, style.fillOffset[1] * L.off); trace(P, closed); ctx.fillStyle = o.fill; ctx.fill(); ctx.restore();
      }
      if (L.ink < 1) { ctx.save(); ctx.globalAlpha *= 1 - L.ink; trace(P, closed); ctx.strokeStyle = style.cleanStroke; ctx.lineWidth = style.cleanWidth; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore(); }
      if (L.ink > 0) {
        ctx.save(); ctx.globalAlpha *= L.ink; ctx.strokeStyle = style.ink; ctx.lineCap = 'round';
        const n = closed ? P.length : P.length - 1;
        for (let i = 0; i < n; i++) {
          const a = P[i], b = P[(i + 1) % P.length];
          ctx.lineWidth = Math.max(style.inkMin, style.inkWidth + style.inkVariation * noise(s + 5, i * .12));
          ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        }
        ctx.restore();
      }
    }

    /** Ground for a w×h area: clean grey blending to tinted, ruled paper. */
    function ground(w, h) {
      ctx.fillStyle = style.cleanGround; ctx.fillRect(0, 0, w, h);
      if (layers.paper <= 0) return;
      ctx.save(); ctx.globalAlpha *= layers.paper; ctx.fillStyle = style.paper; ctx.fillRect(0, 0, w, h);
      if (style.grid > 0) {
        ctx.strokeStyle = style.gridColor; ctx.lineWidth = .5;
        for (let x = (w / 2) % style.grid; x < w; x += style.grid) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
        for (let y = 0; y < h; y += style.grid) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      }
      ctx.restore();
    }

    // Two seeded grain plates per size. The paper holds its texture while a drawing is held.
    function plate(w, h, k, res) {
      const key = `${Math.round(w)}x${Math.round(h)}@${res}:${k}`;
      if (!plates.has(key)) {
        const g = document.createElement('canvas'); g.width = Math.ceil(w * res); g.height = Math.ceil(h * res);
        const x = g.getContext('2d'), r = rng((opts.seed || 7) * 31 + k * 977 + g.width);
        for (let i = 0; i < g.width * g.height * style.grainDensity; i++) { x.fillStyle = `rgba(60,40,20,${r() * .45})`; x.fillRect(r() * g.width, r() * g.height, 1.5 + r() * 2.5, 1.5 + r() * 2.5); }
        plates.set(key, g);
      }
      return plates.get(key);
    }
    /** Multiply the grain over a w×h area. Call last. res = canvas pixels per logical unit. */
    function grain(w, h, drawing = 0, res = 2) {
      if (layers.paper <= 0) return;
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha *= style.grainAlpha * layers.paper;
      ctx.drawImage(plate(w, h, layers.boil > .5 ? drawing % 2 : 0, res), 0, 0, w, h); ctx.restore();
    }

    /** Boil clock: which drawing is showing at time t (seconds). 0 forever when boil is off. */
    const drawing = t => layers.boil > .5 ? Math.floor(t * style.drawingsPerSecond) : 0;

    /**
     * Hold a value for the length of a drawing (motion on twos). Use for poses, not for camera moves.
     *   const pose = u.hold('fish', t, () => sim.state())
     */
    const held = new Map();
    function hold(id, t, sample) {
      const d = layers.boil > .5 ? Math.floor(t * style.drawingsPerSecond) : null, h = held.get(id);
      if (d === null || !h || h.d !== d) { const v = sample(); held.set(id, { d, v }); return v; }
      return h.v;
    }

    return { layers, style, shape, ground, grain, drawing, hold, ctx };
  }

  // ---------- physics ----------
  /**
   * A pendulum with a lagging attachment (for something hanging: a fish on a line, a sign on a chain).
   *   const p = Unslop.pendulum({ angle: .45 }); each frame: p.step(1/24); p.angle, p.lag
   * Blend with a scripted sine using u.layers.phys: angle = sine + (p.angle - sine) * phys.
   */
  function pendulum(o = {}) {
    const p = Object.assign({ angle: .45, velocity: 0, lag: .45, lagVelocity: 0, gravity: 9, damping: .25, stiffness: 70, lagDamping: 5, keepAlive: 1.6, quiet: 0 }, o);
    p.step = (dt, substeps = 6) => {
      const h = dt / substeps;
      for (let i = 0; i < substeps; i++) {
        p.velocity += (-p.gravity * Math.sin(p.angle) - p.damping * p.velocity) * h; p.angle += p.velocity * h;
        p.lagVelocity += (-p.stiffness * (p.lag - p.angle) - p.lagDamping * p.lagVelocity) * h; p.lag += p.lagVelocity * h;
      }
      // keep it moving for demos: a small push whenever it nearly stops (set keepAlive: 0 to disable)
      if (p.keepAlive && Math.abs(p.angle) < .05 && Math.abs(p.velocity) < .1) { p.quiet += dt; if (p.quiet > .6) { p.velocity = (p.angle > 0 ? -1 : 1) * p.keepAlive; p.quiet = 0; } } else p.quiet = 0;
      return p;
    };
    p.push = v => { p.velocity += v; p.quiet = 0; return p; };
    return p;
  }

  /** A damped spring toward a target (pop-ins, settles, squash). s.step(dt); s.value */
  function spring(o = {}) {
    const s = Object.assign({ value: 0, velocity: 0, target: 1, stiffness: 180, damping: 14 }, o);
    s.step = (dt, substeps = 4) => { const h = dt / substeps; for (let i = 0; i < substeps; i++) { s.velocity += (-s.stiffness * (s.value - s.target) - s.damping * s.velocity) * h; s.value += s.velocity * h; } return s; };
    return s;
  }

  root.Unslop = { create, pendulum, spring, ellipse, densify, polygon, line, star, rect, noise, rng, ease, clamp01, DEFAULT_STYLE };
})(typeof window !== 'undefined' ? window : globalThis);
