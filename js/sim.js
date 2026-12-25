// Reine Spiellogik ohne DOM: ein Schritt der Welt. Die Teile liegen in sim-*.js.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { dist, angleTo, emit } = parts.core;
  const { collide, lineClear } = parts.terrain;
  const { distanceField, steer } = parts.nav;
  const { isGone } = parts.zombies;
  const { wakeBoss, updateZombie } = parts.enemies;
  const { updateProjectiles, updateClouds, updateTreesAndHazards, updateGust } = parts.effects;
  const { createHelper, updateHelper } = parts.helper;
  const { updatePlayer } = parts.player;
  const { applySkills, createLevel } = parts.setup;
  const { createNest, markTaskReceived, updateResidents } = parts.nest;

  function recruitHelper(world) {
    const npc = world.npcs.find((n) => n.name === 'juna');
    if (!npc) throw new Error('Juna wartet in dieser Welt nicht');
    world.npcs = world.npcs.filter((n) => n !== npc);
    world.helper = createHelper(world, npc.x, npc.y);
    world.interactTarget = null;
    world.pendingEvents.push({ type: 'helperJoined', x: npc.x, y: npc.y });
  }

  const isFixed = (z) => z.state === 'paralyzed' || z.shelled || z.stuck || z.dormant;

  function separate(world) {
    const list = world.zombies;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (isGone(a) || isGone(b)) continue;
        const min = a.r + b.r;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= min) continue;
        if (d === 0) {
          dx = 1;
          dy = 0;
          d = 1;
        }
        const overlap = min - d;
        const aFixed = isFixed(a);
        const bFixed = isFixed(b);
        const shareA = aFixed === bFixed ? 0.5 : aFixed ? 0 : 1;
        a.x -= (dx / d) * overlap * shareA;
        a.y -= (dy / d) * overlap * shareA;
        b.x += (dx / d) * overlap * (1 - shareA);
        b.y += (dy / d) * overlap * (1 - shareA);
        collide(world, a);
        collide(world, b);
      }
    }
    if (world.player.state !== 'dash') pushOff(world, world.player);
    keepTalkingDistance(world, world.player);
    if (!world.helper) return;
    keepTalkingDistance(world, world.helper);
    if (world.helper.state !== 'dazed') pushOff(world, world.helper);
  }

  // Sonst verdecken Nela oder Juna ihr Gegenüber beim Gespräch.
  function keepTalkingDistance(world, bee) {
    for (const npc of world.npcs) {
      const d = dist(bee, npc);
      const min = npc.r * 1.5 + C.talkGap;
      if (npc.name === 'letter' || d >= min || d === 0) continue;
      bee.x += ((bee.x - npc.x) / d) * (min - d);
      bee.y += ((bee.y - npc.y) / d) * (min - d);
      collide(world, bee);
    }
  }

  // Wache Zombies drängen Nela und Juna beiseite, über gelähmte fliegen sie hinweg.
  function pushOff(world, bee) {
    for (const z of world.zombies) {
      if (z.state === 'paralyzed' || isGone(z)) continue;
      const d = dist(bee, z);
      const min = bee.r + z.r - 4;
      if (d >= min || d === 0) continue;
      bee.x += ((bee.x - z.x) / d) * (min - d);
      bee.y += ((bee.y - z.y) / d) * (min - d);
      collide(world, bee);
    }
  }

  function updateInteraction(world, pressed) {
    const p = world.player;
    let target = null;
    let best = 75;
    for (const npc of world.npcs) {
      const d = dist(p, npc) - (npc.r - 15);
      if (d >= best) continue;
      best = d;
      target = { kind: npc.name === 'letter' ? 'letter' : 'npc', id: npc.id, x: npc.x, y: npc.y };
    }
    const exit = world.exit;
    if (!target && exit?.open && dist(p, exit) < exit.r + 40) {
      target = { kind: 'exit', id: 0, x: exit.x, y: exit.y };
    }
    world.interactTarget = target;
    if (target && target.kind !== 'exit' && pressed.interact) {
      const npc = world.npcs.find((n) => n.id === target.id);
      npc.talked = true;
      faceEachOther(world, npc);
      grantUpgrade(world, npc.name);
      emit(world, 'interact', npc, { target: { ...target, name: npc.name, dialogId: npc.dialogId, type: npc.type } });
    }
  }

  function faceEachOther(world, npc) {
    npc.angle = angleTo(npc, world.player);
    for (const bee of [world.player, world.helper]) if (bee) bee.angle = angleTo(bee, npc);
  }

  // Die Verbesserung wirkt sofort; das Speichern übernimmt die Hülle.
  function grantUpgrade(world, name) {
    const key = C.gifts[name];
    if (world.kind !== 'level' || !key || world.upgrades[key]) return;
    const before = world.effects.player;
    applySkills(world, world.skills, { ...world.upgrades, [key]: true });
    const now = world.effects.player;
    const p = world.player;
    p.hp += now.maxHp - before.maxHp;
    p.maxHp = now.maxHp;
    p.maxPollen = now.maxPollen;
    p.dashCdMax = now.dashCd;
  }

  // Ziel für Fingerbedienung: der nächste wache oder der nächste gelähmte Zombie in Reichweite, sonst null.
  // Für 'honeyShot' zählt nur, wen der Schuss auch erreicht.
  function aimAssist(world, action) {
    const range = C.assistRange[action];
    if (!range) throw new Error(`Zielhilfe gibt es für ${Object.keys(C.assistRange).join(', ')}, nicht für '${action}'`);
    const p = world.player;
    const isAwake = (z) => z.state !== 'paralyzed' && !z.dormant && !isGone(z);
    const wanted = {
      sting: isAwake,
      pollen: (z) => z.state === 'paralyzed',
      honeyShot: (z) => isAwake(z) && lineClear(world, p, z, C.honeyShotR),
    }[action];
    let best = null;
    let bestGap = range;
    for (const z of world.zombies) {
      const gap = dist(z, p) - z.r;
      if (!wanted(z) || gap >= bestGap) continue;
      best = z;
      bestGap = gap;
    }
    return best && { x: best.x, y: best.y };
  }

  function updateGoal(world) {
    const exit = world.exit;
    if (exit) {
      if (!exit.open && world.zombiesLeft === 0) {
        exit.open = true;
        emit(world, 'exitOpened', exit);
      }
      if (exit.open && dist(world.player, exit) < exit.r * 0.6) {
        world.status = 'won';
        emit(world, 'exitEntered', exit);
        emit(world, 'won', exit);
      }
    } else if (world.kind === 'level' && world.zombiesLeft === 0) {
      world.status = 'won';
      world.projectiles = [];
      world.hazards = [];
      world.gust = null;
      emit(world, 'won', world.player);
    }
  }

  function updateScenery(world, dt) {
    for (const plant of world.plants) {
      plant.growth = Math.min(1, plant.growth + dt / 1.2);
      plant.pollen = Math.min(1, plant.pollen + C.flower.regrow * dt);
    }
    for (const f of world.flowers) f.pollen = Math.min(1, f.pollen + C.flower.regrow * dt);
    for (const item of [...world.pickups]) {
      const p = world.player;
      if (p.hp >= p.maxHp || dist(p, item) >= p.r + item.r) continue;
      p.hp = Math.min(p.maxHp, p.hp + C.honey.heal);
      world.pickups.splice(world.pickups.indexOf(item), 1);
      emit(world, 'pickup', item);
    }
  }

  // Diese Tasten wirken beim Drücken, nicht beim Halten.
  const PRESSED_ONCE = ['pollen', 'dash', 'interact', 'ability1', 'ability2'];

  function step(world, input, dt) {
    world.events = world.pendingEvents;
    world.pendingEvents = [];
    world.time += dt;
    const pressed = {};
    for (const key of PRESSED_ONCE) {
      pressed[key] = Boolean(input[key]) && !world.prevInput[key];
      world.prevInput[key] = Boolean(input[key]);
    }

    if (world.status !== 'playing') {
      updateScenery(world, dt);
      updateTreesAndHazards(world, dt);
      updateClouds(world, dt);
      return;
    }
    world.stats.time += dt;
    updateGust(world);
    wakeBoss(world);
    updatePlayer(world, input, dt, pressed);
    updateHelper(world, dt);
    for (const z of world.zombies) updateZombie(world, z, dt);
    separate(world);
    updateProjectiles(world, dt);
    updateClouds(world, dt);
    updateTreesAndHazards(world, dt);
    updateScenery(world, dt);
    updateResidents(world, dt);
    updateInteraction(world, pressed);
    if (world.status === 'playing') updateGoal(world);
  }

  BG.sim = { createLevel, createNest, step, recruitHelper, markTaskReceived, steer, distanceField, aimAssist };
})();
