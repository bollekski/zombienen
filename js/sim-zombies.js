// Lebenslauf der Zombies: entstehen, bemerken, gestochen, gelähmt, geweckt und verwandelt werden.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { TAU, random, between, angleTo, angleDiff, emit, addSporeCloud } = parts.core;
  const { collide } = parts.terrain;
  const { bark } = parts.bees;

  // Zu welchen Pflanzen eine Art wird.
  const SPECIES = {
    shuffler: ['daisy', 'poppy', 'cornflower'],
    runner: ['tulip', 'bluebell'],
    nurse: ['clover', 'daisy'],
    spitter: ['foxglove', 'lavender'],
    drone: ['fern', 'rose'],
    splitter: ['mushroomflower', 'lavender'],
    stag: ['oakling'],
    ladybug: ['clover', 'poppy'],
    dragonfly: ['iris'],
    strider: ['waterlily'],
    wasp: ['thistle'],
    borer: ['heather'],
    mosquito: ['cottongrass'],
    firefly: ['orchid'],
    queen: ['sunflowerGiant'],
    stagKing: ['oakGiant'],
    dragonMother: ['lilyGiant'],
    waspQueen: ['thistleGiant'],
    moonMoth: ['moonflowerGiant'],
  };
  const STAGGER_SECONDS = 0.22;

  function addZombie(world, type, x, y) {
    const def = C.zombie[type];
    if (!def) throw new Error(`Unbekannte Gegnerart: ${type}`);
    const maxDefense = Math.round(def.defense * world.difficulty.defense);
    const z = {
      id: world.nextId++, type, x, y, vx: 0, vy: 0, angle: between(world, 0, TAU), r: def.r, tier: world.tier,
      defense: maxDefense, maxDefense, state: 'wander', stateT: 0, slow: 0, dormant: false,
      boss: Boolean(def.boss), phase: def.boss ? 1 : 0, summoned: false,
      // armored: Panzer wirkt gerade nach vorn. shelled, buried, faded und airborne: gerade nicht zu treffen.
      armored: Boolean(def.armor), shelled: false, buried: false, faded: false, airborne: false,
      attackKind: def.attacks?.[0] ?? null, attackAngle: 0, reach: 0, targetX: null, targetY: null, fan: null,
      home: { x, y }, goal: { x, y }, goalT: 0, kx: 0, ky: 0, cooldown: between(world, 0, 1),
      hitDone: false, attackCount: 0, repeat: 0, hurried: false, beat: 0, staggerFor: STAGGER_SECONDS,
      hitsTaken: 0, hideT: 0, patientId: null, stuck: false,
    };
    collide(world, z);
    world.zombies.push(z);
    return z;
  }

  function countZombies(world) {
    world.zombiesLeft = world.zombies.filter((z) => !z.summoned).length;
  }

  function alert(world, z) {
    if (z.state !== 'wander' || z.dormant || z.stuck) return;
    z.state = 'chase';
    emit(world, 'zombieAlert', z, { zombieId: z.id });
  }

  // Eingegraben, verblasst oder im Sprung ist ein Zombie für Stiche und Pollen nicht da.
  const isGone = (z) => z.buried || z.faded || z.airborne;

  function stagger(z, seconds) {
    z.state = 'stagger';
    z.stateT = 0;
    z.staggerFor = seconds;
    z.repeat = 0;
    z.faded = false;
  }

  function stingZombie(world, z, power, from) {
    if (z.state === 'paralyzed' || isGone(z)) return;
    const def = C.zombie[z.type];
    const a = angleTo(from, z);
    if (z.shelled) {
      emit(world, 'armorHit', z, { zombieId: z.id });
      return;
    }
    const blocked = z.armored && angleDiff(z.angle, a + Math.PI) < C.armorArc;
    z.defense = Math.max(0, z.defense - power * (blocked ? def.armor : 1));
    const push = def.push ?? C.push;
    z.kx = Math.cos(a) * push;
    z.ky = Math.sin(a) * push;
    emit(world, blocked ? 'armorHit' : 'stingHit', z, { zombieId: z.id });
    if (z.defense <= 0) {
      paralyze(world, z);
      return;
    }
    alert(world, z);
    reactToSting(world, z, def);
  }

  function reactToSting(world, z, def) {
    const resting = z.state === 'chase' || z.state === 'recover';
    z.hitsTaken++;
    if (def.shellAfter && z.hitsTaken >= def.shellAfter && resting && z.phase >= (def.shellPhase ?? 0)) {
      z.hitsTaken = 0;
      z.shelled = true;
      z.hideT = def.shellTime;
      emit(world, 'shellUp', z, { zombieId: z.id });
      return;
    }
    // Angekündigte Angriffe lassen sich nicht wegstechen, sonst wäre Dauerstechen unschlagbar.
    // Nur das Wecken der Amme bricht ab: Dagegen soll man vorgehen können.
    const tending = z.state === 'windup' && z.attackKind === 'tend';
    if (!def.heavy && (resting || tending)) stagger(z, STAGGER_SECONDS);
  }

  function paralyze(world, z) {
    z.state = 'paralyzed';
    z.stateT = 0;
    z.vx = z.vy = 0;
    z.repeat = 0;
    z.hitsTaken = 0;
    emit(world, 'paralyzed', z, { zombieId: z.id });
    if (z.type === 'splitter') addSporeCloud(world, z.x, z.y, C.spore.radius);
  }

  function wake(world, z) {
    z.state = z.stuck ? 'wander' : 'chase';
    z.stateT = 0;
    z.defense = Math.ceil(z.maxDefense / 2);
    z.cooldown = 0.6;
    emit(world, 'woke', z, { zombieId: z.id });
  }

  function startBossPhase(world, z) {
    z.phase++;
    z.defense = z.maxDefense;
    z.state = 'recover';
    z.stateT = 0;
    z.cooldown = 0;
    z.attackCount = 0;
    emit(world, 'bossPhase', z, { phase: z.phase, bossType: z.type });
    addSporeCloud(world, z.x, z.y, C.attack.burstRadius * 0.75);
  }

  function transform(world, z, byHelper) {
    if (z.boss && z.phase < 3) {
      startBossPhase(world, z);
      return;
    }
    becomePlant(world, z, byHelper);
    // Mit dem Endgegner schläft auch ein, wen er gerufen hat.
    if (z.boss) for (const follower of world.zombies.filter((o) => o.summoned)) becomePlant(world, follower, byHelper);
  }

  function becomePlant(world, z, byHelper) {
    const list = SPECIES[z.type];
    const species = list[Math.floor(random(world) * list.length)];
    world.plants.push({
      id: world.nextId++, x: z.x, y: z.y, r: z.boss ? 60 : z.r, species, growth: 0, pollen: 1,
    });
    world.zombies.splice(world.zombies.indexOf(z), 1);
    countZombies(world);
    recordHealed(world, z, byHelper);
    emit(world, 'transformed', z, { species, byHelper, zombieType: z.type });
    if (world.kind === 'level' && random(world) < C.honey.dropChance) {
      world.pickups.push({ id: world.nextId++, kind: 'honey', x: z.x + 18, y: z.y + 10, r: 13 });
    }
  }

  // Herbeigerufene bringen keine Punkte, sonst ließen sie sich beim Endgegner endlos sammeln.
  function recordHealed(world, z, byHelper) {
    world.stats.transformed++;
    if (byHelper) {
      world.stats.helperTransformed++;
      bark(world, 'transform');
    }
    if (!z.summoned) world.score += z.boss ? C.bossScore : 1;
    if (!world.healedTypes.includes(z.type)) world.healedTypes.push(z.type);
  }

  parts.zombies = { addZombie, countZombies, alert, isGone, stagger, stingZombie, wake, transform };
})();
