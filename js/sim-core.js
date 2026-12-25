// Kleine Hilfen für alle Teile der Simulation: Zufall, Geometrie, Ereignisse, Wolken. Alles Zufällige läuft über den Generator der Welt.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = (BG.simParts = {});
  const C = BG.config;

  const TAU = Math.PI * 2;

  function random(world) {
    world.rngState = (world.rngState + 0x6d2b79f5) | 0;
    let t = world.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const between = (world, a, b) => a + (b - a) * random(world);

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

  const angleDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  function emit(world, type, at, extra) {
    world.events.push({ type, x: at.x, y: at.y, ...extra });
  }

  // Dreht einen Winkel um höchstens `most` auf einen anderen zu.
  function turnToward(angle, wanted, most) {
    const off = Math.atan2(Math.sin(wanted - angle), Math.cos(wanted - angle));
    return angle + clamp(off, -most, most);
  }

  function segmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? clamp(((px - ax) * dx + (py - ay) * dy) / len, 0, 1) : 0;
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  }

  function puff(world, x, y, radius) {
    world.clouds.push({ id: world.nextId++, kind: 'pollen', x, y, r: radius, t: 0 });
    emit(world, 'pollenPuff', { x, y }, { radius });
  }

  // Ein Sporenring wächst nach außen. Ist `age` kleiner als die Vorwarnzeit, ist er erst angekündigt.
  function addSporeRing(world, { x, y, r }, maxR, age) {
    const warn = age < C.ring.warn;
    world.hazards.push({ id: world.nextId++, kind: 'sporeRing', x, y, r, maxR, warn, age, hitPlayer: false, hitHelper: false });
  }

  function addSporeCloud(world, x, y, radius) {
    world.clouds.push({ id: world.nextId++, kind: 'spore', x, y, r: radius, t: 0, hitPlayer: false, hitHelper: false });
  }

  parts.core = {
    TAU, random, between, dist, clamp, angleTo, angleDiff, turnToward, segmentDistance, emit, puff, addSporeCloud, addSporeRing,
  };
})();
