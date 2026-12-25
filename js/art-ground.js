// Böden: Jedes Level mischt seinen Untergrund aus Bausteinen, das Rezept steht unten in `recipes`.
// Ein Baustein ist eine Funktion (s) => void und malt auf s.g. Der Renderer ruft paintGround einmal je Level.
(() => {
  const BG = (globalThis.BG ??= {});
  const TAU = Math.PI * 2;
  const {
    canvas, rng, hash, clamp, mix, rgba, ellipse, blob, traceBlob, radial, softSpot, leaf, oakLeaf, acorn, petals, disc, comb, polygon, leafMass,
    palette, paintObstacles,
  } = BG.art;

  // s = { g, w, h, area, rand, world, sharp }, sharp = Gerätepixel je Welteinheit
  const createScene = (g, world) => ({
    g, world, w: world.width, h: world.height, area: world.width * world.height, rand: rng(hash(world.theme)), sharp: g.getTransform().a,
  });
  const pickFrom = (list, rand) => list[Math.floor(rand() * list.length)];
  const nearFlower = ({ world }, x, y, gap = 46) => world.flowers.some((f) => Math.hypot(f.x - x, f.y - y) < gap);

  /* ---------------- Träger: Wo und wie oft gemalt wird ---------------- */

  // Streut etwas über die Karte, im Schnitt einmal je every Flächeneinheiten.
  const sprinkle = (every, draw) => (s) => {
    for (let i = 0; i < s.area / every; i++) draw(s, s.rand() * s.w, s.rand() * s.h, i);
  };

  // Dichte Struktur als nahtlose Kachel: put() setzt jedes Stück auch jenseits der Ränder.
  const texture = (size, paint, alpha = 1) => (s) => {
    const sharp = Math.min(1.7, s.sharp);
    const tile = canvas(size * sharp, size * sharp);
    const t = tile.getContext('2d');
    t.scale(tile.width / size, tile.height / size);
    const put = (x, y, reach, draw) => {
      for (const ox of [0, -size, size])
        for (const oy of [0, -size, size]) {
          if (x + ox + reach < 0 || x + ox - reach > size || y + oy + reach < 0 || y + oy - reach > size) continue;
          t.save();
          t.translate(x + ox, y + oy);
          draw(t);
          t.restore();
        }
    };
    paint({ put, size, rand: s.rand });
    const pattern = s.g.createPattern(tile, 'repeat');
    pattern.setTransform(new DOMMatrix().scale(size / tile.width, size / tile.height));
    s.g.save();
    s.g.globalAlpha = alpha;
    s.g.fillStyle = pattern;
    s.g.fillRect(0, 0, s.w, s.h);
    s.g.restore();
  };

  // Beschränkt Bausteine auf ein Gebiet. rim: Säume [Breite, Farbe], von außen nach innen.
  const inside = (region, bricks, rim = []) => (s) => {
    const path = region(s);
    s.g.save();
    s.g.lineJoin = 'round';
    for (const [width, color] of rim) {
      s.g.lineWidth = width;
      s.g.strokeStyle = color;
      s.g.stroke(path);
    }
    s.g.clip(path);
    for (const brick of bricks) brick(s);
    s.g.restore();
  };

  /* ---------------- Gebiete ---------------- */

  const islands = (every, small, large, squash = 0.75) => ({ area, rand, w, h }) => {
    const path = new Path2D();
    for (let i = 0; i < area / every; i++) {
      const x = rand() * w, y = rand() * h, r = small + rand() * (large - small);
      for (let k = 0; k < 3; k++) traceBlob(path, x + (rand() - 0.5) * r * 1.5, y + (rand() - 0.5) * r, r * (0.6 + rand() * 0.4), rand, 0.24, 12, squash);
    }
    return path;
  };

  const around = (kinds, reach) => ({ world, rand }) => {
    const path = new Path2D();
    for (const o of world.obstacles) if (kinds.includes(o.kind)) traceBlob(path, o.x, o.y, o.r + reach * (0.8 + rand() * 0.4), rand, 0.2, 13, 0.9);
    return path;
  };

  const alongWater = (reach) => ({ world, rand }) => {
    const path = new Path2D();
    for (const { points, halfWidth } of world.water)
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 60));
        for (let k = 0; k < steps; k++) traceBlob(path, a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps, halfWidth + reach * (0.7 + rand() * 0.6), rand, 0.12, 14);
      }
    return path;
  };

  // Alles rechts einer ausgefransten Linie: eine geschlossene Fläche, ihr Rand mit Klecksen besetzt.
  const eastOf = (share) => ({ w, h, rand }) => {
    const path = new Path2D(), edge = (y) => w * share + Math.sin(y * 0.006) * 130;
    // Umlaufsinn wie bei den Klecksen, gegenläufig würden sich beide aufheben.
    path.moveTo(w + 100, -100);
    path.lineTo(w + 100, h + 100);
    for (let y = h + 100; y >= -100; y -= 40) path.lineTo(edge(y), y);
    path.closePath();
    for (let y = -60; y < h + 120; y += 95) traceBlob(path, edge(y) + (rand() - 0.5) * 90, y, 60 + rand() * 70, rand, 0.2, 13);
    return path;
  };

  const circle = (x, y, r) => ({ rand }) => {
    const path = new Path2D();
    traceBlob(path, x, y, r, rand, 0.05, 28);
    return path;
  };

  // Schräge Bahnen von oben nach unten, etwa zwischen Baumreihen. slope: Versatz je Einheit nach unten
  const slantedLanes = (gap, wide, slope) => ({ w, h, rand }) => {
    const path = new Path2D();
    for (let x0 = gap * 0.3; x0 < w - slope * h; x0 += gap)
      for (let y = -40; y < h + 60; y += 55) traceBlob(path, x0 + slope * y + Math.sin(y * 0.008 + x0) * 34, y, (wide / 2) * (0.8 + rand() * 0.35), rand, 0.14, 12);
    return path;
  };

  // Umriss aller Hindernisse einer Art, etwa der Hof hinter einer Burgmauer.
  const hull = (kind) => ({ world }) => {
    const pts = world.obstacles.filter((o) => o.kind === kind).sort((a, b) => a.x - b.x || a.y - b.y);
    const half = (list) => list.reduce((chain, p) => {
      const turn = (a, b) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      while (chain.length > 1 && turn(chain.at(-2), chain.at(-1)) <= 0) chain.pop();
      return [...chain, p];
    }, []);
    const path = new Path2D();
    [...half(pts).slice(0, -1), ...half([...pts].reverse()).slice(0, -1)].forEach((p) => path.lineTo(p.x, p.y));
    path.closePath();
    return path;
  };

  /* ---------------- Grundfarbe und Licht ---------------- */

  const wash = (from, to = from) => ({ g, w, h }) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, from);
    gr.addColorStop(1, to);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  };

  const mottle = (colors, { every = 16000, small = 50, large = 220, alpha = 0.45 } = {}) => sprinkle(every, ({ g, rand }, x, y, i) =>
    softSpot(g, x, y, small + rand() * (large - small), colors[i % colors.length], alpha * (0.7 + rand() * 0.5)));

  const glade = (color, alpha = 0.14, every = 380000) => sprinkle(every, ({ g, rand }, x, y) => softSpot(g, x, y, 200 + rand() * 280, color, alpha));

  // Lang gezogene Schwaden
  const mist = (color, alpha, every = 90000) => sprinkle(every, ({ g, rand }, x, y) => {
    g.save();
    g.translate(x, y);
    g.scale(1, 0.3);
    softSpot(g, 0, 0, 150 + rand() * 260, color, alpha);
    g.restore();
  });

  /* ---------------- Bewuchs ---------------- */

  // Je Farbe ein einziger Strich, das spart tausende Zeichenbefehle.
  const grass = (colors, { every = 850, len = 11, wide = 1.7, lean = 0 } = {}) => ({ g, w, h, area, rand }) => {
    g.lineCap = 'round';
    g.lineWidth = wide;
    for (const color of colors) {
      g.strokeStyle = color;
      g.beginPath();
      for (let i = 0; i < area / every / colors.length; i++) {
        const x = rand() * w, y = rand() * h;
        for (let k = -1; k <= 1; k++) {
          const tip = len * (0.65 + rand() * 0.7);
          g.moveTo(x + k * 2.5, y);
          g.quadraticCurveTo(x + k * 4, y - tip * 0.5, x + k * (5 + rand() * 4) + lean * tip, y - tip);
        }
      }
      g.stroke();
    }
  };

  const blossoms = (colors, every = 14000) => sprinkle(every, (s, x, y) => {
    const { g, rand } = s, color = pickFrom(colors, rand);
    for (let n = 0; n < 4; n++) {
      const px = x + (rand() - 0.5) * 36, py = y + (rand() - 0.5) * 36;
      for (let k = 0; k < 4; k++) ellipse(g, px + Math.cos(k * 1.57) * 2, py + Math.sin(k * 1.57) * 2, 1.9, 1.9, color);
      ellipse(g, px, py, 1.2, 1.2, '#e0a020');
    }
  });

  const cloverLeaves = (color, every = 9000) => sprinkle(every, ({ g }, x, y) => {
    for (let k = 0; k < 3; k++) ellipse(g, x + Math.cos(k * 2.1) * 4, y + Math.sin(k * 2.1) * 4, 4.2, 3.4, color, k * 2.1);
  });

  // Teppiche kleiner Blüten in großen Farbflächen. Um die Blumen zum Sammeln bleibt es frei, damit sie auffallen.
  const flowerDrifts = (drifts, { every = 8200, density = 2.1 } = {}) => (s) => {
    const { g, w, h, area, rand, sharp } = s;
    const SIZE = 22;
    // Drei feste Größen in Gerätepixeln: Zehntausende Blüten unskaliert zu kopieren geht um ein Vielfaches schneller.
    const sprites = drifts.map(({ petal, shade, heart }) => [0.45, 0.58, 0.72].map((grow) => {
      const sprite = canvas(SIZE * grow * sharp, SIZE * grow * sharp), c = sprite.getContext('2d');
      c.scale(sprite.width / SIZE, sprite.height / SIZE);
      c.translate(SIZE / 2, SIZE / 2);
      ellipse(c, 1.2, 1.8, 7.5, 7, 'rgba(25,50,10,.25)');
      for (let k = 0; k < 9; k++) ellipse(c, Math.cos((k / 9) * TAU) * 4.6, Math.sin((k / 9) * TAU) * 4.6, 3.8, 1.7, k % 3 ? petal : shade, (k / 9) * TAU);
      ellipse(c, 0, 0, 2.7, 2.7, heart);
      return sprite;
    }));
    for (let i = 0; i < area / every; i++) {
      const x = rand() * w, y = rand() * h, reach = 70 + rand() * 140;
      // Benachbarte Flecken teilen ihre Farbe, so entstehen Schleier statt Konfetti.
      const sizes = sprites[Math.floor(clamp(0.5 + Math.sin(x * 0.0042 + 1.2) * 0.32 + Math.cos(y * 0.0055) * 0.32, 0, 0.999) * sprites.length)];
      for (let n = 0; n < reach / density; n++) {
        const a = rand() * TAU, d = Math.sqrt(rand()) * reach, sprite = pickFrom(sizes, rand);
        const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.75;
        if (nearFlower(s, px, py)) continue;
        const wide = sprite.width / sharp, snap = (v) => Math.round((v - wide / 2) * sharp) / sharp;
        g.drawImage(sprite, snap(px), snap(py), wide, wide);
      }
    }
  };

  // Polster aus Moos: gestupfte Kuppen mit Licht von links oben.
  const moss = (colors, { size = 420, count = 90, radius = 26 } = {}) => texture(size, ({ put, rand }) => {
    for (let i = 0; i < count; i++) {
      const r = radius * (0.6 + rand() * 0.8), color = pickFrom(colors, rand), seed = Math.floor(rand() * 1e6);
      put(rand() * size, rand() * size, r * 1.3, (t) => {
        const own = rng(seed);
        softSpot(t, r * 0.2, r * 0.3, r * 1.25, mix(color, '#000000', 0.55), 0.5);
        blob(t, 0, 0, r * 0.88, rng(seed), rgba(color, 0.85), 0.24, 13);
        // Die Stupfer reichen über den Umriss hinaus, sonst wirkt das Polster wie ein Stein.
        for (let k = 0; k < r * 2.6; k++) {
          const a = own() * TAU, d = Math.sqrt(own()) * r * 1.08, x = Math.cos(a) * d, y = Math.sin(a) * d;
          ellipse(t, x, y, 1.7, 1.3, mix(color, x + y < 0 ? '#ffffe0' : '#102008', 0.24));
        }
      });
    }
  });

  const cottonTufts = (every) => sprinkle(every, (s, x, y) => {
    if (nearFlower(s, x, y, 60)) return;
    const { g, rand } = s;
    for (let n = 0; n < 4; n++) {
      const px = x + (rand() - 0.5) * 46, py = y + (rand() - 0.5) * 34, r = 2.6 + rand() * 2.4;
      g.strokeStyle = 'rgba(90,80,40,.6)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(px - 2, py + 12); g.lineTo(px, py); g.stroke();
      ellipse(g, px + 1, py + 1.6, r * 1.1, r, 'rgba(60,40,30,.3)');
      ellipse(g, px, py, r * 1.15, r, '#f0ece2');
      ellipse(g, px - r * 0.3, py - r * 0.3, r * 0.6, r * 0.5, '#ffffff');
    }
  });

  const tinyMushrooms = (caps, every) => sprinkle(every, ({ g, rand }, x, y) => {
    for (let n = 0; n < 3; n++) littleCap(g, x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 22, 3 + rand() * 3, pickFrom(caps, rand));
  });
  function littleCap(g, x, y, r, color) {
    ellipse(g, x + 1, y + 1.8, r * 1.1, r, 'rgba(0,0,0,.4)');
    ellipse(g, x, y, r, r * 0.92, color);
    ellipse(g, x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.25, 'rgba(255,250,230,.75)');
  }
  const mushroomRings = (caps, every) => sprinkle(every, ({ g, rand }, x, y) => {
    const r = 50 + rand() * 60, color = pickFrom(caps, rand), n = Math.round(r / 5);
    softSpot(g, x, y, r * 1.5, '#7ca070', 0.28);
    for (let i = 0; i < n; i++) littleCap(g, x + Math.cos((i / n) * TAU) * r + (rand() - 0.5) * 8, y + Math.sin((i / n) * TAU) * r + (rand() - 0.5) * 8, 3.4 + rand() * 3.4, color);
  });

  /* ---------------- Streu ---------------- */

  // cover: Blätter je 100 × 100 Einheiten
  const beechLeaves = (colors, { cover = 90, len = 13, wide = 4 } = {}) => texture(560, ({ put, size, rand }) => {
    for (let i = 0; i < cover * (size / 100) ** 2; i++) {
      const a = rand() * TAU, l = len * (0.7 + rand() * 0.6), color = pickFrom(colors, rand), vein = i % 3 === 0;
      put(rand() * size, rand() * size, l, (t) => {
        leaf(t, 1, 1.6, a, l, wide, 'rgba(20,10,0,.28)', false);
        leaf(t, 0, 0, a, l, wide, color, vein);
      });
    }
  });
  const oakLeaves = (colors, { cover = 14, len = 25 } = {}) => texture(620, ({ put, size, rand }) => {
    for (let i = 0; i < cover * (size / 100) ** 2; i++) {
      const a = rand() * TAU, l = len * (0.75 + rand() * 0.5), color = pickFrom(colors, rand);
      put(rand() * size, rand() * size, l, (t) => {
        t.save(); t.translate(1.6, 2.6); oakLeaf(t, 0, 0, a, l, 'rgba(10,10,0,.34)'); t.restore();
        oakLeaf(t, 0, 0, a, l, color);
      });
    }
  });
  const acorns = (every) => sprinkle(every, ({ g, rand }, x, y) => {
    for (let n = 0; n < 2; n++) acorn(g, x + rand() * 22, y + rand() * 16, 1 + rand() * 0.4);
  });

  // Feine Striche dicht an dicht: Nadeln, Halme, Späne.
  const strands = (colors, { cover = 150, len = 17, wide = 1.3, angle = null, spread = 0.3 } = {}) => texture(480, ({ put, size, rand }) => {
    for (let i = 0; i < cover * (size / 100) ** 2; i++) {
      const a = angle === null ? rand() * TAU : angle + (rand() - 0.5) * 2 * spread;
      const l = len * (0.6 + rand() * 0.8), dx = Math.cos(a) * l, dy = Math.sin(a) * l, bend = (rand() - 0.5) * l * 0.2, color = pickFrom(colors, rand);
      put(rand() * size, rand() * size, l, (t) => {
        t.strokeStyle = color;
        t.lineWidth = wide;
        t.lineCap = 'round';
        t.beginPath(); t.moveTo(-dx / 2, -dy / 2); t.quadraticCurveTo(bend, bend, dx / 2, dy / 2); t.stroke();
      });
    }
  });

  const cones = (every) => sprinkle(every, ({ g, rand }, x, y) => {
    g.save();
    g.translate(x, y);
    g.rotate(rand() * TAU);
    ellipse(g, 2, 4, 13, 8, 'rgba(10,5,0,.4)');
    ellipse(g, 0, 0, 13, 7.5, '#5e3a20');
    for (let i = -3; i <= 3; i++) for (const k of [-1, 0, 1]) ellipse(g, i * 3.6 + (k ? 1.8 : 0), k * 4, 2.8, 2, i % 2 ? '#a87444' : '#8a5a30');
    g.restore();
  });

  const crumbs = (colors, { cover = 60, small = 1, large = 4 } = {}) => texture(440, ({ put, size, rand }) => {
    for (let i = 0; i < cover * (size / 100) ** 2; i++) {
      const r = small + rand() ** 2 * (large - small), color = pickFrom(colors, rand), turn = rand() * 3;
      put(rand() * size, rand() * size, r * 2, (t) => {
        ellipse(t, r * 0.3, r * 0.5, r * 1.1, r * 0.8, 'rgba(0,0,0,.25)', turn);
        ellipse(t, 0, 0, r * 1.1, r * 0.8, color, turn);
      });
    }
  });

  const petalsFallen = (colors, every) => sprinkle(every, ({ g, rand }, x, y) => {
    for (let n = 0; n < 5; n++) ellipse(g, x + (rand() - 0.5) * 70, y + (rand() - 0.5) * 50, 4.4, 2.6, pickFrom(colors, rand), rand() * TAU);
  });

  /* ---------------- Stein und Erde ---------------- */

  // Kiesel: große zuerst, kleine füllen die Lücken.
  const pebbles = (colors, { cover = 34, small = 4, large = 15, size = 520 } = {}) => texture(size, ({ put, rand }) => {
    const count = cover * (size / 100) ** 2;
    for (let i = 0; i < count; i++) {
      const r = large + (small - large) * (i / count) ** 0.45, squash = 0.68 + rand() * 0.28, turn = rand() * TAU, color = pickFrom(colors, rand);
      put(rand() * size, rand() * size, r * 1.4, (t) => {
        ellipse(t, r * 0.16, r * 0.26, r * 1.05, r * squash * 1.05, 'rgba(20,20,20,.42)', turn);
        ellipse(t, 0, 0, r, r * squash, color, turn);
        ellipse(t, -r * 0.2, -r * 0.22, r * 0.55, r * squash * 0.45, 'rgba(255,255,255,.2)', turn);
      });
    }
  });

  // Unregelmäßige Waben. Nachbarn teilen sich ihre Ecken, so passen Risse und Platten zusammen.
  function mesh({ w, h, rand }, cell, jitter) {
    const corners = new Map();
    const corner = (x, y) => {
      const key = Math.round(x) + ',' + Math.round(y);
      if (!corners.has(key)) corners.set(key, { key, x: x + (rand() - 0.5) * jitter * cell, y: y + (rand() - 0.5) * jitter * cell });
      return corners.get(key);
    };
    const cells = [];
    const dx = cell * 1.5, dy = cell * Math.sqrt(3);
    for (let col = 0, cx = 0; cx < w + cell; cx += dx, col++)
      for (let cy = col % 2 ? dy / 2 : 0; cy < h + cell; cy += dy)
        cells.push({ x: cx, y: cy, points: Array.from({ length: 6 }, (_, i) => corner(cx + Math.cos((i / 6) * TAU) * cell, cy + Math.sin((i / 6) * TAU) * cell)) });
    return cells;
  }

  // Linien entlang der Zellgrenzen. strokes: [Breite, Farbe] von unten nach oben, keep: Anteil gezeichneter Kanten,
  // soft: geschwungen wie Adern statt gebrochen wie Risse.
  const cracks = (cell, strokes, { keep = 1, jitter = 0.75, wiggle = 0.16, soft = false } = {}) => (s) => {
    const { g, rand } = s, seen = new Set(), path = new Path2D();
    for (const { points } of mesh(s, cell, jitter))
      points.forEach((a, i) => {
        const b = points[(i + 1) % 6], key = [a.key, b.key].sort().join();
        if (seen.has(key)) return;
        seen.add(key);
        if (rand() > keep) return;
        const off = () => (rand() - 0.5) * 2 * wiggle * cell;
        path.moveTo(a.x, a.y);
        const third = [a.x + (b.x - a.x) * 0.35 + off(), a.y + (b.y - a.y) * 0.35 + off(), a.x + (b.x - a.x) * 0.7 + off(), a.y + (b.y - a.y) * 0.7 + off()];
        if (soft) path.bezierCurveTo(...third, b.x, b.y);
        else [[third[0], third[1]], [third[2], third[3]], [b.x, b.y]].forEach((p) => path.lineTo(...p));
      });
    g.save();
    g.lineJoin = g.lineCap = 'round';
    for (const [width, color, shift = 0] of strokes) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.save();
      g.translate(shift, shift);
      g.stroke(path);
      g.restore();
    }
    g.restore();
  };

  // Platten mit Fugen: nasser Fels
  const slabs = (cell, colors, { gap = 0.07, jitter = 0.8 } = {}) => (s) => {
    const { g, rand } = s;
    for (const { x, y, points } of mesh(s, cell, jitter)) {
      const color = pickFrom(colors, rand);
      const inset = (k, dx = 0) => points.map((p) => ({ x: p.x + (x - p.x) * k + dx, y: p.y + (y - p.y) * k + dx }));
      polygon(g, inset(gap), mix(color, '#ffffff', 0.22));
      polygon(g, inset(gap + 0.03, 2), mix(color, '#000000', 0.12));
      polygon(g, inset(gap + 0.07, 1), color);
      if (rand() < 0.4) ellipse(g, x - cell * 0.2, y - cell * 0.25, cell * 0.34, cell * 0.1, 'rgba(220,240,250,.16)', -0.4);
    }
  };

  const wanderingRoots = (colors, every, wide = 9) => sprinkle(every, ({ g, rand }, x0, y0) => {
    let x = x0, y = y0, a = rand() * TAU;
    const steps = Array.from({ length: 11 }, () => {
      a += (rand() - 0.5) * 0.9;
      const from = { x, y };
      x += Math.cos(a) * 34; y += Math.sin(a) * 34;
      return { from, to: { x, y } };
    });
    g.lineCap = 'round';
    for (const [grow, shift, color] of [[1.5, 3, 'rgba(0,0,0,.32)'], [1, 0, colors[0]], [0.45, -1.5, colors[1]]])
      steps.forEach(({ from, to }, i) => {
        g.lineWidth = wide * grow * (1 - i / 12);
        g.strokeStyle = color;
        g.beginPath(); g.moveTo(from.x + shift, from.y + shift); g.lineTo(to.x + shift, to.y + shift); g.stroke();
      });
  });

  // Ausläufer rund um kranke Bäume
  const sickRoots = (color) => ({ g, world, rand }) => {
    g.strokeStyle = color;
    g.lineCap = 'round';
    for (const o of world.obstacles.filter((n) => n.kind === 'sickTree'))
      for (let i = 0; i < 11; i++) {
        let { x, y } = o, a = (i / 11) * TAU + rand() * 0.4;
        for (let k = 0; k < 9; k++) {
          g.lineWidth = 11 - k;
          g.beginPath(); g.moveTo(x, y);
          a += (rand() - 0.5);
          x += Math.cos(a) * 34; y += Math.sin(a) * 34;
          g.lineTo(x, y); g.stroke();
        }
      }
  };

  // Pfützen spiegeln den Himmel. Sie sind Malerei und bremsen nicht, darum bleiben sie flach und klein.
  const puddles = (every, water, sky, small = 20, large = 58) => sprinkle(every, ({ g, rand }, x, y) => {
    const r = small + rand() * (large - small), seed = Math.floor(rand() * 1e6);
    blob(g, x, y, r * 1.22, rng(seed), 'rgba(15,12,8,.22)', 0.26, 14, 0.58);
    const fill = g.createLinearGradient(0, y - r * 0.6, 0, y + r * 0.6);
    fill.addColorStop(0, mix(water, sky, 0.75));
    fill.addColorStop(1, water);
    blob(g, x, y, r, rng(seed), fill, 0.26, 14, 0.58);
    g.lineWidth = 1.2;
    for (const [dx, k] of [[-0.25, 0.28], [0.3, 0.16]]) {
      g.strokeStyle = rgba(sky, 0.75);
      g.beginPath(); g.ellipse(x + dx * r, y + dx * r * 0.3, r * k, r * k * 0.4, 0, 0, TAU); g.stroke();
    }
  });

  // Waagerechte Wellen: Sandrippel oder Geländestufen
  const waveY = (x, y, tall) => y + Math.sin(x * 0.011 + y * 0.021) * tall + Math.sin(x * 0.027 + y * 0.05) * tall * 0.4;
  const waves = (gap, strokes, tall = 9) => ({ g, w, h }) => {
    const path = new Path2D();
    for (let y = 0; y < h + tall * 2; y += gap) {
      path.moveTo(-10, waveY(-10, y, tall));
      for (let x = 14; x < w + 24; x += 24) path.lineTo(x, waveY(x, y, tall));
    }
    for (const [width, color, shift = 0] of strokes) {
      g.lineWidth = width;
      g.strokeStyle = color;
      g.save(); g.translate(0, shift); g.stroke(path); g.restore();
    }
  };
  const terraces = (gap, light, dark) => ({ g, w, h }) => {
    for (let y = gap * 0.6, i = 0; y < h + 40; y += gap, i++) {
      const line = (dy) => { for (let x = -20; x <= w + 40; x += 22) g.lineTo(x, waveY(x, y, 24) + ((x * 7 + i * 31) % 13) + dy); };
      const gr = g.createLinearGradient(0, y, 0, y + gap * 0.75);
      gr.addColorStop(0, rgba(dark, 0.62));
      gr.addColorStop(1, rgba(dark, 0));
      g.fillStyle = gr;
      g.beginPath(); line(0); g.lineTo(w + 40, y + gap); g.lineTo(-20, y + gap); g.fill();
      g.lineJoin = 'round';
      for (const [width, color, dy] of [[9, rgba(dark, 0.75), 3], [5, light, -2]]) {
        g.lineWidth = width; g.strokeStyle = color; g.beginPath(); line(dy); g.stroke();
      }
    }
  };

  const lichen = (colors, every) => sprinkle(every, ({ g, rand }, x, y) => {
    const color = pickFrom(colors, rand), r = 7 + rand() * 16;
    for (let i = 0; i < r * 1.6; i++) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * r;
      ellipse(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 1.4 + rand() * 2.2, 1.2 + rand() * 1.6, rgba(color, 0.7));
    }
  });

  // Festgetretene Kreise um einen Platz
  const trampledRings = (x, y, reach, gap, color) => ({ g, rand }) => {
    g.lineCap = 'round';
    g.strokeStyle = color;
    for (let r = gap; r < reach; r += gap)
      for (let a = rand(); a < TAU; a += 0.25 + rand() * 0.5) {
        g.lineWidth = 2 + rand() * 5;
        g.beginPath(); g.arc(x, y, r + (rand() - 0.5) * gap * 0.6, a, a + 0.12 + rand() * 0.4); g.stroke();
      }
  };

  /* ---------------- Holz und Papier ---------------- */

  const logSlices = (every, wood) => (s) => {
    const { g, w, h, area, rand } = s, placed = [];
    for (let i = 0; i < area / every; i++) {
      const slice = { x: rand() * w, y: rand() * h, r: 24 + rand() * 36 };
      if (placed.some((q) => Math.hypot(q.x - slice.x, q.y - slice.y) < q.r + slice.r + 4)) continue;
      placed.push(slice);
      const { x, y, r } = slice, seed = Math.floor(rand() * 1e6), tone = pickFrom(wood, rand);
      // Ohne Schlagschatten und halb vom Moos geschluckt: Die Scheiben liegen im Boden und versperren nichts.
      blob(g, x, y, r * 1.07, rng(seed), 'rgba(30,34,12,.4)', 0.07, 16);
      blob(g, x, y, r, rng(seed), rgba(mix(tone, '#3c3014', 0.5), 0.75), 0.07, 16);
      blob(g, x, y, r * 0.92, rng(seed), rgba(mix(tone, '#6a6e38', 0.26), 0.85), 0.07, 16);
      g.lineWidth = 1.3;
      for (let k = r * 0.8; k > 3; k -= 5 + rand() * 3) {
        g.strokeStyle = rgba(mix(tone, '#4a2408', 0.6), 0.6);
        g.beginPath(); g.ellipse(x + (r - k) * 0.08, y, k, k * 0.95, 0, 0, TAU); g.stroke();
      }
      const a = rand() * TAU;
      g.strokeStyle = 'rgba(50,25,5,.6)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 0.88, y + Math.sin(a) * r * 0.88); g.stroke();
      for (let k = 0; k < r * 0.6; k++) {
        const b = a + 2 + (rand() - 0.5) * 2.4, d = r * (0.8 + rand() * 0.26);
        ellipse(g, x + Math.cos(b) * d, y + Math.sin(b) * d, 3 + rand() * 4, 2.5 + rand() * 3, pickFrom(['#68803c', '#56702e', '#7c9248'], rand));
      }
    }
  };

  const woodGrain = (light, dark) => texture(640, ({ put, size, rand }) => {
    for (let i = 0; i < 330; i++) {
      const len = 90 + rand() * 260, bend = (rand() - 0.5) * 12, color = rand() < 0.5 ? light : dark, wide = 0.8 + rand() * 2.4;
      put(rand() * size, rand() * size, len / 2 + 6, (t) => {
        t.strokeStyle = rgba(color, 0.5);
        t.lineWidth = wide;
        t.beginPath(); t.moveTo(-len / 2, 0); t.quadraticCurveTo(0, bend, len / 2, bend * 0.4); t.stroke();
      });
    }
    for (let i = 0; i < 4; i++) {
      const r = 12 + rand() * 12;
      put(rand() * size, rand() * size, r * 2.4, (t) => {
        for (let k = 5; k > 0; k--) ellipse(t, 0, 0, (r * k) / 2.4, (r * k) / 4.6, rgba(k % 2 ? dark : light, 0.7));
      });
    }
  });

  // Fraßbild des Borkenkäfers: ein Muttergang, davon zweigen die Larvengänge ab.
  const beetleGalleries = (color, every) => sprinkle(every, ({ g, rand }, x, y) => {
    const len = 60 + rand() * 70, turn = rand() * TAU;
    for (const [shift, tone, grow] of [[1.6, 'rgba(255,240,205,.6)', 1.15], [0, color, 1]]) {
      const own = rng(Math.round(x * 31 + y));
      g.save();
      g.translate(x + shift, y + shift);
      g.rotate(turn);
      g.strokeStyle = tone;
      g.lineCap = 'round';
      g.lineWidth = 8 * grow;
      g.beginPath(); g.moveTo(-len / 2, 0); g.quadraticCurveTo(0, 6, len / 2, 0); g.stroke();
      for (let d = -len / 2 + 5; d < len / 2; d += 8)
        for (const side of [-1, 1]) {
          const out = 26 + own() * 40, fan = (d / len) * 46;
          g.lineWidth = 2.8 * grow;
          g.beginPath(); g.moveTo(d, side * 3); g.quadraticCurveTo(d + fan * 0.3, side * out * 0.5, d + fan + (own() - 0.5) * 12, side * out); g.stroke();
          ellipse(g, d + fan, side * out, 2.6 * grow, 2.6 * grow, tone);
        }
      g.restore();
    }
  });

  // Schuppige Rindenstücke
  const barkChips = (colors, every, small = 9, large = 26) => sprinkle(every, ({ g, rand }, x, y) => {
    const r = small + rand() * (large - small), color = pickFrom(colors, rand), turn = rand() * TAU;
    const rim = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * TAU, d = r * (0.7 + rand() * 0.45), px = Math.cos(a) * d * 1.3, py = Math.sin(a) * d * 0.7;
      return { x: px * Math.cos(turn) - py * Math.sin(turn), y: px * Math.sin(turn) + py * Math.cos(turn) };
    });
    const at = (dx, k = 1) => rim.map((p) => ({ x: x + p.x * k + dx, y: y + p.y * k + dx }));
    polygon(g, at(3), 'rgba(15,5,0,.38)');
    polygon(g, at(0), mix(color, '#000000', 0.3));
    polygon(g, at(-1, 0.86), color);
    g.strokeStyle = 'rgba(30,12,0,.5)';
    g.lineWidth = 1.4;
    for (let k = -1; k <= 1; k++) {
      const ox = -Math.sin(turn) * k * r * 0.26, oy = Math.cos(turn) * k * r * 0.26;
      g.beginPath(); g.moveTo(x + ox - Math.cos(turn) * r * 0.7, y + oy - Math.sin(turn) * r * 0.7); g.lineTo(x + ox + Math.cos(turn) * r * 0.7, y + oy + Math.sin(turn) * r * 0.7); g.stroke();
    }
  });

  // Wespenpapier: überlappende Bögen, jeder in Streifen aus verschiedenem Holz gekaut.
  const waspPaper = (tones) => texture(576, ({ put, size, rand }) => {
    const wide = 72, tall = 36;
    for (let row = 0; row < size / tall; row++)
      for (let col = 0; col < size / wide; col++) {
        const from = Math.floor(rand() * tones.length), wobble = rand() * 5;
        put((col + (row % 2) / 2) * wide, row * tall, 60, (t) => {
          for (let k = 0; k < 6; k++) ellipse(t, 0, wobble, 46 - k * 7.5, 45 - k * 7.5, tones[(from + k) % tones.length]);
          t.strokeStyle = 'rgba(50,42,36,.5)';
          t.lineWidth = 1.6;
          t.beginPath(); t.ellipse(0, wobble, 46, 45, 0, 0, Math.PI); t.stroke();
        });
      }
  });

  const paperShreds = (tones, every) => sprinkle(every, ({ g, rand }, x, y) => {
    const r = 9 + rand() * 20, scrap = new Path2D();
    traceBlob(scrap, 0, 0, r, rand, 0.55, 9, 0.6);
    g.save();
    g.translate(x, y);
    g.rotate(rand() * TAU);
    g.fillStyle = 'rgba(10,8,5,.22)';
    g.save(); g.translate(1.5, 1.5); g.fill(scrap); g.restore();
    g.fillStyle = tones[0];
    g.fill(scrap);
    g.clip(scrap);
    // Gekaute Streifen verraten das Papier.
    g.lineWidth = 2.4;
    for (let k = 1; k < 7; k++) {
      g.strokeStyle = tones[k % tones.length];
      g.beginPath(); g.arc(0, -r * 1.2, k * r * 0.34, 0, Math.PI); g.stroke();
    }
    g.restore();
  });

  // Bohlenweg entlang eines Pfads, einzelne Bretter fehlen oder liegen schief.
  const planks = (path, half) => ({ g, rand }) => {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i];
      const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
      for (const side of [-0.7, 0.7]) {
        g.strokeStyle = '#30271c'; g.lineWidth = 13; g.lineCap = 'butt';
        g.beginPath(); g.moveTo(ax - uy * half * side, ay + ux * half * side); g.lineTo(bx - uy * half * side, by + ux * half * side); g.stroke();
      }
      for (let d = 0; d < len; d += 27) {
        if (rand() < 0.1) continue;
        const tone = pickFrom(['#a08e70', '#8c7a5e', '#b0a084', '#7c6c54'], rand), long = half * (0.92 + rand() * 0.22);
        g.save();
        g.translate(ax + ux * d, ay + uy * d);
        g.rotate(Math.atan2(uy, ux) + (rand() - 0.5) * 0.16);
        g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-9, -long + 5, 24, long * 2);
        g.fillStyle = mix(tone, '#1c140a', 0.45); g.fillRect(-12, -long, 24, long * 2);
        g.fillStyle = tone; g.fillRect(-12, -long, 20, long * 2 - 2);
        g.strokeStyle = 'rgba(60,45,28,.55)'; g.lineWidth = 1.2;
        for (const gx of [-7, -1, 4]) { g.beginPath(); g.moveTo(gx, -long + 3); g.quadraticCurveTo(gx + (rand() - 0.5) * 6, 0, gx, long - 4); g.stroke(); }
        for (const y of [-0.7, 0.7]) ellipse(g, -2, y * half, 2, 2, '#2c2218');
        if (rand() < 0.3) blob(g, 0, (rand() - 0.5) * long * 1.6, 8 + rand() * 8, rand, 'rgba(96,122,58,.8)', 0.3, 8);
        g.restore();
      }
    }
  };

  /* ---------------- Fäden und Lichter ---------------- */

  const threads = (color, every, reach = 9) => sprinkle(every, ({ g, rand }, x0, y0) => {
    g.strokeStyle = color;
    g.lineCap = 'round';
    const grow = (x, y, a, left) => {
      for (let i = left; i > 0; i--) {
        a += (rand() - 0.5) * 0.8;
        const nx = x + Math.cos(a) * 17, ny = y + Math.sin(a) * 17;
        g.lineWidth = 0.7 + i * 0.24;
        g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
        x = nx; y = ny;
        if (i > 2 && rand() < 0.42) grow(x, y, a + (rand() < 0.5 ? 0.8 : -0.8), i - 2);
      }
    };
    for (let k = 0; k < 4; k++) grow(x0, y0, k * 1.57 + rand(), reach);
  });

  const glints = (color, every, size = 2) => sprinkle(every, ({ g, rand }, x, y) => {
    const r = size * (0.6 + rand());
    softSpot(g, x, y, r * 5, color, 0.35);
    ellipse(g, x, y, r, r, color);
  });

  const amberBeads = (every) => sprinkle(every, ({ g, rand }, x, y) => {
    for (let n = 0; n < 3; n++) {
      const px = x + (rand() - 0.5) * 26, py = y + (rand() - 0.5) * 18, r = 1.8 + rand() * 3;
      ellipse(g, px, py, r * 1.1, r, '#8a4a0c');
      ellipse(g, px - r * 0.1, py - r * 0.15, r * 0.85, r * 0.75, '#dc8c20');
      ellipse(g, px - r * 0.35, py - r * 0.4, r * 0.3, r * 0.22, '#fff0b8');
    }
  });

  /* ---------------- Wasser ---------------- */

  // bands: [Zugabe zur Breite, Farbe] vom Ufer zur Tiefe. shore: Steine am Rand. pads: Anteil Seerosen.
  // foam: Schaum am Rand, shimmer: Glanzstreifen entlang des Laufs.
  function paintWater(s, { bands, shore = [], pads = 0, blooms = '#ffd8ec', foam = false, shimmer = null }) {
    const { g, world, rand } = s;
    g.lineCap = g.lineJoin = 'round';
    for (const [extra, color] of bands)
      for (const line of world.water) if (line.halfWidth * 2 + extra > 0) strokeCourse(g, line, line.halfWidth * 2 + extra, color);
    for (const line of world.water) {
      if (shimmer) for (let side = -0.7; side <= 0.75; side += 0.35) strokeShimmer(g, line, side * line.halfWidth, shimmer, rand);
      alongCourse(line, 15, (x, y, nx, ny) => {
        if (rand() > 0.4) return;
        const side = rand() < 0.5 ? -1 : 1;
        const atEdge = (out) => [x + nx * side * (line.halfWidth + out), y + ny * side * (line.halfWidth + out)];
        if (shore.length) ellipse(g, ...atEdge(3 + rand() * 9), 4 + rand() * 7, 3 + rand() * 4, pickFrom(shore, rand), rand() * 3);
        if (foam) for (let k = 0; k < 3; k++) ellipse(g, ...atEdge(-4 - rand() * 16), 3 + rand() * 7, 2 + rand() * 3, 'rgba(240,250,255,.6)', rand() * 3);
      });
      if (pads) lilyPads(g, line, pads, blooms, rand);
    }
    if (foam) for (const o of world.obstacles) if (o.kind === 'rock' && inWater(world, o)) {
      for (let i = 0; i < 26; i++) {
        const a = rand() * TAU, d = o.r * (1.15 + rand() * 0.4);
        ellipse(g, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, 4 + rand() * 7, 3 + rand() * 4, 'rgba(245,252,255,.55)', a);
      }
    }
  }
  function strokeCourse(g, { points }, width, style) {
    g.beginPath();
    points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.lineWidth = width;
    g.strokeStyle = style;
    g.stroke();
  }
  function strokeShimmer(g, { points }, offset, color, rand) {
    g.strokeStyle = color;
    for (let i = 1; i < points.length; i++) {
      if (rand() < 0.5) continue;
      const a = points[i - 1], b = points[i], len = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len, o = offset + (rand() - 0.5) * 14;
      g.lineWidth = 1 + rand() * 3;
      g.beginPath(); g.moveTo(a.x + nx * o, a.y + ny * o); g.lineTo(b.x + nx * o, b.y + ny * o); g.stroke();
    }
  }
  function alongCourse({ points }, step, visit) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      for (let d = 0; d < len; d += step) visit(a.x + ((b.x - a.x) * d) / len, a.y + ((b.y - a.y) * d) / len, -(b.y - a.y) / len, (b.x - a.x) / len);
    }
  }
  function lilyPads(g, { points, halfWidth }, share, blooms, rand) {
    // Ein Tümpel ist fast nur ein Punkt, deshalb zählt die Fläche und nicht die Länge.
    const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0);
    const count = ((length + halfWidth) * halfWidth * share) / 900;
    for (let n = 0; n < count; n++) {
      const p = points[Math.floor(rand() * points.length)], a = rand() * TAU, d = Math.sqrt(rand()) * halfWidth * 0.86;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, r = 9 + rand() * 13, notch = rand() * TAU;
      for (const [shift, color] of [[2.5, 'rgba(0,20,30,.35)'], [0, pickFrom(['#3f8a44', '#5aa650', '#4c9a5e'], rand)]]) {
        g.beginPath(); g.moveTo(x + shift, y + shift); g.arc(x + shift, y + shift, r, notch + 0.3, notch + TAU - 0.3); g.closePath();
        g.fillStyle = color; g.fill();
      }
      g.strokeStyle = 'rgba(210,240,170,.45)'; g.lineWidth = 1;
      g.beginPath();
      for (let k = 1; k < 6; k++) { g.moveTo(x, y); g.lineTo(x + Math.cos(notch + k) * r * 0.85, y + Math.sin(notch + k) * r * 0.85); }
      g.stroke();
      if (rand() < 0.3) { g.save(); g.translate(x, y); petals(g, 8, r * 0.75, 3.2, blooms, '#ffffff'); disc(g, 3, '#ffe060', '#d09010'); g.restore(); }
    }
  }
  const inWater = (world, o) => world.water.some(({ points, halfWidth }) => points.some((p) => Math.hypot(p.x - o.x, p.y - o.y) < halfWidth));

  // Das Spiegelbild des Monds im ersten Tümpel, sein Licht streut über die Sichel.
  const moonInPool = (index) => ({ g, world }) => {
    const { points, halfWidth } = world.water[index], { x, y } = points[0], r = halfWidth * 0.56;
    softSpot(g, x, y, r * 2, '#cfe0ff', 0.6);
    ellipse(g, x, y, r, r, radial(g, x - r * 0.3, y - r * 0.3, r * 1.5, [[0, '#ffffff'], [1, '#c4d4f8']]));
    for (const [dx, dy, k] of [[-0.3, -0.2, 0.2], [0.25, 0.25, 0.26], [0.3, -0.35, 0.12], [-0.15, 0.45, 0.1]]) ellipse(g, x + dx * r, y + dy * r, r * k, r * k, 'rgba(150,170,220,.4)');
    g.strokeStyle = 'rgba(20,34,80,.55)'; g.lineWidth = 3;
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x - r, y + k * r * 0.36 + 5); g.quadraticCurveTo(x, y + k * r * 0.36 - 4, x + r, y + k * r * 0.36 + 5); g.stroke(); }
  };

  /* ---------------- Rezepte ---------------- */

  const LAWN = ['#5c9437', '#a8d060', '#4a8233', '#c4de74'];
  const BEECH = ['#b8883c', '#98682a', '#cca254', '#7e5424', '#a87432'];
  const FRESH_WATER = { bands: [[34, '#5a7a3c'], [18, '#b49a62'], [5, '#d8c890'], [-3, '#3a92b0'], [-26, '#2c7ea4'], [-60, '#216a94']], shore: ['#a8a898', '#8a8c80', '#c4c0a8'], pads: 0.35 };
  // Die Bohlen liegen auf dem trockenen Pfad, den PLANK_PATH in levels.js vom Schlamm freihält.
  const SUNKEN_PATH = [[0, 800], [250, 800], [700, 420], [1150, 1080], [1650, 500], [2200, 1100], [2400, 1100]];

  // Je Level: ground von unten nach oben, dazu bei Bedarf water, over (Schleier über Boden und Wasser) und border.
  const recipes = {
    /* Die Lichtung */
    meadow: { ground: [
      wash('#8fc24c', '#79b044'), mottle(['#b5d862', '#66a43e', '#cfe070'], { alpha: 0.42 }), glade('#fff6b0'),
      grass(LAWN, { every: 620 }), cloverLeaves('#a8d060'), blossoms(['#fff6d8', '#ffd94a', '#f3a7c0'], 15000),
    ] },
    daisies: { ground: [
      wash('#5e9e4c', '#529248'), mottle(['#78b058', '#468244']), grass(['#4a8a40', '#8cc060', '#3c7638'], { every: 1300 }),
      flowerDrifts([
        { petal: '#f4d0e0', shade: '#e4a8c4', heart: '#e8d070' }, { petal: '#ffffff', shade: '#e2e8f4', heart: '#eccc50' },
        { petal: '#f6f8ee', shade: '#dce4dc', heart: '#eccc50' }, { petal: '#ccc4f4', shade: '#a89ce0', heart: '#ece4a8' },
      ]),
      mottle(['#3c7a38'], { every: 60000, alpha: 0.24 }),
    ] },
    brambles: { ground: [
      wash('#58402c', '#4a3424'), mottle(['#6e5238', '#38261a', '#7c5e40'], { alpha: 0.5 }),
      crumbs(['#7a5c40', '#3a281a', '#8e7050', '#4c3624'], { cover: 70, large: 5 }),
      cracks(74, [[3.4, 'rgba(26,15,8,.6)'], [1, 'rgba(150,118,84,.4)', 2]], { keep: 0.45 }),
      wanderingRoots(['#6e4a2c', '#9a7048'], 95000, 11), beechLeaves(['#7a5a34', '#5c6a34', '#8a7040'], { cover: 1.6 }),
      inside(around(['bramble', 'bush', 'tree'], 20), [wash('rgba(52,70,34,.75)'), grass(['#4a6c30', '#6c8c40'], { every: 520 })]),
    ] },
    hazel: { ground: [
      wash('#d4b478', '#c4a066'), mottle(['#e6cc94', '#b08c56', '#dcc08a'], { alpha: 0.45 }),
      crumbs(['#e8d4a4', '#a88454', '#c89e64', '#f2e4c0'], { cover: 48, large: 3.4 }), waves(46, [[2.4, 'rgba(140,104,58,.3)'], [1.4, 'rgba(255,240,205,.4)', 2.4]], 11),
      inside(islands(78000, 60, 130), [wash('#6f8f3a', '#5f8234'), moss(['#6f963a', '#88ac48', '#567c30'])], [[16, 'rgba(120,92,48,.4)'], [7, '#93a052']]),
      inside(around(['shrub', 'bush'], 14), [wash('#7d9440'), moss(['#7a9a3e', '#90a84c'])]),
    ] },
    edge: { ground: [
      wash('#90b84a', '#7aa442'), mottle(['#aace5c', '#66923a'], { alpha: 0.4 }), grass(LAWN, { every: 760 }), blossoms(['#fff6d8', '#ffd94a'], 17000),
      beechLeaves(['#b88434', '#94642a', '#cca044', '#7a5426'], { cover: 2.6, len: 15 }), mottle(['#3c5a24'], { every: 90000, small: 120, large: 260, alpha: 0.4 }),
      inside(eastOf(0.24), [
        wash('#5c4a2a', '#48391f'), beechLeaves(['#b88434', '#94642a', '#cca044', '#7a5426', '#8c8a38'], { cover: 46, len: 15 }),
        mottle(['#2e2812', '#c89a48'], { alpha: 0.3 }), wash('rgba(30,40,14,.1)', 'rgba(20,28,10,.34)'),
      ], [[70, 'rgba(98,84,40,.3)'], [34, 'rgba(98,76,38,.55)']]),
    ] },
    forest: { ground: [
      wash('#6e5024', '#5c421e'), beechLeaves(BEECH, { cover: 90, len: 15, wide: 4.6 }), mottle(['#30220c', '#4a3614'], { alpha: 0.42, every: 26000 }),
      inside(around(['tree', 'stump'], 44), [wash('#46602c'), moss(['#4c6a30', '#5e7e38', '#3e5a2a'])], [[20, 'rgba(48,40,14,.45)']]), glade('#ffe8a0', 0.24, 210000),
    ] },
    brook: { ground: [
      wash('#b4a888', '#a89c7e'), pebbles(['#c8bea4', '#a69a82', '#8e8876', '#d8d0ba', '#b0a08a'], { cover: 60, small: 2.5, large: 8 }),
      mottle(['#dcd2b4', '#8a8468'], { alpha: 0.32 }),
      inside(islands(62000, 70, 160), [wash('#6aa050', '#5a9248'), grass(['#4a8a44', '#8cc468', '#3a7440'], { every: 620 }), cloverLeaves('#9cd47c', 7000)], [[18, 'rgba(96,92,62,.4)']]),
      inside(alongWater(56), [wash('#4c6a42'), moss(['#4e7a44', '#62924e', '#3c6440'], { count: 110 }), grass(['#3c7a40', '#74b458'], { every: 700, len: 15 })], [[26, 'rgba(76,74,50,.5)']]),
    ], water: FRESH_WATER },
    sickgrove: { ground: [
      wash('#b4c0a4', '#9eae98'), moss(['#b8c4a6', '#a2b296', '#c8d0b4', '#98a694'], { count: 80, radius: 30 }), mottle(['#d4dac0', '#7c8084', '#8c7c9c'], { alpha: 0.34 }),
      cracks(98, [[13, 'rgba(116,70,150,.16)'], [5, 'rgba(100,48,140,.55)'], [1.6, 'rgba(206,150,240,.8)']], { keep: 0.6, wiggle: 0.55, soft: true }),
      sickRoots('rgba(86,42,120,.6)'),
    ] },
    rain: { ground: [
      wash('#6a604e', '#575044'), mottle(['#7c705a', '#443e34', '#60645a'], { alpha: 0.5 }), crumbs(['#7e725c', '#4a4236'], { cover: 30, large: 3 }),
      strands(['#5c5442', '#867a62'], { cover: 9, len: 60, wide: 2.6, angle: 0.25, spread: 0.3 }),
      inside(islands(130000, 40, 90), [wash('#4a6e4c'), grass(['#3d6a48', '#7fa574'], { every: 420, len: 14, lean: 0.5 })], [[14, 'rgba(52,48,38,.6)']]),
      puddles(23000, '#46606e', '#8fb0c0'),
    ] },
    returning: { ground: [
      wash('#dcb75e', '#c89c4a'), mottle(['#ecd080', '#b48440', '#d8a850'], { alpha: 0.42 }),
      cracks(58, [[5.5, 'rgba(110,70,30,.72)'], [2, 'rgba(70,40,16,.8)'], [1.5, 'rgba(255,236,176,.6)', 3]], { wiggle: 0.12 }),
      grass(['#e8cc68', '#a8842c', '#f4e08c', '#8c7430'], { every: 1500, len: 17, wide: 1.6, lean: 0.3 }),
      inside(circle(2250, 850, 300), [wash('rgba(80,46,60,.5)'), wanderingRoots(['#5a3a34', '#8a6452'], 16000, 13)], [[60, 'rgba(100,60,60,.22)']]),
    ] },

    /* Der Laubwald */
    oldOaks: { ground: [
      wash('#3e4a26', '#323e20'), moss(['#4a5e2a', '#3c5026', '#5a7032'], { count: 100, radius: 30 }), oakLeaves(['#d8a83c', '#b8842c', '#e4c060', '#94682a', '#a8a03c'], { cover: 11, len: 32 }),
      acorns(22000), glade('#f4e890', 0.2, 300000), mottle(['#141c0a'], { every: 40000, alpha: 0.32 }),
    ] },
    mushroomDell: { ground: [
      wash('#2c2420', '#241c1c'), crumbs(['#40342c', '#1a1412', '#4e4034'], { cover: 70, large: 4 }), mottle(['#3e4636', '#140f0e'], { alpha: 0.5 }),
      threads('rgba(214,212,190,.3)', 40000, 7), inside(around(['mushroom'], 34), [wash('rgba(70,98,64,.85)'), moss(['#4c7048', '#5e8656', '#3e5e40'])], [[14, 'rgba(120,150,100,.25)']]),
      mushroomRings(['#e0563c', '#f0c890', '#fff0d8'], 260000), tinyMushrooms(['#e0563c', '#f0c890', '#c88850'], 26000),
    ] },
    fallenGiant: { ground: [
      wash('#a06c5a', '#8c5a4c'), crumbs(['#b88470', '#74463a', '#cc9c84', '#643a30'], { cover: 95, large: 5 }),
      strands(['#dcb898', '#b88468', '#66382e', '#ecd0b0'], { cover: 17, len: 36, wide: 3, angle: 1.2, spread: 0.35 }), mottle(['#5c3228', '#c08c74'], { alpha: 0.34 }),
      inside(islands(210000, 50, 110), [wash('#4e7a38'), moss(['#5a8a3e', '#74a44c', '#44702e'])], [[12, 'rgba(70,36,16,.5)']]),
    ] },
    stagThrone: { ground: [
      wash('#5e7038', '#4e5e30'), moss(['#68803c', '#56702e', '#7c9248'], { count: 100 }), logSlices(2600, ['#d8ac6c', '#c89454', '#e6c48c', '#b88048']),
      inside(circle(2080, 850, 330), [wash('#c49058', '#b07c48'), crumbs(['#dcae74', '#946236'], { cover: 50 }), trampledRings(2080, 850, 330, 26, 'rgba(110,64,28,.42)')], [[26, 'rgba(70,40,16,.55)'], [10, '#8a5a2c']]),
      beechLeaves(['#d8842c', '#b85a24', '#e8b040'], { cover: 1.6, len: 17, wide: 6 }),
    ] },

    /* Der Fluss */
    pebbleBank: { ground: [
      wash('#8a98a2', '#7c8a96'), pebbles(['#b8c4cc', '#93a2ae', '#dfe6ea', '#74848f', '#a9b9c6', '#c9c6c0', '#8fa0b8'], { cover: 26, small: 5, large: 27 }),
      mottle(['#f0f4f4', '#5c6c78'], { alpha: 0.24 }), glade('#fff4d0', 0.16),
      inside(around(['reed', 'tree'], 30), [wash('rgba(82,126,84,.9)'), grass(['#4a8a58', '#94c880'], { every: 420, len: 14 })]),
    ], water: { bands: [[60, 'rgba(70,90,100,.5)'], [26, '#aebcc2'], [4, '#dce8ea'], [-4, '#6cc4cc'], [-70, '#44a8bc'], [-170, '#2f8cac'], [-260, '#2678a0']], shore: ['#dfe6ea', '#93a2ae', '#b8c4cc'], shimmer: 'rgba(225,250,255,.3)' } },
    reedMaze: { ground: [
      wash('#6c7040', '#5a6036'), mottle(['#4a4e2a', '#868a4c'], { alpha: 0.5 }), strands(['#d8c878', '#b8a858', '#8c8440', '#ece0a0'], { cover: 15, len: 72, wide: 2.8, angle: 0.12, spread: 0.42 }),
      puddles(70000, '#3e4a30', '#7c8c5c', 16, 40), inside(around(['reed'], 22), [wash('rgba(66,78,36,.8)'), grass(['#7a8a38', '#b4b45c'], { every: 420, len: 16 })]),
    ], water: { bands: [[40, '#3e4426'], [14, '#5c6234'], [-2, '#4c7a58'], [-34, '#3c6a54'], [-70, '#2e5a4e']], shore: ['#7c7a48', '#5c5c34'], pads: 0.5, blooms: '#fff0c8' } },
    rapids: { ground: [
      wash('#2c3a42', '#24323a'), slabs(66, ['#566a76', '#48606e', '#647a86', '#3e525e', '#5c6c74']), mottle(['#1c2a32', '#86a0ac'], { alpha: 0.26 }),
      lichen(['#a8b85c', '#c8c890', '#7ca070'], 30000), glints('#e8f8ff', 34000, 1.8),
    ], water: { bands: [[44, 'rgba(18,30,38,.55)'], [12, '#9cc4d0'], [0, '#e8f8fc'], [-16, '#58b0c8'], [-60, '#3a94b8'], [-120, '#2c7ea8']], shimmer: 'rgba(240,252,255,.55)', foam: true }, border: 'rock' },
    lilyCourt: { ground: [
      wash('#f0e2ba', '#e4d2a4'), crumbs(['#fff4d8', '#d4bc88', '#f8e8c4'], { cover: 40, large: 2.6 }), waves(24, [[3, 'rgba(196,166,110,.42)'], [1.6, 'rgba(255,252,236,.8)', 2.6]], 7),
      inside(alongWater(60), [wash('#7cc094', '#6cb48a'), grass(['#4c9c70', '#a8dca4', '#3f8a64'], { every: 420, len: 13 })], [[16, 'rgba(180,160,100,.5)']]),
      petalsFallen(['#ff9cc4', '#ffc8dc', '#ffffff'], 9000),
    ], water: { bands: [[26, '#4c9470'], [8, '#bfe4c4'], [-3, '#5cc4b4'], [-40, '#3caaa4'], [-100, '#2c9098']], pads: 1.15, blooms: '#ffb4d4' } },

    /* Der Nadelwald */
    needleFloor: { ground: [
      wash('#34584c', '#2a4a42'), moss(['#3c6656', '#4a7a66', '#305448'], { count: 110, radius: 28 }), strands(['#8a6448', '#6c4c38'], { cover: 26, len: 19, wide: 1.4 }),
      inside(slantedLanes(430, 250, -0.22), [wash('#a87c5c', '#946a4e'), strands(['#d8a47c', '#b88460', '#7a5038', '#eac09a', '#94644a'], { cover: 250, len: 21, wide: 1.5 }), mottle(['#6a4430', '#e4b890'], { alpha: 0.3 })],
        [[44, 'rgba(148,106,78,.3)'], [18, 'rgba(110,76,54,.6)']]),
      cones(48000), glade('#ffe8b0', 0.18, 340000),
    ] },
    resinSlope: { ground: [
      wash('#a49c94', '#8e8680'), crumbs(['#bcb4aa', '#7c746e', '#d2cac0'], { cover: 55, large: 5 }), terraces(132, '#d8d0c6', '#48403e'),
      lichen(['#b8b058', '#8c9a5c'], 46000), strands(['#7c5038', '#a06a48'], { cover: 5, len: 17, wide: 1.4 }), amberBeads(17000),
    ], border: 'rock' },
    barkMines: { ground: [
      wash('#e2c290', '#d2ae78'), woodGrain('#f4dcb0', '#a87c4a'), mottle(['#f0d8a8', '#b48a58'], { alpha: 0.3 }),
      beetleGalleries('#a07248', 60000), barkChips(['#6e4428', '#8a5a34', '#5a3620'], 30000), crumbs(['#fff0cc', '#8a6036'], { cover: 12, large: 3 }),
    ] },
    waspCastle: { ground: [
      wash('#4c5a48', '#40503e'), strands(['#5e6e54', '#38463a', '#7a7c5c'], { cover: 130, len: 19, wide: 1.5 }), mottle(['#26322a', '#76826a'], { alpha: 0.36 }),
      paperShreds(['#b0a696', '#d8cebc', '#8e857a'], 15000),
      inside(hull('stump'), [waspPaper(['#c8bca8', '#a89c8c', '#dcd2be', '#8e8478', '#b8aa98', '#cfc6b8']), mottle(['#5c544c', '#f4ecdc'], { alpha: 0.26 })], [[22, 'rgba(24,26,20,.4)']]),
    ] },

    /* Das Moor */
    cottonField: { ground: [
      wash('#96606a', '#80505c'), moss(['#a86870', '#8c545e', '#b88078', '#94804e', '#74464e'], { count: 150, radius: 25 }), mottle(['#5c3840', '#c89a88', '#8c8c50'], { alpha: 0.32 }),
      grass(['#c0b074', '#8a8048'], { every: 1900, len: 19, wide: 1.4, lean: 0.3 }), cottonTufts(4200),
    ] },
    sunkenPath: { ground: [
      wash('#4a3c2e', '#3c3026'), crumbs(['#5c4c3a', '#2a2018', '#6a5844'], { cover: 60, large: 4 }), mottle(['#281e16', '#5e503c', '#42503a'], { alpha: 0.45 }),
      strands(['#5c5238', '#3e3826'], { cover: 8, len: 40, wide: 1.6 }), inside(islands(260000, 40, 80), [wash('#3c4a2c'), moss(['#4a5c34', '#5c7040', '#3a4a2a'])]),
      planks(SUNKEN_PATH, 62),
    ] },
    foggyPools: { ground: [
      wash('#2e5c5a', '#244c4c'), moss(['#34685f', '#2a5654', '#427a6c'], { count: 100, radius: 34 }), mottle(['#143636', '#5c9a8c'], { alpha: 0.4 }),
      grass(['#4c8a78', '#1e4844', '#7ab8a0'], { every: 1300, len: 17 }), glints('#b8ffd8', 42000, 1.8),
    ], water: { bands: [[46, 'rgba(12,34,34,.7)'], [16, '#4c8478'], [0, '#0f3438'], [-50, '#0c2a32'], [-140, '#0a222c']], pads: 0.28, blooms: '#d8c8ff' }, over: [mist('#d8f4ec', 0.34, 62000)] },
    moonPond: { ground: [
      wash('#35457a', '#28356a'), mottle(['#4c60a0', '#1e2850', '#6c84c4'], { alpha: 0.42 }), grass(['#5870b0', '#1e2a58', '#90a8e0', '#44589a'], { every: 640, len: 14 }),
      glade('#c8dcff', 0.26, 330000), glints('#f0f6ff', 13000, 1.7),
    ], water: { bands: [[42, '#1a2450'], [10, '#7c94d0'], [-2, '#16244c'], [-60, '#111c40'], [-130, '#0c1634']], shimmer: 'rgba(200,220,255,.5)', pads: 0.24, blooms: '#e4e8ff' }, over: [moonInPool(1), mist('#a8bcf0', 0.16, 190000)] },

    /* Das Nest */
    nestRuined: { ground: [paintNestFloor] },
    nestRestored: { ground: [paintNestFloor] },
  };

  function paintNestFloor({ g, w, h, rand, world }) {
    const p = palette(world.theme);
    const restored = world.theme === 'nestRestored';
    g.fillStyle = p.floor;
    g.fillRect(0, 0, w, h);
    const R = 34, dx = R * 1.5, dy = R * Math.sqrt(3);
    for (let cx = 0, col = 0; cx < w + R; cx += dx, col++)
      for (let cy = col % 2 ? dy / 2 : 0; cy < h + R; cy += dy) {
        const roll = rand();
        let fill = mix(p.cell, p.floor, rand() * 0.7);
        if (restored && roll < 0.2) fill = mix('#ffd85a', '#fff2b0', rand());
        if (!restored && roll < 0.12) fill = '#0e0703';
        comb(g, cx, cy, R - 2, fill, mix(p.rim, p.floor, rand() * 0.5), 4);
        if (restored && roll < 0.2) ellipse(g, cx - 8, cy - 9, 9, 4, 'rgba(255,255,230,.55)', -0.5);
        if (!restored && roll > 0.94) {
          g.strokeStyle = '#120903';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(cx - R, cy + (rand() - 0.5) * R);
          g.lineTo(cx - R * 0.2, cy + (rand() - 0.5) * R);
          g.lineTo(cx + R * 0.9, cy + (rand() - 0.5) * R * 1.6);
          g.stroke();
        }
      }
    // Außerhalb der Wabenwand liegt nichts mehr vom Nest.
    const wall = world.obstacles.filter((o) => o.kind === 'combWall');
    const xs = wall.map((o) => o.x), ys = wall.map((o) => o.y);
    const rx = (Math.max(...xs) - Math.min(...xs)) / 2, ry = (Math.max(...ys) - Math.min(...ys)) / 2;
    g.save();
    g.translate(Math.min(...xs) + rx, Math.min(...ys) + ry);
    g.scale(1, ry / rx);
    const shade = restored ? '#5a3006' : '#080300';
    const edge = g.createRadialGradient(0, 0, rx * 0.86, 0, 0, rx * 1.25);
    edge.addColorStop(0, rgba(shade, 0));
    edge.addColorStop(1, rgba(shade, restored ? 0.6 : 0.8));
    g.fillStyle = edge;
    g.fillRect(-w, -w, w * 2, w * 2);
    g.restore();
    for (let i = 0; i < w * h / 40000; i++) softSpot(g, rand() * w, rand() * h, 80 + rand() * 180, restored ? (i % 2 ? '#fff0a0' : '#d87a10') : (i % 3 ? '#000000' : '#c07818'), restored ? 0.3 : 0.4);
    if (restored) for (let i = 0; i < w * h / 16000; i++) {
      g.save();
      g.translate(rand() * w, rand() * h);
      g.scale(0.6, 0.6);
      petals(g, 6, 11, 4, ['#ffffff', '#ff9ac0', '#b8a0ff'][i % 3], '#fff4d0', rand());
      disc(g, 3.5, '#ffe25a', '#c88010');
      g.restore();
    }
    else for (let i = 0; i < 26; i++) {
      g.save();
      g.translate(rand() * w, rand() * h);
      g.rotate(rand() * TAU);
      const r = 18 + rand() * 24;
      blob(g, 0, 0, r, rand, rgba(p.honey, 0.3), 0.3, 11, 0.45);
      blob(g, r * 1.3, 0, r * 0.25, rand, rgba(p.honey, 0.3), 0.3, 7);
      ellipse(g, -r * 0.3, -r * 0.12, r * 0.35, r * 0.06, 'rgba(255,230,150,.35)');
      g.restore();
    }
  }

  /* ---------------- Alles zusammen ---------------- */

  // Kronenschatten liegen unter den Stämmen.
  function paintCrownShadows({ g, world }) {
    for (const o of world.obstacles) if (o.crownR) softSpot(g, o.x + o.crownR * 0.25, o.y + o.crownR * 0.3, o.crownR * 1.25, '#0c1404', 0.42);
  }

  // Dichter Rand als sichtbare Grenze: Waben im Nest, sonst Gebüsch oder Fels.
  function paintBorder({ g, w, h, rand, world }, border) {
    const p = palette(world.theme), rocks = [];
    for (const [len, at] of [[w, (t, d) => [t, d]], [w, (t, d) => [t, h - d]], [h, (t, d) => [d, t]], [h, (t, d) => [w - d, t]]])
      for (let t = 0; t < len; t += border === 'rock' ? 52 : 34) {
        const [x, y] = at(t + rand() * 20, -6 + rand() * 14);
        if (p.nest) comb(g, x, y, 34, mix(p.edge, p.wall, rand() * 0.4), p.rim, 3);
        else if (border === 'rock') rocks.push({ kind: 'rock', x, y, r: 28 + rand() * 14, seed: Math.floor(rand() * 1e6) });
        else {
          blob(g, x, y, 30 + rand() * 14, rand, rgba(p.edge, 0.95), 0.25, 9);
          leafMass(g, rand, x, y, 36, [p.edge, p.leaves[0], p.leaves[1], p.leaves[2]], 16, 14);
        }
      }
    paintObstacles(g, rocks, world.theme);
  }

  /** Bemalt den gesamten Boden mit allem, was sich nie bewegt. */
  function paintGround(g, world) {
    const recipe = recipes[world.theme];
    if (!recipe) throw new Error('Kein Bodenrezept für das Thema: ' + world.theme);
    if (world.water.length && !recipe.water) throw new Error('Das Bodenrezept kennt kein Wasser: ' + world.theme);
    const s = createScene(g, world);
    for (const brick of recipe.ground) brick(s);
    if (recipe.water) paintWater(s, recipe.water);
    paintCrownShadows(s);
    for (const brick of recipe.over ?? []) brick(s);
    paintObstacles(g, world.obstacles, world.theme);
    paintBorder(s, recipe.border ?? 'hedge');
  }

  Object.assign(BG.art, { paintGround });
})();
