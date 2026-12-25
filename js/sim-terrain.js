// Gelände: Hindernisse, Wasser, was bremst und woran man sich stößt.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { random, dist, clamp, segmentDistance } = parts.core;

  const OBSTACLES = {
    tree: { r: 28, crownR: 95, solid: true, slow: 0 },
    sickTree: { r: 30, crownR: 100, solid: true, slow: 0 },
    bush: { r: 34, solid: true, slow: 0 },
    shrub: { r: 24, solid: true, slow: 0 },
    bramble: { r: 34, solid: false, slow: 0.45 },
    stone: { r: 30, solid: true, slow: 0 },
    log: { r: 32, solid: true, slow: 0 },
    stump: { r: 26, solid: true, slow: 0 },
    combWall: { r: 46, solid: true, slow: 0 },
    combBroken: { r: 34, solid: true, slow: 0 },
    combIntact: { r: 28, solid: true, slow: 0 },
    honeyPuddle: { r: 42, solid: false, slow: 0.6 },
    pine: { r: 22, crownR: 78, solid: true, slow: 0 },
    rock: { r: 38, solid: true, slow: 0 },
    reed: { r: 34, solid: false, slow: 0.55 },
    mushroom: { r: 24, solid: true, slow: 0 },
    tussock: { r: 26, solid: true, slow: 0 },
    root: { r: 24, solid: true, slow: 0 },
    resinPuddle: { r: 46, solid: false, slow: 0.45 },
    mud: { r: 56, solid: false, slow: 0.55 },
  };

  function addObstacle(world, kind, x, y, extra) {
    const def = OBSTACLES[kind];
    if (!def) throw new Error(`Unbekanntes Hindernis: ${kind}`);
    const o = {
      id: world.nextId++, kind, x, y, r: def.r, solid: def.solid, slow: def.slow,
      seed: Math.floor(random(world) * 1e9), ...(def.crownR && { crownR: def.crownR }), ...extra,
    };
    if (kind === 'sickTree') {
      o.pulseT = random(world) * 0.5;
      o.healed = 0;
    }
    world.obstacles.push(o);
    return o;
  }

  function lineClear(world, a, b, r) {
    for (const o of world.obstacles) {
      if (o.solid && segmentDistance(o.x, o.y, a.x, a.y, b.x, b.y) < o.r + r - 0.5) return false;
    }
    return true;
  }

  // Glatte Kurve durch alle Stützpunkte (Catmull-Rom). Grafik und Bremszone nutzen dieselben Punkte.
  function smoothCurve(points) {
    const curve = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const before = points[i - 2] ?? a;
      const after = points[i + 1] ?? b;
      const at = (axis, t) => 0.5 * (2 * a[axis] + (b[axis] - before[axis]) * t
        + (2 * before[axis] - 5 * a[axis] + 4 * b[axis] - after[axis]) * t ** 2
        + (3 * a[axis] - before[axis] - 3 * b[axis] + after[axis]) * t ** 3);
      for (let k = 1; k <= C.curveSteps; k++) curve.push({ x: at('x', k / C.curveSteps), y: at('y', k / C.curveSteps) });
    }
    return curve;
  }

  // Der Wasserlauf an dieser Stelle samt Strömung, oder null auf dem Trockenen.
  function streamAt(world, e) {
    for (const stream of world.water) {
      const pts = stream.points;
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1], pts[i]];
        if (segmentDistance(e.x, e.y, a.x, a.y, b.x, b.y) >= stream.halfWidth) continue;
        const pull = stream.flow / (Math.hypot(b.x - a.x, b.y - a.y) || 1);
        return { flowX: (b.x - a.x) * pull, flowY: (b.y - a.y) * pull };
      }
    }
    return null;
  }

  // Wie stark Untergrund, Strömung und Wind ein Wesen treffen; `water` ist sein Tempo im Wasser.
  const ORDINARY = { drag: 1, water: C.waterSlow, flow: 1, wind: 1 };

  function slowFactor(world, e, { drag, water } = ORDINARY) {
    let factor = 1;
    for (const o of world.obstacles) {
      if (o.slow && dist(o, e) < o.r) factor = Math.min(factor, o.slow);
    }
    if (water !== 1 && streamAt(world, e)) factor = water > 1 ? water : Math.min(factor, water);
    return factor < 1 ? 1 - (1 - factor) * drag : factor;
  }

  // Schiebt ein Wesen aus Hindernissen und hält es in der Welt; dadurch gleitet es an ihnen entlang.
  function collide(world, e) {
    for (let pass = 0; pass < 2; pass++) {
      for (const o of world.obstacles) {
        if (!o.solid) continue;
        const min = o.r + e.r;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2);
        if (d === 0) {
          e.x += min;
          continue;
        }
        e.x = o.x + (dx / d) * min;
        e.y = o.y + (dy / d) * min;
      }
    }
    e.x = clamp(e.x, e.r, world.width - e.r);
    e.y = clamp(e.y, e.r, world.height - e.r);
  }

  function move(world, e, wantX, wantY, dt, accel, { flow, wind } = ORDINARY) {
    const k = Math.min(1, accel * dt);
    e.vx += (wantX - e.vx) * k;
    e.vy += (wantY - e.vy) * k;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (world.gust) {
      e.x += world.gust.x * wind * dt;
      e.y += world.gust.y * wind * dt;
    }
    const stream = flow > 0 ? streamAt(world, e) : null;
    if (stream) {
      e.x += stream.flowX * flow * dt;
      e.y += stream.flowY * flow * dt;
    }
    collide(world, e);
  }

  parts.terrain = { lineClear, collide, slowFactor, move, OBSTACLES, addObstacle, smoothCurve };
})();
