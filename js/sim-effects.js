// Geschosse, Wolken, Sporenringe, Wind.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { dist, emit, addSporeRing } = parts.core;
  const { hurtPlayer, hurtHelper, hitBees } = parts.bees;
  const { isGone, stingZombie, transform } = parts.zombies;

  // Nelas Honigschuss sticht den ersten wachen Zombie auf seinem Weg.
  function honeyHits(world, s) {
    const z = world.zombies.find((o) => !o.dormant && o.state !== 'paralyzed' && !isGone(o) && dist(o, s) < o.r + s.r);
    if (!z) return false;
    z.slow = Math.max(z.slow, s.slow);
    stingZombie(world, z, s.power, { x: s.x - s.vx, y: s.y - s.vy });
    return true;
  }

  function updateProjectiles(world, dt) {
    world.projectiles = world.projectiles.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (world.gust) {
        s.x += world.gust.x * dt;
        s.y += world.gust.y * dt;
      }
      s.life -= dt;
      const hit = world.obstacles.some((o) => o.solid && dist(o, s) < o.r)
        || (s.kind === 'honeyShot' ? honeyHits(world, s) : hitBees(world, s, s.r, world.difficulty.damage));
      if (hit) {
        emit(world, 'resinSplash', s, { kind: s.kind });
        return false;
      }
      return s.life > 0 && s.x > 0 && s.y > 0 && s.x < world.width && s.y < world.height;
    });
  }

  function updateClouds(world, dt) {
    for (const c of world.clouds) {
      const life = c.kind === 'pollen' ? C.pollen.life : C.spore.life;
      c.t += dt / life;
      if (world.gust) {
        c.x += world.gust.x * dt * 0.3;
        c.y += world.gust.y * dt * 0.3;
      }
      if (c.kind === 'pollen') {
        for (const z of [...world.zombies]) {
          if (z.dormant || isGone(z) || dist(z, c) > c.r + z.r * 0.5) continue;
          // Mit einem Endgegner verwandelt sich sein Gefolge; es ist dann schon fort.
          if (z.state === 'paralyzed' && world.zombies.includes(z)) transform(world, z, false);
          else z.slow = Math.max(z.slow, C.pollen.slow);
        }
      } else if (c.t * life >= C.spore.arm) {
        const p = world.player;
        if (!c.hitPlayer && p.invuln <= 0 && dist(c, p) < c.r) {
          c.hitPlayer = true;
          hurtPlayer(world, world.difficulty.damage, c);
        }
        const h = world.helper;
        if (h && !c.hitHelper && h.invuln <= 0 && dist(c, h) < c.r) {
          c.hitHelper = true;
          hurtHelper(world, world.difficulty.damage * 0.5);
        }
      }
    }
    world.clouds = world.clouds.filter((c) => c.t < 1);
  }

  function updateTreesAndHazards(world, dt) {
    for (const tree of world.obstacles) {
      if (tree.kind !== 'sickTree') continue;
      if (world.zombiesLeft === 0) {
        tree.healed = Math.min(1, tree.healed + dt / 2);
        tree.pulseT = 0;
        continue;
      }
      tree.pulseT += dt / world.difficulty.pulse;
      if (tree.pulseT >= 1) {
        tree.pulseT = 0;
        addSporeRing(world, tree, C.ring.maxR + (tree.origin ? 130 : 0), 0);
      }
    }
    for (const ring of world.hazards) {
      ring.age += dt;
      const t = (ring.age - C.ring.warn) / C.ring.grow;
      if (t < 0) continue;
      if (ring.warn) {
        ring.warn = false;
        emit(world, 'sporePulse', ring);
      }
      ring.r = Math.min(ring.maxR, ring.r + (ring.maxR / C.ring.grow) * dt);
      ring.done = t >= 1;
      const touches = (e) => Math.abs(dist(ring, e) - ring.r) < C.ring.width + e.r;
      const p = world.player;
      if (!ring.hitPlayer && p.invuln <= 0 && touches(p)) {
        ring.hitPlayer = true;
        hurtPlayer(world, world.difficulty.damage, ring);
      }
      const h = world.helper;
      if (h && !ring.hitHelper && h.invuln <= 0 && touches(h)) {
        ring.hitHelper = true;
        hurtHelper(world, world.difficulty.damage * 0.5);
      }
    }
    world.hazards = world.hazards.filter((ring) => !ring.done);
  }

  function updateGust(world) {
    if (world.theme !== 'rain') return;
    const { calm, blow, force } = C.gust;
    const cycle = Math.floor(world.time / (calm + blow));
    const t = world.time - cycle * (calm + blow) - calm;
    if (t < 0) {
      world.gust = null;
      return;
    }
    // Richtung folgt fest aus dem Zyklus, die Stärke schwillt an und ab.
    // Die erste Böe weht vom Feld zur Startecke, damit sie niemanden aus der Ruhe zu den Zombies trägt.
    const angle = (cycle + 1) * 2.4;
    const strength = force * Math.sin((t / blow) * Math.PI);
    world.gust = { x: Math.cos(angle) * strength, y: Math.sin(angle) * strength };
  }

  parts.effects = { updateProjectiles, updateClouds, updateTreesAndHazards, updateGust };
})();
