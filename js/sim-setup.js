// Baut ein Level aus seiner Beschreibung in levels.js.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { TAU, random, between, dist } = parts.core;
  const { OBSTACLES, addObstacle, smoothCurve, collide } = parts.terrain;
  const { buildNav } = parts.nav;
  const { addZombie, countZombies } = parts.zombies;
  const { createHelper } = parts.helper;
  const { createPlayer } = parts.player;

  // Wie die Hindernisse in levels.js heißen.
  const LEVEL_OBSTACLES = {
    trees: 'tree', sick: 'sickTree', bushes: 'bush', shrubs: 'shrub', stones: 'stone', logs: 'log', stumps: 'stump',
    pines: 'pine', rocks: 'rock', reeds: 'reed', mushrooms: 'mushroom', tussocks: 'tussock', roots: 'root',
    resin: 'resinPuddle', mud: 'mud',
  };
  const JUNA_LEVEL = 4;
  const LAST_CLEARING_LEVEL = 9;

  function baseWorld(kind, seed, width, height, theme) {
    return {
      kind, levelIndex: -1, theme, width, height, time: 0, status: 'playing',
      player: null, helper: null, zombies: [], plants: [], npcs: [], obstacles: [], flowers: [],
      pickups: [], projectiles: [], clouds: [], hazards: [], zombiesLeft: 0, zombiesTotal: 0,
      exit: null, gust: null, water: [], interactTarget: null, events: [], pendingEvents: [],
      tier: 0, worldId: null, score: 0, healedTypes: [],
      stats: { stings: 0, transformed: 0, damageTaken: 0, helperTransformed: 0, time: 0 },
      rngState: seed | 0, nextId: 1, prevInput: {}, gentle: false, upgrades: {}, skills: {}, effects: null,
      difficulty: C.difficultyFor(0, 0),
    };
  }

  // Die Werte aus Geschenken und Skills, für diesen Versuch festgehalten.
  function applySkills(world, skills, upgrades) {
    world.skills = { ...skills };
    world.upgrades = { ...upgrades };
    world.effects = BG.skills.effects(world.skills, world.upgrades);
  }

  function addFlower(world, x, y, species = C.flower.species) {
    world.flowers.push({
      id: world.nextId++, x, y, r: 14, species: species[Math.floor(random(world) * species.length)], pollen: 1,
    });
  }

  function addNpc(world, name, x, y, dialogId, look = name) {
    const npc = { id: world.nextId++, x, y, vx: 0, vy: 0, r: 15, angle: Math.PI, name, look, dialogId, type: null, talked: false };
    world.npcs.push(npc);
    return npc;
  }

  // Gestreutes muss Abstand halten, damit keine Spalten entstehen, in denen ein Wesen klemmt.
  function scatter(world, kind, [x, y, w, h], count, keep) {
    let placed = 0;
    for (let attempt = 0; attempt < count * 30 && placed < count; attempt++) {
      const at = { x: between(world, x, x + w), y: between(world, y, y + h) };
      const r = OBSTACLES[kind].r;
      if (world.obstacles.some((o) => dist(o, at) < o.r + r + 70)) continue;
      if (keep.some((k) => dist(k, at) < k.radius + r)) continue;
      addObstacle(world, kind, at.x, at.y);
      placed++;
    }
  }

  function plantHedge(world, line) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1];
      const [bx, by] = line[i];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 48);
      for (let s = 0; s <= steps; s++) {
        addObstacle(world, 'bramble', ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
      }
    }
  }

  // Plätze, die Gestreutes frei lässt.
  function clearings(level) {
    const spots = (list, radius) => list.map(([x, y]) => ({ x, y, radius }));
    return [
      ...spots([level.start], 220), ...spots(level.groups, 110), ...spots(level.flowers, 90), ...spots(level.honey, 60),
      ...(level.npc ? [{ x: level.npc.x, y: level.npc.y, radius: 90 }] : []),
      ...(level.juna ? spots([level.juna], 120) : []),
    ];
  }

  function placeObstacles(world, level) {
    for (const [key, kind] of Object.entries(LEVEL_OBSTACLES)) {
      if (!level[key]) continue;
      for (const [x, y] of level[key]) addObstacle(world, kind, x, y);
    }
    if (level.originTree) addObstacle(world, 'sickTree', ...level.originTree, { r: 70, crownR: 240, origin: true });
    for (const line of level.hedges) plantHedge(world, line);
    const keep = clearings(level);
    for (const [kind, x, y, w, h, count] of level.scatter) scatter(world, kind, [x, y, w, h], count, keep);
  }

  // Verteilt Zusammengehöriges im Kreis um einen Punkt, mit etwas Streuung.
  function aroundPoint(world, [x, y], i, count, radius, turn) {
    const a = (i / count) * TAU + between(world, -turn, turn);
    return { x: x + Math.cos(a) * radius + between(world, -12, 12), y: y + Math.sin(a) * radius + between(world, -12, 12) };
  }

  function placeFlowers(world, level) {
    for (const [x, y, count] of level.flowers) {
      for (let i = 0; i < count; i++) {
        const spot = { ...aroundPoint(world, [x, y], i, count, 42, 0.5), r: 14 };
        collide(world, spot);
        addFlower(world, spot.x, spot.y, level.blooms);
      }
    }
  }

  function placeZombies(world, level) {
    for (const [x, y, letters, minTier = 0] of level.groups) {
      if (world.tier < minTier) continue;
      [...letters].forEach((letter, i) => {
        const type = BG.zombieTypes[letter];
        if (!type) throw new Error(`Level ${level.id}: unbekanntes Kürzel „${letter}“ in groups`);
        const at = aroundPoint(world, [x, y], i, letters.length, letters.length > 1 ? 45 : 0, 0.4);
        addZombie(world, type, at.x, at.y).dormant = Boolean(C.zombie[type].boss);
      });
    }
    countZombies(world);
    world.zombiesTotal = world.zombiesLeft;
  }

  // Ab der zweiten Welt sind Nela und Juna immer zu zweit unterwegs.
  function placeJuna(world, level, helperRecruited) {
    const { levelIndex } = world;
    const [sx, sy] = level.start;
    if (levelIndex < JUNA_LEVEL) return;
    if (helperRecruited || levelIndex >= LAST_CLEARING_LEVEL) world.helper = createHelper(world, sx - 40, sy + 50);
    else if (levelIndex === JUNA_LEVEL) addNpc(world, 'juna', ...level.juna, 'junaMeet');
    else addNpc(world, 'juna', sx + 90, sy - 30, 'junaAgain');
  }

  // Auf der Lichtung gibt es nur Stufe 0. In den übrigen Welten muss die Stufe genannt sein,
  // sonst wäre ein vergessener Wert ein still zu leichtes Level.
  function createLevel({
    levelIndex, seed, tier, upgrades = {}, skills = {}, equipped = [null, null], helperRecruited = false, gentle = false,
  }) {
    const level = BG.levels[levelIndex];
    if (!level) throw new Error(`Unbekanntes Level: ${levelIndex}`);
    if (!Number.isFinite(seed)) throw new Error('createLevel braucht einen Seed');
    const world = baseWorld('level', seed, level.width, level.height, level.theme);
    world.levelIndex = levelIndex;
    world.worldId = level.world;
    world.tier = tier ?? (level.world === 'clearing' ? 0 : NaN);
    world.difficulty = C.difficultyFor(levelIndex, world.tier);
    world.gentle = gentle;
    applySkills(world, skills, upgrades);
    world.water = level.water.map(({ halfWidth, points, flow = 0 }) => ({
      halfWidth, flow, points: smoothCurve(points.map(([x, y]) => ({ x, y }))),
    }));
    placeObstacles(world, level);
    buildNav(world);
    world.player = createPlayer(world, ...level.start, equipped);
    placeFlowers(world, level);
    for (const [x, y] of level.honey) world.pickups.push({ id: world.nextId++, kind: 'honey', x, y, r: 13 });
    placeZombies(world, level);
    if (level.npc) addNpc(world, level.npc.name, level.npc.x, level.npc.y, level.npc.name);
    placeJuna(world, level, helperRecruited);
    return world;
  }

  parts.setup = { baseWorld, applySkills, addFlower, addNpc, createLevel };
})();
