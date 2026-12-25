// Reine Spiellogik ohne DOM. Alles Zufällige läuft über den Generator der Welt.
(() => {
  const BG = (globalThis.BG ??= {});
  const C = BG.config;
  const TAU = Math.PI * 2;

  const TYPES = { s: 'shuffler', r: 'runner', p: 'spitter', d: 'drone', x: 'splitter', q: 'queen' };
  const SPECIES = {
    shuffler: ['daisy', 'poppy', 'cornflower'],
    runner: ['tulip', 'bluebell'],
    spitter: ['foxglove', 'lavender'],
    drone: ['fern', 'rose'],
    splitter: ['mushroomflower', 'lavender'],
    queen: ['sunflowerGiant'],
  };
  // Wie die Hindernisse in levels.js heißen.
  const LEVEL_OBSTACLES = {
    trees: 'tree', sick: 'sickTree', bushes: 'bush', shrubs: 'shrub', stones: 'stone', logs: 'log', stumps: 'stump',
  };
  const JUNA_LEVEL = 4;
  const LAST_LEVEL = 9;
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
  };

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

  // ---------- Hilfen ----------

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

  function segmentDistance(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? clamp(((px - ax) * dx + (py - ay) * dy) / len, 0, 1) : 0;
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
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

  function slowFactor(world, e) {
    let factor = 1;
    for (const o of world.obstacles) {
      if (o.slow && dist(o, e) < o.r) factor = Math.min(factor, o.slow);
    }
    for (const stream of world.water) {
      const pts = stream.points;
      for (let i = 1; i < pts.length; i++) {
        if (segmentDistance(e.x, e.y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) < stream.halfWidth) {
          return Math.min(factor, C.waterSlow);
        }
      }
    }
    return factor;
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

  // ---------- Wegfindung ----------

  function buildNav(world) {
    const size = C.navCell;
    const cols = Math.ceil(world.width / size);
    const rows = Math.ceil(world.height / size);
    const blocked = new Uint8Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const x = (cx + 0.5) * size;
        const y = (cy + 0.5) * size;
        const free = x < world.width && y < world.height && world.obstacles.every(
          (o) => !o.solid || Math.hypot(o.x - x, o.y - y) >= o.r + C.navClearance);
        blocked[cy * cols + cx] = free ? 0 : 1;
      }
    }
    world.nav = { size, cols, rows, blocked, fields: new Map() };
  }

  function freeCell(nav, x, y) {
    const cx = clamp(Math.floor(x / nav.size), 0, nav.cols - 1);
    const cy = clamp(Math.floor(y / nav.size), 0, nav.rows - 1);
    for (let ring = 0; ring < 6; ring++) {
      let best = -1;
      let bestD = Infinity;
      for (let dy = -ring; dy <= ring; dy++) {
        for (let dx = -ring; dx <= ring; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= nav.cols || ny >= nav.rows || nav.blocked[ny * nav.cols + nx]) continue;
          const d = Math.hypot((nx + 0.5) * nav.size - x, (ny + 0.5) * nav.size - y);
          if (d < bestD) {
            bestD = d;
            best = ny * nav.cols + nx;
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  function neighbors(nav, cell, visit) {
    const cx = cell % nav.cols;
    const cy = (cell - cx) / nav.cols;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= nav.cols || ny >= nav.rows) continue;
        if (nav.blocked[ny * nav.cols + nx]) continue;
        // Keine Diagonale durch eine Ecke.
        if (dx && dy && (nav.blocked[cy * nav.cols + nx] || nav.blocked[ny * nav.cols + cx])) continue;
        visit(ny * nav.cols + nx);
      }
    }
  }

  // Entfernung jeder Zelle zum Ziel (Flutfüllung); -1 heißt unerreichbar.
  function distanceField(world, x, y) {
    const nav = world.nav;
    const goal = freeCell(nav, x, y);
    let field = nav.fields.get(goal);
    if (field) return field;
    field = new Int32Array(nav.cols * nav.rows).fill(-1);
    if (goal >= 0) {
      field[goal] = 0;
      const queue = [goal];
      for (let i = 0; i < queue.length; i++) {
        neighbors(nav, queue[i], (next) => {
          if (field[next] >= 0) return;
          field[next] = field[queue[i]] + 1;
          queue.push(next);
        });
      }
    }
    if (nav.fields.size > 48) nav.fields.delete(nav.fields.keys().next().value);
    nav.fields.set(goal, field);
    return field;
  }

  // Einheitsvektor, mit dem ein Wesen von `from` um Hindernisse herum zu `to` gelangt.
  function steer(world, from, to) {
    let target = to;
    if (!lineClear(world, from, to, from.r)) {
      const nav = world.nav;
      const field = distanceField(world, to.x, to.y);
      let cell = freeCell(nav, from.x, from.y);
      for (let hop = 0; hop < 5 && cell >= 0 && field[cell] > 0; hop++) {
        let next = cell;
        neighbors(nav, cell, (n) => {
          if (field[n] >= 0 && field[n] < field[next]) next = n;
        });
        const point = { x: (next % nav.cols + 0.5) * nav.size, y: (Math.floor(next / nav.cols) + 0.5) * nav.size };
        if (hop > 0 && !lineClear(world, from, point, from.r)) break;
        target = point;
        cell = next;
      }
    }
    const d = dist(from, target);
    return d > 0.001 ? { x: (target.x - from.x) / d, y: (target.y - from.y) / d } : { x: 0, y: 0 };
  }

  function move(world, e, wantX, wantY, dt, accel) {
    const k = Math.min(1, accel * dt);
    e.vx += (wantX - e.vx) * k;
    e.vy += (wantY - e.vy) * k;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (world.gust) {
      e.x += world.gust.x * dt;
      e.y += world.gust.y * dt;
    }
    collide(world, e);
  }

  // ---------- Aufbau ----------

  function baseWorld(kind, seed, width, height, theme) {
    return {
      kind, levelIndex: -1, theme, width, height, time: 0, status: 'playing',
      player: null, helper: null, zombies: [], plants: [], npcs: [], obstacles: [], flowers: [],
      pickups: [], projectiles: [], clouds: [], hazards: [], zombiesLeft: 0, zombiesTotal: 0,
      exit: null, gust: null, water: [], interactTarget: null, events: [], pendingEvents: [],
      stats: { stings: 0, transformed: 0, damageTaken: 0, helperTransformed: 0, time: 0 },
      rngState: seed | 0, nextId: 1, prevInput: {}, upgrades: {}, gentle: false, difficulty: C.difficulty[0],
    };
  }

  function addObstacle(world, kind, x, y, extra) {
    const def = OBSTACLES[kind];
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

  function addFlower(world, x, y, species = C.flower.species) {
    world.flowers.push({
      id: world.nextId++, x, y, r: 14, species: species[Math.floor(random(world) * species.length)], pollen: 1,
    });
  }

  function addNpc(world, name, x, y, dialogId) {
    const npc = { id: world.nextId++, x, y, vx: 0, vy: 0, r: 15, angle: Math.PI, name, dialogId, talked: false };
    world.npcs.push(npc);
    return npc;
  }

  function createPlayer(world, x, y) {
    const up = world.upgrades;
    const maxHp = C.player.maxHp + (up.extraHeart ? 1 : 0);
    const maxPollen = up.bigPollen ? C.player.bigMaxPollen : C.player.maxPollen;
    return {
      id: world.nextId++, x, y, vx: 0, vy: 0, angle: 0, r: C.player.r, hp: maxHp, maxHp,
      pollen: C.player.startPollen, maxPollen, invuln: 0, state: 'fly', stateT: 0, stingCd: 0,
      pollenCd: 0, dashCd: 0, dashCdMax: up.swiftWings ? C.player.swiftDashCd : C.player.dashCd,
      gathering: false, gatherTimer: 0, stingDone: false,
    };
  }

  function createHelper(world, x, y) {
    return {
      id: world.nextId++, name: 'juna', x, y, vx: 0, vy: 0, angle: 0, r: C.helper.r,
      hp: C.helper.maxHp, maxHp: C.helper.maxHp, state: 'fly', stateT: 0, stingCd: 1,
      pollinateCd: 3, invuln: 0, barkCd: 3, idle: 0, stingDone: false,
    };
  }

  function addZombie(world, type, x, y) {
    const def = C.zombie[type];
    const maxDefense = Math.round(def.defense * world.difficulty.defense);
    const z = {
      id: world.nextId++, type, x, y, vx: 0, vy: 0, angle: between(world, 0, TAU), r: def.r,
      defense: maxDefense, maxDefense, state: 'wander', stateT: 0, slow: 0, dormant: false,
      phase: type === 'queen' ? 1 : 0, attackKind: def.attack, attackAngle: 0,
      home: { x, y }, goal: { x, y }, goalT: 0, kx: 0, ky: 0, cooldown: between(world, 0, 1),
      hitDone: false, attackCount: 0, stuck: false,
    };
    collide(world, z);
    world.zombies.push(z);
    return z;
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
    for (const [x, y, letters] of level.groups) {
      [...letters].forEach((letter, i) => {
        const at = aroundPoint(world, [x, y], i, letters.length, letters.length > 1 ? 45 : 0, 0.4);
        addZombie(world, TYPES[letter], at.x, at.y);
      });
    }
    world.zombiesTotal = world.zombiesLeft = world.zombies.length;
    // Die Königin schläft im Harz, bis alle anderen verwandelt sind: Sie ist der Höhepunkt und der Schluss.
    for (const z of world.zombies) if (z.type === 'queen') z.dormant = true;
  }

  function placeJuna(world, level, helperRecruited) {
    const { levelIndex } = world;
    const [sx, sy] = level.start;
    if (levelIndex < JUNA_LEVEL) return;
    if (helperRecruited || levelIndex === LAST_LEVEL) world.helper = createHelper(world, sx - 40, sy + 50);
    else if (levelIndex === JUNA_LEVEL) addNpc(world, 'juna', ...level.juna, 'junaMeet');
    else addNpc(world, 'juna', sx + 90, sy - 30, 'junaAgain');
  }

  function createLevel({ levelIndex, seed, upgrades = {}, helperRecruited = false, gentle = false }) {
    const level = BG.levels[levelIndex];
    if (!level) throw new Error(`Unbekanntes Level: ${levelIndex}`);
    if (!Number.isFinite(seed)) throw new Error('createLevel braucht einen Seed');
    const world = baseWorld('level', seed, level.width, level.height, level.theme);
    world.levelIndex = levelIndex;
    world.upgrades = { ...upgrades };
    world.gentle = gentle;
    world.difficulty = C.difficulty[levelIndex];
    world.water = level.water.map((stream) => ({
      halfWidth: stream.halfWidth, points: smoothCurve(stream.points.map(([x, y]) => ({ x, y }))),
    }));
    placeObstacles(world, level);
    buildNav(world);
    world.player = createPlayer(world, ...level.start);
    placeFlowers(world, level);
    for (const [x, y] of level.honey) world.pickups.push({ id: world.nextId++, kind: 'honey', x, y, r: 13 });
    placeZombies(world, level);
    if (level.npc) addNpc(world, level.npc.name, level.npc.x, level.npc.y, level.npc.name);
    placeJuna(world, level, helperRecruited);
    return world;
  }

  function createNest({ restored, seed, upgrades = {} }) {
    if (!Number.isFinite(seed)) throw new Error('createNest braucht einen Seed');
    const world = baseWorld(restored ? 'nestRestored' : 'nestRuined', seed, 1300, 900,
      restored ? 'nestRestored' : 'nestRuined');
    world.upgrades = { ...upgrades };
    const cx = 650;
    const cy = 450;
    const gapHalf = 0.3;
    // Die Wand schließt den Raum; im Prolog bleibt rechts die Öffnung für den Ausgang.
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU;
      if (angleDiff(a, 0) < gapHalf) continue;
      addObstacle(world, 'combWall', cx + Math.cos(a) * 520, cy + Math.sin(a) * 370);
    }
    if (restored) {
      for (const [x, y] of [[420, 240], [880, 240], [420, 660], [880, 660], [650, 180]]) {
        addObstacle(world, 'combIntact', x, y);
      }
    } else {
      addObstacle(world, 'combIntact', 420, 300);
      for (const [x, y] of [[620, 230], [780, 620], [520, 640], [900, 300], [330, 520], [700, 450]]) {
        addObstacle(world, 'combBroken', x, y);
      }
      for (const [x, y] of [[560, 420], [850, 520], [480, 190]]) addObstacle(world, 'honeyPuddle', x, y);
    }
    buildNav(world);
    world.player = createPlayer(world, restored ? 260 : 300, 450);
    world.player.pollen = world.player.maxPollen;

    if (restored) {
      RESIDENT_ROUTES.forEach((route, i) => {
        const npc = addNpc(world, 'resident', ...route[0], 'resident');
        Object.assign(npc, {
          look: `resident${i % 6}`, angle: angleTo(npc, world.player), working: false,
          route: route.map(([x, y]) => ({ x, y })), stop: 0, rest: between(world, 0.3, 3),
        });
      });
      addNpc(world, 'queen', 800, 450, 'queenHealed').r = 30;
      world.helper = createHelper(world, 230, 500);
      for (const [x, y] of [[380, 620], [620, 720], [900, 640], [1040, 450], [960, 240], [520, 210], [600, 450]]) {
        addFlower(world, x, y);
      }
    } else {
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
    return world;
  }

  function recruitHelper(world) {
    const npc = world.npcs.find((n) => n.name === 'juna');
    if (!npc) throw new Error('Juna wartet in dieser Welt nicht');
    world.npcs = world.npcs.filter((n) => n !== npc);
    world.helper = createHelper(world, npc.x, npc.y);
    world.interactTarget = null;
    world.pendingEvents.push({ type: 'helperJoined', x: npc.x, y: npc.y });
  }

  function markTaskReceived(world) {
    if (world.kind !== 'nestRuined') throw new Error('Der Duftbrief liegt nur im zerstörten Nest');
    for (const npc of world.npcs) if (npc.name === 'letter') npc.talked = true;
    for (const z of world.zombies) z.dormant = false;
  }

  // ---------- Kampf ----------

  function hurtPlayer(world, amount, from) {
    const p = world.player;
    if (p.invuln > 0 || world.status !== 'playing') return;
    const taken = Math.min(p.hp, world.gentle ? amount * 0.5 : amount);
    p.hp -= taken;
    world.stats.damageTaken += taken;
    p.invuln = C.player.invuln;
    p.state = 'hurt';
    p.stateT = 0;
    const a = angleTo(from, p);
    p.vx = Math.cos(a) * 260;
    p.vy = Math.sin(a) * 260;
    emit(world, 'playerHurt', p, { amount: taken });
    if (p.hp <= 0) {
      p.hp = 0;
      p.state = 'dead';
      world.status = 'lost';
      emit(world, 'playerDied', p);
      emit(world, 'lost', p);
    }
  }

  function bark(world, key, urgent) {
    const h = world.helper;
    if (!h || (h.barkCd > 0 && !urgent)) return;
    h.barkCd = C.helper.barkGap;
    emit(world, 'helperBark', h, { key });
  }

  function hurtHelper(world, amount) {
    const h = world.helper;
    if (h.invuln > 0 || h.state === 'dazed') return;
    h.hp = Math.max(0, h.hp - amount);
    h.invuln = 1;
    emit(world, 'helperHurt', h, { amount });
    if (h.hp === 0) {
      h.state = 'dazed';
      h.stateT = 0;
      emit(world, 'helperDazed', h);
      bark(world, 'dazed', true);
    } else if (h.hp <= h.maxHp * 0.35) {
      bark(world, 'lowHp');
    }
  }

  // Trifft Nela oder Juna im Umkreis eines Angriffs.
  function hitBees(world, at, radius, amount) {
    let hit = false;
    const p = world.player;
    if (dist(at, p) < radius + p.r && p.invuln <= 0) {
      hurtPlayer(world, amount, at);
      hit = true;
    }
    const h = world.helper;
    if (h && h.state !== 'dazed' && dist(at, h) < radius + h.r && h.invuln <= 0) {
      hurtHelper(world, amount);
      hit = true;
    }
    return hit;
  }

  function alert(world, z) {
    if (z.state !== 'wander' || z.dormant || z.stuck) return;
    z.state = 'chase';
    emit(world, 'zombieAlert', z, { zombieId: z.id });
  }

  function wakeQueen(world) {
    const [last] = world.zombies;
    if (world.zombies.length !== 1 || last.type !== 'queen' || !last.dormant) return;
    last.dormant = false;
    last.state = 'recover';
    emit(world, 'queenAwakes', last);
    bark(world, 'queen', true);
  }

  function addSporeCloud(world, x, y, radius) {
    world.clouds.push({ id: world.nextId++, kind: 'spore', x, y, r: radius, t: 0, hitPlayer: false, hitHelper: false });
  }

  function stingZombie(world, z, power, from) {
    if (z.state === 'paralyzed') return;
    z.defense = Math.max(0, z.defense - power);
    const a = angleTo(from, z);
    const push = z.type === 'queen' ? 30 : z.type === 'drone' ? 90 : 230;
    z.kx = Math.cos(a) * push;
    z.ky = Math.sin(a) * push;
    emit(world, 'stingHit', z, { zombieId: z.id });
    if (z.defense <= 0) {
      z.state = 'paralyzed';
      z.stateT = 0;
      z.vx = z.vy = 0;
      emit(world, 'paralyzed', z, { zombieId: z.id });
      if (z.type === 'splitter') addSporeCloud(world, z.x, z.y, C.spore.radius);
      return;
    }
    alert(world, z);
    // Angekündigte Angriffe lassen sich nicht wegstechen, sonst wäre Dauerstechen unschlagbar.
    if (z.type !== 'drone' && z.type !== 'queen' && (z.state === 'chase' || z.state === 'recover')) {
      z.state = 'stagger';
      z.stateT = 0;
    }
  }

  function transform(world, z, byHelper) {
    if (z.type === 'queen' && z.phase < 3) {
      z.phase++;
      z.defense = z.maxDefense;
      z.state = 'recover';
      z.stateT = 0;
      z.cooldown = 0;
      emit(world, 'queenPhase', z, { phase: z.phase });
      addSporeCloud(world, z.x, z.y, C.attack.burstRadius * 0.75);
      return;
    }
    const list = SPECIES[z.type];
    const species = list[Math.floor(random(world) * list.length)];
    const plant = {
      id: world.nextId++, x: z.x, y: z.y, r: z.type === 'queen' ? 60 : z.r, species,
      growth: 0, pollen: 1,
    };
    world.plants.push(plant);
    world.zombies.splice(world.zombies.indexOf(z), 1);
    world.zombiesLeft = world.zombies.length;
    world.stats.transformed++;
    if (byHelper) {
      world.stats.helperTransformed++;
      bark(world, 'transform');
    }
    emit(world, 'transformed', z, { species, byHelper });
    if (world.kind === 'level' && random(world) < C.honey.dropChance) {
      world.pickups.push({ id: world.nextId++, kind: 'honey', x: z.x + 18, y: z.y + 10, r: 13 });
    }
  }

  function puff(world, x, y, radius) {
    world.clouds.push({ id: world.nextId++, kind: 'pollen', x, y, r: radius, t: 0 });
    emit(world, 'pollenPuff', { x, y }, { radius });
  }

  // ---------- Nela ----------

  function updatePlayer(world, input, dt, pressed) {
    const p = world.player;
    tickPlayer(p, dt);
    const heading = headingOf(input);
    turnPlayer(p, input, heading);
    if (pressed.dash && p.dashCd <= 0) startDash(world, heading);
    else if (input.sting && p.stingCd <= 0 && p.state === 'fly') startSting(world);
    if (pressed.pollen && p.pollenCd <= 0) sprayPollen(world);
    movePlayer(world, heading, dt);
    advancePlayerState(world, dt);
    gather(world, dt);
  }

  function tickPlayer(p, dt) {
    for (const timer of ['invuln', 'stingCd', 'pollenCd', 'dashCd']) p[timer] = Math.max(0, p[timer] - dt);
  }

  // Flugwunsch mit höchstens Länge 1, damit es diagonal nicht schneller geht.
  function headingOf({ moveX, moveY }) {
    const len = Math.hypot(moveX, moveY);
    const k = len > 1 ? 1 / len : 1;
    return { x: moveX * k, y: moveY * k, active: len > 0.1 };
  }

  function turnPlayer(p, input, heading) {
    if (input.aimX != null && input.aimY != null) p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
    else if (heading.active) p.angle = Math.atan2(heading.y, heading.x);
  }

  function startDash(world, heading) {
    const p = world.player;
    const a = heading.active ? Math.atan2(heading.y, heading.x) : p.angle;
    p.state = 'dash';
    p.stateT = 0;
    p.dashCd = p.dashCdMax;
    p.invuln = Math.max(p.invuln, C.player.dashInvuln);
    p.vx = Math.cos(a) * C.player.dashSpeed;
    p.vy = Math.sin(a) * C.player.dashSpeed;
    emit(world, 'dash', p);
  }

  function startSting(world) {
    const p = world.player;
    p.state = 'sting';
    p.stateT = 0;
    p.stingDone = false;
    p.stingCd = C.player.stingCd;
    p.vx += Math.cos(p.angle) * C.player.stingLunge;
    p.vy += Math.sin(p.angle) * C.player.stingLunge;
    world.stats.stings++;
    emit(world, 'sting', p);
  }

  function sprayPollen(world) {
    const p = world.player;
    if (p.pollen < C.pollen.cost) {
      emit(world, 'pollenEmpty', p);
      return;
    }
    p.pollen -= C.pollen.cost;
    p.pollenCd = C.pollen.cd;
    puff(world, p.x + Math.cos(p.angle) * C.pollen.reach, p.y + Math.sin(p.angle) * C.pollen.reach,
      world.upgrades.bigPollen ? C.pollen.bigRadius : C.pollen.radius);
  }

  function movePlayer(world, heading, dt) {
    const p = world.player;
    if (p.state === 'dash') {
      move(world, p, p.vx, p.vy, dt, 0);
      return;
    }
    const speed = (world.upgrades.swiftWings ? C.player.swiftSpeed : C.player.speed) * slowFactor(world, p);
    move(world, p, heading.x * speed, heading.y * speed, dt, p.state === 'hurt' ? C.player.accel * 0.5 : C.player.accel);
  }

  const PLAYER_STATE_SECONDS = { dash: C.player.dashDur, sting: C.player.stingDur, hurt: 0.25 };

  function advancePlayerState(world, dt) {
    const p = world.player;
    if (p.state === 'fly') return;
    p.stateT += dt / PLAYER_STATE_SECONDS[p.state];
    if (p.state === 'sting' && !p.stingDone && p.stateT >= 0.35) {
      p.stingDone = true;
      landSting(world);
    }
    if (p.stateT >= 1) {
      p.state = 'fly';
      p.stateT = 0;
    }
  }

  function landSting(world) {
    const p = world.player;
    const long = world.upgrades.longSting;
    const reach = long ? C.player.longReach : C.player.stingReach;
    for (const z of world.zombies) {
      const d = dist(p, z);
      if (z.dormant || d > reach + z.r) continue;
      if (d > p.r + z.r && angleDiff(angleTo(p, z), p.angle) > C.player.stingArc) continue;
      stingZombie(world, z, long ? C.player.longPower : C.player.stingPower, p);
    }
  }

  function gather(world, dt) {
    const p = world.player;
    p.gathering = false;
    p.gatherTimer = Math.max(0, p.gatherTimer - dt);
    if (p.pollen >= p.maxPollen) return;
    let source = null;
    for (const list of [world.flowers, world.plants]) {
      for (const f of list) {
        if (f.pollen > 0.02 && dist(f, p) < f.r + C.flower.gatherRange && (!source || dist(f, p) < dist(source, p))) {
          source = f;
        }
      }
    }
    if (!source) return;
    const amount = Math.min(C.flower.rate * dt, source.pollen * C.flower.capacity, p.maxPollen - p.pollen);
    p.pollen += amount;
    source.pollen -= amount / C.flower.capacity;
    p.gathering = true;
    if (p.gatherTimer === 0) {
      p.gatherTimer = 0.18;
      emit(world, 'gather', source);
    }
  }

  // ---------- Juna ----------

  function updateHelper(world, dt) {
    const h = world.helper;
    if (!h) return;
    for (const timer of ['invuln', 'stingCd', 'pollinateCd', 'barkCd']) h[timer] = Math.max(0, h[timer] - dt);
    if (h.state === 'dazed') {
      recoverHelper(world, dt);
      return;
    }
    advanceHelperSting(h, dt);
    const danger = findHelperDanger(world);
    if (danger) {
      evadeWithHelper(world, danger, dt);
      return;
    }
    const helpless = findHelpless(world);
    const enemy = helpless ?? findHelperEnemy(world);
    moveHelper(world, enemy, dt);
    if (helpless) helperPollinate(world, helpless);
    else if (enemy) helperSting(world, enemy);
    chatWhenIdle(world, enemy, dt);
  }

  function recoverHelper(world, dt) {
    const h = world.helper;
    h.stateT += dt / C.helper.dazedTime;
    h.vx = h.vy = 0;
    if (h.stateT < 1) return;
    h.state = 'fly';
    h.stateT = 0;
    h.hp = h.maxHp;
    h.invuln = 1.5;
    emit(world, 'helperRecovered', h);
    bark(world, 'recovered', true);
  }

  // Juna kämpft nur in Nelas Nähe: So unterstützt sie, räumt aber kein Level allein.
  function closestForHelper(world, wanted) {
    const h = world.helper;
    return world.zombies
      .filter((z) => !z.dormant && wanted(z) && dist(z, world.player) < C.helper.engageRange && lineClear(world, h, z, h.r))
      .sort((a, b) => dist(a, h) - dist(b, h))[0];
  }

  function findHelpless(world) {
    if (world.helper.pollinateCd > 0) return undefined;
    return closestForHelper(world, (z) => z.state === 'paralyzed' && z.stateT >= C.helper.pollinateAfter);
  }

  const findHelperEnemy = (world) => closestForHelper(world, (z) => z.state !== 'paralyzed' && z.state !== 'wander');

  // Angekündigten Angriffen weicht Juna aus, sonst wäre sie öfter benommen als hilfreich.
  function findHelperDanger(world) {
    const h = world.helper;
    const threatens = (z) => z.state === 'attack' || (z.state === 'windup' && z.stateT > C.helper.noticeWindup);
    return world.zombies.find((z) => threatens(z) && dist(z, h) < z.r + h.r + C.helper.evadeReach[z.attackKind]);
  }

  function evadeWithHelper(world, z, dt) {
    const h = world.helper;
    const away = angleTo(z, h);
    let a;
    if (z.attackKind === 'charge') {
      // Vor einem Rammstoß hilft nur der Schritt zur Seite.
      a = z.attackAngle + (Math.sin(away - z.attackAngle) < 0 ? -1 : 1) * (Math.PI / 2);
    } else {
      // Beim Zurückweichen hält sie auf Nela zu, sonst lockt sie die Zombies Biss für Biss von ihr fort.
      const home = Math.sin(angleTo(h, world.player) - away);
      a = away + (home < 0 ? -1 : 1) * 0.9;
    }
    const speed = C.helper.speed * slowFactor(world, h);
    move(world, h, Math.cos(a) * speed, Math.sin(a) * speed, dt, 10);
    h.angle = angleTo(h, z);
  }

  // Beim Gespräch stellt sich Juna schräg hinter Nela, damit sie das Gegenüber nicht verdeckt.
  function besideTalkingPlayer(world, partner) {
    const p = world.player;
    const back = angleTo(partner, p);
    const side = Math.sin(angleTo(p, world.helper) - back) < 0 ? -1 : 1;
    const a = back + side * 1.1;
    return { x: p.x + Math.cos(a) * 58, y: p.y + Math.sin(a) * 58 };
  }

  function helperPlace(world) {
    const p = world.player;
    if (world.interactTarget?.kind === 'npc') return { goal: besideTalkingPlayer(world, world.interactTarget), want: 8 };
    return { goal: { x: p.x - Math.cos(p.angle) * 55, y: p.y - Math.sin(p.angle) * 55 + 20 }, want: 24 };
  }

  function moveHelper(world, enemy, dt) {
    const h = world.helper;
    const p = world.player;
    const { goal, want } = enemy ? { goal: enemy, want: enemy.r + h.r + 4 } : helperPlace(world);
    const gap = dist(h, goal);
    const dir = gap > want ? steer(world, h, goal) : { x: 0, y: 0 };
    const speed = C.helper.speed * slowFactor(world, h) * (gap > 320 ? 1.5 : 1);
    move(world, h, dir.x * speed, dir.y * speed, dt, 8);
    h.angle = enemy ? angleTo(h, enemy) : Math.hypot(h.vx, h.vy) > 30 ? Math.atan2(h.vy, h.vx) : p.angle;
  }

  function advanceHelperSting(h, dt) {
    if (h.state !== 'sting') return;
    h.stateT += dt / C.player.stingDur;
    if (h.stateT < 1) return;
    h.state = 'fly';
    h.stateT = 0;
  }

  function helperPollinate(world, z) {
    const h = world.helper;
    if (dist(h, z) >= z.r + 45) return;
    h.pollinateCd = C.helper.pollinateCd;
    puff(world, z.x, z.y, 30);
    transform(world, z, true);
  }

  function helperSting(world, z) {
    const h = world.helper;
    if (h.stingCd > 0 || dist(h, z) >= z.r + h.r + 20) return;
    h.stingCd = C.helper.stingCd;
    h.state = 'sting';
    h.stateT = 0;
    emit(world, 'helperSting', h);
    if (random(world) < 0.2) bark(world, 'sting');
    stingZombie(world, z, C.helper.stingPower, h);
  }

  function chatWhenIdle(world, enemy, dt) {
    const h = world.helper;
    h.idle = enemy ? 0 : h.idle + dt;
    if (h.idle <= 18) return;
    h.idle = 0;
    bark(world, 'follow');
  }

  // ---------- Zombies ----------

  function targetFor(world, z) {
    const p = world.player;
    const h = world.helper;
    if (h && h.state !== 'dazed' && dist(z, h) * 1.5 < dist(z, p)) return h;
    return p;
  }

  function startWindup(world, z, kind, target) {
    z.state = 'windup';
    z.stateT = 0;
    z.attackKind = kind;
    z.attackAngle = angleTo(z, target);
    z.hitDone = false;
  }

  function chooseAttack(world, z, target, gap) {
    if (z.cooldown > 0) return;
    const a = C.attack;
    const busy = world.zombies.filter((o) => o.state === 'windup' || o.state === 'attack').length;
    if (busy >= world.difficulty.attackers) return;
    const clear = lineClear(world, z, target, 6);
    const bite = gap < z.r + target.r + a.biteRange;
    if (z.type === 'queen') {
      // Phase 1 spuckt und rammt, ab Phase 2 kommt der Sporenring dazu.
      const cycle = z.phase === 1 ? ['spit', 'spit', 'charge'] : ['spit', 'charge', 'burst'];
      const kind = cycle[z.attackCount % cycle.length];
      if (bite && kind !== 'burst') startWindup(world, z, 'bite', target);
      else if (kind === 'burst' ? gap < a.burstRadius * 1.6 : clear && gap < 480) {
        startWindup(world, z, kind, target);
        z.attackCount++;
      }
    } else if (z.type === 'spitter') {
      if (clear && gap < a.spitMax + 40) startWindup(world, z, 'spit', target);
    } else if (z.type === 'drone') {
      if (bite) startWindup(world, z, 'bite', target);
      else if (gap > a.chargeMin && gap < a.chargeMax && lineClear(world, z, target, z.r)) {
        startWindup(world, z, 'charge', target);
      }
    } else if (bite) {
      startWindup(world, z, 'bite', target);
    }
  }

  function launchAttack(world, z) {
    const a = C.attack;
    z.state = 'attack';
    z.stateT = 0;
    emit(world, 'zombieAttack', z, { attackKind: z.attackKind });
    if (z.attackKind === 'spit') {
      const fan = z.type === 'queen' ? a.queenFans[z.phase] : a.spitFan;
      for (const off of fan) {
        const angle = z.attackAngle + off;
        world.projectiles.push({
          id: world.nextId++, kind: 'resin', x: z.x + Math.cos(angle) * z.r, y: z.y + Math.sin(angle) * z.r,
          vx: Math.cos(angle) * a.resinSpeed, vy: Math.sin(angle) * a.resinSpeed, r: a.resinR, life: a.resinLife,
        });
      }
    } else if (z.attackKind === 'burst') {
      world.hazards.push({
        id: world.nextId++, kind: 'sporeRing', x: z.x, y: z.y, r: z.r, maxR: a.burstReach, warn: false,
        age: C.ring.warn, hitPlayer: false, hitHelper: false,
      });
      emit(world, 'sporePulse', z);
    }
  }

  function aimAt(z, target) {
    if (z.attackKind !== 'spit') return angleTo(z, target);
    const t = dist(z, target) / C.attack.resinSpeed;
    // Vorhalt nur zum Teil, damit ein Richtungswechsel noch rettet.
    return Math.atan2(target.y + target.vy * t * 0.7 - z.y, target.x + target.vx * t * 0.7 - z.x);
  }

  // Jeder Zustand setzt, wohin der Zombie in diesem Schritt will.
  const ZOMBIE_STATES = {
    wander(world, z, dt, ctx) {
      z.goalT -= dt;
      if (z.goalT <= 0) {
        z.goalT = between(world, 1.5, 3.5);
        const goal = {
          x: z.home.x + between(world, -C.wanderRadius, C.wanderRadius),
          y: z.home.y + between(world, -C.wanderRadius, C.wanderRadius),
        };
        if (lineClear(world, z, goal, z.r)) z.goal = goal;
      }
      if (dist(z, z.goal) > 12) {
        const dir = steer(world, z, z.goal);
        ctx.wantX = dir.x * ctx.speed * 0.35;
        ctx.wantY = dir.y * ctx.speed * 0.35;
      }
      if (ctx.gap < world.difficulty.sight && (ctx.gap < 160 || lineClear(world, z, ctx.target, 4))) alert(world, z);
    },

    chase(world, z, dt, ctx) {
      if (ctx.gap > C.leash && z.type !== 'queen') {
        z.state = 'wander';
        z.home = { x: z.x, y: z.y };
        z.goal = { x: z.x, y: z.y };
        return;
      }
      const dir = chaseDirection(world, z, ctx);
      const touching = z.type !== 'spitter' && ctx.gap < z.r + ctx.target.r + 8;
      if (!touching) {
        ctx.wantX = dir.x * ctx.speed;
        ctx.wantY = dir.y * ctx.speed;
      }
      chooseAttack(world, z, ctx.target, ctx.gap);
    },

    windup(world, z, dt, ctx) {
      z.stateT += dt / (C.zombie[z.type].windup * world.difficulty.windup / ctx.enraged);
      // Die Richtung rastet früh ein, damit Ausweichen belohnt wird.
      if (z.stateT < 0.6) z.attackAngle = aimAt(z, ctx.target);
      ctx.accel = 12;
      if (z.stateT >= 1) launchAttack(world, z);
    },

    attack(world, z, dt, ctx) {
      const a = C.attack;
      let duration = 0.25;
      if (z.attackKind === 'bite') {
        duration = a.biteDur;
        lunge(z, ctx, a.biteLunge);
        const mouth = { x: z.x + Math.cos(z.attackAngle) * z.r, y: z.y + Math.sin(z.attackAngle) * z.r };
        if (!z.hitDone && z.stateT > 0.3) z.hitDone = hitBees(world, mouth, a.biteRange * 0.7, world.difficulty.damage);
      } else if (z.attackKind === 'charge') {
        duration = a.chargeDur;
        lunge(z, ctx, a.chargeSpeed);
        if (!z.hitDone) z.hitDone = hitBees(world, z, z.r, world.difficulty.damage * 1.5);
      }
      z.stateT += dt / duration;
      if (z.stateT >= 1) {
        z.state = 'recover';
        z.stateT = 0;
      }
    },

    recover(world, z, dt, ctx) {
      z.stateT += dt / (C.zombie[z.type].recover * world.difficulty.windup / ctx.enraged);
      if (z.stateT >= 1) {
        z.state = 'chase';
        z.stateT = 0;
        z.cooldown = between(world, 0.2, 0.9);
      }
    },

    stagger(world, z, dt) {
      z.stateT += dt / 0.22;
      if (z.stateT >= 1) {
        z.state = 'chase';
        z.stateT = 0;
      }
    },
  };

  function lunge(z, ctx, speed) {
    ctx.wantX = Math.cos(z.attackAngle) * speed;
    ctx.wantY = Math.sin(z.attackAngle) * speed;
    ctx.accel = 30;
  }

  // Spucker halten Abstand, Flitzer stürmen im Bogen an, alle anderen kommen geradewegs.
  function chaseDirection(world, z, { target, gap }) {
    const dir = steer(world, z, target);
    if (z.type === 'spitter' && lineClear(world, z, target, 6)) {
      if (gap < C.attack.spitMin) return { x: -dir.x, y: -dir.y };
      if (gap < C.attack.spitMax) return { x: -dir.y * 0.5, y: dir.x * 0.5 };
    } else if (z.type === 'runner' && gap > 130 && lineClear(world, z, target, z.r + 30)) {
      const bend = (z.id % 2 ? 1 : -1) * 0.8;
      return {
        x: dir.x * Math.cos(bend) - dir.y * Math.sin(bend),
        y: dir.x * Math.sin(bend) + dir.y * Math.cos(bend),
      };
    }
    return dir;
  }

  function sleepOff(world, z, dt) {
    z.stateT += dt / (world.difficulty.paralyze * (z.type === 'queen' ? 1.3 : 1));
    if (z.stateT < 1) return;
    z.state = z.stuck ? 'wander' : 'chase';
    z.stateT = 0;
    z.defense = Math.ceil(z.maxDefense / 2);
    z.cooldown = 0.6;
    emit(world, 'woke', z, { zombieId: z.id });
  }

  function updateZombie(world, z, dt) {
    z.slow = Math.max(0, z.slow - dt);
    z.cooldown = Math.max(0, z.cooldown - dt);
    if (z.state === 'paralyzed') {
      sleepOff(world, z, dt);
      return;
    }
    if (z.stuck || z.dormant) return;

    const target = targetFor(world, z);
    const enraged = z.type === 'queen' ? 1 + (z.phase - 1) * 0.18 : 1;
    const speed = C.zombie[z.type].speed * world.difficulty.speed * enraged * slowFactor(world, z) * (z.slow > 0 ? 0.45 : 1);
    const ctx = { target, gap: dist(z, target), enraged, speed, wantX: 0, wantY: 0, accel: 7 };
    ZOMBIE_STATES[z.state](world, z, dt, ctx);

    z.x += z.kx * dt;
    z.y += z.ky * dt;
    const decay = Math.max(0, 1 - 9 * dt);
    z.kx *= decay;
    z.ky *= decay;
    move(world, z, ctx.wantX, ctx.wantY, dt, ctx.accel);

    if (z.state === 'windup' || z.state === 'attack') z.angle = z.attackAngle;
    else if (z.state !== 'wander') z.angle = angleTo(z, target);
    else if (Math.hypot(z.vx, z.vy) > 8) z.angle = Math.atan2(z.vy, z.vx);
  }

  function separate(world) {
    const list = world.zombies;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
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
        const aFixed = a.state === 'paralyzed' || a.stuck || a.dormant;
        const bFixed = b.state === 'paralyzed' || b.stuck || b.dormant;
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
      if (z.state === 'paralyzed') continue;
      const d = dist(bee, z);
      const min = bee.r + z.r - 4;
      if (d >= min || d === 0) continue;
      bee.x += ((bee.x - z.x) / d) * (min - d);
      bee.y += ((bee.y - z.y) / d) * (min - d);
      collide(world, bee);
    }
  }

  // ---------- Geschosse, Wolken, Gefahren ----------

  function updateProjectiles(world, dt) {
    world.projectiles = world.projectiles.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (world.gust) {
        s.x += world.gust.x * dt;
        s.y += world.gust.y * dt;
      }
      s.life -= dt;
      const blocked = world.obstacles.some((o) => o.solid && dist(o, s) < o.r);
      if (blocked || hitBees(world, s, s.r, world.difficulty.damage)) {
        emit(world, 'resinSplash', s);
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
          if (z.dormant || dist(z, c) > c.r + z.r * 0.5) continue;
          if (z.state === 'paralyzed') transform(world, z, false);
          else z.slow = C.pollen.slow;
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
    const interval = 8.5 - world.levelIndex * 0.3;
    for (const tree of world.obstacles) {
      if (tree.kind !== 'sickTree') continue;
      if (world.zombiesLeft === 0) {
        tree.healed = Math.min(1, tree.healed + dt / 2);
        tree.pulseT = 0;
        continue;
      }
      tree.pulseT += dt / interval;
      if (tree.pulseT >= 1) {
        tree.pulseT = 0;
        world.hazards.push({
          id: world.nextId++, kind: 'sporeRing', x: tree.x, y: tree.y, r: tree.r,
          maxR: C.ring.maxR + (tree.origin ? 130 : 0), warn: true, age: 0, hitPlayer: false, hitHelper: false,
        });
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

  // ---------- Ansprechen, Ausgang, Ende ----------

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
      emit(world, 'interact', npc, { target: { ...target, name: npc.name, dialogId: npc.dialogId } });
    }
  }

  function faceEachOther(world, npc) {
    npc.angle = angleTo(npc, world.player);
    for (const bee of [world.player, world.helper]) if (bee) bee.angle = angleTo(bee, npc);
  }

  // Die Verbesserung wirkt sofort; das Speichern übernimmt die Hülle.
  function grantUpgrade(world, name) {
    const key = C.gifts[name];
    if (!key || world.upgrades[key]) return;
    world.upgrades[key] = true;
    const p = world.player;
    if (key === 'extraHeart') {
      p.maxHp += 1;
      p.hp += 1;
    } else if (key === 'bigPollen') {
      p.maxPollen = C.player.bigMaxPollen;
    } else if (key === 'swiftWings') {
      p.dashCdMax = C.player.swiftDashCd;
    }
  }

  // Die Rückkehrerinnen pendeln zwischen ihrem Platz und den Waben. Kommt Nela nah heran, halten sie an.
  function updateResidents(world, dt) {
    for (const npc of world.npcs) {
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

  function step(world, input, dt) {
    world.events = world.pendingEvents;
    world.pendingEvents = [];
    world.time += dt;
    const pressed = {};
    for (const key of ['pollen', 'dash', 'interact']) pressed[key] = Boolean(input[key]) && !world.prevInput[key];
    world.prevInput = { pollen: input.pollen, dash: input.dash, interact: input.interact };

    if (world.status !== 'playing') {
      updateScenery(world, dt);
      updateTreesAndHazards(world, dt);
      updateClouds(world, dt);
      return;
    }
    world.stats.time += dt;
    updateGust(world);
    wakeQueen(world);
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

  BG.sim = { createLevel, createNest, step, recruitHelper, markTaskReceived, steer, distanceField };
})();
