// Zeichnet den Weltzustand samt Partikeln, Licht und Wetter. Ändert die Welt nie.
(() => {
  const BG = (globalThis.BG ??= {});
  const TAU = Math.PI * 2;
  const BEE_R = 13;
  // Sterne und Lähmungsring richten sich nach dem Kollisionsradius, bei Endgegnern etwas knapper.
  const statusScale = (z) => z.r / (z.boss ? 18 : BEE_R);
  const FLOWER_R = 14;
  // Sichtbarer Ausschnitt in Welt-Einheiten. Die kurze Seite zeigt immer mindestens VIEW_SHORT, auch hochkant auf dem Handy.
  const VIEW_W = 1150, VIEW_H = 650, VIEW_SHORT = 510;
  const MAX_PARTICLES = 500;
  // Größere Bilder lehnen manche Handys ab. Der Boden wird dann etwas gröber gemalt und gestreckt.
  const MAX_GROUND_PIXELS = 16e6;
  const petalColors = {
    daisy: ['#ffffff', '#ffe25a'], poppy: ['#e8301c', '#ff8a4a'], cornflower: ['#3a62d8', '#8aa8ff'], tulip: ['#ff6a90', '#ffb0c0'],
    lavender: ['#8a5ad0', '#c8a8f8'], bluebell: ['#5a78e8', '#b0c4ff'], fern: ['#3f9a3a', '#8ad860'], mushroomflower: ['#e0402a', '#fff4e0'],
    foxglove: ['#d8489a', '#f8a8d8'], rose: ['#e44874', '#ff9aaa'], sunflowerGiant: ['#ffc41a', '#ffec6a'],
    oakling: ['#8ab83c', '#d8a040'], clover: ['#f0a0c8', '#8ad05a'], waterlily: ['#ffc4e0', '#ffffff'], iris: ['#7a5ae0', '#ffd84a'],
    thistle: ['#c05ae0', '#f0b0ff'], heather: ['#d070b8', '#f4b8e0'], cottongrass: ['#ffffff', '#f4ecd8'], orchid: ['#e080f0', '#fff0a8'],
    oakGiant: ['#e0a030', '#9ac840'], lilyGiant: ['#ff9ccc', '#ffffff'], thistleGiant: ['#c04ae8', '#f4a8ff'], moonflowerGiant: ['#d8e4ff', '#fff6c0'],
  };

  // Licht und Wetter je Level. Alles ist freiwillig:
  // clouds   zarte Wolkenschatten und Schmetterlinge   dapple  Lichtflecken [Farbe, Stärke, Fläche je Fleck]
  // tint     Farbverlauf über den ganzen Boden         gloom   dunkle oder farbige Flecken [Farbe, Stärke, Fläche je Fleck]
  // shafts   schräge Lichtstrahlen [Farbe, Stärke]     fog     ziehende Schwaden [Farbe, Stärke, Zahl]
  // veil     Dunkel oder Nebel rings um Nela [Farbe, Stärke, freier Radius, voller Radius]
  // glitter  Funkeln auf dem Wasser 0..1               lights  Irrlichter
  const WARM = '#ffe890', COOL = '#c4e6ff', SHADE = '#1c3a2a';
  const scenery = {
    meadow: { clouds: true }, daisies: { clouds: true }, brambles: { clouds: true }, hazel: { clouds: true },
    brook: { clouds: true, glitter: 0.6 },
    edge: { dapple: [WARM, 0.2, 200000], tint: ['rgba(210,240,120,.05)', 'rgba(5,30,35,.12)'], shafts: ['#fff0a0', 0.16] },
    forest: { dapple: [WARM, 0.22, 200000], tint: ['rgba(210,240,120,.06)', 'rgba(5,30,35,.2)'], shafts: ['#fff0a0', 0.24] },
    sickgrove: { gloom: ['#8a50b0', 0.26, 300000], tint: ['rgba(120,70,170,.08)', 'rgba(40,10,70,.18)'], fog: ['#b088d8', 0.2, 5] },
    rain: { tint: ['rgba(40,60,120,.14)', 'rgba(10,20,50,.28)'] },
    returning: { gloom: [SHADE, 0.2, 520000], dapple: [WARM, 0.2, 200000], tint: ['rgba(255,170,70,.14)', 'rgba(90,30,90,.18)'] },
    oldOaks: { dapple: [WARM, 0.2, 160000], tint: ['rgba(255,230,120,.06)', 'rgba(10,26,10,.16)'], shafts: ['#ffeb98', 0.32] },
    mushroomDell: { gloom: ['#0c1418', 0.3, 300000], tint: ['rgba(60,110,100,.1)', 'rgba(20,40,60,.16)'], shafts: ['#d4f0b0', 0.2], fog: ['#a8d0b8', 0.14, 4] },
    fallenGiant: { dapple: [WARM, 0.18, 200000], tint: ['rgba(255,220,130,.08)', 'rgba(30,20,10,.1)'], shafts: ['#fff2b8', 0.4] },
    stagThrone: { dapple: ['#ffd070', 0.22, 170000], tint: ['rgba(255,190,80,.12)', 'rgba(80,30,10,.16)'], shafts: ['#ffd878', 0.34] },
    pebbleBank: { clouds: true, glitter: 1 },
    reedMaze: { tint: ['rgba(255,220,120,.08)', 'rgba(60,70,20,.12)'], glitter: 0.7 },
    rapids: { tint: ['rgba(200,235,255,.06)', 'rgba(10,30,50,.12)'], glitter: 1, fog: ['#e4f6ff', 0.2, 5] },
    lilyCourt: { clouds: true, glitter: 1 },
    needleFloor: { tint: ['rgba(120,190,230,.12)', 'rgba(10,40,70,.2)'], gloom: ['#0a2430', 0.2, 300000], shafts: [COOL, 0.22] },
    resinSlope: { tint: ['rgba(150,200,235,.12)', 'rgba(30,50,80,.18)'], shafts: [COOL, 0.16] },
    barkMines: { tint: ['rgba(110,160,190,.12)', 'rgba(20,34,54,.24)'], gloom: ['#241810', 0.24, 260000], shafts: [COOL, 0.2] },
    waspCastle: { tint: ['rgba(130,180,210,.1)', 'rgba(20,30,50,.24)'], shafts: [COOL, 0.18], fog: ['#c0ccd4', 0.12, 4] },
    cottonField: { fog: ['#f4e4e8', 0.26, 6], tint: ['rgba(240,220,235,.08)', 'rgba(60,40,70,.14)'] },
    sunkenPath: { fog: ['#c4d0c0', 0.28, 7], tint: ['rgba(120,140,120,.08)', 'rgba(10,20,20,.14)'], lights: true },
    foggyPools: { fog: ['#dcf4ec', 0.42, 6], veil: ['#9cc4bc', 0.62, 250, 640], glitter: 0.4, lights: true },
    moonPond: { fog: ['#a8bcf0', 0.2, 4], veil: ['#0a1030', 0.5, 280, 760], glitter: 1, lights: true },
    nestRuined: { tint: ['rgba(8,4,14,.36)', 'rgba(8,4,14,.36)'], veil: ['#08040e', 0.6, 90, 430] },
    nestRestored: { dapple: [WARM, 0.2, 200000] },
  };
  function sceneryOf(theme) {
    const found = scenery[theme];
    if (!found) throw new Error('render.js: kein Licht für das Thema "' + theme + '", in scenery ergänzen');
    return found;
  }

  // Farben, in denen Endgegner auftreten: [Harz, Schein, Zorn in der letzten Phase]
  const bossColors = {
    queen: ['#c8ff40', '#a040e0', '#ff4060'], stagKing: ['#e0b040', '#b07030', '#ff5a20'], dragonMother: ['#60ffd8', '#3090d0', '#ff4090'],
    waspQueen: ['#ffe040', '#d08020', '#ff3820'], moonMoth: ['#d0dcff', '#6070e0', '#e060ff'],
  };

  function create(canvas) {
    const art = BG.art;
    const { glow, ellipse, leaf, star, rgba, drawInsect, insectScale } = art;
    const g = canvas.getContext('2d', { alpha: false });
    let cssW = 0, cssH = 0, dpr = 1, s = 1;
    let world = null, light = null, ground = null, groundRes = 0, vignette = null, hurtStrips = null;
    // Vorgerenderte Stimmung in Gerätepixeln
    let veil = null, shaft = null, fogBank = null;
    const crownCache = new Map();
    let stamped = new Set();
    let particles = [], crownAlpha = new Map(), motes = [];
    let streams = [], pools = [], focus = null, faded = new Set(), touch = false;
    let camX = 0, camY = 0, left = 0, top = 0, viewW = 0, viewH = 0;
    let time = 0, shake = 0, hurt = 0, rand = Math.random;

    const between = (a, b) => a + rand() * (b - a);
    const pick = (list) => list[Math.floor(rand() * list.length)];

    function resize(cssWidth, cssHeight, ratio) {
      cssW = cssWidth;
      cssH = cssHeight;
      dpr = Math.min(ratio, 1.5);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      s = Math.min(Math.max(cssW / VIEW_W, cssH / VIEW_H), Math.min(cssW, cssH) / VIEW_SHORT);
      viewW = cssW / s;
      viewH = cssH / s;
      if (!world) return;
      bakeOverlay();
      moveCamera(1);
    }

    // Bis dahin zeichnet frame() den alten Boden gestreckt.
    function refine() {
      if (world && groundRes !== groundResolution()) bakeGround();
    }

    const groundResolution = () => Math.min(s * dpr, Math.sqrt(MAX_GROUND_PIXELS / (world.width * world.height)));

    // Boden, Kronen und Ränder liegen in Gerätepixeln vor: 1:1-Kopien sind um ein Vielfaches billiger als skalierte.
    function bakeGround() {
      groundRes = groundResolution();
      ground = art.canvas(world.width * groundRes, world.height * groundRes);
      // Ein deckendes Bild lässt sich deutlich schneller kopieren.
      const c = ground.getContext('2d', { alpha: false });
      c.scale(groundRes, groundRes);
      art.paintGround(c, world);
      // Blumen bewegen sich nie und werden deshalb mitgebacken, fertig gewachsene Pflanzen kommen später dazu.
      for (const f of world.flowers) {
        glow(c, f.x, f.y, f.r * 2.2, '#ffd840', 0.25);
        art.drawPlant(c, { x: f.x, y: f.y, scale: f.r / FLOWER_R, species: f.species });
      }
      stamped = new Set();
      for (const p of world.plants) if (p.growth >= 1) stamp(p);
      bakeLight(c);
      crownCache.clear();
    }

    const plantScale = (p) => (art.isGiant(p.species) ? 2.4 : p.r / FLOWER_R);

    function stamp(p) {
      const c = ground.getContext('2d');
      art.drawPlant(c, { x: p.x, y: p.y, scale: plantScale(p), species: p.species });
      stamped.add(p.id);
    }

    // Ruhendes Licht und Schatten werden in den Boden gebacken.
    function bakeLight(c) {
      const { theme, width: w, height: h } = world;
      const spread = art.rng(art.hash(theme) + 2);
      const spots = ([color, alpha, every], radius, additive) => {
        for (let i = 0; i < (w * h) / every; i++) glow(c, spread() * w, spread() * h, radius * (0.6 + spread()), color, alpha, additive);
      };
      if (light.clouds) spots([SHADE, 0.26, 520000], 250, false);
      if (light.gloom) spots(light.gloom, 230, false);
      if (light.dapple) spots(light.dapple, 100, true);
      if (light.tint) {
        const gr = c.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, light.tint[0]);
        gr.addColorStop(1, light.tint[1]);
        c.fillStyle = gr;
        c.fillRect(0, 0, w, h);
      } else if (light.clouds) glow(c, w * 0.2, h * 0.1, w * 0.6, '#fff096', 0.08);
      if (theme === 'nestRuined')
        for (const o of world.obstacles) {
          if (o.kind === 'combIntact') glow(c, o.x, o.y, 280, '#c87818', 0.55);
          if (o.kind === 'honeyPuddle') glow(c, o.x, o.y, o.r * 2.4, '#b06a10', 0.35);
        }
    }

    // Randschatten als vier schmale Streifen, die Bildmitte bleibt unberührt.
    function edgeStrips(color, alpha) {
      const w = canvas.width, h = canvas.height, t = Math.round(h * 0.11);
      return [[0, 0, w, t, 0, 0, 0, t], [0, h - t, w, t, 0, t, 0, 0], [0, 0, t, h, 0, 0, t, 0], [w - t, 0, t, h, t, 0, 0, 0]]
        .map(([x, y, sw, sh, x0, y0, x1, y1]) => {
          const image = art.canvas(sw, sh);
          const c = image.getContext('2d');
          const gr = c.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, rgba(color, alpha));
          gr.addColorStop(1, rgba(color, 0));
          c.fillStyle = gr;
          c.fillRect(0, 0, sw, sh);
          return { image, x, y };
        });
    }

    const drawStrips = (strips) => strips.forEach(({ image, x, y }) => g.drawImage(image, x, y));

    function bakeOverlay() {
      vignette = edgeStrips(world.kind === 'level' ? '#06140a' : '#120802', 0.5);
      hurtStrips = edgeStrips('#d01808', 0.75);
      veil = light.veil ? bakeVeil(...light.veil) : null;
      shaft = light.shafts ? bakeShaft(...light.shafts) : null;
      fogBank = light.fog ? bakeFog(...light.fog) : null;
    }

    // Dunkelheit oder Nebel mit einem Loch um Nela, als ein Bild, das mit ihr wandert.
    function bakeVeil(color, alpha, clear, full) {
      const w = canvas.width * 2, h = canvas.height * 2, k = s * dpr;
      const image = art.canvas(w, h), c = image.getContext('2d');
      const gr = c.createRadialGradient(w / 2, h / 2, clear * k, w / 2, h / 2, full * k);
      gr.addColorStop(0, rgba(color, 0));
      gr.addColorStop(1, rgba(color, alpha));
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
      return image;
    }

    // Ein schräger Strahl, an den Rändern und Enden weich.
    const SHAFT = { w: 330, h: 620, lean: 210 };
    function bakeShaft(color, alpha) {
      const k = s * dpr, image = art.canvas(SHAFT.w * k, SHAFT.h * k), c = image.getContext('2d');
      c.scale(k, k);
      const strips = 26, wide = (SHAFT.w - SHAFT.lean) / strips;
      for (let i = 0; i < strips; i++) {
        const u = (i + 0.5) / strips;
        const gr = c.createLinearGradient(0, 0, 0, SHAFT.h);
        const strength = alpha * Math.sin(u * Math.PI) ** 1.5 * (0.75 + 0.25 * Math.sin(u * 17));
        gr.addColorStop(0, rgba(color, 0));
        gr.addColorStop(0.25, rgba(color, strength));
        gr.addColorStop(0.7, rgba(color, strength * 0.7));
        gr.addColorStop(1, rgba(color, 0));
        c.fillStyle = gr;
        c.beginPath();
        c.moveTo(SHAFT.lean + i * wide, 0);
        c.lineTo(SHAFT.lean + (i + 1.04) * wide, 0);
        c.lineTo((i + 1.04) * wide, SHAFT.h);
        c.lineTo(i * wide, SHAFT.h);
        c.fill();
      }
      return image;
    }

    const FOG = { w: 620, h: 260 };
    function bakeFog(color, alpha) {
      const k = s * dpr, image = art.canvas(FOG.w * k, FOG.h * k), c = image.getContext('2d'), wisps = art.rng(4);
      c.scale(k, k);
      for (let i = 0; i < 9; i++) {
        const r = 70 + wisps() * 60;
        c.save();
        c.translate(r * 1.6 + wisps() * (FOG.w - r * 3.2), r * 0.75 + wisps() * (FOG.h - r * 1.5));
        c.scale(1.6, 0.75);
        art.softSpot(c, 0, 0, r, color, alpha * (0.5 + wisps() * 0.5));
        c.restore();
      }
      return image;
    }

    function reset(next) {
      world = next;
      light = sceneryOf(world.theme);
      rand = art.rng(art.hash(world.theme) + 1);
      particles = [];
      crownAlpha = new Map();
      shake = hurt = time = 0;
      focus = null;
      faded = new Set();
      const courses = world.water.map(measure), isPool = (course) => course.length < 40;
      streams = courses.filter((course) => !isPool(course));
      pools = courses.filter(isPool).map(({ points, halfWidth }) => ({ x: (points[0].x + points.at(-1).x) / 2, y: points[0].y, r: halfWidth }));
      art.prepareInsects(new Set(world.zombies.map((z) => 'zombie:' + z.type)));
      motes = Array.from({ length: 22 }, () => ({ x: rand() * 1600, y: rand() * 1000, phase: rand() * TAU, size: between(0.6, 1.4), color: rand() }));
      bakeGround();
      bakeOverlay();
      camX = world.player.x;
      camY = world.player.y;
      moveCamera(1);
    }

    /** Schwenkt auf einen Punkt, null kehrt zu Nela zurück. */
    function lookAt(point) {
      focus = point;
    }

    function moveCamera(k) {
      const p = world.player;
      const axis = (target, view, size) => (size <= view ? size / 2 : Math.max(view / 2, Math.min(size - view / 2, target)));
      const tx = axis(focus ? focus.x : p.x + Math.cos(p.angle) * 50, viewW, world.width);
      const ty = axis(focus ? focus.y : p.y + Math.sin(p.angle) * 40, viewH, world.height);
      camX += (tx - camX) * k;
      camY += (ty - camY) * k;
      left = camX - viewW / 2;
      top = camY - viewH / 2;
    }

    const visible = (x, y, r) => x + r > left && x - r < left + viewW && y + r > top && y - r < top + viewH;

    /* ---------------- Partikel ---------------- */

    function add(p) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({ vx: 0, vy: 0, age: 0, life: 0.6, size: 5, rot: rand() * TAU, spin: 0, drag: 3, fall: 0, ...p });
    }
    function burst(n, x, y, speed, make) {
      for (let i = 0; i < n; i++) {
        const a = rand() * TAU, v = between(speed * 0.3, speed);
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ...make(i) });
      }
    }
    const dots = (n, x, y, speed, color, size = 7, life = 0.6) => burst(n, x, y, speed, () => ({ kind: 'dot', color, size: between(size * 0.5, size), life: between(life * 0.6, life) }));
    const stars = (n, x, y, speed, color = '#fff07a') => burst(n, x, y, speed, () => ({ kind: 'star', color, size: between(4, 8), spin: between(-8, 8), life: between(0.3, 0.6) }));
    const puffs = (n, x, y, speed, color, size = 16) => burst(n, x, y, speed, () => ({ kind: 'puff', color, size: between(size * 0.6, size), life: between(0.4, 0.8) }));
    const petalBurst = (n, x, y, speed, colors) => burst(n, x, y, speed, () => ({ kind: 'petal', color: pick(colors), size: between(11, 17), spin: between(-7, 7), life: between(0.8, 1.5), drag: 2.4, fall: 30 }));
    const ring = (x, y, from, to, color, life = 0.4, width = 5) => add({ kind: 'ring', x, y, from, size: to, color, life, width });
    const flash = (x, y, size, color, life = 0.45) => add({ kind: 'flash', x, y, size, color, life });
    const shards = (n, x, y, speed, colors, size = 9) => burst(n, x, y, speed, () => ({ kind: 'shard', color: pick(colors), size: between(size * 0.5, size), spin: between(-12, 12), life: between(0.4, 0.8), drag: 3.5, fall: 60 }));
    const sparks = (n, x, y, angle, color) => {
      for (let i = 0; i < n; i++) {
        const a = angle + between(-0.9, 0.9), v = between(160, 420);
        add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, color, size: between(8, 16), life: between(0.15, 0.32), drag: 5 });
      }
    };
    const shakeBy = (amount) => { shake = Math.max(shake, amount); };
    const SOIL = ['#5a3c22', '#7a5430', '#3a2616', '#96703f'];
    const zombieById = (id) => world.zombies.find((z) => z.id === id);
    const bossColor = (type) => {
      const colors = bossColors[type];
      if (!colors) throw new Error('render.js: keine Farben für den Endgegner "' + type + '", in bossColors ergänzen');
      return colors;
    };

    function transform(e) {
      const colors = petalColors[e.species];
      if (!colors) throw new Error('Unbekannte Pflanze im Ereignis transformed: ' + e.species);
      const giant = art.isGiant(e.species);
      flash(e.x, e.y, giant ? 190 : 75, '#ffc840', giant ? 0.9 : 0.45);
      ring(e.x, e.y, 10, giant ? 260 : 95, '#fff3a0', giant ? 1.1 : 0.6, 7);
      if (giant) petalBurst(40, e.x, e.y, 460, colors);
      for (let i = 0; i < 36; i++) add({ kind: 'swirl', x: e.x, y: e.y, rot: (i / 36) * TAU * 3, from: between(4, 16), size: between(5, 11), reach: between(35, 80), life: between(0.8, 1.4), color: i % 4 ? '#ffd83a' : '#fff6c0' });
      for (let i = 0; i < 7; i++) add({ kind: 'vine', x: e.x, y: e.y, rot: (i / 7) * TAU + between(-0.3, 0.3), size: between(52, 78), life: between(1.3, 1.7), bend: i % 2 ? 1 : -1 });
      petalBurst(24, e.x, e.y, 260, colors);
      shake = Math.max(shake, 5);
    }

    // Wer solches Gefolge ruft.
    const summonerOf = (follower) => Object.keys(BG.config.zombie).find((type) => BG.config.zombie[type].summon?.type === follower);

    // Was im Augenblick des Angriffs aufwirbelt. Arten mit eigenem Ereignis (Landung, Ausbruch, Blitz) bleiben hier still.
    const attackEffects = {
      bite: (e) => dots(6, e.x, e.y, 90, '#c8ff40', 7, 0.35),
      spit: (e) => dots(8, e.x, e.y, 110, '#c8ff40', 8, 0.35),
      charge: (e) => puffs(8, e.x, e.y, 110, '#c8b890', 14),
      dart: (e, z) => { if (z) sparks(12, e.x, e.y, z.attackAngle + Math.PI, '#c8f8ff'); puffs(5, e.x, e.y, 120, '#e8f8ff', 12); },
      leap: (e) => { ring(e.x, e.y, 6, 40, '#d8f4ff', 0.3, 4); puffs(5, e.x, e.y, 90, '#d8ecf4', 12); },
      combo: (e, z) => { if (z) add({ kind: 'swoosh', x: e.x, y: e.y, rot: z.attackAngle, size: z.r + 26, life: 0.16, color: '#ff6a3a' }); },
      drain: (e) => dots(4, e.x, e.y, 70, '#ffd860', 6, 0.3),
      burst: () => {}, erupt: () => {}, flash: () => {}, summon: () => {}, tend: () => {},
    };
    function attack(e) {
      const effect = attackEffects[e.attackKind];
      if (!effect) throw new Error('Unbekannte Angriffsart im Ereignis zombieAttack: ' + e.attackKind);
      const gap = (z) => Math.hypot(z.x - e.x, z.y - e.y);
      // Das Ereignis kann einen Schritt alt sein, der Angreifer ist dann schon etwas weiter.
      effect(e, world.zombies.filter((z) => z.attackKind === e.attackKind).sort((a, b) => gap(a) - gap(b))[0]);
    }

    const abilityEffects = {
      ramSting: (e) => { puffs(9, e.x, e.y, 120, '#ffe8b0', 15); ring(e.x, e.y, 8, 46, '#ffb030', 0.3, 6); shakeBy(4); },
      honeyShot: (e) => { dots(8, e.x, e.y, 120, '#ffc030', 8, 0.35); ring(e.x, e.y, 6, 30, '#ffe080', 0.22, 4); },
      bloomBurst: (e) => {
        ring(e.x, e.y, 14, e.radius, '#fff0a0', 0.55, 12);
        ring(e.x, e.y, 6, e.radius * 0.7, '#ffb0d8', 0.45, 7);
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * TAU, v = e.radius * 3;
          add({ kind: 'petal', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: a, color: pick(['#ff9ac8', '#fff4fa', '#ffd84a', '#c8a0ff']), size: between(13, 19), spin: between(-3, 3), life: between(0.7, 1.1), drag: 3 });
        }
      },
      beetleShell: (e) => { ring(e.x, e.y, 60, 24, '#e08a4a', 0.35, 8); shards(8, e.x, e.y, 60, ['#8a3c1a', '#e08a4a'], 8); },
      dragonGlide: (e) => { ring(e.x, e.y, 8, 62, '#a0f4ff', 0.45, 6); dots(14, e.x, e.y, 170, '#a0f4ff', 8, 0.5); },
      tripleSting: (e) => ring(e.x, e.y, 6, 40, '#ff9a3a', 0.25, 5),
      glowFlash: (e) => {
        flash(e.x, e.y, e.radius * 1.5, '#fff0a0', 0.5);
        ring(e.x, e.y, 12, e.radius, '#fff8c0', 0.45, 12);
        ring(e.x, e.y, 6, e.radius * 0.75, '#ffffff', 0.35, 5);
        stars(18, e.x, e.y, e.radius * 2.6);
      },
    };
    function ability(e) {
      const effect = abilityEffects[e.id];
      if (!effect) throw new Error('Unbekannte Technik im Ereignis ability: ' + e.id);
      effect(e);
    }

    const effects = {
      // Beim Dreifachstich glüht der Bogen.
      sting: (e) => add({ kind: 'swoosh', x: e.x, y: e.y, rot: world.player.angle, size: world.effects.player.stingReach * 0.9, life: 0.16, color: world.player.flurry ? '#ff8a2a' : '#ffd84a' }),
      stingHit: (e) => { stars(6, e.x, e.y, 210); dots(8, e.x, e.y, 170, '#ffb020', 9, 0.35); ring(e.x, e.y, 4, 34, '#ffffff', 0.18, 4); shake = Math.max(shake, 4); },
      paralyzed: (e) => { stars(10, e.x, e.y, 150); ring(e.x, e.y, 10, 52, '#ffe25a', 0.45); },
      woke: (e) => { puffs(10, e.x, e.y, 90, '#7a4a9a'); ring(e.x, e.y, 10, 55, '#b06ad0', 0.4); },
      pollenPuff: (e) => { dots(22, e.x, e.y, e.radius * 2.6, '#ffd030', 9, 0.8); ring(e.x, e.y, 8, e.radius, '#ffe680', 0.35, 4); },
      pollenEmpty: (e) => puffs(5, e.x, e.y, 60, '#b8b0a0', 9),
      transformed: transform,
      playerHurt: (e) => { hurt = 1; shake = Math.max(shake, 9); stars(5, e.x, e.y, 160, '#ff7a5a'); burst(e.amount > 1 ? 6 : 3, e.x, e.y, 110, () => ({ kind: 'heart', size: between(5, 8), life: 0.9, fall: 90 })); },
      playerDied: (e) => { hurt = 1; puffs(14, e.x, e.y, 100, '#6a5a50'); petalBurst(8, e.x, e.y, 120, ['#f6b81f']); },
      dash: (e) => { puffs(6, e.x, e.y, 80, '#ffffff', 12); ring(e.x, e.y, 6, 30, '#fff8d0', 0.25, 3); },
      gather: (e) => {
        for (let i = 0; i < 4; i++) add({ kind: 'homing', x: e.x + between(-18, 18), y: e.y + between(-18, 18), size: between(4, 7), color: '#ffdc40', life: 0.45 });
      },
      pickup: (e) => { dots(14, e.x, e.y, 130, '#ffc020', 9); ring(e.x, e.y, 6, 36, '#ffe080', 0.35); },
      zombieAlert: (e) => add({ kind: 'alert', x: e.x, y: e.y - 34, vy: -18, color: '#ffd23a', size: 20, life: 0.8 }),
      zombieAttack: attack,
      resinSplash: (e) => {
        const splash = { resin: ['#7a9a20', '#c8ff40'], honeyShot: ['#e09a1a', '#ffd860'] }[e.kind];
        if (!splash) throw new Error('Unbekanntes Geschoss im Ereignis resinSplash: ' + e.kind);
        puffs(6, e.x, e.y, 90, splash[0], 11);
        dots(10, e.x, e.y, 130, splash[1], 7, 0.45);
      },
      sporePulse: (e) => puffs(10, e.x, e.y, 110, '#8a4aa8', 20),
      interact: (e) => dots(7, e.x, e.y, 70, '#fff0a0', 7),
      helperHurt: (e) => stars(4, e.x, e.y, 120, '#8ac8ff'),
      helperDazed: (e) => { puffs(6, e.x, e.y, 60, '#8aa8c8'); stars(5, e.x, e.y, 100, '#8ac8ff'); },
      helperRecovered: (e) => { ring(e.x, e.y, 6, 44, '#8ad8ff', 0.5); dots(12, e.x, e.y, 90, '#a0e0ff'); },
      helperSting: (e) => { stars(4, e.x, e.y, 150, '#bfe4ff'); ring(e.x, e.y, 4, 24, '#8ad0ff', 0.18, 3); },
      helperJoined: (e) => { ring(e.x, e.y, 10, 90, '#8ad8ff', 0.8, 6); petalBurst(20, e.x, e.y, 170, ['#3d8ae8', '#8ac8ff', '#ffe25a']); },
      helperBark: () => {},
      ability,
      abilityBlocked: (e) => puffs(e.reason === 'pollen' ? 5 : 3, e.x, e.y, 60, '#b8b0a0', 9),
      shieldHit: (e) => { shards(12, e.x, e.y, 260, ['#c8702c', '#8a3c1a', '#ffb868']); ring(e.x, e.y, 14, 56, '#ffc070', 0.35, 6); shakeBy(5); },
      armorHit: (e) => {
        const z = zombieById(e.zombieId), p = world.player, a = Math.atan2(p.y - e.y, p.x - e.x), r = z ? z.r : 20;
        const x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r;
        sparks(9, x, y, a, '#fff6d0');
        add({ kind: 'clang', x: e.x, y: e.y, rot: a, size: r + 12, life: 0.24 });
        shakeBy(2);
      },
      shellUp: (e) => { ring(e.x, e.y, 34, 14, '#e8f0ff', 0.25, 4); puffs(5, e.x, e.y, 70, '#d8d0c0', 10); },
      burrow: (e) => { shards(14, e.x, e.y, 170, SOIL, 10); puffs(7, e.x, e.y, 80, '#8a6a48', 16); },
      erupt: (e) => { shards(26, e.x, e.y, 330, SOIL, 13); puffs(12, e.x, e.y, 150, '#8a6a48', 24); ring(e.x, e.y, 12, e.radius, '#ffe0a8', 0.35, 8); shakeBy(8); },
      leapLand: (e) => { ring(e.x, e.y, 8, e.radius * 1.15, '#d8f4ff', 0.4, 7); ring(e.x, e.y, 4, e.radius * 0.7, '#ffffff', 0.3, 3); dots(16, e.x, e.y, 210, '#bfe8ff', 8, 0.45); shakeBy(6); },
      flash: (e) => { flash(e.x, e.y, e.radius * 1.5, '#f0ff90', 0.4); ring(e.x, e.y, 10, e.radius, '#fdffd0', 0.32, 9); stars(12, e.x, e.y, e.radius * 2.4, '#f8ffb0'); shakeBy(5); },
      tended: (e) => { ring(e.x, e.y, 8, 48, '#d890ff', 0.5, 5); burst(7, e.x, e.y, 80, () => ({ kind: 'plus', color: '#e8b0ff', size: between(6, 10), life: between(0.6, 1), fall: -70 })); },
      pollenDrained: (e) => { dots(12, e.x, e.y, 150, '#ffd030', 8, 0.6); puffs(3, e.x, e.y, 50, '#c8b060', 10); shakeBy(3); },
      summoned: (e) => { const [resin, shine] = bossColor(summonerOf(e.zombieType)); ring(e.x, e.y, 20, 190, resin, 0.7, 9); puffs(18, e.x, e.y, 230, shine, 24); shakeBy(6); },
      bossAwakes: (e) => { const [resin, shine] = bossColor(e.bossType); ring(e.x, e.y, 20, 360, resin, 1.1, 14); puffs(26, e.x, e.y, 260, shine, 30); shards(24, e.x, e.y, 380, ['#8a9a20', '#c8d850', '#5a6a14'], 15); dots(26, e.x, e.y, 320, resin, 10, 1.1); shake = 12; },
      bossPhase: (e) => { const [resin, shine, rage] = bossColor(e.bossType); ring(e.x, e.y, 20, 320, e.phase === 3 ? rage : resin, 0.9, 14); flash(e.x, e.y, 200, shine, 0.6); puffs(30, e.x, e.y, 320, shine, 34); shake = 14; },
      junaRescue: (e) => {
        flash(e.x, e.y, 170, '#8ad0ff', 0.8);
        ring(e.x, e.y, 10, 130, '#8ad8ff', 0.8, 9);
        burst(10, e.x, e.y, 150, () => ({ kind: 'heart', size: between(6, 11), life: between(0.8, 1.3), fall: -40 }));
        petalBurst(14, e.x, e.y, 190, ['#3d8ae8', '#8ac8ff', '#ffe25a']);
      },
      exitOpened: (e) => { add({ kind: 'flash', x: e.x, y: e.y, size: 180, life: 1.2, color: '#fff0a0' }); dots(30, e.x, e.y, 180, '#ffe870', 9, 1.2); },
      exitEntered: (e) => dots(20, e.x, e.y, 120, '#fff8c0', 10, 0.8),
      won: () => {
        for (let i = 0; i < 90; i++) add({ kind: 'petal', x: between(left, left + viewW), y: between(top - viewH * 0.5, top + viewH * 0.4), vx: between(-30, 30), vy: between(30, 110), color: pick(['#ff8ab0', '#fff0f8', '#ffd83a', '#a888f0']), size: between(9, 15), spin: between(-4, 4), life: between(2.2, 3.6), drag: 0, fall: 20 });
      },
      lost: () => {},
    };

    function drawParticle(p) {
      const t = p.age / p.life, fade = 1 - t;
      switch (p.kind) {
        case 'dot': glow(g, p.x, p.y, p.size * (0.5 + fade), p.color, fade * 1.4); break;
        case 'flash': glow(g, p.x, p.y, p.size * (0.5 + t * 0.6), p.color, fade); break;
        case 'puff': glow(g, p.x, p.y, p.size * (0.7 + t), p.color, fade * 0.75, false); break;
        case 'star': g.globalAlpha = Math.min(1, fade * 2); star(g, p.x, p.y, p.size, p.color, p.rot); break;
        case 'petal': g.globalAlpha = Math.min(1, fade * 2.5); leaf(g, p.x, p.y, p.rot, p.size * (0.6 + 0.4 * Math.abs(Math.cos(p.age * 7 + p.rot))), p.size * 0.42, p.color, false); break;
        case 'ring':
          g.globalAlpha = fade;
          g.strokeStyle = p.color;
          g.lineWidth = p.width * fade + 1;
          g.beginPath();
          g.arc(p.x, p.y, p.from + (p.size - p.from) * (1 - fade * fade), 0, TAU);
          g.stroke();
          break;
        case 'swirl': {
          const d = p.from + p.reach * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62), a = p.rot + p.age * 7;
          const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d * 0.85 - t * 14;
          glow(g, x, y, p.size, p.color, Math.min(1, fade * 1.3));
          ellipse(g, x, y, p.size * 0.22 * fade, p.size * 0.22 * fade, '#fffbe0');
          break;
        }
        case 'vine': {
          const grow = Math.min(1, t * 2.6);
          g.globalAlpha = Math.min(1, fade * 2.5);
          g.save();
          g.translate(p.x, p.y);
          g.rotate(p.rot);
          // Die Ranke rollt sich zur Spitze hin ein.
          const at = (u) => [p.size * u * (1 - 0.25 * u), Math.sin(u * u * Math.PI * 1.5) * 22 * p.bend];
          g.lineCap = 'round';
          g.beginPath();
          for (let u = 0; u <= grow; u += 0.08) g.lineTo(...at(u));
          // Dunkler Saum, damit die Ranke auch auf heller Wiese steht.
          g.strokeStyle = '#1f5a18';
          g.lineWidth = 6;
          g.stroke();
          g.strokeStyle = '#8ada4a';
          g.lineWidth = 3;
          g.stroke();
          for (let u = 0.3, i = 0; u < grow; u += 0.25, i++) leaf(g, ...at(u), (i % 2 ? 1 : -1) * 1.1, 13, 5.5, '#a4e060');
          if (grow >= 1) {
            const [x, y] = at(1);
            for (let k = 0; k < 5; k++) ellipse(g, x + Math.cos(k * 1.256) * 3.6, y + Math.sin(k * 1.256) * 3.6, 3.2, 3.2, '#ffd8ee');
            ellipse(g, x, y, 2.4, 2.4, '#ffd020');
          }
          g.restore();
          break;
        }
        case 'swoosh':
          g.lineCap = 'round';
          for (const [w, c, d] of [[9, p.color, 1], [3.5, '#ffffff', 1.02]]) {
            g.globalAlpha = fade;
            g.strokeStyle = c;
            g.lineWidth = w * fade + 1;
            g.beginPath();
            g.arc(p.x, p.y, p.size * d * (0.8 + t * 0.4), p.rot - 0.85, p.rot - 0.85 + 1.7 * Math.min(1, t * 2.4));
            g.stroke();
          }
          break;
        case 'heart': {
          g.globalAlpha = fade;
          const r = p.size;
          g.beginPath();
          g.moveTo(p.x, p.y + r);
          g.bezierCurveTo(p.x - r * 1.8, p.y - r * 0.3, p.x - r * 0.6, p.y - r * 1.5, p.x, p.y - r * 0.4);
          g.bezierCurveTo(p.x + r * 0.6, p.y - r * 1.5, p.x + r * 1.8, p.y - r * 0.3, p.x, p.y + r);
          g.fillStyle = '#ff5248';
          g.fill();
          break;
        }
        case 'shard': {
          g.globalAlpha = Math.min(1, fade * 2);
          const r = p.size * 0.5, c = Math.cos(p.rot) * r, d = Math.sin(p.rot) * r;
          g.beginPath();
          g.moveTo(p.x + c * 1.4, p.y + d * 1.4);
          g.lineTo(p.x - d, p.y + c);
          g.lineTo(p.x - c, p.y - d);
          g.lineTo(p.x + d * 0.8, p.y - c * 0.8);
          g.fillStyle = p.color;
          g.fill();
          break;
        }
        case 'spark':
          g.globalAlpha = fade;
          g.strokeStyle = p.color;
          g.lineWidth = 3 * fade + 0.5;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x - Math.cos(p.rot) * p.size * fade, p.y - Math.sin(p.rot) * p.size * fade);
          g.stroke();
          break;
        // Der Stich prallt ab: kurzer heller Bogen auf der getroffenen Seite.
        case 'clang':
          g.globalAlpha = fade;
          g.strokeStyle = '#ffffff';
          g.lineWidth = 6 * fade + 1;
          g.lineCap = 'round';
          g.beginPath();
          g.arc(p.x, p.y, p.size + t * 7, p.rot - 0.8, p.rot + 0.8);
          g.stroke();
          break;
        case 'plus':
          g.globalAlpha = Math.min(1, fade * 2);
          g.fillStyle = p.color;
          g.fillRect(p.x - p.size / 2, p.y - p.size / 6, p.size, p.size / 3);
          g.fillRect(p.x - p.size / 6, p.y - p.size / 2, p.size / 3, p.size);
          break;
        case 'alert': g.globalAlpha = Math.min(1, fade * 2.5); mark(p.x, p.y, p.size, p.color); break;
        case 'homing': {
          const k = t * t;
          glow(g, p.x + (world.player.x - p.x) * k, p.y + (world.player.y - p.y) * k, p.size * 1.6, p.color, 1);
          break;
        }
        default: throw new Error('Unbekannte Partikelart: ' + p.kind);
      }
      g.globalAlpha = 1;
    }

    function updateParticles(dt) {
      particles = particles.filter((p) => (p.age += dt) < p.life);
      for (const p of particles) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy = p.vy * k + p.fall * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
    }

    function mark(x, y, size, color) {
      g.font = `900 ${size}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.lineWidth = size * 0.28;
      g.strokeStyle = '#3a1408';
      g.strokeText('!', x, y);
      g.fillStyle = color;
      g.fillText('!', x, y);
    }

    /* ---------------- Weltbestandteile ---------------- */

    function drawGround(ox, oy) {
      // 1, außer kurz nach einer Größenänderung: dann ist der Boden noch in der alten Auflösung gebacken.
      const stretch = (s * dpr) / groundRes;
      const sx = Math.max(0, ox), sy = Math.max(0, oy);
      const sw = Math.min(ground.width * stretch, ox + canvas.width) - sx, sh = Math.min(ground.height * stretch, oy + canvas.height) - sy;
      g.drawImage(ground, sx / stretch, sy / stretch, sw / stretch, sh / stretch, sx - ox, sy - oy, sw, sh);
    }

    // Weg entlang eines Bachs: zu jedem Stützpunkt die Strecke ab der Quelle.
    function measure({ points, halfWidth, flow }) {
      const marks = [0];
      for (let i = 1; i < points.length; i++) marks.push(marks[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
      return { points, halfWidth, flow, marks, length: marks.at(-1) };
    }

    // Ort auf einem Bach: Strecke ab der Quelle und seitlicher Versatz -1..1.
    function placeOn({ points, halfWidth, marks }, distance, side) {
      const i = marks.findIndex((mark) => mark > distance);
      const a = points[i - 1], b = points[i], len = marks[i] - marks[i - 1];
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, along = distance - marks[i - 1], off = side * halfWidth;
      return { x: a.x + ux * along - uy * off, y: a.y + uy * along + ux * off, ux, uy };
    }

    // Kurze Wellenkämme ziehen mit der Strömung, reißendes Wasser zieht längere.
    function drawCurrent(stream) {
      const long = 9 + stream.flow * 0.22, gap = 46 - Math.min(16, stream.flow * 0.2);
      for (let n = 0; n * gap < stream.length; n++) {
        const { x, y, ux, uy } = placeOn(stream, (n * gap + time * (16 + stream.flow)) % stream.length, Math.sin(n * 7.3) * 0.72);
        if (!visible(x, y, 30)) continue;
        g.strokeStyle = 'rgba(225,250,255,' + (0.22 + 0.25 * Math.sin(time * 2 + n * 3)).toFixed(2) + ')';
        g.beginPath();
        g.moveTo(x - ux * long, y - uy * long);
        g.quadraticCurveTo(x - uy * 4, y + ux * 4, x + ux * long, y + uy * long);
        g.stroke();
      }
    }

    // Jeder Ring wächst und vergeht; turn springt danach, damit der nächste woanders beginnt.
    function rippleBeat(n) {
      const beat = time * 0.32 + n * 0.37;
      return { age: beat % 1, turn: Math.floor(beat) * 2.4 + n * 2 };
    }
    function drawRipple(x, y, age, r) {
      if (!visible(x, y, r)) return;
      g.strokeStyle = 'rgba(225,245,255,' + (0.42 * (1 - age)).toFixed(2) + ')';
      g.beginPath();
      g.ellipse(x, y, 4 + age * r, 3 + age * r * 0.8, 0, 0, TAU);
      g.stroke();
    }

    function drawWaterMotion() {
      g.lineCap = 'round';
      g.lineWidth = 2;
      for (const stream of streams) if (stream.flow > 0) drawCurrent(stream);
      // Auf stehendem Wasser laufen Ringe.
      for (const stream of streams)
        if (stream.flow === 0) for (let n = 0; n * 170 < stream.length; n++) {
          const beat = rippleBeat(n), { x, y } = placeOn(stream, n * 170, Math.sin(beat.turn) * 0.6);
          drawRipple(x, y, beat.age, 34);
        }
      pools.forEach((pool, p) => {
        for (let i = 0; i < 3; i++) {
          const { age, turn } = rippleBeat(p * 3 + i);
          drawRipple(pool.x + Math.cos(turn) * pool.r * 0.5, pool.y + Math.sin(turn) * pool.r * 0.45, age, pool.r * 0.32);
        }
      });
      if (light.glitter) drawGlitter(light.glitter);
    }

    // Vierzackige Funken blitzen auf den Wellen auf, jeder in seinem eigenen Takt.
    function drawGlitter(density) {
      g.fillStyle = '#ffffff';
      const twinkle = (x, y, n) => {
        const k = Math.sin(time * 2.6 + n * 5.7);
        if (k < 0.55 || !visible(x, y, 10)) return;
        const r = (k - 0.55) * 20;
        g.globalAlpha = Math.min(1, (k - 0.55) * 3);
        g.beginPath();
        for (let i = 0; i < 8; i++) g.lineTo(x + Math.cos(i * 0.7854) * (i % 2 ? r * 0.16 : r), y + Math.sin(i * 0.7854) * (i % 2 ? r * 0.16 : r));
        g.fill();
      };
      for (const stream of streams)
        for (let n = 0, gap = 24 / density; n * gap < stream.length; n++) {
          const { x, y } = placeOn(stream, n * gap, Math.sin(n * 12.9) * 0.85);
          twinkle(x, y, n);
        }
      for (const pool of pools)
        for (let n = 0; n < (pool.r / 5) * density; n++) {
          const d = pool.r * 0.86 * Math.sqrt((n * 0.618) % 1);
          twinkle(pool.x + Math.cos(n * 2.4) * d, pool.y + Math.sin(n * 2.4) * d, n);
        }
      g.globalAlpha = 1;
    }

    function drawHazard(h) {
      if (h.kind !== 'sporeRing') throw new Error('Unbekannte Gefahr: ' + h.kind);
      const pulse = 0.5 + 0.5 * Math.sin(time * 12);
      if (h.warn) {
        ellipse(g, h.x, h.y, h.maxR, h.maxR, `rgba(150,60,200,${0.07 + pulse * 0.07})`);
        g.setLineDash([14, 12]);
        g.lineDashOffset = -time * 40;
        g.strokeStyle = `rgba(225,130,255,${0.6 + pulse * 0.4})`;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(h.x, h.y, h.maxR, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        return;
      }
      for (const [w, c] of [[26, 'rgba(130,40,170,.35)'], [12, 'rgba(190,80,230,.8)'], [4, '#e8ff80']]) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.arc(h.x, h.y, h.r, 0, TAU);
        g.stroke();
      }
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * TAU + time * 0.8, d = h.r + Math.sin(time * 9 + i * 2) * 8;
        ellipse(g, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 4.5, 4.5, i % 2 ? '#d8ff60' : '#c060e8');
      }
    }

    /* ---------------- Ankündigungen ---------------- */

    // Farben als [Fläche, Füllung, Rand]
    const DANGER = ['rgba(255,60,30,.2)', 'rgba(255,70,30,.48)', '#ff4a28'];
    const THEFT = ['rgba(255,200,30,.22)', 'rgba(255,190,30,.5)', '#ffc020'];
    const LIGHTNING = ['rgba(240,255,90,.2)', 'rgba(250,255,140,.45)', '#f4ff5a'];
    const CALL = ['rgba(190,90,240,.12)', 'rgba(190,90,240,.24)', '#d080ff'];

    // Umriss zeigt die Gefahrenzone, die Füllung die verstrichene Zeit. area und filled zeichnen je einen Pfad.
    function paintDanger(k, area, filled, [soft, hard, edge] = DANGER) {
      const late = k > 0.75 && Math.sin(time * 40) > 0;
      const shape = (path) => {
        g.beginPath();
        path();
        g.closePath();
      };
      shape(area);
      g.fillStyle = soft;
      g.fill();
      shape(filled);
      g.fillStyle = late ? 'rgba(255,230,120,.7)' : hard;
      g.fill();
      shape(area);
      // Dunkler Saum, damit die Zone auch auf hellem Kies und im Mondlicht steht.
      g.strokeStyle = 'rgba(50,10,0,.4)';
      g.lineWidth = 5;
      g.stroke();
      g.strokeStyle = late ? '#fff0a0' : edge;
      g.lineWidth = 2.5;
      g.stroke();
    }

    const sector = (reach) => () => { g.moveTo(0, 0); g.arc(0, 0, reach, -0.75, 0.75); };
    const disk = (reach) => () => g.arc(0, 0, reach, 0, TAU);

    // Pfeile laufen die Bahn entlang.
    function chevrons(from, to, half, speed, gap) {
      g.strokeStyle = 'rgba(255,240,180,.85)';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      for (let x = from + ((time * speed) % gap); x < to; x += gap) {
        g.moveTo(x, -half);
        g.lineTo(x + half * 0.9, 0);
        g.lineTo(x, half);
      }
      g.stroke();
    }

    // Risse im Boden wachsen mit k.
    function groundCracks(reach, k) {
      g.strokeStyle = 'rgba(40,20,6,.85)';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698 + 0.2, len = reach * k * (0.75 + 0.25 * Math.sin(i * 5));
        g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
        g.lineTo(Math.cos(a + 0.16) * len * 0.5, Math.sin(a + 0.16) * len * 0.5);
        g.lineTo(Math.cos(a - 0.05) * len, Math.sin(a - 0.05) * len);
      }
      g.stroke();
    }

    // Gezeichnet wird im System des Angreifers, x zeigt in Angriffsrichtung.
    // Bei leap und erupt liegt der Ursprung am angekündigten Ort.
    const telegraphs = {
      bite: (z, k) => paintDanger(k, sector(z.reach), sector(z.reach * k)),
      drain: (z, k) => paintDanger(k, sector(z.reach), sector(z.reach * k), THEFT),
      combo(z, k) {
        paintDanger(k, sector(z.reach), sector(z.reach * k));
        // Drei Bögen: Es folgen drei Stiche.
        g.lineCap = 'round';
        g.lineWidth = 4;
        for (let i = 1; i <= 3; i++) {
          g.strokeStyle = k * 3 > i - 0.4 ? '#ffffff' : 'rgba(255,240,200,.45)';
          g.beginPath();
          g.arc(0, 0, z.reach * (0.4 + i * 0.17), -0.4, 0.4);
          g.stroke();
        }
      },
      charge(z, k) {
        const r = z.r, lane = (len) => () => { g.moveTo(0, -r); g.lineTo(len, -r); g.lineTo(len + r, 0); g.lineTo(len, r); g.lineTo(0, r); };
        paintDanger(k, lane(z.reach), lane(z.reach * k));
        chevrons(40, z.reach - 20, r * 0.5, 160, 60);
      },
      // Schmaler und viel länger als der Rammstoß, die Pfeile rasen.
      dart(z, k) {
        const r = z.r, lane = (len) => () => { g.moveTo(0, -r); g.lineTo(len, -r * 0.8); g.lineTo(len + r * 2, 0); g.lineTo(len, r * 0.8); g.lineTo(0, r); };
        paintDanger(k, lane(z.reach), lane(z.reach * k));
        chevrons(30, z.reach, r * 0.45, 620, 88);
      },
      spit(z, k) {
        const r = z.r, late = k > 0.75 && Math.sin(time * 40) > 0;
        for (const off of z.fan) {
          g.save();
          g.rotate(off);
          g.setLineDash([12, 10]);
          g.lineDashOffset = -time * 90;
          g.strokeStyle = 'rgba(40,20,0,.45)';
          g.lineWidth = 7;
          g.beginPath();
          g.moveTo(r, 0);
          g.lineTo(z.reach, 0);
          g.stroke();
          g.strokeStyle = late ? '#ffffff' : '#d8ff40';
          g.lineWidth = 3.5;
          g.stroke();
          g.setLineDash([]);
          glow(g, r * 1.4, 0, 8 + 20 * k, '#c8ff30', 1);
          ellipse(g, r * 1.4, 0, 3 + 6 * k, 3 + 6 * k, '#e8ff70');
          g.restore();
        }
      },
      burst: (z, k) => paintDanger(k, disk(z.reach), disk(z.reach * k)),
      // Ein Ring zieht sich um die Landestelle zusammen.
      leap(z, k) {
        paintDanger(k, disk(z.reach), disk(z.reach * k));
        g.strokeStyle = 'rgba(230,248,255,.9)';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, 0, z.reach * (1.9 - 0.9 * k), 0, TAU);
        g.stroke();
        ellipse(g, 0, 0, z.r * 0.9 * k, z.r * 0.6 * k, 'rgba(20,20,10,.35)');
      },
      erupt(z, k) {
        const shake = Math.sin(time * 60) * 2 * k;
        g.translate(shake, 0);
        paintDanger(k, disk(z.reach), disk(z.reach * k), ['rgba(120,70,30,.35)', DANGER[1], DANGER[2]]);
        groundCracks(z.reach * 0.95, k);
      },
      // Strahlen sammeln sich nach innen, dann blitzt es.
      flash(z, k) {
        paintDanger(k, disk(z.reach), disk(z.reach * k), LIGHTNING);
        g.strokeStyle = 'rgba(255,255,220,.75)';
        g.lineWidth = 2.5;
        g.lineCap = 'round';
        g.beginPath();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU + time * 1.4, d = z.reach * (1 - ((time * 1.8 + i * 0.37) % 1) * 0.75);
          g.moveTo(Math.cos(a) * d, Math.sin(a) * d);
          g.lineTo(Math.cos(a) * (d - 12), Math.sin(a) * (d - 12));
        }
        g.stroke();
        glow(g, 0, 0, z.r * (1.5 + k * 2), '#f0ff80', 0.35 + k * 0.5);
      },
      // Ruft Gefolge: ungefährlich, deshalb violett statt rot.
      summon(z, k) {
        paintDanger(0, disk(z.reach), disk(z.reach * k), CALL);
        g.strokeStyle = '#f0c8ff';
        g.lineWidth = 3;
        for (let i = 0; i < 3; i++) {
          const u = (time * 0.9 + i / 3) % 1;
          g.globalAlpha = 1 - u;
          g.beginPath();
          g.arc(0, 0, z.r + (z.reach * 1.5 - z.r) * u, 0, TAU);
          g.stroke();
        }
        g.globalAlpha = 1;
      },
      // Die Amme weckt: ein Band zum Gelähmten, an dem sich das Kreuz füllt.
      tend(z, k) {
        const patient = zombieById(z.patientId);
        if (!patient) return;
        const len = Math.hypot(patient.x - z.x, patient.y - z.y);
        g.rotate(Math.atan2(patient.y - z.y, patient.x - z.x) - z.attackAngle);
        g.strokeStyle = 'rgba(226,150,255,.85)';
        g.lineWidth = 3 + 3 * k;
        g.setLineDash([4, 11]);
        g.lineCap = 'round';
        g.lineDashOffset = -time * 80;
        g.beginPath();
        g.moveTo(z.r, 0);
        g.lineTo(len, 0);
        g.stroke();
        g.setLineDash([]);
        glow(g, len, 0, patient.r * (1.6 + k), '#d880ff', 0.3 + 0.4 * k);
      },
    };

    function drawTelegraph(z) {
      const draw = telegraphs[z.attackKind];
      if (!draw) throw new Error('Unbekannte Angriffsart: ' + z.attackKind);
      g.save();
      if (z.targetX === null) {
        g.translate(z.x, z.y);
        g.rotate(z.attackAngle);
      } else g.translate(z.targetX, z.targetY);
      draw(z, z.airborne ? 1 : Math.min(1, z.stateT));
      g.restore();
    }

    function drawCloud(c) {
      const spore = c.kind === 'spore';
      if (!spore && c.kind !== 'pollen') throw new Error('Unbekannte Wolke: ' + c.kind);
      // Eine Sporenwolke schadet erst nach der Vorwarnzeit, bis dahin bleibt sie blass.
      const arming = spore && c.t * BG.config.spore.life < BG.config.spore.arm;
      const alpha = Math.min(1, c.t * 8) * Math.min(1, (1 - c.t) * 2.5) * (arming ? 0.45 : 1);
      glow(g, c.x, c.y, c.r * 1.2, spore ? '#7a2a9a' : '#ffd030', alpha * 0.4, false);
      g.globalAlpha = alpha;
      g.strokeStyle = spore ? 'rgba(230,150,255,.7)' : 'rgba(255,240,150,.7)';
      g.lineWidth = 2;
      g.setLineDash([6, 10]);
      g.lineDashOffset = time * 30;
      g.beginPath();
      g.arc(c.x, c.y, c.r, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      for (let i = 0; i < 28; i++) {
        const a = i * 2.39996 + time * (spore ? -0.7 : 0.9) * (1 + (i % 3) * 0.3), d = c.r * Math.sqrt((i + 0.5) / 28) * (0.9 + Math.sin(time * 3 + i) * 0.1);
        const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
        if (i % 5 === 0) glow(g, x, y, 12, spore ? '#c050e0' : '#ffc820', alpha * 0.55);
        else ellipse(g, x, y, 2 + (i % 3), 2 + (i % 3), spore ? (i % 2 ? '#d8f060' : '#b060d8') : (i % 2 ? '#fff6b0' : '#ffc820'));
      }
      g.globalAlpha = 1;
    }

    const projectileColors = {
      resin: { glow: '#b8f020', trail: 'rgba(120,150,20,.7)', rim: '#3a4a08', core: '#c8f030' },
      honeyShot: { glow: '#ffc030', trail: 'rgba(230,150,20,.7)', rim: '#7a4206', core: '#ffc428' },
    };
    function drawProjectile(p) {
      const c = projectileColors[p.kind];
      if (!c) throw new Error('Unbekanntes Geschoss: ' + p.kind);
      const a = Math.atan2(p.vy, p.vx);
      glow(g, p.x, p.y, p.r * 4, c.glow, 0.8);
      for (let i = 4; i >= 1; i--) ellipse(g, p.x - Math.cos(a) * i * p.r * 0.9, p.y - Math.sin(a) * i * p.r * 0.9, p.r * (1 - i * 0.17), p.r * (1 - i * 0.17), c.trail);
      ellipse(g, p.x, p.y, p.r * 1.35, p.r * 1.05, c.rim, a);
      ellipse(g, p.x, p.y, p.r * 1.1, p.r * 0.85, c.core, a);
      ellipse(g, p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.3, p.r * 0.25, '#ffffe0');
    }

    function drawPickup(p) {
      if (p.kind !== 'honey') throw new Error('Unbekannter Fund: ' + p.kind);
      const y = p.y + Math.sin(time * 4 + p.x) * 3, r = p.r;
      ellipse(g, p.x, p.y + r * 1.4, r * 0.8, r * 0.3, 'rgba(20,20,0,.3)');
      glow(g, p.x, y, r * 3.2, '#ffc030', 0.6 + Math.sin(time * 5) * 0.2);
      g.beginPath();
      g.moveTo(p.x, y - r * 1.5);
      g.bezierCurveTo(p.x + r * 0.3, y - r * 0.7, p.x + r, y - r * 0.2, p.x + r, y + r * 0.2);
      g.arc(p.x, y + r * 0.2, r, 0, Math.PI);
      g.bezierCurveTo(p.x - r, y - r * 0.2, p.x - r * 0.3, y - r * 0.7, p.x, y - r * 1.5);
      g.fillStyle = '#ffb414';
      g.fill();
      g.strokeStyle = '#7a4206';
      g.lineWidth = 2;
      g.stroke();
      ellipse(g, p.x - r * 0.35, y, r * 0.22, r * 0.38, '#fff6c8', 0.4);
    }

    function sparkle(x, y) {
      g.fillStyle = '#fffbc0';
      g.fillRect(x - 3, y - 1, 6, 2);
      g.fillRect(x - 1, y - 3, 2, 6);
    }

    // Volle Blumen funkeln, leere liegen matt da.
    function drawFlower(f) {
      if (f.pollen < 0.15) return ellipse(g, f.x, f.y, f.r * 1.3, f.r * 1.2, 'rgba(50,45,20,.35)');
      for (let i = 0; i < Math.ceil(f.pollen * 3); i++) {
        const a = time * 1.6 + i * 2.1 + f.y;
        sparkle(f.x + Math.cos(a) * f.r, f.y + Math.sin(a * 1.3) * f.r * 0.7 - 5);
      }
    }

    function drawPlantEntry(p) {
      if (p.growth < 1) {
        glow(g, p.x, p.y, 62 * plantScale(p), '#ffe860', 0.55 * (1 - p.growth));
        art.drawPlant(g, { x: p.x, y: p.y, scale: plantScale(p), species: p.species, growth: p.growth });
      } else if (p.pollen > 0.5) sparkle(p.x + Math.cos(time * 2 + p.x) * 12, p.y + Math.sin(time * 2.6) * 9 - 6);
    }

    function drawExit(e) {
      const r = e.r;
      if (e.open) {
        glow(g, e.x, e.y, r * 3, '#fff0a0', 0.8);
        ellipse(g, e.x, e.y, r * 1.1, r * 1.1, '#fff6c0');
        ellipse(g, e.x, e.y, r * 0.75, r * 0.75, '#bfe8a0');
        for (let i = 0; i < 7; i++) {
          const a = time * 0.4 + (i / 7) * TAU;
          g.beginPath();
          g.moveTo(e.x, e.y);
          g.arc(e.x, e.y, r * 2.6, a, a + 0.22);
          g.fillStyle = 'rgba(255,245,170,.16)';
          g.fill();
        }
      } else ellipse(g, e.x, e.y, r * 1.1, r * 1.1, '#120a04');
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU, d = e.open ? r * 1.35 : r * (i % 2 ? 0.95 : 0.35);
        g.beginPath();
        for (let k = 0; k < 6; k++) g.lineTo(e.x + Math.cos(a) * d + Math.cos((k / 6) * TAU) * r * 0.42, e.y + Math.sin(a) * d + Math.sin((k / 6) * TAU) * r * 0.42);
        g.closePath();
        g.fillStyle = i % 2 ? '#8a5a1c' : '#a8701e';
        g.fill();
        g.strokeStyle = '#e8b050';
        g.lineWidth = 2;
        g.stroke();
      }
    }

    function drawLetter(n) {
      const y = n.y + Math.sin(time * 2.4) * 4;
      glow(g, n.x, y, 58, '#ffd860', 0.75);
      g.save();
      g.translate(n.x, y);
      g.rotate(-0.18 + Math.sin(time * 1.3) * 0.06);
      leaf(g, -22, 0, 0, 46, 17, '#7fae3c');
      g.fillStyle = '#fff3cc';
      g.strokeStyle = '#8a6418';
      g.lineWidth = 1.5;
      g.beginPath();
      g.roundRect(-14, -10, 28, 20, 3);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(-14, -10);
      g.lineTo(0, 2);
      g.lineTo(14, -10);
      g.stroke();
      ellipse(g, 0, 2, 5, 5, '#d8385a');
      g.restore();
      g.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        g.strokeStyle = `rgba(255,230,150,${0.55 + 0.3 * Math.sin(time * 3 + i)})`;
        g.beginPath();
        g.moveTo(n.x + i * 11, y - 15);
        for (let k = 1; k <= 5; k++) g.lineTo(n.x + i * 14 + Math.sin(k + time * 3 + i) * 5, y - 15 - k * 7);
        g.stroke();
      }
    }

    function drawNpc(n) {
      if (n.name === 'letter') return drawLetter(n);
      const sway = n.working ? Math.sin(time * 9 + n.id) * 0.3 : Math.sin(time * 1.3 + n.id) * 0.12;
      if (n.working) drawFreshWax(n);
      drawInsect(g, { x: n.x, y: n.y, angle: n.angle + sway, scale: insectScale(n.look, n.r), look: n.look, wingT: time + n.id * 0.13 });
    }

    // Goldene Krümel vor dem Kopf: Hier entsteht gerade eine Wabe.
    function drawFreshWax(n) {
      const x = n.x + Math.cos(n.angle) * 24, y = n.y + Math.sin(n.angle) * 24;
      glow(g, x, y, 24 + Math.sin(time * 6 + n.id) * 5, '#ffe070', 0.7);
      for (let i = 0; i < 5; i++) {
        const t = (time * 1.3 + i / 5) % 1, a = i * 2.4 + n.id;
        ellipse(g, x + Math.cos(a) * 22 * t, y + Math.sin(a) * 22 * t, 3 * (1 - t), 3 * (1 - t), '#fff2a8');
      }
    }

    function drawBubble(x, y, text, color) {
      g.fillStyle = '#fff8e4';
      g.strokeStyle = '#5a3a10';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(x - 13, y - 13, 26, 24, 8);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(x - 5, y + 11);
      g.lineTo(x, y + 17);
      g.lineTo(x + 5, y + 11);
      g.fill();
      g.fillStyle = color;
      g.font = '900 16px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, x, y);
    }

    function drawZombie(z) {
      noteFading(z);
      if (z.buried) return drawMound(z);
      if (z.dormant) drawResinPuddle(z);
      const look = 'zombie:' + z.type;
      const lift = z.airborne ? Math.sin(Math.min(1, z.stateT) * Math.PI) * 78 : 0;
      // Verblasst bleibt nur ein Schimmer: Hier ist gerade nichts zu treffen.
      g.globalAlpha = z.faded ? 0.16 + 0.06 * Math.sin(time * 9) : 1;
      drawInsect(g, {
        x: z.x, y: z.y, angle: z.angle + (z.dormant ? Math.sin(time * 6) * 0.08 : 0), scale: insectScale(look, z.r), look,
        wingT: z.dormant ? 0 : time + z.x * 0.003, state: z.state, stateT: z.stateT, overlay: false, shadow: !z.dormant && !z.faded,
        armored: z.armored, shelled: z.shelled, lift,
      });
      g.globalAlpha = 1;
      if (z.dormant && z.boss) drawResinShell(z);
      if (z.faded) return;
      if (z.armored && !z.boss && z.state !== 'wander') drawArmorEdge(z);
      if (z.slow > 0 && z.state !== 'paralyzed') for (let i = 0; i < 4; i++) ellipse(g, z.x + Math.cos(time * 2 + i * 1.6) * z.r, z.y + Math.sin(time * 2 + i * 1.6) * z.r, 3, 3, '#ffd830');
      if (z.boss && !z.dormant) {
        const [, shine, rage] = bossColor(z.type);
        glow(g, z.x, z.y, z.r * (2 + z.phase * 0.5), z.phase === 3 ? rage : shine, 0.18 + 0.06 * z.phase + Math.sin(time * 4) * 0.05);
      }
    }

    // Verschwinden und Auftauchen haben kein eigenes Ereignis.
    function noteFading(z) {
      if (z.faded === faded.has(z.id)) return;
      if (z.faded) faded.add(z.id);
      else faded.delete(z.id);
      puffs(7, z.x, z.y, 70, '#e8f0a0', 15);
      ring(z.x, z.y, z.faded ? z.r * 2 : 4, z.faded ? 4 : z.r * 2.4, '#f4ffb0', 0.3, 4);
    }

    // Schmaler Glanz vor dem Kopf: Von hier prallen Stiche ab.
    function drawArmorEdge(z) {
      g.lineCap = 'round';
      for (const [w, color] of [[5, 'rgba(40,40,70,.28)'], [2, 'rgba(230,238,255,' + (0.5 + 0.2 * Math.sin(time * 5)).toFixed(2) + ')']]) {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.arc(z.x, z.y, z.r * 1.95, z.angle - 0.85, z.angle + 0.85);
        g.stroke();
      }
    }

    // Unterwegs unter der Erde: ein wandernder Hügel mit Krumen und einer Furche dahinter.
    function drawMound(z) {
      const speed = Math.hypot(z.vx, z.vy), a = speed > 5 ? Math.atan2(z.vy, z.vx) : z.angle;
      const back = (d, side = 0) => [z.x - Math.cos(a) * d - Math.sin(a) * side, z.y - Math.sin(a) * d + Math.cos(a) * side];
      if (z.state !== 'windup') for (let i = 5; i >= 1; i--) ellipse(g, ...back(i * 13, Math.sin(i * 2.1 + time * 3) * 3), 13 - i * 1.4, 8 - i * 0.8, 'rgba(72,46,24,' + (0.5 - i * 0.08).toFixed(2) + ')', a);
      ellipse(g, z.x + 2, z.y + 5, 25, 18, 'rgba(30,18,8,.4)');
      ellipse(g, z.x, z.y, 23, 17, '#5a3c22');
      ellipse(g, z.x - 2, z.y - 3, 18, 12, '#80592f');
      ellipse(g, z.x - 5, z.y - 6, 9, 5, '#a87c48');
      for (let i = 0; i < 8; i++) {
        const turn = i * 0.785, hop = Math.abs(Math.sin(time * 13 + i * 1.9)) * 7;
        ellipse(g, z.x + Math.cos(turn) * 22, z.y + Math.sin(turn) * 15 - hop, 4, 3.2, SOIL[i % 4], turn);
      }
    }

    // Im Harz festgeklebt: die Flügel stehen, nur der Körper zappelt.
    function drawResinPuddle(z) {
      const rr = art.rng(5);
      for (const [dx, dy, k] of [[0, 4, 1.9], [-18, 12, 0.9], [20, -6, 0.7]]) {
        ellipse(g, z.x + dx, z.y + dy, z.r * k, z.r * k * 0.72, 'rgba(110,130,20,.8)', rr());
        ellipse(g, z.x + dx - z.r * k * 0.25, z.y + dy - z.r * k * 0.2, z.r * k * 0.45, z.r * k * 0.2, 'rgba(230,255,120,.6)', -0.4);
      }
    }

    // Unter der Harzkuppel sieht man, dass der Endgegner schläft und noch nicht zu stechen ist.
    function drawResinShell({ x, y, r, type }) {
      const breath = 1 + Math.sin(time * 1.6) * 0.02, long = r * (type === 'queen' ? 2.15 : 2.6), high = r * (type === 'queen' ? 1.7 : 2.2);
      ellipse(g, x, y, long * breath, high * breath, 'rgba(120,140,20,.42)');
      ellipse(g, x, y, long * 0.84 * breath, high * 0.82 * breath, 'rgba(190,200,60,.22)');
      ellipse(g, x - long * 0.37, y - high * 0.5, r * 0.6, r * 0.2, 'rgba(250,255,190,.6)', -0.45);
      ellipse(g, x + long * 0.5, y + high * 0.44, r * 0.3, r * 0.12, 'rgba(250,255,190,.35)', -0.45);
    }

    /* ---------------- Nela ---------------- */

    function drawPlayer(p) {
      // Ein Lichtschein hebt Nela von allen anderen Bienen ab.
      glow(g, p.x, p.y, p.r * 3.4, '#fff4a0', 0.3);
      if (p.gathering) glow(g, p.x, p.y, 46 + Math.sin(time * 8) * 6, '#ffd830', 0.45);
      if (p.glide > 0) drawGlideWings(p);
      if (p.ram) drawRam(p);
      // Blinken zeigt die Unverwundbarkeit nach einem Treffer.
      g.globalAlpha = p.invuln > 0 && p.state !== 'dash' && Math.sin(time * 34) < 0 ? 0.45 : 1;
      drawInsect(g, { x: p.x, y: p.y, angle: p.angle, scale: p.r / BEE_R, look: 'nela', wingT: time, state: p.state, stateT: p.stateT, overlay: false });
      g.globalAlpha = 1;
      if (p.shield > 0) drawShield(p);
    }

    // Libellenflug: vier lange Schwingen aus Licht und ein Kielwasser. Kurz vor dem Ende flackern sie.
    function drawGlideWings(p) {
      if (p.glide < 0.6 && Math.sin(time * 30) < 0) return;
      const speed = Math.hypot(p.vx, p.vy);
      g.save();
      g.translate(p.x, p.y);
      if (speed > 60) {
        g.lineCap = 'round';
        g.lineWidth = 3;
        const back = Math.atan2(p.vy, p.vx) + Math.PI;
        for (let i = -2; i <= 2; i++) {
          const len = 40 + 26 * Math.sin(time * 21 + i * 2), ox = -Math.sin(back) * i * 8, oy = Math.cos(back) * i * 8;
          g.strokeStyle = 'rgba(190,248,255,' + (0.5 - Math.abs(i) * 0.12).toFixed(2) + ')';
          g.beginPath();
          g.moveTo(ox + Math.cos(back) * 24, oy + Math.sin(back) * 24);
          g.lineTo(ox + Math.cos(back) * (24 + len), oy + Math.sin(back) * (24 + len));
          g.stroke();
        }
      }
      g.rotate(p.angle);
      const beat = Math.sin(time * 40) * 0.12;
      for (const side of [-1, 1])
        for (const [x, a, len] of [[6, 1.25, 50], [-2, 1.8, 44]]) leaf(g, x, side * 5, side * (a + beat), len, 12, 'rgba(150,240,255,.62)');
      g.restore();
    }

    // Rammstich: ein goldener Keil vor dem Kopf.
    function drawRam(p) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.angle);
      for (const [len, wide, color] of [[58, 30, 'rgba(255,170,40,.45)'], [46, 19, 'rgba(255,220,110,.7)'], [36, 9, 'rgba(255,255,230,.9)']]) {
        g.beginPath();
        g.moveTo(len, 0);
        g.quadraticCurveTo(12, -wide * 0.7, -30, -wide);
        g.quadraticCurveTo(-8, 0, -30, wide);
        g.quadraticCurveTo(12, wide * 0.7, len, 0);
        g.fillStyle = color;
        g.fill();
      }
      g.restore();
    }

    // Käferpanzer: je abfangbarem Treffer ein Paar Deckflügel, die um Nela kreisen. Vor dem Ablauf blinken sie.
    function drawShield(p) {
      if (p.shieldT < 1 && Math.sin(time * 26) < 0) return;
      const plates = p.shield * 2;
      g.lineCap = 'round';
      for (let i = 0; i < plates; i++) {
        const a = time * 1.7 + (i / plates) * TAU, half = (Math.PI / plates) * 0.72;
        for (const [r, w, color] of [[29, 11, '#3a1808'], [29, 8, '#a8501f'], [31, 2.4, '#ffc890']]) {
          g.strokeStyle = color;
          g.lineWidth = w;
          g.beginPath();
          g.arc(p.x, p.y, r, a - half, a + half);
          g.stroke();
        }
      }
      glow(g, p.x, p.y, 44, '#ffa850', 0.22);
    }

    function crownImage(theme, kind, variant, size) {
      const px = Math.round(size * groundRes);
      const key = theme + kind + variant + ':' + px;
      let image = crownCache.get(key);
      if (!image) {
        image = art.canvas(px, px);
        image.getContext('2d').drawImage(art.crownSprite(theme, kind, variant), 0, 0, px, px);
        crownCache.set(key, image);
      }
      return image;
    }

    function drawCrowns() {
      const unders = [world.player, ...world.zombies, ...world.npcs, ...(world.helper ? [world.helper] : [])];
      const k = s * dpr;
      for (const o of world.obstacles) {
        if (!o.crownR || !visible(o.x, o.y, o.crownR * 1.3)) continue;
        const under = (b) => (b.x - o.x) ** 2 + (b.y - o.y) ** 2 < (o.crownR + b.r) ** 2;
        // Die riesige Krone des Ursprungsbaums würde den Endkampf sonst verschlucken.
        const huge = o.crownR > 150;
        const target = under(world.player) ? (huge ? 0.24 : 0.34) : unders.some(under) ? (huge ? 0.24 : 0.5) : 1;
        const known = crownAlpha.get(o.id);
        // Am Ziel einrasten: ein voll deckendes Bild zeichnet sich schneller.
        const alpha = known === undefined || Math.abs(target - known) < 0.02 ? target : known + (target - known) * 0.15;
        crownAlpha.set(o.id, alpha);
        const size = o.crownR * art.CROWN_SPAN;
        const sway = Math.sin(time * 0.9 + o.x) * 2.5;
        const variant = o.seed % 3;
        const sick = o.kind === 'sickTree';
        const healed = sick ? o.healed : 0;
        const place = (theme, kind, strength) => {
          const image = crownImage(theme, kind, variant, size);
          g.save();
          const m = g.getTransform();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.globalAlpha = strength;
          const side = Math.round(size * k);
          g.drawImage(image, Math.round((o.x - size / 2 + sway) * k + m.e), Math.round((o.y - size / 2) * k + m.f), side, side);
          g.restore();
        };
        if (healed < 1) place(world.theme, o.kind, alpha * (1 - healed));
        if (healed > 0) {
          place('meadow', 'tree', alpha * healed);
          for (let i = 0; i < 9; i++) {
            const a = i * 2.4, d = o.crownR * (0.2 + (i % 4) * 0.2);
            art.drawPlant(g, { x: o.x + Math.cos(a) * d + sway, y: o.y + Math.sin(a) * d, scale: 0.6 * healed, species: i % 2 ? 'daisy' : 'rose' });
          }
        }
        if (sick && healed < 1) glow(g, o.x, o.y, o.r * 2 + o.pulseT ** 3 * o.r * 4, '#c050f0', (0.15 + o.pulseT ** 3 * 0.7) * (1 - healed));
      }
    }

    function bar(x, y, w, value, color) {
      g.fillStyle = 'rgba(30,18,8,.75)';
      g.beginPath();
      g.roundRect(x - w / 2 - 2, y - 2, w + 4, 9, 4.5);
      g.fill();
      if (value <= 0) return;
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(x - w / 2, y, w * Math.min(1, value), 5, 2.5);
      g.fill();
    }

    function drawZombieStatus(z) {
      // Das Ausrufezeichen steht dort, wo es gefährlich wird.
      const spot = z.targetX === null || z.state !== 'windup' ? z : { x: z.targetX, y: z.targetY };
      if (z.state === 'windup') mark(spot.x, spot.y - (spot === z ? z.r + 30 : z.reach + 16), 22 + Math.sin(time * 18) * 3, z.attackKind === 'tend' || z.attackKind === 'summon' ? '#eab0ff' : '#ffdc30');
      if (z.buried || z.faded || z.airborne) return;
      if (z.state === 'paralyzed') art.drawStatus(g, { x: z.x, y: z.y, scale: statusScale(z), state: z.state, stateT: z.stateT, wingT: time });
      else if (z.defense < z.maxDefense) bar(z.x, z.y - z.r - 18, Math.max(30, z.r * 2), z.defense / z.maxDefense, z.shelled ? '#c4ccd8' : '#c890ff');
      if (z.shelled) drawShieldSign(z.x, z.y - z.r - 32);
    }

    function drawShieldSign(x, y) {
      g.beginPath();
      g.moveTo(x - 8, y - 8);
      g.lineTo(x + 8, y - 8);
      g.quadraticCurveTo(x + 9, y + 5, x, y + 10);
      g.quadraticCurveTo(x - 9, y + 5, x - 8, y - 8);
      g.fillStyle = '#e4ecf8';
      g.fill();
      g.strokeStyle = '#3a3050';
      g.lineWidth = 2.5;
      g.stroke();
    }

    // Beim Fest stehen alle Geretteten da, dort wären Blasen über jedem Kopf nur Lärm.
    const beckons = (n) => !n.talked && n.name !== 'letter' && n.name !== 'resident' && n.dialogId !== 'guest';

    function drawStatusLayer() {
      for (const z of world.zombies) drawZombieStatus(z);
      const h = world.helper;
      if (h) {
        art.drawStatus(g, { x: h.x, y: h.y, scale: h.r / BEE_R, state: h.state, wingT: time });
        if (h.hp < h.maxHp) bar(h.x, h.y - h.r - 18, 30, h.hp / h.maxHp, '#6ac0ff');
      }
      for (const n of world.npcs) if (beckons(n) && n.id !== world.interactTarget?.id) drawBubble(n.x, n.y - n.r - 30 + Math.sin(time * 3) * 2, '…', '#5a3a10');
      const t = world.interactTarget;
      // Durch den Ausgang fliegt man hindurch, dort gibt es nichts anzusprechen.
      if (t && t.kind !== 'exit') {
        g.strokeStyle = 'rgba(255,248,190,.95)';
        g.lineWidth = 3;
        g.setLineDash([9, 8]);
        g.lineDashOffset = -time * 30;
        g.beginPath();
        const partner = world.npcs.find((n) => n.id === t.id), r = Math.max(32, partner.r * 1.9);
        g.arc(t.x, t.y, r, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        // Mit dem Finger gibt es keine Taste E, dort trägt der Knopf der Hülle die Beschriftung.
        drawBubble(t.x, t.y - r - 26 + Math.sin(time * 4) * 2, touch ? '…' : 'E', '#a85a00');
      }
    }

    /* ---------------- Licht und Wetter ---------------- */

    function drawVeil(ox, oy) {
      const k = s * dpr;
      g.setTransform(1, 0, 0, 1, 0, 0);
      const x = Math.round(world.player.x * k - ox - veil.width / 2), y = Math.round(world.player.y * k - oy - veil.height / 2);
      const sx = Math.max(0, -x), sy = Math.max(0, -y);
      const sw = Math.min(veil.width - sx, canvas.width), sh = Math.min(veil.height - sy, canvas.height);
      g.drawImage(veil, sx, sy, sw, sh, x + sx, y + sy, sw, sh);
      g.setTransform(k, 0, 0, k, -ox, -oy);
    }

    // Was im zerstörten Nest von selbst leuchtet.
    function drawNestLights() {
      for (const o of world.obstacles) if (o.kind === 'combIntact') glow(g, o.x, o.y, o.r * 4, '#ffb830', 0.4 + Math.sin(time * 2) * 0.08);
      for (const n of world.npcs) glow(g, n.x, n.y, 80, '#ffd060', 0.3);
      if (world.exit?.open) glow(g, world.exit.x, world.exit.y, 220, '#fff0a0', 0.5);
    }

    // Kopiert ein Bild in Gerätepixeln an eine Stelle der Welt, ohne es zu skalieren.
    function placeImage(image, x, y, strength) {
      const m = g.getTransform();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = strength;
      g.drawImage(image, Math.round(x * m.a + m.e), Math.round(y * m.d + m.f));
      g.globalAlpha = 1;
      g.setTransform(m);
    }

    // Strahlen stehen fest in der Welt und atmen langsam, als zögen darüber Wolken.
    function drawShafts() {
      const stepX = 430, stepY = 560;
      g.globalCompositeOperation = 'lighter';
      for (let row = Math.floor((top - SHAFT.h) / stepY); row * stepY < top + viewH; row++)
        for (let col = Math.floor((left - SHAFT.w) / stepX); col * stepX < left + viewW; col++) {
          const n = Math.abs(row * 7 + col * 13);
          // Lücken lassen, sonst wirkt der Wald wie ein Gitter.
          if (n % 3 === 0) continue;
          const strength = 0.62 + 0.38 * Math.sin(time * 0.35 + n * 1.7);
          placeImage(shaft, col * stepX + (n % 5) * 34, row * stepY + (n % 4) * 60, strength);
        }
      g.globalCompositeOperation = 'source-over';
    }

    function drawFog() {
      const count = light.fog[2], wide = viewW + FOG.w * 2, high = viewH + FOG.h * 2;
      for (let i = 0; i < count; i++) {
        const drift = 9 + (i % 3) * 6;
        const x = left - FOG.w + wrap(i * 487 + time * drift - left, wide), y = top - FOG.h + wrap(i * 311 + Math.sin(time * 0.2 + i) * 30 - top, high);
        if (visible(x + FOG.w / 2, y + FOG.h / 2, FOG.w / 2)) placeImage(fogBank, x, y, 0.75 + 0.25 * Math.sin(time * 0.5 + i * 2));
      }
    }

    // Irrlichter tanzen über dem Moor, weit genug weg von jeder Laterne eines Gegners.
    function drawWillOWisps() {
      for (let i = 0; i < 14; i++) {
        const x = (i * 677) % world.width + Math.sin(time * 0.5 + i * 2) * 60, y = (i * 431) % world.height + Math.cos(time * 0.4 + i) * 46;
        if (!visible(x, y, 40)) continue;
        const pulse = 0.5 + 0.5 * Math.sin(time * 1.7 + i * 1.3);
        glow(g, x, y, 26, i % 2 ? '#8af0e0' : '#c8f8a0', 0.25 + 0.45 * pulse);
        ellipse(g, x, y, 2, 2, 'rgba(250,255,230,' + (0.4 + 0.6 * pulse).toFixed(2) + ')');
      }
    }

    const wrap = (v, size) => ((v % size) + size) % size;

    function drawAtmosphere() {
      const theme = world.theme;
      const ambient = art.palette(theme).ambient;
      motes.forEach((m, i) => {
        const fall = ambient === 'leaves' ? 26 : ambient === 'spores' ? -14 : ambient === 'dust' ? 6 : -5;
        const x = left - 40 + wrap(m.x + time * 9 + Math.sin(time + m.phase) * 22 - left, viewW + 80);
        const y = top - 40 + wrap(m.y + time * fall + Math.cos(time * 0.8 + m.phase) * 14 - top, viewH + 80);
        if (ambient === 'leaves') leaf(g, x, y, time * 1.3 + m.phase, 9 * m.size, 3.4 * m.size * Math.abs(Math.cos(time * 2 + m.phase)) + 0.6, ['#d8a038', '#a8b03c', '#c8702c'][i % 3], false);
        else if (ambient === 'spores') glow(g, x, y, 7 * m.size, m.color < 0.5 ? '#c060f0' : '#c0f040', 0.6);
        else if (ambient === 'rain') return;
        else glow(g, x, y, (ambient === 'sparkle' ? 8 : 4.5) * m.size, '#fff0a0', ambient === 'dust' ? 0.35 : 0.4 + 0.35 * Math.sin(time * 2 + m.phase));
      });

      // Schmetterlinge in heiteren Gegenden
      if (light.clouds)
        for (let i = 0; i < 5; i++) {
          const x = ((i * 617 + Math.sin(time * 0.3 + i) * 240 + time * 14) % world.width), y = ((i * 389) % world.height) + Math.sin(time * 0.7 + i * 2) * 120;
          if (!visible(x, y, 20)) continue;
          const flap = 0.3 + Math.abs(Math.sin(time * 11 + i));
          const color = ['#ff9a3a', '#ffffff', '#7ab8ff', '#ff78b0', '#ffe04a'][i];
          for (const side of [-1, 1]) {
            ellipse(g, x + side * 5 * flap, y - 3, 5.5 * flap, 4.6, color, side * 0.5);
            ellipse(g, x + side * 3.6 * flap, y + 3, 3.6 * flap, 3, color, -side * 0.6);
          }
          ellipse(g, x, y, 1.2, 6, '#3a2410');
        }
    }

    function drawWeather() {
      const gust = world.gust;
      if (world.theme === 'rain') {
        const slant = gust ? Math.max(-0.9, Math.min(0.9, gust.x / 160)) : 0.18;
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(200,225,255,.45)';
        g.lineWidth = 1.5;
        g.beginPath();
        for (let i = 0; i < 130; i++) {
          const y = top + ((i * 97.3 + time * 780) % (viewH + 60)) - 30;
          const x = left + ((((i * 211.7 + time * 780 * slant) % viewW) + viewW) % viewW);
          g.moveTo(x, y);
          g.lineTo(x + slant * 22, y + 22);
        }
        g.stroke();
        for (let i = 0; i < 26; i++) {
          const phase = (time * 1.9 + i * 0.37) % 1, n = Math.floor(time * 1.9 + i * 0.37);
          const x = left + (((i * 173 + n * 331) % 997) / 997) * viewW, y = top + (((i * 619 + n * 149) % 991) / 991) * viewH;
          g.strokeStyle = `rgba(210,235,255,${0.5 * (1 - phase)})`;
          g.beginPath();
          g.ellipse(x, y, 2 + phase * 11, 1 + phase * 5, 0, 0, TAU);
          g.stroke();
        }
      }
      if (!gust) return;
      const strength = Math.hypot(gust.x, gust.y);
      if (strength < 1) return;
      const ux = gust.x / strength, uy = gust.y / strength;
      g.lineCap = 'round';
      g.lineWidth = 2.5;
      for (let i = 0; i < 16; i++) {
        const x = left + ((((i * 263 + time * ux * 520) % viewW) + viewW) % viewW);
        const y = top + ((((i * 419 + time * uy * 520) % viewH) + viewH) % viewH);
        g.strokeStyle = `rgba(235,245,255,${Math.min(0.5, strength / 200)})`;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x - ux * 35 - uy * 9, y - uy * 35 + ux * 9, x - ux * 80, y - uy * 80);
        g.stroke();
        if (i % 3 === 0) leaf(g, x + ux * 12, y + uy * 12, time * 9 + i, 11, 4.5, '#b8a848', false);
      }
    }

    // Der Punkt am Bildrand in Richtung eines Wesens außerhalb.
    function edgePoint(z) {
      const dx = z.x - camX, dy = z.y - camY;
      const k = Math.min((viewW / 2 - 34) / Math.abs(dx), (viewH / 2 - 34) / Math.abs(dy));
      return { x: camX + dx * k, y: camY + dy * k, angle: Math.atan2(dy, dx) };
    }

    // Auf kleinen Bildschirmen beginnt mancher Angriff außerhalb: Am Rand warnt dann ein Ausrufezeichen.
    const RANGED = ['spit', 'charge', 'dart', 'leap', 'erupt', 'burst'];
    function drawEdgeWarnings() {
      for (const z of world.zombies) {
        if (z.state !== 'windup' || !RANGED.includes(z.attackKind) || visible(z.x, z.y, 0)) continue;
        const { x, y } = edgePoint(z);
        glow(g, x, y, 30, '#ff5030', 0.6 + 0.3 * Math.sin(time * 18));
        mark(x, y, 26, '#ffdc30');
      }
    }

    // Die letzten Zombies sollen niemand suchen müssen.
    function drawCompass() {
      if (world.kind !== 'level' || world.zombiesLeft > 3) return;
      for (const z of world.zombies) {
        if (z.dormant || visible(z.x, z.y, z.r)) continue;
        const { x, y, angle } = edgePoint(z);
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        const d = Math.sin(time * 6) * 4;
        g.beginPath();
        g.moveTo(18 + d, 0);
        g.lineTo(-8 + d, -13);
        g.lineTo(-2 + d, 0);
        g.lineTo(-8 + d, 13);
        g.closePath();
        g.fillStyle = '#d8ff4a';
        g.strokeStyle = '#2a1840';
        g.lineWidth = 3;
        g.stroke();
        g.fill();
        g.restore();
      }
    }

    // touch: Hinweise nennen keine Tasten
    function frame(current, { dt, cameraShake = true, events = current.events, touch: byFinger = false }) {
      touch = byFinger;
      if (current !== world) reset(current);
      time += dt;
      for (const e of events) {
        const effect = effects[e.type];
        if (!effect) throw new Error('Unbekanntes Ereignis: ' + e.type);
        effect(e);
      }
      updateParticles(dt);
      moveCamera(1 - Math.exp(-dt * (focus ? 3.2 : 7)));
      shake *= Math.exp(-dt * 11);
      hurt = Math.max(0, hurt - dt * 2.2);
      const jitter = cameraShake && shake > 0.3 ? [Math.sin(time * 91) * shake, Math.cos(time * 77) * shake] : [0, 0];

      const k = s * dpr;
      const ox = Math.round((left - jitter[0]) * k), oy = Math.round((top - jitter[1]) * k);
      g.setTransform(1, 0, 0, 1, 0, 0);
      // Nur wenn die Welt kleiner als das Bild ist, bleibt außen etwas zu füllen.
      if (ox < 0 || oy < 0 || ox + canvas.width > world.width * k || oy + canvas.height > world.height * k) {
        g.fillStyle = art.palette(world.theme).edge;
        g.fillRect(0, 0, canvas.width, canvas.height);
      }
      for (const p of world.plants) if (p.growth >= 1 && !stamped.has(p.id)) stamp(p);
      drawGround(ox, oy);
      g.setTransform(k, 0, 0, k, -ox, -oy);

      drawWaterMotion();
      for (const h of world.hazards) drawHazard(h);
      for (const z of world.zombies) if (z.state === 'windup' || z.airborne) drawTelegraph(z);
      if (world.exit) drawExit(world.exit);
      for (const o of world.obstacles) if (o.kind === 'combIntact') glow(g, o.x, o.y, o.r * (2.6 + Math.sin(time * 2.4) * 0.3), '#ffd050', 0.5);
      for (const f of world.flowers) if (visible(f.x, f.y, 50)) drawFlower(f);
      for (const p of world.plants) if (visible(p.x, p.y, 120)) drawPlantEntry(p);
      for (const p of world.pickups) drawPickup(p);
      for (const n of world.npcs) drawNpc(n);
      for (const z of world.zombies) if (visible(z.x, z.y, z.r * 4)) drawZombie(z);
      const h = world.helper;
      if (h) drawInsect(g, { x: h.x, y: h.y, angle: h.angle, scale: h.r / BEE_R, look: 'juna', wingT: time + 0.4, state: h.state, overlay: false });
      drawPlayer(world.player);
      for (const q of world.projectiles) drawProjectile(q);
      for (const c of world.clouds) drawCloud(c);
      drawCrowns();
      if (shaft) drawShafts();
      drawAtmosphere();
      if (fogBank) drawFog();
      if (veil) drawVeil(ox, oy);
      if (light.lights) drawWillOWisps();
      if (world.kind === 'nestRuined') drawNestLights();
      for (const q of particles) drawParticle(q);
      drawStatusLayer();
      drawWeather();
      drawCompass();
      drawEdgeWarnings();

      g.setTransform(1, 0, 0, 1, 0, 0);
      drawStrips(vignette);
      if (hurt > 0) {
        g.globalAlpha = hurt;
        drawStrips(hurtStrips);
        g.globalAlpha = 1;
      }
    }

    return {
      resize, refine, reset, frame, lookAt,
      screenToWorld: (px, py) => ({ x: left + px / s, y: top + py / s }),
      worldToScreen: (x, y) => ({ x: (x - left) * s, y: (y - top) * s }),
    };
  }

  BG.render = { create };
})();
