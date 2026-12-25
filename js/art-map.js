// Karten: der gewundene Weg jeder Welt mit Nebel und Übersicht, die Waldkarte mit fünf Orten und das Erwachen.
// Karteneinheiten stehen in worlds.js, mapView rechnet sie in CSS-Pixel um.
(() => {
  const BG = (globalThis.BG ??= {});
  const TAU = Math.PI * 2;
  const {
    canvas, rng, hash, clamp, ease, mix, rgba, ellipse, blob, radial, softSpot, glow, leaf, comb, petals, disc, drawBee, drawPlant, hive, HIVE_CELLS,
    sceneLayer, crownSprite, CROWN_SPAN,
  } = BG.art;

  const lerp = (a, b, k) => a + (b - a) * k;
  const lerpPoint = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });

  /* ---------------- Weg ---------------- */

  // Woher Nela kommt: aus dem Nest, sonst vom Rand der Karte her.
  function entryOf({ width, height, nest, route }) {
    if (nest) return nest;
    const [a, b] = route, away = Math.atan2(a.y - b.y, a.x - b.x);
    return { x: clamp(a.x + Math.cos(away) * 420, -60, width + 60), y: clamp(a.y + Math.sin(away) * 420, -60, height + 60) };
  }

  /** Punkt auf dem Weg. 0 ist die erste Station, -1 der Ausgangspunkt, in der Lichtung führt die Stationszahl zurück zum Nest. */
  function mapPoint({ id, map }, position) {
    const stops = [entryOf(map), ...map.route, ...(map.nest ? [map.nest] : [])];
    const at = position + 1;
    if (!(at >= 0 && at <= stops.length - 1)) throw new Error('Position ' + position + ' liegt nicht auf dem Weg von ' + id);
    const i = Math.min(stops.length - 2, Math.floor(at)), k = at - i;
    const a = stops[i], b = stops[i + 1], before = stops[i - 1] ?? a, after = stops[i + 2] ?? b;
    const curve = (axis) => 0.5 * (2 * a[axis] + (b[axis] - before[axis]) * k + (2 * before[axis] - 5 * a[axis] + 4 * b[axis] - after[axis]) * k ** 2
      + (3 * a[axis] - before[axis] - 3 * b[axis] + after[axis]) * k ** 3);
    // Ein Schlenker quer zur Strecke, der an den Stationen verschwindet.
    const len = Math.hypot(b.x - a.x, b.y - a.y), sway = Math.sin(k * TAU) * Math.min(46, len * 0.1) * (i % 2 ? 1 : -1);
    return { x: curve('x') - ((b.y - a.y) / len) * sway, y: curve('y') + ((b.x - a.x) / len) * sway };
  }

  const STEP = 0.05;
  const trailCache = new Map();
  // Stützpunkte des ganzen Wegs: [{ at, x, y }]
  function trailOf(world) {
    if (!trailCache.has(world.id)) {
      const last = world.map.route.length - (world.map.nest ? 0 : 1);
      const count = Math.round((last + 1) / STEP);
      trailCache.set(world.id, Array.from({ length: count + 1 }, (_, i) => ({ at: -1 + ((last + 1) * i) / count, ...mapPoint(world, -1 + ((last + 1) * i) / count) })));
    }
    return trailCache.get(world.id);
  }

  /* ---------------- Ansicht ---------------- */

  // So viele Karteneinheiten passen auf die kurze Seite des Bildschirms.
  const NEAR_SPAN = 1240;
  const FRAME = 70;
  // Abstand der nächsten Station zum Bildrand in CSS-Pixeln
  const NEXT_INSET = 64;

  function mapView(w, h, world, { focus, overview }) {
    const { width, height, route } = world.map;
    const wide = Math.min(w / (width + FRAME * 2), h / (height + FRAME * 2));
    // Zwei benachbarte Stationen müssen zugleich ins Bild passen.
    const gap = (axis) => Math.max(...route.slice(1).map((p, i) => Math.abs(p[axis] - route[i][axis])));
    const fits = Math.min((w - NEXT_INSET * 2) / gap('x'), (h - NEXT_INSET * 2) / gap('y'));
    const near = Math.max(Math.min(Math.min(w, h) / NEAR_SPAN, fits), wide);
    const zoom = ease(overview);
    const scale = near * (wide / near) ** zoom;
    // Nah bleibt der Ausschnitt innerhalb der Karte, solange sie größer ist als der Bildschirm.
    const hold = (target, span, size) => (size <= span ? size / 2 : clamp(target, span / 2, size - span / 2));
    const progress = nearestPosition(world, focus);
    // Die nächste Station soll mit ins Bild, auch wenn Nela dafür aus der Mitte rückt.
    const next = mapPoint(world, Math.min(progress + 1, route.length - 1));
    const lead = (center, target, span) => center + Math.max(0, target - center - span / 2 + NEXT_INSET / near) - Math.max(0, center - target - span / 2 + NEXT_INSET / near);
    const cx = lerp(lead(hold(focus.x, w / near, width), next.x, w / near), width / 2, zoom);
    const cy = lerp(lead(hold(focus.y, h / near, height), next.y, h / near), height / 2, zoom);
    return {
      scale, near, overview: zoom, stationR: clamp(46 * scale, 15, 30), stations: route.length,
      toScreen: (p) => ({ x: w / 2 + (p.x - cx) * scale, y: h / 2 + (p.y - cy) * scale }),
      toMap: (x, y) => ({ x: cx + (x - w / 2) / scale, y: cy + (y - h / 2) / scale }),
      clarity: (position) => Math.max(zoom, 1 - ease((Math.abs(position - progress) - 1.25) / 0.8)),
    };
  }

  // Der Rückweg zum Nest zählt nicht mit, sonst stünde Nela am Nest zugleich am Ende des Wegs.
  function nearestPosition(world, focus) {
    const trail = trailOf(world).filter((p) => p.at <= world.map.route.length - 1 + STEP / 2);
    let best = { gap: Infinity, at: -1 };
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i], dx = b.x - a.x, dy = b.y - a.y;
      const k = clamp(((focus.x - a.x) * dx + (focus.y - a.y) * dy) / (dx * dx + dy * dy));
      const gap = Math.hypot(a.x + dx * k - focus.x, a.y + dy * k - focus.y);
      if (gap < best.gap) best = { gap, at: lerp(a.at, b.at, k) };
    }
    return best.at;
  }

  /* ---------------- Landschaften ---------------- */

  const GREENS = ['#2a5c30', '#3a7438', '#559044', '#84b454'];
  const DEEP = ['#1c4229', '#2a5a30', '#40783a', '#6a9c48'];
  const AUTUMN = [['#4a5a22', '#66782a', '#8c9a3a', '#b8bc54'], ['#7a4a1c', '#a06624', '#c88c34', '#e4b454'], ['#6a3018', '#943f1e', '#c0602a', '#e08e44'], ['#2c5428', '#3f7030', '#5c8e3c', '#8cb450']];
  const PINES = ['#143428', '#1f4c38', '#2f6848', '#578c62'];
  const SICK = ['#33264a', '#4c3a62', '#6c567a', '#a890b8'];

  function roundTree(g, rand, x, y, r, colors) {
    ellipse(g, x + r * 0.3, y + r * 0.42, r, r * 0.9, 'rgba(8,20,5,.34)');
    blob(g, x, y, r, rand, colors[0], 0.14, 12);
    for (const [dx, dy, k, c] of [[0.12, 0.1, 0.8, 1], [-0.3, 0.15, 0.55, 1], [-0.16, -0.22, 0.6, 2], [0.3, -0.18, 0.4, 2], [-0.3, -0.36, 0.3, 3]]) blob(g, x + dx * r, y + dy * r, r * k, rand, colors[c], 0.22, 10);
  }
  function pineTree(g, rand, x, y, r, colors = PINES) {
    ellipse(g, x + r * 0.3, y + r * 0.42, r * 0.9, r * 0.8, 'rgba(5,15,10,.36)');
    for (let k = 0; k < 4; k++) {
      const n = 9, turn = rand() * TAU, reach = r * (1.08 - k * 0.27);
      g.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const a = turn + (i / (n * 2)) * TAU, d = i % 2 ? reach * 0.58 : reach * (0.9 + rand() * 0.2);
        g.lineTo(x - k * r * 0.05 + Math.cos(a) * d, y - k * r * 0.06 + Math.sin(a) * d);
      }
      g.closePath();
      g.fillStyle = colors[k];
      g.fill();
    }
  }
  function boulder(g, rand, x, y, r, [light, mid, dark]) {
    ellipse(g, x + r * 0.25, y + r * 0.35, r * 1.05, r * 0.85, 'rgba(10,15,20,.34)');
    blob(g, x, y, r, rand, dark, 0.2, 8, 0.85);
    blob(g, x - r * 0.08, y - r * 0.12, r * 0.84, rand, mid, 0.2, 8, 0.82);
    blob(g, x - r * 0.2, y - r * 0.28, r * 0.45, rand, light, 0.25, 7, 0.8);
  }
  function stroke(g, points, width, color) {
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = width;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length - 1; i++) g.quadraticCurveTo(points[i][0], points[i][1], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2);
    g.lineTo(...points.at(-1));
    g.stroke();
  }

  // Werkzeug für eine Landschaft: streut nur dort, wo Weg, Stationen und Nest frei bleiben.
  function createLand(g, world) {
    const { width: w, height: h, nest, route } = world.map;
    const rand = rng(hash(world.id)), trail = trailOf(world);
    const far = (p, x, y) => Math.hypot(p.x - x, p.y - y);
    const free = (x, y, gap) => trail.every((p) => far(p, x, y) > gap * 0.62) && route.every((p) => far(p, x, y) > gap) && (!nest || far(nest, x, y) > gap + 130);
    return {
      g, w, h, rand, route, nest,
      patch(x, y, r, color, alpha = 1) {
        for (let k = 0; k < 5; k++) blob(g, x + (rand() - 0.5) * r * 0.7, y + (rand() - 0.5) * r * 0.6, r * (0.6 + rand() * 0.35), rand, rgba(color, alpha * 0.6), 0.2, 13, 0.85);
      },
      // Streut über die ganze Fläche oder um einen Punkt. near: { x, y, r }
      strew(count, gap, draw, near = null) {
        for (let i = 0; i < count; i++) {
          const a = rand() * TAU, d = near && Math.sqrt(rand()) * near.r;
          const x = near ? near.x + Math.cos(a) * d : -MARGIN + rand() * (w + MARGIN * 2), y = near ? near.y + Math.sin(a) * d : -MARGIN + rand() * (h + MARGIN * 2);
          if (free(x, y, gap)) draw(x, y, i);
        }
      },
    };
  }

  const flat = ({ g, w, h, rand }, color, spots, strength = 0.4) => {
    g.fillStyle = color;
    g.fillRect(-MARGIN, -MARGIN, w + MARGIN * 2, h + MARGIN * 2);
    for (let i = 0; i < (w * h) / 26000; i++) softSpot(g, -MARGIN + rand() * (w + MARGIN * 2), -MARGIN + rand() * (h + MARGIN * 2), 90 + rand() * 210, spots[i % spots.length], strength);
  };
  const blades = ({ g, w, h, rand }, colors, count, len = 13) => {
    g.lineCap = 'round';
    g.lineWidth = 3;
    for (const color of colors) {
      g.strokeStyle = color;
      g.beginPath();
      for (let i = 0; i < count / colors.length; i++) {
        const x = rand() * w, y = rand() * h;
        g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 9, y - len);
      }
      g.stroke();
    }
  };
  // Baumreihen rings um die Karte, nach außen dichter. Sie gehen in das Kronendach jenseits des Rands über.
  const fringe = (land, plant, depth = 190) => {
    const { w, h, rand } = land;
    const count = ((w + h) * 2) / 26;
    for (let i = 0; i < count * 3; i++) {
      const x = -MARGIN + rand() * (w + MARGIN * 2), y = -MARGIN + rand() * (h + MARGIN * 2);
      const inward = Math.min(x, y, w - x, h - y);
      if (inward < depth * rand()) land.strew(1, 120, plant, { x, y, r: 1 });
    }
  };

  const landscapes = {
    clearing(land) {
      const { g, w, h, rand, route, nest, patch, strew } = land;
      flat(land, '#8cbc50', ['#a8d060', '#6fa444', '#c4dc70']);
      const [meadow, daisies, brambles, hazel, edge, forest, brook, sickgrove, rain, returning] = route;
      patch(brambles.x, brambles.y, 300, '#5a4230');
      patch(hazel.x, hazel.y, 290, '#d0b076');
      patch(edge.x, edge.y, 250, '#7a7434');
      patch(forest.x, forest.y, 330, '#6c4c28');
      patch(sickgrove.x, sickgrove.y, 310, '#a8b49c');
      patch(rain.x, rain.y, 310, '#5c5a4a');
      patch(returning.x, returning.y, 310, '#d4b05a');
      blades(land, ['#5c9437', '#b4d868', '#4a8233'], 3800);
      const stream = [[1080, h + MARGIN], [1200, 2250], [brook.x + 60, brook.y + 40], [1180, 1560], [700, 1610], [200, 1590], [-MARGIN, 1500]];
      for (const [wide, color] of [[104, 'rgba(70,96,50,.55)'], [78, '#cbb884'], [58, '#3a92b0'], [26, '#62b4cc']]) stroke(g, stream, wide, color);
      strew(420, 52, (x, y) => { petals(at(g, x, y, 0.9 + rand() * 0.5), 7, 8, 2.6, '#ffffff', '#ffffff'); disc(g, 3, '#ffe25a', '#d8a020'); g.restore(); }, { ...daisies, r: 300 });
      for (let i = 0; i < 9; i++) {
        const a = rand() * TAU, d = 130 + rand() * 170, x = brambles.x + Math.cos(a) * d, y = brambles.y + Math.sin(a) * d;
        for (let k = 0; k < 7; k++) roundTree(g, rand, x + (i % 2 ? k * 30 : 0), y + (i % 2 ? 0 : k * 30), 22, ['#1f3c1e', '#2e5428', '#46702e', '#8a5078']);
      }
      strew(60, 74, (x, y) => roundTree(g, rand, x, y, 20 + rand() * 13, ['#5a7428', '#7a9434', '#a4b448', '#d0d068']), { ...hazel, r: 310 });
      strew(60, 84, (x, y) => roundTree(g, rand, x, y, 34 + rand() * 24, GREENS), { x: edge.x + 110, y: edge.y + 150, r: 300 });
      strew(130, 88, (x, y) => roundTree(g, rand, x, y, 42 + rand() * 26, DEEP), { ...forest, r: 420 });
      strew(26, 90, (x, y) => roundTree(g, rand, x, y, 36 + rand() * 22, SICK), { ...sickgrove, r: 330 });
      strew(32, 60, (x, y) => { blob(g, x, y, 22 + rand() * 24, rand, '#4a6472', 0.25, 10, 0.6); ellipse(g, x - 5, y - 4, 15, 3.6, 'rgba(210,232,242,.6)'); }, { ...rain, r: 300 });
      strew(14, 96, (x, y) => roundTree(g, rand, x, y, 34 + rand() * 20, ['#1c3c38', '#2c5448', '#407060', '#6a9880']), { ...rain, r: 360 });
      strew(150, 54, (x, y) => { g.strokeStyle = 'rgba(110,74,30,.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 22, y); g.lineTo(x, y + 9 * (rand() - 0.5) * 4); g.lineTo(x + 20, y + 14 * (rand() - 0.5)); g.stroke(); }, { ...returning, r: 300 });
      strew(34, 100, (x, y) => roundTree(g, rand, x, y, 16 + rand() * 12, GREENS), { x: w / 2, y: h / 2, r: 1100 });
      strew(26, 90, (x, y) => boulder(g, rand, x, y, 12 + rand() * 12, ['#e8e8dc', '#a8a89c', '#62645a']));
      for (const spot of [meadow, daisies, nest]) strew(26, 60, (x, y, i) => drawPlant(g, { x, y, scale: 0.8, species: ['poppy', 'cornflower', 'tulip', 'daisy'][i % 4] }), { ...spot, r: 260 });
      fringe(land, (x, y) => roundTree(g, rand, x, y, 44 + rand() * 32, rand() < 0.5 ? GREENS : DEEP));
      // Der Baum, der das Nest trägt
      softSpot(g, nest.x + 60, nest.y + 70, 190, '#0c1c06', 0.5);
      crown(g, 'edge', 'tree', nest.x, nest.y - 30, 165);
    },

    broadleaf(land) {
      const { g, rand, route, patch, strew } = land;
      flat(land, '#6a6430', ['#8a7c38', '#4e4e26', '#94702e']);
      strew(3400, 20, (x, y, i) => leaf(g, x, y, rand() * TAU, 15 + rand() * 8, 5, ['#c8902e', '#a4682a', '#dcb048', '#8a8434'][i % 4], false));
      const [oaks, dell, giant, throne] = route;
      patch(dell.x, dell.y, 230, '#3a302a');
      patch(giant.x, giant.y, 230, '#a0563a');
      patch(throne.x, throne.y, 250, '#c09258');
      strew(330, 118, (x, y) => roundTree(g, rand, x, y, 48 + rand() * 34, AUTUMN[Math.floor(rand() * 4)]));
      for (const [dx, dy] of [[-190, -40], [180, -110], [60, 190]]) crown(g, 'oldOaks', 'tree', oaks.x + dx, oaks.y + dy, 112);
      for (let i = 0; i < 15; i++) if (i % 5) toadstool(g, dell.x + Math.cos(i * 0.42) * 140, dell.y + Math.sin(i * 0.42) * 128, 22 + (i % 3) * 5, i % 2 ? '#d8402c' : '#e8c08c');
      fallenTrunk(g, giant.x - 250, giant.y - 130, giant.x + 170, giant.y - 60, 46);
      stagCastle(g, rand, throne.x, throne.y - 120);
    },

    river(land) {
      const { g, w, rand, route, patch, strew } = land;
      flat(land, '#7ab070', ['#98c880', '#5c9660', '#b8d490']);
      blades(land, ['#4e8e58', '#a8d888'], 1700);
      const [bank, reeds, rapids, court] = route;
      patch(bank.x, bank.y + 30, 250, '#b4bec4');
      patch(reeds.x, reeds.y, 250, '#8c8c4c');
      patch(rapids.x, rapids.y, 250, '#5c707c');
      patch(court.x, court.y, 260, '#ecdcb0');
      const course = [[-MARGIN, 470], [150, 560], [470, 560], [820, 420], [1130, 480], [1400, 590], [1700, 470], [1960, 380], [w + MARGIN, 470]];
      for (const [wide, color] of [[272, 'rgba(60,96,70,.5)'], [240, '#dccb98'], [208, '#7cd0d0'], [176, '#46a8bc'], [104, '#3390ae']]) stroke(g, course, wide, color);
      for (let i = 0; i < 260; i++) {
        const k = rand() * (course.length - 2), [a, b] = [course[Math.floor(k)], course[Math.floor(k) + 1]];
        const x = lerp(a[0], b[0], k % 1), y = lerp(a[1], b[1], k % 1) + (rand() - 0.5) * 120, quick = Math.abs(x - 1400) < 260;
        g.strokeStyle = quick ? 'rgba(255,255,255,.75)' : 'rgba(225,250,255,.4)';
        g.lineWidth = quick ? 5 : 3;
        g.beginPath(); g.moveTo(x - 20, y); g.quadraticCurveTo(x, y - 7, x + 20, y); g.stroke();
      }
      for (let i = 0; i < 9; i++) boulder(g, rand, 1230 + i * 42, 520 + Math.sin(i * 2.1) * 62, 17 + rand() * 13, ['#c8d8e0', '#7c909c', '#3c4c58']);
      strew(150, 50, (x, y, i) => ellipse(g, x, y, 6 + rand() * 10, 5 + rand() * 6, ['#dfe6ea', '#93a2ae', '#b8c4cc'][i % 3], rand() * 3), { ...bank, r: 250 });
      strew(150, 60, (x, y) => reedTuft(g, rand, x, y), { ...reeds, r: 260 });
      for (let i = 0; i < 26; i++) lilyPad(g, 1960 + (rand() - 0.5) * 380, 400 + (rand() - 0.5) * 120, 14 + rand() * 12, rand);
      strew(110, 118, (x, y) => Math.abs(y - 490) > 180 && roundTree(g, rand, x, y, 36 + rand() * 26, rand() < 0.6 ? ['#2f6b4a', '#46885a', '#6cab6a', '#a4cf80'] : GREENS));
      fringe(land, (x, y) => Math.abs(y - 490) > 170 && roundTree(g, rand, x, y, 42 + rand() * 28, ['#24583e', '#37764c', '#57985c', '#8cc074']), 130);
    },

    conifer(land) {
      const { g, w, h, rand, route, patch, strew } = land;
      flat(land, '#8a6248', ['#a87c58', '#6a4836', '#4c6450']);
      const [, resin, bark, castle] = route;
      for (let y = 140, i = 0; y < h + MARGIN; y += 165, i++) {
        const ledge = Array.from({ length: 14 }, (_, k) => [-MARGIN + ((w + MARGIN * 2) * k) / 13, y + Math.sin(k * 0.9 + i * 1.7) * 38]);
        stroke(g, ledge.map(([x, q]) => [x, q + 16]), 30, 'rgba(40,24,18,.34)');
        stroke(g, ledge, 13, '#c4b4a4');
        stroke(g, ledge.map(([x, q]) => [x, q + 7]), 9, '#7c6e64');
      }
      strew(1900, 20, (x, y, i) => { g.strokeStyle = ['#c88c64', '#5c3a2a', '#dca880'][i % 3]; g.lineWidth = 2.4; const a = rand() * TAU; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); g.stroke(); });
      patch(resin.x, resin.y, 210, '#9c948c');
      patch(bark.x, bark.y, 220, '#dcbc88');
      patch(castle.x, castle.y, 240, '#566450');
      strew(26, 82, (x, y) => { const r = 15 + rand() * 20; blob(g, x, y, r, rand, '#9a5410', 0.3, 10, 0.8); blob(g, x, y, r * 0.8, rand, '#e89c28', 0.3, 10, 0.8); ellipse(g, x - r * 0.3, y - r * 0.3, r * 0.25, r * 0.12, '#fff0b8'); }, { ...resin, r: 230 });
      strew(24, 84, (x, y) => { const a = rand() * TAU; fallenTrunk(g, x, y, x + Math.cos(a) * 90, y + Math.sin(a) * 60, 15); }, { ...bark, r: 220 });
      strew(300, 112, (x, y) => (Math.hypot(x - bark.x, y - bark.y) > 190) && pineTree(g, rand, x, y, 42 + rand() * 32));
      strew(30, 95, (x, y) => boulder(g, rand, x, y, 18 + rand() * 18, ['#dcd4cc', '#968c84', '#4c4642']));
      paperCastle(g, castle.x, castle.y - 130);
    },

    moor(land) {
      const { g, rand, route, patch, strew } = land;
      flat(land, '#3c5650', ['#57786c', '#283c3c', '#6c5058', '#4a6a5c']);
      blades(land, ['#6c9480', '#22383a', '#a09468'], 2100, 17);
      const [cotton, plank, pools] = route;
      patch(cotton.x, cotton.y, 230, '#8c5a64');
      patch(plank.x, plank.y, 230, '#30261e');
      strew(46, 104, (x, y) => tarn(g, rand, x, y, 30 + rand() * 62, '#14323a', '#4c8078'));
      strew(8, 96, (x, y) => tarn(g, rand, x, y, 44 + rand() * 30, '#0f2a34', '#58988c'), { ...pools, r: 240 });
      // Der Mond steht im großen Teich, um den der Weg seine Sichel zieht.
      tarn(g, rand, 960, 620, 235, '#16264c', '#6c88c0');
      softSpot(g, 960, 620, 210, '#b8ccff', 0.6);
      ellipse(g, 960, 620, 84, 80, radial(g, 935, 595, 130, [[0, '#ffffff'], [1, '#c0d0f4']]));
      for (const [dx, dy, r] of [[-26, -16, 17], [22, 22, 22], [30, -26, 10]]) ellipse(g, 960 + dx, 620 + dy, r, r, 'rgba(150,170,220,.42)');
      for (let k = -2; k <= 2; k++) { g.strokeStyle = 'rgba(22,38,76,.6)'; g.lineWidth = 5; g.beginPath(); g.moveTo(860, 620 + k * 30); g.quadraticCurveTo(960, 612 + k * 30, 1060, 620 + k * 30); g.stroke(); }
      strew(260, 46, (x, y) => { for (let n = 0; n < 3; n++) ellipse(g, x + n * 8 - 8, y + (n % 2) * 8, 5.5, 5, n ? '#ffffff' : '#e4dccc'); }, { ...cotton, r: 250 });
      for (let i = -5; i <= 5; i++) { g.save(); g.translate(plank.x + i * 34, plank.y - 96 + Math.sin(i * 0.7) * 18); g.rotate(Math.sin(i) * 0.1); g.fillStyle = '#1c140c'; g.fillRect(-10, -44, 28, 98); g.fillStyle = i % 2 ? '#a08e70' : '#8a785c'; g.fillRect(-13, -48, 25, 96); g.restore(); }
      const ashore = (x, y) => Math.hypot(x - 960, y - 620) > 270;
      strew(48, 104, (x, y) => ashore(x, y) && bareTree(g, rand, x, y, 38 + rand() * 30));
      strew(90, 70, (x, y) => ashore(x, y) && reedTuft(g, rand, x, y, ['#3c5c4c', '#5c7c60', '#8c9c6c']));
      for (let i = 0; i < 34; i++) { g.save(); g.translate(rand() * land.w, rand() * land.h); g.scale(1, 0.26); softSpot(g, 0, 0, 170 + rand() * 150, '#d0e8e4', 0.24); g.restore(); }
      fringe(land, (x, y) => roundTree(g, rand, x, y, 40 + rand() * 30, ['#16302e', '#244642', '#386258', '#5c8874']));
    },
  };

  // Verschiebt und skaliert, der Aufrufer schließt mit restore().
  function at(g, x, y, k) {
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    return g;
  }
  function crown(g, theme, kind, x, y, r) {
    ellipse(g, x + r * 0.2, y + r * 0.3, r, r * 0.92, 'rgba(8,16,4,.36)');
    g.drawImage(crownSprite(theme, kind, 0), x - (r * CROWN_SPAN) / 2, y - (r * CROWN_SPAN) / 2, r * CROWN_SPAN, r * CROWN_SPAN);
  }
  function toadstool(g, x, y, r, color) {
    ellipse(g, x + r * 0.2, y + r * 0.35, r, r * 0.9, 'rgba(8,8,4,.4)');
    ellipse(g, x, y, r, r * 0.94, radial(g, x - r * 0.3, y - r * 0.4, r * 1.5, [[0, mix(color, '#ffffff', 0.4)], [0.6, color], [1, mix(color, '#200804', 0.5)]]));
    for (let i = 0; i < 6; i++) ellipse(g, x + Math.cos(i * 2.4) * r * 0.55, y + Math.sin(i * 2.4) * r * 0.5, r * 0.13, r * 0.11, '#fff6e4');
  }
  function fallenTrunk(g, ax, ay, bx, by, half) {
    const line = [[ax, ay], [(ax + bx) / 2, (ay + by) / 2], [bx, by]];
    stroke(g, line.map(([x, y]) => [x + half * 0.3, y + half * 0.5]), half * 2.1, 'rgba(15,8,0,.35)');
    stroke(g, line, half * 2, '#4e3018');
    stroke(g, line.map(([x, y]) => [x, y - half * 0.2]), half * 1.45, '#80552e');
    stroke(g, line.map(([x, y]) => [x, y - half * 0.5]), half * 0.5, '#a87a48');
    ellipse(g, bx, by, half * 0.72, half, '#d8ac6c');
    ellipse(g, bx, by, half * 0.38, half * 0.55, '#a87440');
  }
  // Ein Baumstumpf als Burg, mit dem Geweih des Hirschkäfers darüber
  function stagCastle(g, rand, x, y) {
    ellipse(g, x + 24, y + 38, 138, 112, 'rgba(15,8,0,.4)');
    for (let i = 0; i < 9; i++) leaf(g, x + Math.cos(i * 0.7) * 70, y + Math.sin(i * 0.7) * 60, i * 0.7, 100, 26, '#4a2c14', false);
    blob(g, x, y, 122, rand, '#5c3819', 0.07, 16);
    blob(g, x, y - 6, 104, rand, '#d0a064', 0.07, 16);
    g.lineWidth = 3;
    for (let k = 88; k > 8; k -= 14) { g.strokeStyle = 'rgba(110,64,26,.55)'; g.beginPath(); g.ellipse(x, y - 6, k, k * 0.94, 0, 0, TAU); g.stroke(); }
    for (const s of [-1, 1]) {
      const horn = [[x + s * 16, y + 4], [x + s * 74, y - 20], [x + s * 74, y - 82], [x + s * 26, y - 104]];
      stroke(g, horn, 24, '#2c1408');
      stroke(g, horn, 14, '#86441c');
      stroke(g, [[x + s * 66, y - 44], [x + s * 52, y - 50], [x + s * 38, y - 52]], 13, '#86441c');
    }
    ellipse(g, x, y + 8, 30, 24, '#3c1c0c');
    ellipse(g, x - 8, y, 11, 7, 'rgba(255,220,170,.4)');
  }
  function paperCastle(g, x, y) {
    ellipse(g, x + 18, y + 34, 142, 118, 'rgba(12,10,8,.42)');
    const tones = ['#665e54', '#c8bca6', '#968a7c', '#ded2bc', '#a89c8c', '#eee4d0'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26;
      tones.forEach((tone, k) => ellipse(g, x + Math.cos(a) * 96, y + Math.sin(a) * 84 - k * 3, 48 - k * 7.4, 45 - k * 7, tone));
    }
    tones.forEach((tone, k) => comb(g, x, y - k * 5, 104 - k * 15, tone, 'rgba(60,50,40,.45)', 3));
    ellipse(g, x, y - 24, 17, 15, '#2a2420');
  }
  function reedTuft(g, rand, x, y, colors = ['#4a6428', '#7a8c38', '#b4b45c']) {
    for (let n = 0; n < 6; n++) leaf(g, x + (rand() - 0.5) * 26, y, -1.57 + (rand() - 0.5) * 0.7, 32 + rand() * 24, 3.6, colors[n % 3], false);
    ellipse(g, x, y - 34, 4.5, 11, '#6a3c1c');
  }
  function lilyPad(g, x, y, r, rand) {
    const notch = rand() * TAU;
    g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, notch + 0.35, notch + TAU - 0.35); g.closePath();
    g.fillStyle = rand() < 0.5 ? '#3f8a44' : '#5aa650';
    g.fill();
    if (rand() < 0.45) { at(g, x, y, r / 16); petals(g, 8, 13, 4, '#ff9cc8', '#ffffff'); disc(g, 3.4, '#ffe060', '#d09010'); g.restore(); }
  }
  function tarn(g, rand, x, y, r, deep, rim) {
    const seed = Math.floor(rand() * 1e6);
    blob(g, x, y, r * 1.16, rng(seed), 'rgba(10,24,24,.5)', 0.13, 14, 0.8);
    blob(g, x, y, r * 1.05, rng(seed), rim, 0.13, 14, 0.8);
    blob(g, x, y + r * 0.03, r * 0.95, rng(seed), deep, 0.13, 14, 0.8);
    ellipse(g, x - r * 0.3, y - r * 0.36, r * 0.32, r * 0.05, 'rgba(210,240,240,.5)', -0.1);
  }
  function bareTree(g, rand, x, y, r) {
    ellipse(g, x + r * 0.3, y + r * 0.3, r * 0.8, r * 0.5, 'rgba(5,12,12,.3)');
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + rand() * 0.5, mx = x + Math.cos(a) * r * 0.55, my = y + Math.sin(a) * r * 0.55;
      g.strokeStyle = '#5a4c44';
      g.lineWidth = r * 0.13;
      g.beginPath(); g.moveTo(x, y); g.lineTo(mx, my); g.stroke();
      g.lineWidth = r * 0.06;
      for (const fork of [-0.5, 0.4]) { g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + Math.cos(a + fork) * r * 0.5, my + Math.sin(a + fork) * r * 0.5); g.stroke(); }
    }
  }

  // Je Welt: Landschaft, Kronendach jenseits der Karte, Nebel [Grund, hell, dunkel] und die Pflanze des Endgegners.
  const LANDS = {
    clearing: { canopy: (g, r, x, y, s) => roundTree(g, r, x, y, s, r() < 0.5 ? GREENS : DEEP), floor: '#1f4426', fog: ['#c3d2c4', '#eef4e8', '#9db3a4'], giant: 'sunflowerGiant' },
    broadleaf: { canopy: (g, r, x, y, s) => roundTree(g, r, x, y, s, AUTUMN[Math.floor(r() * 4)]), floor: '#3a3818', fog: ['#cdbf9c', '#f0e6c8', '#a8966e'], giant: 'oakGiant' },
    river: { canopy: (g, r, x, y, s) => roundTree(g, r, x, y, s, ['#24583e', '#37764c', '#57985c', '#8cc074']), floor: '#1f4a38', fog: ['#b8d2d8', '#eaf6f6', '#8fb0ba'], giant: 'lilyGiant' },
    conifer: { canopy: (g, r, x, y, s) => pineTree(g, r, x, y, s), floor: '#1c3428', fog: ['#aab4ac', '#dce4da', '#84928a'], giant: 'thistleGiant' },
    moor: { canopy: (g, r, x, y, s) => roundTree(g, r, x, y, s, ['#16302e', '#244642', '#386258', '#5c8874']), floor: '#142826', fog: ['#5f7c80', '#92b0ae', '#3f5a62'], giant: 'moonflowerGiant' },
  };
  function landOf(world) {
    const land = LANDS[world.id];
    if (!land) throw new Error('Keine Landschaft für die Welt: ' + world.id);
    return land;
  }

  // So weit reicht das gemalte Land über die Karte hinaus.
  const MARGIN = 320;

  // Nur das zuletzt gebrauchte Bild bleibt liegen, Karten sind groß.
  const kept = new Map();
  function keep(slot, key, make) {
    const known = kept.get(slot);
    if (known?.key === key) return known.image;
    const image = make();
    kept.set(slot, { key, image });
    return image;
  }

  function paintLandscape(world, res) {
    const { width, height } = world.map;
    const image = canvas((width + MARGIN * 2) * res, (height + MARGIN * 2) * res);
    const g = image.getContext('2d');
    g.scale(res, res);
    g.translate(MARGIN, MARGIN);
    landscapes[world.id](createLand(g, world));
    // Zum Rand hin durchsichtig, darunter setzt sich das Kronendach fort.
    g.globalCompositeOperation = 'destination-out';
    const W = width + MARGIN * 2, H = height + MARGIN * 2, soft = MARGIN * 0.75;
    for (const [x, y, w, h, x0, y0, x1, y1] of [[0, 0, W, soft, 0, 0, 0, soft], [0, H - soft, W, soft, 0, H, 0, H - soft], [0, 0, soft, H, 0, 0, soft, 0], [W - soft, 0, soft, H, W, 0, W - soft, 0]]) {
      const gr = g.createLinearGradient(x0 - MARGIN, y0 - MARGIN, x1 - MARGIN, y1 - MARGIN);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(x - MARGIN, y - MARGIN, w, h);
    }
    return image;
  }

  const CANOPY = 700;
  function paintCanopy(world, res) {
    const { canopy, floor } = landOf(world), image = canvas(CANOPY * res, CANOPY * res), g = image.getContext('2d'), rand = rng(5);
    g.scale(image.width / CANOPY, image.height / CANOPY);
    g.fillStyle = floor;
    g.fillRect(0, 0, CANOPY, CANOPY);
    for (let i = 0; i < 190; i++) {
      const x = rand() * CANOPY, y = rand() * CANOPY, size = 46 + rand() * 30, seed = i;
      for (const ox of [0, -CANOPY, CANOPY]) for (const oy of [0, -CANOPY, CANOPY]) if (x + ox > -120 && x + ox < CANOPY + 120 && y + oy > -120 && y + oy < CANOPY + 120) canopy(g, rng(seed), x + ox, y + oy, size);
    }
    return image;
  }

  /* ---------------- Weltkarte ---------------- */

  // Nebel, Glimmen und wiegende Blüten ziehen so langsam, dass zwölf Bilder je Sekunde reichen. Dazwischen wird
  // das fertige Bild kopiert. Solange sich der Ausschnitt bewegt (key wechselt), malt paint direkt.
  const PACE = 12;
  const pacedFrames = new Map();
  function paced(g, slot, key, w, h, t, paint) {
    const ratio = g.getTransform().a, wide = Math.ceil(w * ratio), high = Math.ceil(h * ratio), tick = Math.floor(t * PACE);
    const frameKey = [key, wide, high, ratio].join();
    const known = pacedFrames.get(slot);
    if (known?.key !== frameKey) {
      pacedFrames.set(slot, { key: frameKey, tick: null, image: known?.image });
      paint(g, false);
      return;
    }
    if (known.tick !== tick) {
      if (known.image?.width !== wide || known.image.height !== high) known.image = canvas(wide, high);
      const layer = known.image.getContext('2d');
      layer.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint(layer, true);
      known.tick = tick;
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(known.image, 0, 0);
    g.restore();
  }

  function drawWorldMap(g, w, h, state) {
    const { world, view, cleared, revealed, healed, rebuilt, t } = state;
    const origin = view.toScreen({ x: 0, y: 0 }), clear = world.map.route.map((_, i) => view.clarity(i).toFixed(3));
    const key = [world.id, view.scale, origin.x.toFixed(2), origin.y.toFixed(2), clear, cleared, revealed, healed, rebuilt].join();
    // Offene Stationen pulsieren, alle anderen gehören zum ruhenden Bild.
    const pulses = (i) => i < revealed && i >= cleared;
    paced(g, 'world', key, w, h, t, (layer, settled) => {
      if (settled) {
        const dpr = layer.getTransform().a;
        const still = keep('still', [key, w, h, dpr].join(), () => {
          const image = canvas(w * dpr, h * dpr), s = image.getContext('2d');
          s.scale(dpr, dpr);
          paintWorldMap(s, w, h, state, pulses);
          return image;
        });
        layer.drawImage(still, 0, 0, w, h);
      } else {
        paintWorldMap(layer, w, h, state, pulses);
      }
      for (let i = 0; i < world.map.route.length; i++) if (pulses(i)) drawStation(layer, world, view, i, { cleared, revealed, healed, t });
      if (world.id === 'moor') drawWisps(layer, view, t);
      if (view.overview < 1) drawFog(layer, w, h, world, view, { revealed, t });
    });
  }

  // Alles, was auf der Karte ruht
  function paintWorldMap(g, w, h, { world, view, cleared, revealed, healed, rebuilt, t }, pulses) {
    const dpr = g.getTransform().a, res = view.near * dpr;
    const land = keep('land', world.id + res, () => paintLandscape(world, res));
    const { width, height, nest, route } = world.map;
    const origin = view.toScreen({ x: 0, y: 0 }), k = view.scale;
    const far = view.toScreen({ x: width, y: height }), solid = MARGIN * 0.25 * k;
    if (origin.x > solid || origin.y > solid || far.x < w - solid || far.y < h - solid) {
      const canopy = keep('canopy', world.id + res, () => paintCanopy(world, res));
      const pattern = g.createPattern(canopy, 'repeat');
      const step = (CANOPY * k) / canopy.width;
      pattern.setTransform(new DOMMatrix([step, 0, 0, step, origin.x, origin.y]));
      g.fillStyle = pattern;
      g.fillRect(0, 0, w, h);
    }
    g.drawImage(land, origin.x - MARGIN * k, origin.y - MARGIN * k, (width + MARGIN * 2) * k, (height + MARGIN * 2) * k);

    drawTrail(g, world, view, { cleared, revealed, healed });
    if (nest) {
      const { x, y, s } = hivePlace(w, h, view, nest);
      hive(g, x, y, s, rebuilt ? 1 : 0);
    }
    for (let i = 0; i < route.length; i++) if (!pulses(i)) drawStation(g, world, view, i, { cleared, revealed, healed, t });
  }

  // Auf kleinen Bildschirmen bleibt das Nest so groß, dass man seine Waben erkennt.
  function hivePlace(w, h, view, nest) {
    const s = Math.max(view.scale * 1.15, (Math.min(w, h) / 720) * 0.6), p = view.toScreen(nest);
    return { x: p.x, y: p.y - 92 * s, s };
  }

  // Der Weg bis zur letzten aufgedeckten Station, der Rest erscheint erst in der Übersicht.
  function drawTrail(g, world, view, { cleared, revealed, healed }) {
    const trail = trailOf(world), wide = Math.max(view.scale, 0.26), last = world.map.route.length - 1;
    // Erst wenn alle Stationen geschafft sind, zeigt die Übersicht das letzte Stück zurück zum Nest.
    const circled = healed || cleared > last;
    const known = trail.filter((p) => p.at <= revealed - 1), hidden = trail.filter((p) => p.at >= revealed - 1 && (circled || p.at <= last));
    const line = (points) => { g.beginPath(); points.forEach((p) => { const q = view.toScreen(p); g.lineTo(q.x, q.y); }); };
    const dotted = (points, alpha) => {
      if (points.length < 2 || alpha <= 0) return;
      line(points);
      g.lineCap = g.lineJoin = 'round';
      g.lineWidth = 22 * wide; g.strokeStyle = 'rgba(60,40,15,' + 0.3 * alpha + ')'; g.stroke();
      g.setLineDash([2 * wide, 27 * wide]);
      g.lineWidth = 10 * wide; g.strokeStyle = 'rgba(255,248,220,' + 0.92 * alpha + ')'; g.stroke();
      g.setLineDash([]);
    };
    dotted(known, 1);
    dotted(hidden, view.overview);
    const flown = trail.filter((p) => p.at <= (healed ? world.map.route.length : cleared - 1));
    if (cleared < 1) return;
    for (const [lw, c] of [[44, 'rgba(255,224,90,.26)'], [20, 'rgba(255,232,120,.6)'], [9, '#fffad0']]) { line(flown); g.lineWidth = lw * wide; g.strokeStyle = c; g.stroke(); }
    // Entlang des geflogenen Wegs blüht es.
    const rand = rng(44), species = ['daisy', 'poppy', 'cornflower', 'tulip', 'rose', 'bluebell'];
    flown.forEach((p, i) => {
      const side = i % 2 ? 1 : -1, q = view.toScreen({ x: p.x + (rand() - 0.5) * 60, y: p.y + side * (34 + rand() * 34) }), scale = (1 + rand() * 0.5) * wide;
      if (i % 2 === 0 || view.scale > 0.2) drawPlant(g, { x: q.x, y: q.y, scale, species: species[i % species.length] });
    });
  }

  function drawStation(g, world, view, i, { cleared, revealed, healed, t }) {
    const known = i < revealed, last = i === world.map.route.length - 1;
    const alpha = known ? view.clarity(i) : view.overview;
    if (alpha <= 0) return;
    const done = i < cleared, p = view.toScreen(world.map.route[i]), r = view.stationR * (last ? 1.25 : 1);
    g.save();
    g.globalAlpha = alpha;
    if (!done && !healed) glow(g, p.x, p.y, r * 3.4, '#6a2a9a', 0.5, false);
    if (done) glow(g, p.x, p.y, r * 2, '#ffe870', 0.55);
    else if (known) glow(g, p.x, p.y, r * (2 + 0.3 * Math.sin(t * 3)), '#fff0a0', 0.6);
    ellipse(g, p.x + r * 0.12, p.y + r * 0.22, r * 1.05, r * 0.98, 'rgba(10,20,5,.42)');
    comb(g, p.x, p.y, r, done ? '#ffd048' : known ? '#f0dca0' : '#8a7a5c', done ? '#fff4c0' : known ? '#ffffff' : '#c8b890', r * 0.14);
    comb(g, p.x, p.y, r * 0.66, done ? '#ffe27a' : known ? '#b48848' : '#6e6048', 'rgba(110,64,10,.45)', r * 0.06);
    if (done) drawPlant(g, { x: p.x, y: p.y, scale: (r / 30) * (last ? 0.8 : 1), species: last ? landOf(world).giant : 'daisy' });
    else if (last && known) for (let k = 0; k < 3; k++) ellipse(g, p.x + (k - 1) * r * 0.34, p.y - (k % 2) * r * 0.12, r * 0.12, r * 0.12, '#7a34a4');
    g.restore();
  }

  function drawWisps(g, view, t) {
    for (let i = 0; i < 9; i++) {
      const p = view.toScreen({ x: 240 + ((i * 397) % 1300) + Math.sin(t * 0.5 + i) * 50, y: 200 + ((i * 271) % 850) + Math.cos(t * 0.7 + i * 2) * 36 });
      glow(g, p.x, p.y, 40 * Math.max(view.scale, 0.24), '#b8ffb0', 0.45 + 0.4 * Math.sin(t * 1.7 + i * 1.3));
    }
  }

  /* ---------------- Nebel ---------------- */

  const FOG_DETAIL = 4, FOG_TILE = 256;
  let fogLayer = null, fogHole = null;

  // Nahtlose Schwaden in Hell und Dunkel
  function paintFogTile([base, light, dark]) {
    const image = canvas(FOG_TILE, FOG_TILE), g = image.getContext('2d'), rand = rng(77);
    g.fillStyle = base;
    g.fillRect(0, 0, FOG_TILE, FOG_TILE);
    for (let i = 0; i < 46; i++) {
      const x = rand() * FOG_TILE, y = rand() * FOG_TILE, r = 18 + rand() * 42;
      for (const ox of [0, -FOG_TILE, FOG_TILE]) for (const oy of [0, -FOG_TILE, FOG_TILE]) { g.save(); g.translate(x + ox, y + oy); g.scale(1.5, 0.8); softSpot(g, 0, 0, r, i % 2 ? light : dark, 0.36); g.restore(); }
    }
    return image;
  }

  // Der Nebel entsteht klein und wird weich vergrößert, das kostet je Bild fast nichts.
  function drawFog(g, w, h, world, view, { revealed, t }) {
    const fw = Math.ceil(w / FOG_DETAIL), fh = Math.ceil(h / FOG_DETAIL);
    if (!fogLayer || fogLayer.width !== fw || fogLayer.height !== fh) fogLayer = canvas(fw, fh);
    fogHole ??= (() => { const s = canvas(64, 64); s.getContext('2d').fillStyle = radial(s.getContext('2d'), 32, 32, 32, [[0, '#000'], [0.5, '#000'], [1, 'rgba(0,0,0,0)']]); s.getContext('2d').fillRect(0, 0, 64, 64); return s; })();
    const tile = keep('fog', world.id, () => paintFogTile(landOf(world).fog));
    const f = fogLayer.getContext('2d');
    f.globalCompositeOperation = 'source-over';
    const size = 1100 * view.scale / FOG_DETAIL, origin = view.toScreen({ x: 0, y: 0 });
    for (const [drift, alpha, grow] of [[9, 1, 1], [-14, 0.5, 1.45]]) {
      const pattern = f.createPattern(tile, 'repeat'), step = (size * grow) / FOG_TILE;
      pattern.setTransform(new DOMMatrix([step, 0, 0, step, (origin.x + t * drift) / FOG_DETAIL, (origin.y + t * drift * 0.3) / FOG_DETAIL]));
      f.globalAlpha = alpha;
      f.fillStyle = pattern;
      f.fillRect(0, 0, fw, fh);
    }
    f.globalCompositeOperation = 'destination-out';
    const open = (p, radius, strength) => {
      if (strength <= 0) return;
      const q = view.toScreen(p), r = (radius * view.scale) / FOG_DETAIL;
      f.globalAlpha = strength;
      f.drawImage(fogHole, q.x / FOG_DETAIL - r, q.y / FOG_DETAIL - r, r * 2, r * 2);
    };
    trailOf(world).forEach((p, i) => { if (i % 3 === 0 && p.at <= revealed - 1) open(p, 230, view.clarity(p.at)); });
    world.map.route.slice(0, revealed).forEach((p, i) => open(p, 350, view.clarity(i)));
    if (world.map.nest) open(world.map.nest, 380, view.clarity(-1));
    f.globalAlpha = 1;
    g.save();
    g.globalAlpha = 1 - view.overview;
    g.imageSmoothingEnabled = true;
    g.drawImage(fogLayer, 0, 0, fw * FOG_DETAIL, fh * FOG_DETAIL);
    g.restore();
  }

  /* ---------------- Waldkarte ---------------- */

  const PLACES = {
    wide: { clearing: [0.5, 0.52], broadleaf: [0.2, 0.3], conifer: [0.8, 0.28], river: [0.79, 0.74], moor: [0.21, 0.76] },
    tall: { clearing: [0.5, 0.5], broadleaf: [0.27, 0.2], conifer: [0.73, 0.28], moor: [0.27, 0.71], river: [0.73, 0.81] },
  };

  function atlasSpots(w, h) {
    const places = w >= h ? PLACES.wide : PLACES.tall, r = Math.min(h * 0.2, w * (w >= h ? 0.14 : 0.21));
    return Object.fromEntries(BG.worlds.map(({ id }) => {
      if (!places[id]) throw new Error('Kein Ort auf der Waldkarte für die Welt: ' + id);
      return [id, { x: places[id][0] * w, y: places[id][1] * h, r }];
    }));
  }

  // Ausschnitt der Landschaft als Bild mit weichem, unregelmäßigem Rand
  const VIGNETTES = { clearing: [1500, 1200, 2500], broadleaf: [820, 640, 1300], river: [1150, 500, 1100], conifer: [600, 700, 1300], moor: [900, 620, 1180] };
  function paintVignette(g, world, { x, y, r }) {
    const [cx, cy, span] = VIGNETTES[world.id], dpr = g.getTransform().a, k = (r * 2.3) / span;
    const image = canvas(r * 2.6 * dpr, r * 2.6 * dpr), v = image.getContext('2d');
    v.scale(dpr, dpr);
    v.translate(r * 1.3, r * 1.3);
    v.save();
    v.scale(k, k);
    v.translate(-cx, -cy);
    landscapes[world.id](createLand(v, world));
    v.restore();
    v.globalCompositeOperation = 'destination-in';
    const mask = canvas(image.width, image.height), m = mask.getContext('2d'), rand = rng(hash(world.id));
    m.scale(dpr, dpr);
    m.translate(r * 1.3, r * 1.3);
    m.filter = 'blur(' + r * 0.05 * dpr + 'px)';
    blob(m, 0, 0, r * 1.08, rand, '#000000', 0.1, 14);
    v.setTransform(1, 0, 0, 1, 0, 0);
    v.drawImage(mask, 0, 0);
    softSpot(g, x + r * 0.08, y + r * 0.14, r * 1.5, '#0a1406', 0.75);
    g.drawImage(image, x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6);
  }

  function paintAtlas(g, w, h) {
    const spots = atlasSpots(w, h), rand = rng(91), size = Math.min(w, h) / 720, wide = w >= h;
    g.fillStyle = '#23482a';
    g.fillRect(0, 0, w, h);
    const nearest = (x, y) => Object.entries(spots).reduce((a, b) => (Math.hypot(a[1].x - x, a[1].y - y) <= Math.hypot(b[1].x - x, b[1].y - y) ? a : b));
    const count = (w * h) / (520 * Math.max(size, 0.6) ** 2);
    for (let i = 0; i < count; i++) {
      const x = rand() * w, y = rand() * h, [id, spot] = nearest(x, y);
      if (Math.hypot(spot.x - x, spot.y - y) < spot.r * 0.9) continue;
      landOf({ id }).canopy(g, rand, x, y, (15 + rand() * 13) * Math.max(size, 0.6));
    }
    // Der Fluss kommt aus den Bergen des Nadelwalds und verlässt das Bild unten.
    const { river, conifer } = spots;
    const course = wide ? [[conifer.x + conifer.r * 1.9, -20], [conifer.x + conifer.r * 1.35, conifer.y + conifer.r], [river.x + river.r * 0.5, river.y - river.r * 0.7], [river.x - river.r * 0.6, river.y + river.r * 0.8], [river.x - river.r * 1.9, h + 20]]
      : [[w + 20, conifer.y + conifer.r * 1.2], [w * 0.86, h * 0.5], [river.x + river.r * 0.3, river.y - river.r * 0.8], [river.x - river.r, river.y + river.r * 0.7], [w * 0.3, h + 20]];
    for (const [lw, c] of [[30, '#c8b880'], [22, '#3a92b0'], [9, '#7cc8d8']]) stroke(g, course, lw * Math.max(size, 0.55), c);
    for (const world of BG.worlds) paintVignette(g, world, spots[world.id]);
  }

  function drawAtlas(g, w, h, { freed, t }) {
    paced(g, 'atlas', freed.join(), w, h, t, (layer) => paintAtlasFrame(layer, w, h, { freed, t }));
  }

  function paintAtlasFrame(g, w, h, { freed, t }) {
    const spots = atlasSpots(w, h), size = Math.max(0.55, Math.min(w, h) / 720), home = spots.clearing;
    sceneLayer(g, 'atlas', w, h, (layer) => paintAtlas(layer, w, h));
    for (const { id } of BG.worlds) {
      const spot = spots[id], free = freed.includes(id);
      if (id !== 'clearing') drawAtlasTrail(g, home, spot, free, size, t);
      if (free) {
        glow(g, spot.x, spot.y, spot.r * 1.5, '#ffe880', 0.34);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU, d = spot.r * (1.02 + 0.05 * Math.sin(i * 2.3));
          drawPlant(g, { x: spot.x + Math.cos(a) * d, y: spot.y + Math.sin(a) * d, scale: 0.62 * size, species: ['daisy', 'poppy', 'tulip', 'cornflower'][i % 4], sway: Math.sin(t * 1.4 + i) * 0.1 });
        }
        // Die Lichtung trägt in der Mitte das Nest, die übrigen Orte die Blume ihres Endgegners.
        if (id === 'clearing') hive(g, spot.x, spot.y - 60 * size, 0.62 * size, 1);
        else drawPlant(g, { x: spot.x, y: spot.y, scale: 1.05 * size, species: LANDS[id].giant, sway: Math.sin(t) * 0.05 });
      } else {
        glow(g, spot.x, spot.y, spot.r * (1.3 + 0.05 * Math.sin(t * 2 + spot.x)), '#5a2288', 0.44, false);
        for (let i = 0; i < 9; i++) {
          const a = t * 0.25 + i * 2.4, d = spot.r * (0.3 + (i % 4) * 0.2);
          glow(g, spot.x + Math.cos(a) * d, spot.y + Math.sin(a * 1.2) * d, 13 * size, i % 2 ? '#d060ff' : '#c8f050', 0.4 + 0.35 * Math.sin(t * 2 + i));
        }
      }
    }
  }

  function drawAtlasTrail(g, home, spot, free, size, t) {
    const a = Math.atan2(spot.y - home.y, spot.x - home.x), bend = 26 * size;
    const from = { x: home.x + Math.cos(a) * home.r * 1.1, y: home.y + Math.sin(a) * home.r * 1.1 }, to = { x: spot.x - Math.cos(a) * spot.r * 1.1, y: spot.y - Math.sin(a) * spot.r * 1.1 };
    if (Math.hypot(to.x - from.x, to.y - from.y) < 8 * size) return;
    const mid = lerpPoint(from, to, 0.5);
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.quadraticCurveTo(mid.x - Math.sin(a) * bend, mid.y + Math.cos(a) * bend, to.x, to.y);
    g.lineCap = 'round';
    g.lineWidth = 13 * size;
    g.strokeStyle = 'rgba(30,24,8,.5)';
    g.stroke();
    g.setLineDash([2 * size, 14 * size]);
    g.lineDashOffset = free ? 0 : -t * 12 * size;
    g.lineWidth = 7 * size;
    g.strokeStyle = free ? '#ffe680' : '#fff8e0';
    g.stroke();
    g.setLineDash([]);
  }

  /* ---------------- Das Erwachen ---------------- */

  // Entlang des Rundwegs geht Blume um Blume auf, aus jeder fliegt eine Biene zum Nest und setzt eine Wabe.
  const WAKE_GAP = 0.22, BLOOM_SECONDS = 0.7, HOMEWARD_SECONDS = 1.5;
  const AWAKENING_SECONDS = (HIVE_CELLS.length - 1) * WAKE_GAP + BLOOM_SECONDS + HOMEWARD_SECONDS;
  const WAKING_SPECIES = ['daisy', 'poppy', 'tulip', 'cornflower', 'rose', 'lavender'];

  function drawAwakening(g, w, h, t) {
    const clearing = BG.worlds.find(({ id }) => id === 'clearing'), { nest, route } = clearing.map;
    const view = mapView(w, h, clearing, { focus: nest, overview: 1 }), home = hivePlace(w, h, view, nest);
    const u = Math.min(w, h) / 720;
    const wakers = HIVE_CELLS.map((cell, i) => ({
      from: view.toScreen(mapPoint(clearing, (i / (HIVE_CELLS.length - 1)) * (route.length - 1))),
      to: { x: home.x + cell.x * home.s, y: home.y + cell.y * home.s },
      age: t - i * WAKE_GAP,
    }));
    const landed = wakers.filter(({ age }) => age >= BLOOM_SECONDS + HOMEWARD_SECONDS).length;
    hive(g, home.x, home.y, home.s, landed / HIVE_CELLS.length);
    wakers.forEach(({ from, age }, i) => { if (age > 0) drawWakingFlower(g, from, age, u, WAKING_SPECIES[i % WAKING_SPECIES.length]); });
    wakers.forEach(({ from, to, age }, i) => {
      const k = (age - BLOOM_SECONDS) / HOMEWARD_SECONDS;
      if (k > 0) drawHomewardBee(g, from, to, k, u, t, i);
    });
  }

  function drawWakingFlower(g, { x, y }, age, u, species) {
    glow(g, x, y, 60 * u, '#fff0a0', clamp(1.4 - age));
    drawPlant(g, { x, y, scale: 1.7 * u, species, growth: clamp(age / BLOOM_SECONDS), sway: Math.sin(age * 5) * 0.12 * Math.exp(-age) });
  }

  function drawHomewardBee(g, from, to, k, u, t, i) {
    if (k >= 1) {
      glow(g, to.x, to.y, 34 * u, '#fff6c0', clamp(1 - (k - 1) * 3));
      return;
    }
    // Ein Bogen quer zur Luftlinie, damit der Schwarm nicht wie auf Schienen fliegt.
    const at = (q) => {
      const e = ease(q), bend = Math.sin(q * Math.PI) * 0.16 * (i % 2 ? 1 : -1);
      return { x: from.x + (to.x - from.x) * e - (to.y - from.y) * bend, y: from.y + (to.y - from.y) * e + (to.x - from.x) * bend };
    };
    const here = at(k), ahead = at(k + 0.02);
    drawBee(g, { x: here.x, y: here.y, angle: Math.atan2(ahead.y - here.y, ahead.x - here.x), scale: 0.8 * u, look: 'resident' + (i % 6), wingT: t + i, overlay: false });
  }

  Object.assign(BG.art, { mapPoint, mapView, drawWorldMap, atlasSpots, drawAtlas, drawAwakening, AWAKENING_SECONDS });
})();
