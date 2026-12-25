// Zeichnet den Weltzustand samt Partikeln, Licht und Wetter. Ändert die Welt nie.
(() => {
  const BG = (globalThis.BG ??= {});
  const TAU = Math.PI * 2;
  // Verhältnis von Kollisionsradius zu gezeichneter Größe. Die Königin ist mit ihrem großen Radius sonst bildfüllend.
  const BEE_R = 13, QUEEN_R = 18;
  const zombieScale = (z) => z.r / (z.type === 'queen' ? QUEEN_R : BEE_R);
  const FLOWER_R = 14;
  const VIEW_W = 1150, VIEW_H = 650;
  const MAX_PARTICLES = 500;
  const petalColors = {
    daisy: ['#ffffff', '#ffe25a'], poppy: ['#e8301c', '#ff8a4a'], cornflower: ['#3a62d8', '#8aa8ff'], tulip: ['#ff6a90', '#ffb0c0'],
    lavender: ['#8a5ad0', '#c8a8f8'], bluebell: ['#5a78e8', '#b0c4ff'], fern: ['#3f9a3a', '#8ad860'], mushroomflower: ['#e0402a', '#fff4e0'],
    foxglove: ['#d8489a', '#f8a8d8'], rose: ['#e44874', '#ff9aaa'], sunflowerGiant: ['#ffc41a', '#ffec6a'],
  };
  const sunny = ['meadow', 'daisies', 'brambles', 'hazel', 'brook'];
  const shady = ['forest', 'edge'];

  function create(canvas) {
    const art = BG.art;
    const { glow, ellipse, leaf, star, rgba } = art;
    const g = canvas.getContext('2d', { alpha: false });
    let cssW = 0, cssH = 0, dpr = 1, s = 1;
    let world = null, ground = null, groundRes = 0, vignette = null, hurtStrips = null, lantern = null;
    const crownCache = new Map();
    let stamped = new Set();
    let particles = [], crownAlpha = new Map(), motes = [];
    let streams = [], focus = null;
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
      s = Math.max(cssW / VIEW_W, cssH / VIEW_H);
      viewW = cssW / s;
      viewH = cssH / s;
      if (!world) return;
      bakeOverlay();
      moveCamera(1);
    }

    // Bis dahin zeichnet frame() den alten Boden gestreckt.
    function refine() {
      if (world && groundRes !== s * dpr) bakeGround();
    }

    // Boden, Kronen und Ränder liegen in Gerätepixeln vor: 1:1-Kopien sind um ein Vielfaches billiger als skalierte.
    function bakeGround() {
      groundRes = s * dpr;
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

    const plantScale = (p) => (p.species === 'sunflowerGiant' ? 2.4 : p.r / FLOWER_R);

    function stamp(p) {
      const c = ground.getContext('2d');
      art.drawPlant(c, { x: p.x, y: p.y, scale: plantScale(p), species: p.species });
      stamped.add(p.id);
    }

    // Ruhendes Licht, Schatten und Dunst werden in den Boden gebacken.
    function bakeLight(c) {
      const theme = world.theme, { width: w, height: h } = world;
      const spread = art.rng(art.hash(theme) + 2);
      const spots = (every, radius, color, alpha, additive) => {
        for (let i = 0; i < (w * h) / every; i++) glow(c, spread() * w, spread() * h, radius * (0.6 + spread()), color, alpha, additive);
      };
      if (sunny.includes(theme) || theme === 'returning') spots(520000, 250, '#1c3a2a', 0.3, false);
      if (shady.includes(theme) || theme === 'returning' || theme === 'nestRestored') spots(200000, 100, '#ffe890', 0.2, true);
      if (theme === 'sickgrove') spots(300000, 220, '#8a50b0', 0.3, false);
      const tints = {
        forest: ['rgba(210,240,120,.08)', 'rgba(5,30,35,.24)'], edge: ['rgba(210,240,120,.08)', 'rgba(5,30,35,.2)'],
        sickgrove: ['rgba(120,70,170,.14)', 'rgba(40,10,70,.26)'], rain: ['rgba(40,60,120,.2)', 'rgba(10,20,50,.32)'],
        returning: ['rgba(255,170,70,.2)', 'rgba(90,30,90,.22)'], nestRuined: ['rgba(8,4,14,.36)', 'rgba(8,4,14,.36)'],
      }[theme];
      if (tints) {
        const gr = c.createLinearGradient(0, 0, w, h);
        gr.addColorStop(0, tints[0]);
        gr.addColorStop(1, tints[1]);
        c.fillStyle = gr;
        c.fillRect(0, 0, w, h);
      } else if (sunny.includes(theme)) glow(c, w * 0.2, h * 0.1, w * 0.6, '#fff096', 0.08);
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
      lantern = null;
      if (world.kind !== 'nestRuined') return;
      // Dunkelheit mit einem Lichtloch um Nela, als ein Bild, das mit ihr wandert.
      const w = canvas.width * 2, h = canvas.height * 2;
      lantern = art.canvas(w, h);
      const c = lantern.getContext('2d');
      const gr = c.createRadialGradient(w / 2, h / 2, 90 * s * dpr, w / 2, h / 2, 430 * s * dpr);
      gr.addColorStop(0, 'rgba(8,4,14,0)');
      gr.addColorStop(1, 'rgba(8,4,14,.6)');
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
    }

    function reset(next) {
      world = next;
      rand = art.rng(art.hash(world.theme) + 1);
      particles = [];
      crownAlpha = new Map();
      shake = hurt = time = 0;
      focus = null;
      streams = world.water.map(measure);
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

    function transform(e) {
      const colors = petalColors[e.species];
      if (!colors) throw new Error('Unbekannte Pflanze im Ereignis transformed: ' + e.species);
      add({ kind: 'flash', x: e.x, y: e.y, size: 75, life: 0.45, color: '#ffc840' });
      ring(e.x, e.y, 10, 95, '#fff3a0', 0.6, 7);
      for (let i = 0; i < 36; i++) add({ kind: 'swirl', x: e.x, y: e.y, rot: (i / 36) * TAU * 3, from: between(4, 16), size: between(5, 11), reach: between(35, 80), life: between(0.8, 1.4), color: i % 4 ? '#ffd83a' : '#fff6c0' });
      for (let i = 0; i < 7; i++) add({ kind: 'vine', x: e.x, y: e.y, rot: (i / 7) * TAU + between(-0.3, 0.3), size: between(52, 78), life: between(1.3, 1.7), bend: i % 2 ? 1 : -1 });
      petalBurst(24, e.x, e.y, 260, colors);
      shake = Math.max(shake, 5);
    }

    const effects = {
      sting: (e) => add({ kind: 'swoosh', x: e.x, y: e.y, rot: world.player.angle, size: 40, life: 0.16 }),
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
      zombieAttack: (e) => { if (e.attackKind === 'charge') puffs(8, e.x, e.y, 110, '#c8b890', 14); else dots(6, e.x, e.y, 90, '#c8ff40', 7, 0.35); },
      resinSplash: (e) => { puffs(6, e.x, e.y, 90, '#7a9a20', 11); dots(10, e.x, e.y, 130, '#c8ff40', 7, 0.45); },
      sporePulse: (e) => puffs(10, e.x, e.y, 110, '#8a4aa8', 20),
      interact: (e) => dots(7, e.x, e.y, 70, '#fff0a0', 7),
      helperHurt: (e) => stars(4, e.x, e.y, 120, '#8ac8ff'),
      helperDazed: (e) => { puffs(6, e.x, e.y, 60, '#8aa8c8'); stars(5, e.x, e.y, 100, '#8ac8ff'); },
      helperRecovered: (e) => { ring(e.x, e.y, 6, 44, '#8ad8ff', 0.5); dots(12, e.x, e.y, 90, '#a0e0ff'); },
      helperSting: (e) => { stars(4, e.x, e.y, 150, '#bfe4ff'); ring(e.x, e.y, 4, 24, '#8ad0ff', 0.18, 3); },
      helperJoined: (e) => { ring(e.x, e.y, 10, 90, '#8ad8ff', 0.8, 6); petalBurst(20, e.x, e.y, 170, ['#3d8ae8', '#8ac8ff', '#ffe25a']); },
      helperBark: () => {},
      queenAwakes: (e) => { ring(e.x, e.y, 20, 360, '#c8ff40', 1.1, 14); puffs(26, e.x, e.y, 260, '#7a9a20', 30); dots(30, e.x, e.y, 320, '#c8ff40', 10, 1.1); shake = 12; },
      queenPhase: (e) => { ring(e.x, e.y, 20, 320, '#c060ff', 0.9, 14); puffs(30, e.x, e.y, 320, '#6a2a90', 34); shake = 14; },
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
          for (const [w, c, d] of [[9, '#ffd84a', 1], [3.5, '#ffffff', 1.02]]) {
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
    function measure({ points, halfWidth }) {
      const marks = [0];
      for (let i = 1; i < points.length; i++) marks.push(marks[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
      return { points, halfWidth, marks, length: marks.at(-1) };
    }

    function drawWaterMotion() {
      g.lineCap = 'round';
      g.lineWidth = 2;
      for (const { points, halfWidth, marks, length } of streams)
        for (let n = 0; n * 46 < length; n++) {
          const d = (n * 46 + time * 34) % length;
          const i = marks.findIndex((mark) => mark > d);
          const a = points[i - 1], b = points[i], len = marks[i] - marks[i - 1];
          const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, along = d - marks[i - 1], side = Math.sin(n * 7.3) * halfWidth * 0.66;
          const x = a.x + ux * along - uy * side, y = a.y + uy * along + ux * side;
          if (!visible(x, y, 20)) continue;
          g.strokeStyle = `rgba(225,250,255,${0.2 + 0.25 * Math.sin(time * 2 + n * 3)})`;
          g.beginPath();
          g.moveTo(x - ux * 9, y - uy * 9);
          g.quadraticCurveTo(x - uy * 4, y + ux * 4, x + ux * 9, y + uy * 9);
          g.stroke();
        }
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

    // Angriffsankündigung am Boden: Umriss zeigt die Gefahrenzone, die Füllung die verbleibende Zeit.
    function drawTelegraph(z) {
      const k = Math.min(1, z.stateT), r = z.r;
      const flash = k > 0.75 && Math.sin(time * 40) > 0;
      const soft = 'rgba(255,60,30,.2)', hard = flash ? 'rgba(255,230,120,.7)' : 'rgba(255,70,30,.48)', edge = flash ? '#fff0a0' : '#ff4a28';
      const shape = (path) => {
        g.beginPath();
        path();
        g.closePath();
      };
      const paint = (area, filled) => {
        shape(area);
        g.fillStyle = soft;
        g.fill();
        shape(filled);
        g.fillStyle = hard;
        g.fill();
        shape(area);
        g.strokeStyle = edge;
        g.lineWidth = 2.5;
        g.stroke();
      };
      g.save();
      g.translate(z.x, z.y);
      g.rotate(z.attackAngle);
      const a = BG.config.attack;
      if (z.attackKind === 'bite') {
        const reach = r + a.biteRange * 0.7 + a.biteLunge * a.biteDur;
        const sector = (d) => () => { g.moveTo(0, 0); g.arc(0, 0, d, -0.75, 0.75); };
        paint(sector(reach), sector(reach * k));
      } else if (z.attackKind === 'charge') {
        const reach = a.chargeSpeed * a.chargeDur;
        const lane = (len) => () => { g.moveTo(0, -r); g.lineTo(len, -r); g.lineTo(len + r, 0); g.lineTo(len, r); g.lineTo(0, r); };
        paint(lane(reach), lane(reach * k));
        g.strokeStyle = 'rgba(255,240,180,.85)';
        g.lineWidth = 4;
        for (let x = 40 + ((time * 160) % 60); x < reach - 20; x += 60) {
          g.beginPath();
          g.moveTo(x, -r * 0.5);
          g.lineTo(x + 14, 0);
          g.lineTo(x, r * 0.5);
          g.stroke();
        }
      } else if (z.attackKind === 'spit') {
        const fan = z.type === 'queen' ? a.queenFans[z.phase] : a.spitFan;
        for (const off of fan) {
          g.save();
          g.rotate(off);
          g.setLineDash([12, 10]);
          g.lineDashOffset = -time * 90;
          g.strokeStyle = 'rgba(40,20,0,.45)';
          g.lineWidth = 7;
          g.beginPath();
          g.moveTo(r, 0);
          g.lineTo(a.spitMax, 0);
          g.stroke();
          g.strokeStyle = flash ? '#ffffff' : '#d8ff40';
          g.lineWidth = 3.5;
          g.stroke();
          g.setLineDash([]);
          glow(g, r * 1.4, 0, 8 + 20 * k, '#c8ff30', 1);
          ellipse(g, r * 1.4, 0, 3 + 6 * k, 3 + 6 * k, '#e8ff70');
          g.restore();
        }
      } else if (z.attackKind === 'burst') {
        const circle = (d) => () => g.arc(0, 0, d, 0, TAU);
        paint(circle(a.burstReach), circle(a.burstReach * k));
      } else throw new Error('Unbekannte Angriffsart: ' + z.attackKind);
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

    function drawProjectile(p) {
      if (p.kind !== 'resin') throw new Error('Unbekanntes Geschoss: ' + p.kind);
      const a = Math.atan2(p.vy, p.vx);
      glow(g, p.x, p.y, p.r * 4, '#b8f020', 0.8);
      for (let i = 4; i >= 1; i--) ellipse(g, p.x - Math.cos(a) * i * p.r * 0.9, p.y - Math.sin(a) * i * p.r * 0.9, p.r * (1 - i * 0.17), p.r * (1 - i * 0.17), 'rgba(120,150,20,.7)');
      ellipse(g, p.x, p.y, p.r * 1.35, p.r * 1.05, '#3a4a08', a);
      ellipse(g, p.x, p.y, p.r * 1.1, p.r * 0.85, '#c8f030', a);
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
      const look = n.name === 'resident' ? n.look : n.name;
      const sway = n.working ? Math.sin(time * 9 + n.id) * 0.3 : Math.sin(time * 1.3 + n.id) * 0.12;
      if (n.working) drawFreshWax(n);
      art.drawBee(g, { x: n.x, y: n.y, angle: n.angle + sway, scale: n.r / (n.name === 'queen' ? QUEEN_R : n.name === 'resident' ? BEE_R + 3 : BEE_R), look, wingT: time });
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
      if (z.dormant) {
        // Im Harz festgeklebt: die Flügel stehen, nur der Körper zappelt.
        const rr = art.rng(5);
        for (const [dx, dy, k] of [[0, 4, 1.9], [-18, 12, 0.9], [20, -6, 0.7]]) {
          ellipse(g, z.x + dx, z.y + dy, z.r * k, z.r * k * 0.72, 'rgba(110,130,20,.8)', rr());
          ellipse(g, z.x + dx - z.r * k * 0.25, z.y + dy - z.r * k * 0.2, z.r * k * 0.45, z.r * k * 0.2, 'rgba(230,255,120,.6)', -0.4);
        }
      }
      art.drawBee(g, {
        x: z.x, y: z.y, angle: z.angle + (z.dormant ? Math.sin(time * 6) * 0.08 : 0), scale: zombieScale(z), look: 'zombie:' + z.type,
        wingT: z.dormant ? 0 : time + z.x * 0.003, state: z.state, stateT: z.stateT, overlay: false, shadow: !z.dormant,
      });
      if (z.dormant && z.type === 'queen') drawResinShell(z);
      if (z.slow > 0 && z.state !== 'paralyzed') for (let i = 0; i < 4; i++) ellipse(g, z.x + Math.cos(time * 2 + i * 1.6) * z.r, z.y + Math.sin(time * 2 + i * 1.6) * z.r, 3, 3, '#ffd830');
      if (z.type === 'queen') glow(g, z.x, z.y, z.r * (2 + z.phase * 0.5), z.phase === 3 ? '#ff4060' : '#a040e0', 0.18 + 0.06 * z.phase + Math.sin(time * 4) * 0.05);
    }

    // Unter der Harzkuppel sieht man, dass die Königin schläft und noch nicht zu stechen ist.
    function drawResinShell({ x, y, r }) {
      const breath = 1 + Math.sin(time * 1.6) * 0.02;
      ellipse(g, x, y, r * 2.15 * breath, r * 1.7 * breath, 'rgba(120,140,20,.42)');
      ellipse(g, x, y, r * 1.8 * breath, r * 1.4 * breath, 'rgba(190,200,60,.22)');
      ellipse(g, x - r * 0.8, y - r * 0.85, r * 0.6, r * 0.2, 'rgba(250,255,190,.6)', -0.45);
      ellipse(g, x + r * 1.1, y + r * 0.75, r * 0.3, r * 0.12, 'rgba(250,255,190,.35)', -0.45);
    }

    function crownImage(theme, sick, variant, size) {
      const px = Math.round(size * groundRes);
      const key = theme + sick + variant + ':' + px;
      let image = crownCache.get(key);
      if (!image) {
        image = art.canvas(px, px);
        image.getContext('2d').drawImage(art.crownSprite(theme, sick, variant), 0, 0, px, px);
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
        const place = (theme, ill, strength) => {
          const image = crownImage(theme, ill, variant, size);
          g.save();
          const m = g.getTransform();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.globalAlpha = strength;
          const side = Math.round(size * k);
          g.drawImage(image, Math.round((o.x - size / 2 + sway) * k + m.e), Math.round((o.y - size / 2) * k + m.f), side, side);
          g.restore();
        };
        if (healed < 1) place(world.theme, sick, alpha * (1 - healed));
        if (healed > 0) {
          place('meadow', false, alpha * healed);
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

    function drawStatusLayer() {
      for (const z of world.zombies) {
        const scale = zombieScale(z);
        if (z.state === 'paralyzed') art.drawStatus(g, { x: z.x, y: z.y, scale, state: z.state, stateT: z.stateT, wingT: time });
        else if (z.defense < z.maxDefense) bar(z.x, z.y - z.r - 18, Math.max(30, z.r * 2), z.defense / z.maxDefense, '#c890ff');
        if (z.state === 'windup') mark(z.x, z.y - z.r - 30, 22 + Math.sin(time * 18) * 3, '#ffdc30');
      }
      const h = world.helper;
      if (h) {
        art.drawStatus(g, { x: h.x, y: h.y, scale: h.r / BEE_R, state: h.state, wingT: time });
        if (h.hp < h.maxHp) bar(h.x, h.y - h.r - 18, 30, h.hp / h.maxHp, '#6ac0ff');
      }
      for (const n of world.npcs) if (!n.talked && n.name !== 'letter' && n.name !== 'resident') drawBubble(n.x, n.y - n.r - 30 + Math.sin(time * 3) * 2, '…', '#5a3a10');
      const t = world.interactTarget;
      // Durch den Ausgang fliegt man hindurch, dort gibt es nichts anzusprechen.
      if (t && t.kind !== 'exit') {
        g.strokeStyle = 'rgba(255,248,190,.95)';
        g.lineWidth = 3;
        g.setLineDash([9, 8]);
        g.lineDashOffset = -time * 30;
        g.beginPath();
        g.arc(t.x, t.y, 32, 0, TAU);
        g.stroke();
        g.setLineDash([]);
        drawBubble(t.x, t.y - 58 + Math.sin(time * 4) * 2, 'E', '#a85a00');
      }
    }

    /* ---------------- Licht und Wetter ---------------- */

    function drawDarkness(ox, oy) {
      const k = s * dpr;
      g.setTransform(1, 0, 0, 1, 0, 0);
      const x = Math.round(world.player.x * k - ox - lantern.width / 2), y = Math.round(world.player.y * k - oy - lantern.height / 2);
      const sx = Math.max(0, -x), sy = Math.max(0, -y);
      const sw = Math.min(lantern.width - sx, canvas.width), sh = Math.min(lantern.height - sy, canvas.height);
      g.drawImage(lantern, sx, sy, sw, sh, x + sx, y + sy, sw, sh);
      g.setTransform(k, 0, 0, k, -ox, -oy);
      for (const o of world.obstacles) if (o.kind === 'combIntact') glow(g, o.x, o.y, o.r * 4, '#ffb830', 0.4 + Math.sin(time * 2) * 0.08);
      for (const n of world.npcs) glow(g, n.x, n.y, 80, '#ffd060', 0.3);
      if (world.exit?.open) glow(g, world.exit.x, world.exit.y, 220, '#fff0a0', 0.5);
    }

    function drawAtmosphere() {
      const theme = world.theme;
      const ambient = art.palette(theme).ambient;
      const wrap = (v, size) => ((v % size) + size) % size;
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
      if (sunny.includes(theme))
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

    // Die letzten Zombies sollen niemand suchen müssen.
    function drawCompass() {
      if (world.kind !== 'level' || world.zombiesLeft > 3) return;
      for (const z of world.zombies) {
        if (z.dormant || visible(z.x, z.y, z.r)) continue;
        const dx = z.x - camX, dy = z.y - camY;
        const k = Math.min((viewW / 2 - 34) / Math.abs(dx), (viewH / 2 - 34) / Math.abs(dy));
        g.save();
        g.translate(camX + dx * k, camY + dy * k);
        g.rotate(Math.atan2(dy, dx));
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

    function frame(current, { dt, cameraShake = true, events = current.events }) {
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
      for (const z of world.zombies) if (z.state === 'windup') drawTelegraph(z);
      if (world.exit) drawExit(world.exit);
      for (const o of world.obstacles) if (o.kind === 'combIntact') glow(g, o.x, o.y, o.r * (2.6 + Math.sin(time * 2.4) * 0.3), '#ffd050', 0.5);
      for (const f of world.flowers) if (visible(f.x, f.y, 50)) drawFlower(f);
      for (const p of world.plants) if (visible(p.x, p.y, 120)) drawPlantEntry(p);
      for (const p of world.pickups) drawPickup(p);
      for (const n of world.npcs) drawNpc(n);
      for (const z of world.zombies) if (visible(z.x, z.y, z.r * 4)) drawZombie(z);
      const h = world.helper;
      if (h) art.drawBee(g, { x: h.x, y: h.y, angle: h.angle, scale: h.r / BEE_R, look: 'juna', wingT: time + 0.4, state: h.state, overlay: false });
      const p = world.player;
      // Ein Lichtschein hebt Nela von allen anderen Bienen ab.
      glow(g, p.x, p.y, p.r * 3.4, '#fff4a0', 0.3);
      if (p.gathering) glow(g, p.x, p.y, 46 + Math.sin(time * 8) * 6, '#ffd830', 0.45);
      // Blinken zeigt die Unverwundbarkeit nach einem Treffer.
      g.globalAlpha = p.invuln > 0 && p.state !== 'dash' && Math.sin(time * 34) < 0 ? 0.45 : 1;
      art.drawBee(g, { x: p.x, y: p.y, angle: p.angle, scale: p.r / BEE_R, look: 'nela', wingT: time, state: p.state, stateT: p.stateT, overlay: false });
      g.globalAlpha = 1;
      for (const q of world.projectiles) drawProjectile(q);
      for (const c of world.clouds) drawCloud(c);
      drawCrowns();
      drawAtmosphere();
      if (world.kind === 'nestRuined') drawDarkness(ox, oy);
      for (const q of particles) drawParticle(q);
      drawStatusLayer();
      drawWeather();
      drawCompass();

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
