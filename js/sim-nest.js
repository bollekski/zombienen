// Das Nest: zerstört im Prolog, geheilt danach.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { TAU, between, dist, angleTo, angleDiff } = parts.core;
  const { addObstacle, move } = parts.terrain;
  const { buildNav, steer } = parts.nav;
  const { addZombie } = parts.zombies;
  const { createHelper } = parts.helper;
  const { createPlayer } = parts.player;
  const { baseWorld, applySkills, addFlower, addNpc } = parts.setup;

  // Rückkehrerinnen im heilen Nest: erst ihr Platz, dann die Waben, an denen sie bauen.
  const RESIDENT_ROUTES = [
    [[470, 340], [445, 290]],
    [[560, 590], [450, 620], [600, 720]],
    [[640, 300], [650, 230]],
    [[760, 560]],
    [[820, 360], [870, 290]],
    [[930, 480]],
    [[500, 460]],
    [[720, 200], [530, 180], [880, 185]],
    [[700, 690], [650, 745], [835, 690]],
    [[380, 340], [255, 310], [300, 610]],
    [[1000, 370], [1065, 340]],
    [[980, 590], [1045, 600], [925, 640]],
  ];

  // Wer beim Fest wartet. Die Königin steht für sich.
  const ENVOYS = ['moos', 'bernstein', 'distel', 'tau', 'eichel', 'welle', 'zimt', 'funke'];
  const STAGES = {
    ruined: { width: 1300, height: 900, build: furnishRuin },
    interlude: { width: 1300, height: 900, build: furnishHome },
    festival: { width: 1900, height: 1300, build: furnishFestival },
  };

  function createNest({ stage, seed, upgrades = {}, skills = {} }) {
    const plan = STAGES[stage];
    if (!plan) throw new Error(`Unbekannter Zustand des Nests: ${stage}. Es gibt ${Object.keys(STAGES).join(', ')}`);
    if (!Number.isFinite(seed)) throw new Error('createNest braucht einen Seed');
    const kind = stage === 'ruined' ? 'nestRuined' : 'nestRestored';
    const world = baseWorld(kind, seed, plan.width, plan.height, kind);
    world.stage = stage;
    applySkills(world, skills, upgrades);
    raiseWall(world);
    plan.build(world);
    world.player.pollen = world.player.maxPollen;
    return world;
  }

  // Die Wand schließt den Raum; rechts bleibt die Öffnung für den Ausgang.
  function raiseWall(world) {
    const rx = world.width / 2 - 130;
    const ry = world.height / 2 - 80;
    const count = Math.round((rx + ry) / 19.35);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU;
      if (angleDiff(a, 0) < 0.3) continue;
      addObstacle(world, 'combWall', world.width / 2 + Math.cos(a) * rx, world.height / 2 + Math.sin(a) * ry);
    }
  }

  function placeAll(world, kind, spots) {
    for (const [x, y] of spots) addObstacle(world, kind, x, y);
  }

  function enter(world, x, y) {
    buildNav(world);
    world.player = createPlayer(world, x, y, [null, null]);
  }

  function furnishRuin(world) {
    placeAll(world, 'combIntact', [[420, 300]]);
    placeAll(world, 'combBroken', [[620, 230], [780, 620], [520, 640], [900, 300], [330, 520], [700, 450]]);
    placeAll(world, 'honeyPuddle', [[560, 420], [850, 520], [480, 190]]);
    enter(world, 300, 450);
    addNpc(world, 'letter', 450, 340, 'letter');
    addFlower(world, 800, 420);
    addFlower(world, 840, 390);
    const z = addZombie(world, 'shuffler', 960, 450);
    z.defense = z.maxDefense = C.tutorialDefense;
    z.dormant = true;
    z.stuck = true;
    z.angle = Math.PI;
    world.zombiesTotal = world.zombiesLeft = 1;
    world.exit = { x: 1165, y: 450, r: 60, open: false };
  }

  // Zwischenakt: Die Rückkehrerinnen bauen, die Königin schickt Nela und Juna los.
  function furnishHome(world) {
    placeAll(world, 'combIntact', [[420, 240], [880, 240], [420, 660], [880, 660], [650, 180]]);
    enter(world, 260, 450);
    RESIDENT_ROUTES.forEach((route, i) => {
      const npc = addNpc(world, 'resident', ...route[0], 'resident', `resident${i % 6}`);
      Object.assign(npc, {
        angle: angleTo(npc, world.player), working: false,
        route: route.map(([x, y]) => ({ x, y })), stop: 0, rest: between(world, 0.3, 3),
      });
    });
    addNpc(world, 'queen', 800, 450, 'queenSends').r = 30;
    world.helper = createHelper(world, 230, 500);
    for (const [x, y] of [[380, 620], [620, 720], [900, 640], [1040, 450], [960, 240], [520, 210], [600, 450]]) {
      addFlower(world, x, y);
    }
  }

  // Fest: Alle Geretteten stehen in zwei Ringen um die Königin, zum Eingang hin bleibt eine Gasse.
  function furnishFestival(world) {
    const center = { x: world.width / 2 + 60, y: world.height / 2 };
    placeAll(world, 'combIntact', [[560, 175], [1340, 175], [560, 1125], [1340, 1125]]);
    enter(world, 280, center.y);
    world.helper = createHelper(world, 250, center.y + 55);
    addNpc(world, 'queen', center.x, center.y, 'queenFestival').r = 30;

    const healed = Object.values(BG.zombieTypes).filter((type) => type !== 'queen');
    const crowd = healed.filter((type) => !C.zombie[type].boss);
    const bosses = healed.filter((type) => C.zombie[type].boss);
    placeRing(world, center, 310, 215, ENVOYS);
    placeRing(world, center, 600, 405, mingle(crowd, bosses));
    for (const [dx, dy] of [[-160, -90], [-160, 90], [160, -90], [160, 90], [-450, -120], [-450, 120], [450, -120], [450, 120]]) {
      addFlower(world, center.x + dx, center.y + dy);
    }
  }

  // Verteilt die Endgegner gleichmäßig unter ihre Völker.
  function mingle(crowd, bosses) {
    const every = Math.ceil(crowd.length / bosses.length);
    return bosses.flatMap((boss, i) => [boss, ...crowd.slice(i * every, (i + 1) * every)]);
  }

  function placeRing(world, center, rx, ry, guests) {
    const gap = 0.35;
    guests.forEach((name, i) => {
      const a = Math.PI + gap + ((i + 0.5) / guests.length) * (TAU - 2 * gap);
      const envoy = ENVOYS.includes(name);
      const npc = addNpc(world, envoy ? name : 'guest', center.x + Math.cos(a) * rx, center.y + Math.sin(a) * ry,
        'guest', envoy ? name : `healed:${name}`);
      npc.type = name;
      if (!envoy && C.zombie[name].boss) npc.r = 30;
      npc.angle = angleTo(npc, center);
    });
  }

  function markTaskReceived(world) {
    if (world.kind !== 'nestRuined') throw new Error('Der Duftbrief liegt nur im zerstörten Nest');
    for (const npc of world.npcs) if (npc.name === 'letter') npc.talked = true;
    for (const z of world.zombies) z.dormant = false;
  }

  function greet(world, npc) {
    if (dist(npc, world.player) < C.resident.greetRange + npc.r) npc.angle = angleTo(npc, world.player);
  }

  // Die Rückkehrerinnen pendeln zwischen ihrem Platz und den Waben. Kommt Nela nah heran, halten sie an.
  function updateResidents(world, dt) {
    for (const npc of world.npcs) {
      if (npc.dialogId === 'guest') greet(world, npc);
      if (npc.name !== 'resident') continue;
      npc.working = false;
      const goal = npc.route[npc.stop];
      if (dist(npc, world.player) < C.resident.greetRange) {
        npc.vx = npc.vy = 0;
        npc.angle = angleTo(npc, world.player);
      } else if (dist(npc, goal) > 10) {
        const dir = steer(world, npc, goal);
        move(world, npc, dir.x * C.resident.speed, dir.y * C.resident.speed, dt, 6);
        npc.angle = Math.atan2(npc.vy, npc.vx);
      } else {
        npc.working = npc.stop > 0;
        npc.rest -= dt;
        if (npc.rest > 0 || npc.route.length === 1) continue;
        npc.rest = between(world, 2, 5);
        npc.stop = (npc.stop + 1) % npc.route.length;
      }
    }
  }

  parts.nest = { createNest, markTaskReceived, updateResidents };
})();
