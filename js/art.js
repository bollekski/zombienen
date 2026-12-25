// Zeichenbibliothek: Grundformen, Bienen, Pflanzen, Hindernisse, Kronen und die gemalten Szenen.
// Böden liegen in art-ground.js, Karten in art-map.js. Beide nehmen ihre Werkzeuge aus BG.art.
(() => {
  const BG = (globalThis.BG ??= {});
  const TAU = Math.PI * 2;

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = (s) => [...String(s)].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const mix = (a, b, t) => {
    const x = rgb(a), y = rgb(b);
    return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
  };
  const rgba = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w));
    c.height = Math.max(1, Math.ceil(h));
    return c;
  }

  function ellipse(g, x, y, rx, ry, fill, rot = 0) {
    g.beginPath();
    g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
    g.fillStyle = fill;
    g.fill();
  }

  // Unregelmäßiger weicher Umriss statt eines Kreises.
  function blobPath(g, x, y, r, rand, wobble, n, squash) {
    g.beginPath();
    traceBlob(g, x, y, r, rand, wobble, n, squash);
  }
  // Hängt den Umriss an einen Pfad an, damit mehrere Flecken zu einer Fläche verschmelzen.
  function traceBlob(path, x, y, r, rand, wobble = 0.22, n = 11, squash = 1) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const d = r * (1 + (rand() - 0.5) * 2 * wobble);
      pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d * squash]);
    }
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    path.moveTo(...mid(pts[n - 1], pts[0]));
    for (let i = 0; i < n; i++) path.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[(i + 1) % n]));
    path.closePath();
  }
  function blob(g, x, y, r, rand, fill, wobble, n, squash) {
    blobPath(g, x, y, r, rand, wobble, n, squash);
    g.fillStyle = fill;
    g.fill();
  }

  function radial(g, x, y, r, stops) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([o, c]) => gr.addColorStop(o, c));
    return gr;
  }
  function softSpot(g, x, y, r, color, alpha) {
    g.fillStyle = radial(g, x, y, r, [[0, rgba(color, alpha)], [1, rgba(color, 0)]]);
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const glowCache = new Map();
  function glow(g, x, y, r, color, alpha = 1, additive = true) {
    let s = glowCache.get(color);
    if (!s) {
      s = canvas(96, 96);
      softSpot(s.getContext('2d'), 48, 48, 48, color, 1);
      glowCache.set(color, s);
    }
    g.save();
    g.globalAlpha *= clamp(alpha);
    if (additive) g.globalCompositeOperation = 'lighter';
    g.drawImage(s, x - r, y - r, r * 2, r * 2);
    g.restore();
  }

  function star(g, x, y, r, fill, rot = 0) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + (i / 10) * TAU - Math.PI / 2, d = i % 2 ? r * 0.45 : r;
      g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(90,50,10,.7)';
    g.stroke();
  }

  function leaf(g, x, y, angle, len, wid, color, vein = true) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.45, -wid, len, 0);
    g.quadraticCurveTo(len * 0.45, wid, 0, 0);
    g.fillStyle = color;
    g.fill();
    if (vein) {
      g.beginPath();
      g.moveTo(1, 0);
      g.lineTo(len * 0.82, 0);
      g.strokeStyle = 'rgba(255,255,220,.3)';
      g.lineWidth = Math.max(0.6, wid * 0.12);
      g.stroke();
    }
    g.restore();
  }

  /* ---------------- Paletten ---------------- */

  // Je Thema: Laub von dunkel nach hell, dichter Rand, Schwebeteilchen, bei Bedarf Fels, Schlamm und Harz.
  // Die Farben des Bodens stehen in den Rezepten in art-ground.js.
  const base = {
    leaves: ['#2f6b32', '#43873a', '#62a544', '#8cc456'], edge: '#3c7433', ambient: 'pollen',
    rock: ['#dcdccf', '#98998e', '#55584f'], mud: ['#3a2c1c', '#5a4630', '#c8c0a8'], resin: '#d8861c', lichen: '#6f9a3a',
  };
  const outdoors = (o) => ({ ...base, ...o });
  const palettes = {
    meadow: base,
    daisies: outdoors({ leaves: ['#3a7a34', '#54963e', '#78b44a', '#a8d260'], edge: '#4a863a' }),
    brambles: outdoors({ leaves: ['#26502a', '#386a32', '#55863c', '#7ca44c'], edge: '#233f22' }),
    hazel: outdoors({ leaves: ['#4a6b28', '#688a30', '#8fa83c', '#bcc552'], edge: '#4c5e28', ambient: 'leaves', rock: ['#eadfc4', '#b8a684', '#6e5f46'] }),
    edge: outdoors({ leaves: ['#35602a', '#4f7c30', '#78963a', '#b0a848'], edge: '#27492a', ambient: 'leaves' }),
    forest: outdoors({ leaves: ['#1f4a2b', '#2d6134', '#437c3a', '#6a9c46'], edge: '#2c3420', ambient: 'leaves' }),
    brook: outdoors({ leaves: ['#2a6a44', '#3e8650', '#62a65c', '#96c878'], edge: '#2f6a46' }),
    sickgrove: outdoors({ leaves: ['#35304a', '#4b4060', '#655a5e', '#817a52'], edge: '#2a2338', ambient: 'spores', rock: ['#b8b0c0', '#7c7488', '#443c54'], lichen: '#8a6aa8' }),
    rain: outdoors({ leaves: ['#193a34', '#285044', '#3a6a52', '#56885f'], edge: '#16302c', ambient: 'rain', mud: ['#2a251e', '#3e382e', '#a8c0d0'], rock: ['#a8b4b8', '#6c787c', '#384246'] }),
    returning: outdoors({ leaves: ['#4a4a22', '#6a662a', '#928a36', '#c4b04c'], edge: '#4c4420', rock: ['#eadcb8', '#ae9a74', '#665640'] }),
    oldOaks: outdoors({ leaves: ['#2c4a22', '#44682a', '#658a34', '#9aae4a'], edge: '#24381a', ambient: 'leaves' }),
    mushroomDell: outdoors({ leaves: ['#1f3d30', '#2f5a3e', '#4a7c4c', '#7ca663'], edge: '#152a22' }),
    fallenGiant: outdoors({ leaves: ['#2a5030', '#3f7038', '#639444', '#a0bc58'], edge: '#2c2a18' }),
    stagThrone: outdoors({ leaves: ['#6a3418', '#9a5420', '#c47e2a', '#e0ac48'], edge: '#3c2412', ambient: 'leaves' }),
    pebbleBank: outdoors({ leaves: ['#2f6b4a', '#46885a', '#6cab6a', '#a4cf80'], edge: '#3a6658', rock: ['#eef2f2', '#a4b0b6', '#59666e'] }),
    reedMaze: outdoors({ leaves: ['#4a5a24', '#6a7a30', '#8f9a44', '#c0bc68'], edge: '#37421c' }),
    rapids: outdoors({ leaves: ['#1e4a40', '#2f6450', '#4c8660', '#7eac78'], edge: '#1e3238', rock: ['#a8bac4', '#647884', '#2c3a44'], lichen: '#8aa850' }),
    lilyCourt: outdoors({ leaves: ['#2a6a50', '#3f8a60', '#6cb078', '#b0d890'], edge: '#2c5e4c', rock: ['#fff4e0', '#cbbfa8', '#7e7464'] }),
    needleFloor: outdoors({ leaves: ['#173a2c', '#255038', '#3a6c44', '#64905a'], edge: '#182c20', ambient: 'dust' }),
    resinSlope: outdoors({ leaves: ['#1c4034', '#2c5a42', '#447850', '#74a068'], edge: '#2a3028', rock: ['#d4ccc4', '#8e8680', '#474240'], lichen: '#a8a04a' }),
    barkMines: outdoors({ leaves: ['#1f3c28', '#305636', '#4c7444', '#7a9858'], edge: '#3a2414', ambient: 'dust' }),
    waspCastle: outdoors({ leaves: ['#24382c', '#3a5440', '#567454', '#869a70'], edge: '#3c3a34', ambient: 'dust' }),
    cottonField: outdoors({ leaves: ['#4a5c3a', '#66784a', '#8a9a5c', '#b8be84'], edge: '#4c4438', mud: ['#33231c', '#4c352a', '#b8a898'] }),
    sunkenPath: outdoors({ leaves: ['#2e4030', '#445a3c', '#62784a', '#8e9c62'], edge: '#17160f', ambient: 'dust', mud: ['#120f0a', '#2c2a20', '#9cb0a0'] }),
    foggyPools: outdoors({ leaves: ['#1c3f40', '#2e5a56', '#4a7c70', '#80a690'], edge: '#14302f' }),
    moonPond: outdoors({ leaves: ['#1c2a50', '#2c4068', '#466088', '#86a2c0'], edge: '#101a38', ambient: 'sparkle', rock: ['#c0d0ec', '#6a7ca4', '#303c60'], mud: ['#0e1428', '#1c2440', '#90a8d8'], lichen: '#6a88b0' }),
    nestRuined: { nest: true, floor: '#4a2f18', wall: '#6b4520', cell: '#2a180c', rim: '#8a5c26', honey: '#c98a1c', ambient: 'dust', leaves: ['#35251a'], edge: '#140b05' },
    nestRestored: { nest: true, floor: '#d99a2e', wall: '#f0b640', cell: '#f5c552', rim: '#ffe49a', honey: '#ffc62e', ambient: 'sparkle', leaves: ['#c8861e'], edge: '#8a5612' },
  };
  function palette(theme) {
    const p = palettes[theme];
    if (!p) throw new Error('Unbekanntes Thema: ' + theme);
    return p;
  }

  /* ---------------- Bienen ---------------- */

  const bee = (o) => ({
    body: '#f6b81f', light: '#ffe27a', stripe: '#43260f', fuzz: '#ffd45c', head: '#4a2b12', face: '#f3b53a', eye: '#1c0f08', leg: '#3a220e',
    wing: '#dff2ff', abdomen: [-12, 13.5, 10.5], thorax: 8.6, headR: 8.4, stripes: 3, wingLen: 24, size: 1, ...o,
  });
  const zombie = (o) => bee({
    body: '#8f9a6a', light: '#b4bd8c', stripe: '#4d3566', fuzz: '#8c7a9c', head: '#554768', face: '#9aa678', eye: '#d8ff4a', leg: '#3c3048',
    wing: '#c3b5d6', zombie: true, ...o,
  });
  const looks = {
    nela: bee({ extra: 'tuft' }),
    juna: bee({ body: '#ff9d1e', light: '#ffd06a', fuzz: '#ffbe4a', face: '#ffac35', extra: 'scarf', bent: true }),
    moos: bee({ body: '#b9b43a', light: '#e6e27a', fuzz: '#9fc24e', stripe: '#33401a', head: '#3c4520', face: '#c8c24a', abdomen: [-12, 13, 11.5], extra: 'moss' }),
    bernstein: bee({ body: '#d9761a', light: '#ffb854', fuzz: '#e89a3a', stripe: '#5a1e08', head: '#5a2408', face: '#e08a2a', abdomen: [-12.5, 14, 12], thorax: 9.6, extra: 'amber' }),
    distel: bee({ body: '#d9b04a', light: '#f8e090', fuzz: '#b98ad8', stripe: '#3d1f52', head: '#3d2350', face: '#d8a860', abdomen: [-12, 14, 9], extra: 'thistle' }),
    tau: bee({ body: '#e8d88a', light: '#fff8cc', fuzz: '#d4efff', stripe: '#27506a', head: '#2a485c', face: '#e8d890', wing: '#c8ecff', extra: 'dew' }),
    queen: bee({ body: '#ffbf2a', light: '#ffe995', fuzz: '#fff0b0', abdomen: [-18, 21, 12], wingLen: 30, extra: 'crown' }),
    'zombie:shuffler': zombie({ body: '#9a9c72', abdomen: [-11, 12.5, 12], ragged: 1, extra: 'hunch' }),
    'zombie:runner': zombie({ body: '#a0a866', stripe: '#63307a', abdomen: [-13, 15, 7], thorax: 7, headR: 6.4, wingLen: 27, ragged: 1, extra: 'spikes' }),
    'zombie:spitter': zombie({ body: '#7e9a5a', stripe: '#3f4a2e', fuzz: '#7a8a5c', abdomen: [-14, 15, 13], ragged: 1, extra: 'sac' }),
    'zombie:drone': zombie({ body: '#77708c', light: '#a49cb8', stripe: '#2e2440', fuzz: '#655878', abdomen: [-13, 15, 14], thorax: 11.5, headR: 9, wingLen: 22, ragged: 1, extra: 'plates' }),
    'zombie:splitter': zombie({ body: '#99906a', stripe: '#5e3058', abdomen: [-13, 13.5, 12], ragged: 1, extra: 'pods' }),
    'zombie:queen': zombie({ body: '#8d8a5e', light: '#c0ba88', stripe: '#46205c', fuzz: '#7c5a98', abdomen: [-19, 22, 13.5], wingLen: 31, ragged: 2, eye: '#ffef5a', extra: 'brokenCrown' }),
  };
  const residentAccents = ['#e86a6a', '#6aa8e8', '#8ac850', '#c880d8', '#f0f0e0', '#40c0b0'];
  residentAccents.forEach((accent, i) => {
    looks['resident' + i] = bee({ extra: 'cap', accent, body: ['#f6b81f', '#e8a830', '#ffca3a'][i % 3], abdomen: [-12, 13 + (i % 3), 10 + (i % 2)] });
  });
  looks['zombie:nurse'] = zombie({ body: '#b0a890', light: '#dcd6c4', stripe: '#6a4a80', fuzz: '#d8d0dc', abdomen: [-11, 12, 10.5], wingLen: 26, ragged: 1, extra: 'bonnet' });
  // Geheilt behält jede Biene Statur und Eigenart, aber Farbe und heile Flügel kehren zurück.
  const healedLooks = {
    shuffler: { body: '#f0b030', abdomen: [-11, 12.5, 12], extra: 'cap', accent: '#c8a060' },
    runner: { body: '#ffd040', abdomen: [-13, 15, 7], thorax: 7, headR: 6.4, wingLen: 27, extra: 'tuft' },
    nurse: { body: '#f8d890', light: '#fff4d4', fuzz: '#ffffff', abdomen: [-11, 12, 10.5], wingLen: 26, extra: 'bonnet' },
    spitter: { body: '#d8c040', fuzz: '#c8e070', abdomen: [-14, 15, 13], extra: 'cap', accent: '#8ac850' },
    drone: { body: '#e09a28', stripe: '#3a2010', abdomen: [-13, 15, 14], thorax: 11.5, headR: 9, wingLen: 22, extra: 'cap', accent: '#6a8ab8' },
    splitter: { body: '#f0a848', abdomen: [-13, 13.5, 12], extra: 'cap', accent: '#c880d8' },
    queen: looks.queen,
  };
  for (const [type, look] of Object.entries(healedLooks)) looks['healed:' + type] = bee(look);
  function lookOf(name) {
    const l = looks[name];
    if (!l) throw new Error('Unbekanntes Aussehen: ' + name);
    return l;
  }

  const RES = 2, SW = 96, SH = 64, OX = 56, OY = 32;
  const beeCache = new Map();
  // Die Königin wird groß gezeichnet und braucht feinere Bilder.
  const resOf = (name) => (name.endsWith('queen') ? 4 : RES);

  function paintLegs(g, l) {
    g.strokeStyle = l.leg;
    g.lineWidth = 1.7;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        const bx = 7 - i * 4.5;
        g.beginPath();
        g.moveTo(bx, s * 5);
        g.lineTo(bx + 4 - i * 3, s * (l.thorax + 4.5));
        g.lineTo(bx + 6 - i * 5.5, s * (l.thorax + 9));
        g.stroke();
      }
  }

  function paintBee(g, l, rand) {
    paintLegs(g, l);
    const [ax, arx, ary] = l.abdomen;
    const outline = l.zombie ? '#241a30' : '#3a1f08';
    // Stachel
    g.beginPath();
    g.moveTo(ax - arx + 2, -2.6);
    g.lineTo(ax - arx - 7, 0);
    g.lineTo(ax - arx + 2, 2.6);
    g.fillStyle = l.zombie ? '#b7c95a' : '#2a1808';
    g.fill();
    // Hinterleib
    const abdomenPath = () => {
      g.beginPath();
      g.moveTo(ax + arx, 0);
      g.bezierCurveTo(ax + arx * 0.9, -ary * 1.25, ax - arx * 0.55, -ary * 1.18, ax - arx, 0);
      g.bezierCurveTo(ax - arx * 0.55, ary * 1.18, ax + arx * 0.9, ary * 1.25, ax + arx, 0);
      g.closePath();
    };
    abdomenPath();
    g.fillStyle = radial(g, ax + arx * 0.2, -ary * 0.45, arx * 1.7, [[0, l.light], [0.45, l.body], [1, mix(l.body, outline, 0.5)]]);
    g.fill();
    g.save();
    abdomenPath();
    g.clip();
    g.fillStyle = l.stripe;
    for (let i = 0; i < l.stripes; i++) {
      const x = ax + arx * 0.42 - i * arx * 0.52, w = arx * 0.24;
      g.beginPath();
      g.moveTo(x, -ary * 1.3);
      g.quadraticCurveTo(x - 4.5, 0, x, ary * 1.3);
      g.lineTo(x - w, ary * 1.3);
      g.quadraticCurveTo(x - w - 4.5, 0, x - w, -ary * 1.3);
      if (l.zombie) g.lineTo(x - w * 0.4 + rand() * 3, -ary * 0.3);
      g.closePath();
      g.fill();
    }
    softSpot(g, ax + 2, -ary * 0.55, ary * 0.8, '#ffffff', l.zombie ? 0.18 : 0.45);
    if (l.zombie) for (let i = 0; i < 5; i++) ellipse(g, ax + (rand() - 0.6) * arx, (rand() - 0.5) * ary * 1.5, 1 + rand() * 2.4, 1 + rand() * 1.6, rgba('#3b2450', 0.6));
    g.restore();
    abdomenPath();
    g.strokeStyle = rgba(outline, 0.75);
    g.lineWidth = 1.3;
    g.stroke();
    extrasBelow(g, l, rand);
    // pelziger Brustteil
    const tr = l.thorax;
    ellipse(g, 3, 0, tr, tr * 1.02, mix(l.fuzz, outline, 0.45));
    for (let i = 0; i < 120; i++) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * tr;
      const px = 3 + Math.cos(a) * d, py = Math.sin(a) * d;
      const shade = clamp((py + tr) / (tr * 2) + (rand() - 0.5) * 0.4);
      g.strokeStyle = mix(mix(l.fuzz, '#ffffff', 0.3), mix(l.fuzz, outline, 0.4), shade);
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(a) * 2.8 - 0.8, py + Math.sin(a) * 2.8);
      g.stroke();
    }
    // Kopf
    const hr = l.headR;
    ellipse(g, 14, 0, hr * 0.92, hr, radial(g, 17, -2, hr * 1.6, [[0, l.face], [0.65, mix(l.face, l.head, 0.35)], [1, l.head]]));
    for (const s of [-1, 1]) {
      const ex = 16, ey = s * hr * 0.6;
      if (l.zombie) {
        ellipse(g, ex, ey, 3.8, 3, '#1d1228', s * 0.4);
        ellipse(g, ex + 0.5, ey, s < 0 ? 2.6 : 1.9, s < 0 ? 2.2 : 1.6, l.eye);
      } else {
        ellipse(g, ex, ey, 4.2, 3.2, l.eye, s * 0.5);
        ellipse(g, ex + 1.3, ey - 1, 1.3, 1.3, '#ffffff');
        ellipse(g, ex - 1, ey + 1, 0.6, 0.6, '#ffffff');
      }
    }
    // Fühler
    g.lineCap = 'round';
    g.strokeStyle = l.head;
    g.lineWidth = 1.5;
    for (const s of [-1, 1]) {
      const bent = (l.bent && s < 0) || (l.zombie && s > 0);
      const tip = bent ? [22, s * 13] : [27, s * 9.5];
      g.beginPath();
      g.moveTo(18, s * 2.5);
      if (bent) {
        g.lineTo(25, s * 8);
        g.lineTo(...tip);
      } else g.quadraticCurveTo(24, s * 3.5, ...tip);
      g.stroke();
      ellipse(g, ...tip, 1.7, 1.7, l.zombie ? '#9a78b8' : l.head);
    }
    extrasAbove(g, l, rand);
  }

  function extrasBelow(g, l, rand) {
    const [ax, arx, ary] = l.abdomen;
    if (l.extra === 'sac') {
      ellipse(g, ax - 6, 0, 13, 12, radial(g, ax - 9, -4, 17, [[0, '#f4ffa0'], [0.5, '#a8d83a'], [1, '#4a6a1c']]));
      for (let i = 0; i < 6; i++) ellipse(g, ax - 4 + (rand() - 0.5) * 17, (rand() - 0.5) * 15, 1.4, 1.4, '#e8ff80');
    }
    if (l.extra === 'pods') {
      [[-18, -11, 7.5], [-10, 12, 7], [-25, 4, 6.5], [-5, -12, 5]].forEach(([x, y, r]) => {
        ellipse(g, x, y, r, r, radial(g, x - 2, y - 2, r * 1.4, [[0, '#f2c8ff'], [0.5, '#9c5ab0'], [1, '#4a2058']]));
        for (let i = 0; i < 4; i++) ellipse(g, x + (rand() - 0.5) * r, y + (rand() - 0.5) * r, 0.9, 0.9, '#e8ff70');
      });
    }
    if (l.extra === 'spikes') {
      g.fillStyle = '#4a2a60';
      for (let i = 0; i < 4; i++)
        for (const s of [-1, 1]) {
          const x = ax + 8 - i * 6;
          g.beginPath();
          g.moveTo(x, s * ary * 0.7);
          g.lineTo(x - 11, s * (ary + 7));
          g.lineTo(x - 5, s * ary * 0.6);
          g.fill();
        }
    }
    if (l.extra === 'plates') {
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.ellipse(ax + 6 - i * 7, 0, 5, ary * (0.92 - i * 0.14), 0, Math.PI * 0.5, Math.PI * 1.5);
        g.strokeStyle = '#b9b0cc';
        g.lineWidth = 2.2;
        g.stroke();
      }
    }
    if (l.extra === 'moss') for (let i = 0; i < 16; i++) ellipse(g, ax + (rand() - 0.5) * 14, (rand() - 0.5) * 12, 1.8, 1.4, ['#6f9a2e', '#9cc44a', '#507824'][i % 3]);
    if (l.extra === 'amber') for (let i = 0; i < 3; i++) ellipse(g, ax - 6 + i * 6, 0, 2.2, 3, radial(g, ax - 7 + i * 6, -1, 4, [[0, '#fff4b0'], [1, '#c05808']]));
    if (l.extra === 'dew') [[-18, -4], [-8, 5], [-12, -7]].forEach(([x, y]) => { ellipse(g, x, y, 2.4, 2.4, 'rgba(190,235,255,.9)'); ellipse(g, x - 0.7, y - 0.8, 0.9, 0.9, '#fff'); });
  }

  function extrasAbove(g, l, rand) {
    const e = l.extra;
    if (e === 'tuft') for (let i = -1; i <= 1; i++) leaf(g, 9, i * 1.5, Math.PI + i * 0.5, 6, 1.8, '#ffe58a', false);
    if (e === 'scarf') {
      leaf(g, 7, 4, Math.PI * 0.8, 17, 4.5, '#2a6fd0');
      leaf(g, 7, 3, Math.PI * 0.93, 13, 3.5, '#3d8ae8');
      g.strokeStyle = '#2f7ada';
      g.lineWidth = 4.6;
      g.beginPath();
      g.ellipse(8, 0, 2.6, 7.4, 0, -Math.PI * 0.6, Math.PI * 0.6);
      g.stroke();
      ellipse(g, 9, 5.5, 2.6, 2.6, '#1f5ab0');
    }
    if (e === 'moss') { leaf(g, 8, -2, -2.4, 11, 4, '#6fa832'); leaf(g, 8, 1, 2.7, 8, 3, '#8cc240'); }
    if (e === 'amber') {
      g.strokeStyle = '#7a4a10';
      g.lineWidth = 1.2;
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(15.5, s * 4.6, 4.6, 3.9, 0, 0, TAU); g.stroke(); }
    }
    if (e === 'thistle') for (let i = 0; i < 9; i++) leaf(g, 8, 0, Math.PI - 1 + i * 0.25, 9 + rand() * 4, 1.4, i % 2 ? '#c46ae0' : '#e29af0', false);
    if (e === 'dew') { ellipse(g, 6, -3, 2, 2, 'rgba(220,245,255,.95)'); ellipse(g, 1, 4, 1.6, 1.6, 'rgba(220,245,255,.95)'); }
    if (e === 'cap') leaf(g, 17, 0, Math.PI, 13, 6, l.accent);
    if (e === 'bonnet') {
      ellipse(g, 13, 0, 5.5, 7.5, '#f4f0f4');
      g.fillStyle = l.zombie ? '#a050c0' : '#e86a6a';
      g.fillRect(11.8, -3.6, 2.4, 7.2);
      g.fillRect(9.4, -1.2, 7.2, 2.4);
    }
    if (e === 'hunch') {
      ellipse(g, -1, -7, 8, 6.5, radial(g, -3, -9, 10, [[0, '#a892bc'], [1, '#56406c']]));
      leaf(g, -2, -8, -2.5, 13, 4, '#7a6a2c');
      leaf(g, -12, 6, 2.4, 10, 3.2, '#8a5a2c');
    }
    if (e === 'plates') {
      g.fillStyle = '#d8cfa8';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(14, s * 7);
        g.quadraticCurveTo(24, s * 17, 31, s * 10);
        g.quadraticCurveTo(22, s * 11, 19, s * 4);
        g.fill();
      }
      ellipse(g, 3, 0, 7, 8.5, rgba('#40305a', 0.75));
      leaf(g, -3, 0, 0, 13, 3.5, '#a89cc0');
    }
    if (e === 'crown' || e === 'brokenCrown') {
      const broken = e === 'brokenCrown';
      g.beginPath();
      [[8, -8], [20, -10], [15, -4.5], [22, 0], [15, 4.5], broken ? [15, 8] : [20, 10], [8, 8], [11, 0]].forEach((p) => g.lineTo(...p));
      g.closePath();
      g.fillStyle = broken ? '#8a7a3a' : '#ffd23c';
      g.fill();
      g.strokeStyle = broken ? '#3a2a40' : '#9a6208';
      g.lineWidth = 1.2;
      g.stroke();
      ellipse(g, 12, 0, 2, 2, broken ? '#c24ad8' : '#ff5a7a');
    }
  }

  // Körper werden je Aussehen und Färbung einmal vorgerendert.
  function beeSprite(name, variant) {
    const key = name + '|' + variant;
    let s = beeCache.get(key);
    if (s) return s;
    s = canvas(SW * resOf(name), SH * resOf(name));
    const g = s.getContext('2d');
    g.scale(resOf(name), resOf(name));
    g.translate(OX, OY);
    if (variant === 'normal') paintBee(g, lookOf(name), rng(hash(name)));
    else {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(beeSprite(name, 'normal'), 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = { flash: 'rgba(255,70,50,.65)', white: 'rgba(255,255,255,.8)', pale: 'rgba(165,185,235,.38)', dead: 'rgba(90,85,90,.65)' }[variant];
      g.fillRect(0, 0, s.width, s.height);
    }
    beeCache.set(key, s);
    return s;
  }

  function wingShape(g, len, ragged, color) {
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.25, -len * 0.3, len * 0.95, -len * 0.34, len, -len * 0.06);
    if (ragged) {
      g.lineTo(len * 0.78, len * 0.02);
      g.lineTo(len * 0.92, len * 0.16);
      g.lineTo(len * 0.62, len * 0.12);
      g.lineTo(len * 0.56, len * 0.26);
      g.lineTo(len * 0.36, len * 0.13);
    } else g.bezierCurveTo(len * 0.98, len * 0.24, len * 0.45, len * 0.26, 0, 0);
    g.closePath();
    g.fillStyle = rgba(color, ragged ? 0.42 : 0.46);
    g.fill();
    g.strokeStyle = ragged ? 'rgba(70,45,95,.8)' : 'rgba(90,130,170,.75)';
    g.lineWidth = 0.9;
    g.stroke();
    g.beginPath();
    g.moveTo(1, -0.5);
    g.quadraticCurveTo(len * 0.45, -len * 0.14, len * 0.86, -len * 0.1);
    g.moveTo(len * 0.3, -len * 0.08);
    g.quadraticCurveTo(len * 0.45, len * 0.06, len * 0.68, len * 0.07);
    g.lineWidth = 0.6;
    g.stroke();
    if (ragged) ellipse(g, len * 0.6, -len * 0.08, len * 0.07, len * 0.045, 'rgba(50,30,70,.55)');
  }

  // Eine Biene samt Flügelschlag und Augenglut ist je Phase ein fertiges Bild, so wird je Biene nur einmal gedreht.
  const FW = 112, FH = 84, FX = 60, FY = 42;
  const frameCache = new Map();

  function beeFrame(name, variant, phase, glowing) {
    const key = name + '|' + variant + '|' + phase + '|' + glowing;
    let s = frameCache.get(key);
    if (s) return s;
    const l = lookOf(name);
    s = canvas(FW * resOf(name), FH * resOf(name));
    const g = s.getContext('2d');
    g.scale(resOf(name), resOf(name));
    g.translate(FX, FY);
    g.drawImage(beeSprite(name, variant), -OX, -OY, SW, SH);
    const still = phase === 'still';
    const flap = still ? 0 : phase;
    for (const side of [-1, 1]) {
      // Ein gebrochener Flügel macht den Schlurfer schon am Umriss erkennbar.
      const len = l.extra === 'hunch' && side > 0 ? l.wingLen * 0.6 : l.wingLen;
      g.save();
      g.translate(3, side * 5.5);
      g.scale(1, side);
      g.rotate(still ? 2.55 : 1.72 + flap * 0.3);
      g.scale(1, still ? 0.8 : 0.9 + flap * 0.12);
      wingShape(g, len, l.ragged, l.wing);
      g.rotate(0.55);
      wingShape(g, len * 0.68, l.ragged, l.wing);
      g.restore();
    }
    if (glowing) for (const side of [-1, 1]) glow(g, 16.5, side * l.headR * 0.6, 5.6, l.eye, 0.75);
    s.key = key;
    frameCache.set(key, s);
    return s;
  }

  // Gedrehte Fassungen in Gerätepixeln: Kopieren ohne Drehen und Skalieren ist um ein Vielfaches billiger.
  const TURNS = 48, REACH = 52;
  const turnCache = new Map();
  function turnedFrame(frame, turn, pixels) {
    const key = frame.key + '|' + turn + '|' + pixels;
    let s = turnCache.get(key);
    if (s) return s;
    if (turnCache.size > 900) turnCache.clear();
    s = canvas(REACH * 2 * pixels / 20, REACH * 2 * pixels / 20);
    const g = s.getContext('2d');
    g.translate(s.width / 2, s.height / 2);
    g.rotate((turn / TURNS) * TAU);
    g.scale(pixels / 20, pixels / 20);
    g.drawImage(frame, -FX, -FY, FW, FH);
    turnCache.set(key, s);
    return s;
  }

  let shadowSprite = null;
  function beeShadow() {
    if (!shadowSprite) {
      shadowSprite = canvas(64, 40);
      ellipse(shadowSprite.getContext('2d'), 32, 20, 30, 18, 'rgba(25,30,10,.25)');
    }
    return shadowSprite;
  }

  function drawStatus(g, { x, y, scale = 1, state, stateT = 0, wingT = 0 }) {
    if (state !== 'paralyzed' && state !== 'dazed') return;
    const r = 27 * scale;
    if (state === 'paralyzed') {
      const left = clamp(1 - stateT);
      g.lineCap = 'round';
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.strokeStyle = 'rgba(40,25,10,.45)';
      g.lineWidth = 4.5;
      g.stroke();
      g.beginPath();
      g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * left);
      // Rot und pulsierend, kurz bevor die Lähmung endet.
      g.strokeStyle = left < 0.25 ? (Math.sin(wingT * 16) > 0 ? '#ff5236' : '#ffb03a') : '#ffe25a';
      g.lineWidth = 3;
      g.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const a = wingT * 3.2 + (i / 3) * TAU;
      star(g, x + Math.cos(a) * r * 0.62, y - r * 0.62 + Math.sin(a) * r * 0.24, 6 * Math.max(0.9, scale * 0.8), '#fff07a', a);
    }
  }

  function drawBee(g, { x, y, angle = 0, scale = 1, look, wingT = 0, state = 'fly', stateT = 0, overlay = true, shadow = true }) {
    const l = lookOf(look);
    const still = state === 'paralyzed' || state === 'dead' || state === 'dazed';
    let lunge = 0, sx = 1, sy = 1, jx = 0, rot = angle, variant = 'normal';
    if (state === 'sting') { const k = Math.sin(clamp(stateT) * Math.PI); lunge = 7 * k; sx = 1 + 0.18 * k; sy = 1 - 0.1 * k; }
    if (state === 'dash') { sx = 1.28; sy = 0.82; }
    if (state === 'hurt') { variant = Math.sin(stateT * 30) > 0 ? 'white' : 'flash'; jx = Math.sin(stateT * 50) * 2.5; }
    if (state === 'windup') { const k = clamp(stateT); jx = Math.sin(wingT * 70) * 2 * k; sx = 1 - 0.14 * k; sy = 1 + 0.18 * k; if (Math.sin(wingT * (14 + k * 26)) > 0.2) variant = 'flash'; }
    if (state === 'attack') { sx = 1.22; sy = 0.88; lunge = 4; }
    if (state === 'recover') { sx = 0.94; sy = 1.06; }
    if (state === 'stagger') { rot += Math.sin(wingT * 34) * 0.3; variant = stateT < 0.35 ? 'white' : 'normal'; }
    if (state === 'paralyzed') { variant = 'pale'; if (stateT > 0.75) jx = Math.sin(wingT * 60) * 2; }
    if (state === 'dead') { variant = 'dead'; rot += 0.5; }
    if (state === 'wander' && l.zombie) rot += Math.sin(wingT * 3 + hash(look)) * 0.09;
    const bob = still ? 0 : Math.sin(wingT * 5 + x * 0.05) * 1.6;

    const phase = still ? 'still' : state === 'dash' ? 0 : Math.round(Math.sin(wingT * 47));
    const glowing = Boolean(l.zombie) && state !== 'paralyzed' && state !== 'dead';

    g.save();
    g.translate(x, y);
    if (shadow) {
      const h = still ? 4 : 17;
      g.drawImage(beeShadow(), (h * 0.4 - 17) * scale, (h - 10) * scale, 34 * scale, 21 * scale);
    }
    g.translate(jx * scale, bob * scale);
    const m = g.getTransform();
    const frame = beeFrame(look, variant, phase, glowing);
    if (m.b === 0 && m.c === 0 && sx === 1 && sy === 1 && state !== 'dash') {
      // Größe in Zwanzigstel-Stufen, damit ähnliche Bienen sich Bilder teilen.
      const image = turnedFrame(frame, ((Math.round((rot / TAU) * TURNS) % TURNS) + TURNS) % TURNS, Math.round(scale * m.a * 20));
      const cx = m.e + Math.cos(rot) * lunge * scale * m.a, cy = m.f + Math.sin(rot) * lunge * scale * m.a;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(image, Math.round(cx - image.width / 2), Math.round(cy - image.height / 2));
    } else {
      g.rotate(rot);
      g.scale(scale, scale);
      g.translate(lunge, 0);
      g.scale(sx, sy);
      if (state === 'dash') {
        g.globalAlpha = 0.22;
        for (let i = 1; i <= 3; i++) g.drawImage(beeSprite(look, 'white'), -OX - i * 13, -OY, SW, SH);
        g.globalAlpha = 1;
      }
      g.drawImage(frame, -FX, -FY, FW, FH);
    }
    g.restore();
    if (overlay) drawStatus(g, { x, y, scale, state, stateT, wingT });
  }

  /* ---------------- Pflanzen ---------------- */

  const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  // Überschwingen lässt die Blüte aufspringen.
  const pop = (t) => { t = clamp(t); return t === 0 ? 0 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; };

  function petals(g, n, len, wid, color, tip, rot = 0) {
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TAU;
      leaf(g, 0, 0, a, len, wid, color, false);
      leaf(g, Math.cos(a) * len * 0.25, Math.sin(a) * len * 0.25, a, len * 0.62, wid * 0.55, tip, false);
    }
  }
  const disc = (g, r, light, dark) => ellipse(g, 0, 0, r, r, radial(g, -r * 0.35, -r * 0.35, r * 1.6, [[0, light], [1, dark]]));

  function acorn(g, x, y, k) {
    ellipse(g, x + 0.8, y + 1.4, 3.6 * k, 4.6 * k, 'rgba(30,20,5,.3)');
    ellipse(g, x, y + 1.2 * k, 3.2 * k, 4.2 * k, radial(g, x - 1, y, 6 * k, [[0, '#f0c060'], [1, '#8a5418']]));
    ellipse(g, x, y - 1.8 * k, 3.7 * k, 2.6 * k, '#6e4c22');
  }

  // Eichenblatt mit runden Lappen, anders als alle übrigen Blätter schon am Umriss zu erkennen.
  function oakLeaf(g, x, y, angle, len, color) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.scale(len / 20, len / 20);
    g.beginPath();
    g.ellipse(10, 0, 9.5, 2.7, 0, 0, TAU);
    for (const [lx, out, r] of [[5, 2.6, 2.3], [10, 3.9, 2.9], [15, 2.8, 2.5]])
      for (const s of [-1, 1]) {
        const tilt = s * 0.95;
        g.moveTo(lx + Math.cos(tilt) * r * 1.5, s * out + Math.sin(tilt) * r * 1.5);
        g.ellipse(lx, s * out, r * 1.5, r * 0.82, tilt, 0, TAU);
      }
    g.moveTo(21, 0);
    g.ellipse(18, 0, 3, 2.8, 0, 0, TAU);
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = 'rgba(255,250,210,.4)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-2, 0); g.lineTo(18, 0);
    for (const vx of [5, 10]) { g.moveTo(vx, 0); g.lineTo(vx + 2.5, -3.4); g.moveTo(vx, 0); g.lineTo(vx + 2.5, 3.4); }
    g.stroke();
    g.restore();
  }

  const heads = {
    daisy(g) { petals(g, 14, 11, 2.6, '#f4f0e6', '#ffffff'); disc(g, 4.2, '#ffe25a', '#d08a10'); },
    poppy(g) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        ellipse(g, Math.cos(a) * 5, Math.sin(a) * 5, 7.6, 7, radial(g, 0, 0, 13, [[0, '#8a1008'], [0.45, '#e8301c'], [1, '#ff7a3a']]));
      }
      disc(g, 3.6, '#6a5a78', '#181018');
      for (let i = 0; i < 9; i++) ellipse(g, Math.cos(i * 0.7) * 5, Math.sin(i * 0.7) * 5, 0.9, 0.9, '#2a1018');
    },
    cornflower(g) {
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 9; i++) {
          g.save();
          g.rotate((i / 9) * TAU + k * 0.35);
          const len = 12 - k * 4;
          g.beginPath();
          [[1, 0], [len, -3.4], [len * 0.8, -1], [len + 1, 0], [len * 0.8, 1], [len, 3.4]].forEach((p) => g.lineTo(...p));
          g.fillStyle = k ? '#7a9cff' : '#3a62d8';
          g.fill();
          g.restore();
        }
      disc(g, 3, '#8a68c8', '#301a68');
    },
    tulip(g) {
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + k * 1.05;
          ellipse(g, Math.cos(a) * 3.6, Math.sin(a) * 3.6, 7.2, 5.4, k ? '#ff8aa0' : '#e8487a', a);
          ellipse(g, Math.cos(a) * 4.6, Math.sin(a) * 4.6, 4, 2.4, 'rgba(255,230,200,.45)', a);
        }
      disc(g, 3, '#ffd04a', '#9a2a40');
    },
    lavender(g) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.3;
        for (let j = 1; j <= 6; j++) {
          const d = j * 2.4, s = (j % 2 ? 1 : -1) * 1.3;
          ellipse(g, Math.cos(a) * d - Math.sin(a) * s, Math.sin(a) * d + Math.cos(a) * s, 2.7 - j * 0.18, 2, ['#8a5ad0', '#a880ea', '#c8a8f8'][(i + j) % 3], a);
        }
      }
    },
    bluebell(g) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        g.save();
        g.rotate(a);
        g.strokeStyle = '#4f7a30';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(6, -4, 10, 0);
        g.stroke();
        g.translate(10, 0);
        petals(g, 6, 5.4, 2.4, '#5a78e8', '#a8c0ff');
        disc(g, 1.6, '#fff4b0', '#c8a020');
        g.restore();
      }
    },
    fern(g) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        g.save();
        g.rotate(a);
        for (let j = 1; j <= 7; j++) {
          const x = j * 3.4, y = Math.sin(j * 0.34) * 4, len = 8.5 - j * 0.85;
          for (const s of [-1, 1]) leaf(g, x, y, s * 1.15, len, len * 0.3, j % 2 ? '#3f9a3a' : '#5cb846', false);
        }
        g.strokeStyle = '#a8dc70';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(12, 6, 25, 2.5);
        g.stroke();
        g.restore();
      }
      disc(g, 3, '#d8f088', '#4a8a28');
    },
    mushroomflower(g) {
      [[-6, 4, 6], [7, 5, 5], [1, -5, 10]].forEach(([x, y, r]) => {
        ellipse(g, x + 2, y + 2.5, r, r * 0.92, 'rgba(30,20,10,.3)');
        ellipse(g, x, y, r, r * 0.92, radial(g, x - r * 0.4, y - r * 0.4, r * 1.6, [[0, '#ff8a6a'], [0.5, '#e0402a'], [1, '#8a1a18']]));
        for (let i = 0; i < 5; i++) ellipse(g, x + Math.cos(i * 1.3) * r * 0.55, y + Math.sin(i * 1.3) * r * 0.5, r * 0.15, r * 0.13, '#fff4e0');
      });
      g.save(); g.translate(-9, -7); petals(g, 5, 4.5, 2.2, '#fff0f8', '#ffd0e8'); disc(g, 1.4, '#ffe060', '#c09010'); g.restore();
    },
    foxglove(g) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU - 0.5;
        for (let j = 4; j >= 0; j--) {
          const d = 3 + j * 4, x = Math.cos(a) * d, y = Math.sin(a) * d, r = 5.4 - j * 0.65;
          ellipse(g, x, y, r, r * 0.8, ['#d8489a', '#e868b0', '#f490c8'][j % 3], a);
          ellipse(g, x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4, r * 0.45, r * 0.4, '#ffd8ee', a);
          ellipse(g, x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, 0.7, 0.7, '#7a1a58');
        }
      }
    },
    rose(g) {
      for (let k = 0; k < 4; k++) {
        const r = 11 - k * 2.6;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + k * 0.65;
          ellipse(g, Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.62, r * 0.5, ['#c8285a', '#e44874', '#f4708e', '#ff9aaa'][k], a);
          g.strokeStyle = 'rgba(120,10,50,.45)';
          g.lineWidth = 0.7;
          g.stroke();
        }
      }
      disc(g, 2.2, '#ffc0c8', '#b02050');
    },
    oakling(g) {
      // Ein Sämling: gelappte Blätter im Kreis, in der Mitte die Eichel.
      for (let k = 0; k < 2; k++)
        for (let i = 0; i < 5 - k; i++) oakLeaf(g, 0, 0, (i / (5 - k)) * TAU + k * 0.5, 19 - k * 6, k ? '#a8cc4a' : '#6a9c34');
      acorn(g, 1, 0, 1.15);
    },
    clover(g) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + 0.2, x = Math.cos(a) * 12, y = Math.sin(a) * 11;
        for (let k = 0; k < 3; k++) {
          const b = a + (k - 1) * 1.6;
          ellipse(g, x + Math.cos(b) * 3.6, y + Math.sin(b) * 3.6, 4, 3.2, k % 2 ? '#4fa03c' : '#62b448', b);
          ellipse(g, x + Math.cos(b) * 3.8, y + Math.sin(b) * 3.8, 1.8, 0.8, 'rgba(230,255,190,.6)', b + 1.57);
        }
      }
      for (let k = 0; k < 3; k++) petals(g, 13 - k * 3, 9.5 - k * 2.6, 2.1, ['#d85a98', '#ee7eb4', '#ffb4d6'][k], ['#f490c0', '#ffb0d2', '#fff0f8'][k], k * 0.3);
    },
    waterlily(g) {
      for (const [x, y, r, turn] of [[-6, 7, 12, 1], [9, -5, 11, 4]]) {
        g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, turn + 0.3, turn + TAU - 0.3); g.closePath();
        g.fillStyle = '#3f8a4a'; g.fill();
        g.strokeStyle = '#8cc468'; g.lineWidth = 1.2; g.stroke();
      }
      petals(g, 9, 14, 4.2, '#f49ac0', '#ffd8e8');
      petals(g, 8, 10, 3.6, '#ffd0e2', '#ffffff', 0.35);
      disc(g, 3.6, '#fff08a', '#e0a020');
    },
    iris(g) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5;
        ellipse(g, Math.cos(a) * 8, Math.sin(a) * 8, 7.6, 5.2, '#5a48c0', a);
        ellipse(g, Math.cos(a) * 8.6, Math.sin(a) * 8.6, 5.4, 3.4, '#8674e4', a);
        leaf(g, Math.cos(a) * 2, Math.sin(a) * 2, a, 9, 1.8, '#ffd83a', false);
      }
      petals(g, 3, 9, 3.4, '#a898f4', '#d8d0ff', 1.55);
      disc(g, 2, '#fff0a0', '#c89020');
    },
    thistle(g) {
      for (let i = 0; i < 9; i++) leaf(g, 0, 0, (i / 9) * TAU, i % 2 ? 17 : 13, 2.6, i % 2 ? '#7a9a78' : '#5c7e60', false);
      disc(g, 7.4, '#9ab07a', '#4a6240');
      for (let i = 0; i < 26; i++) leaf(g, 0, 0, i * 2.4, 5 + (i % 4) * 1.7, 0.9, ['#b83ad0', '#d868e8', '#f0a0ff'][i % 3], false);
    },
    heather(g) {
      const rand = rng(19);
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU, len = 11 + rand() * 7;
        for (let d = 3; d < len; d += 2.3) {
          const s = Math.sin(d * 2) * 1.6;
          ellipse(g, Math.cos(a) * d - Math.sin(a) * s, Math.sin(a) * d + Math.cos(a) * s, 2.1, 1.6, ['#a83a80', '#cc5c9e', '#ee94c4'][Math.floor(rand() * 3)], a);
        }
      }
    },
    cottongrass(g) {
      for (const [x, y, r] of [[-9, 5, 6.6], [8, 7, 6], [2, -8, 7.8], [-3, 14, 4.8], [13, -5, 5]]) {
        g.strokeStyle = '#7a7a40'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(0, 2); g.lineTo(x, y); g.stroke();
        for (let i = 0; i < 12; i++) leaf(g, x, y, (i / 12) * TAU, r * (1 + (i % 3) * 0.14), r * 0.3, i % 2 ? '#ffffff' : '#ece8e0', false);
        ellipse(g, x, y, r * 0.62, r * 0.6, '#ffffff');
        ellipse(g, x + 1, y + 1.2, r * 0.26, r * 0.22, '#d8ccb0');
      }
    },
    orchid(g) {
      for (const [x, y, k] of [[-8, 6, 0.72], [9, 4, 0.72], [0, -5, 1]]) {
        g.save(); g.translate(x, y); g.scale(k, k);
        petals(g, 3, 10, 3, '#8a3ac0', '#c890f0', -1.57);
        for (const s of [-1, 1]) ellipse(g, s * 5, 0, 5.4, 4.2, '#b860dc', s * 0.4);
        ellipse(g, 0, 5, 5.2, 5.8, '#f4d8ff');
        for (let i = 0; i < 5; i++) ellipse(g, (i - 2) * 1.5, 5 + (i % 2) * 2, 0.8, 0.8, '#8a1a90');
        disc(g, 1.8, '#ffe860', '#d08010');
        g.restore();
      }
    },
    oakGiant(g) {
      for (let k = 0; k < 3; k++)
        for (let i = 0; i < 9 - k * 2; i++) oakLeaf(g, 0, 0, (i / (9 - k * 2)) * TAU + k * 0.4, 43 - k * 10, ['#4c7c2a', '#7aa838', '#c8b03e'][k]);
      for (let i = 0; i < 5; i++) acorn(g, Math.cos(i * 1.257) * 15, Math.sin(i * 1.257) * 15, 1.5);
      disc(g, 6.5, '#ffe28a', '#a8701c');
    },
    lilyGiant(g) {
      ellipse(g, 0, 0, 41, 40, '#2f7a4c');
      ellipse(g, -1, -1, 37, 36, '#4c9e5a');
      for (let i = 0; i < 12; i++) leaf(g, 0, 0, (i / 12) * TAU, 37, 1.2, 'rgba(200,240,170,.5)', false);
      petals(g, 13, 34, 8, '#e878ac', '#ffc4dc');
      petals(g, 11, 26, 7, '#f8a8cc', '#ffe8f2', 0.25);
      petals(g, 8, 17, 5.4, '#ffdcea', '#ffffff', 0.1);
      disc(g, 8, '#fff6a0', '#e8a020');
      for (let i = 0; i < 14; i++) ellipse(g, Math.cos(i * 0.45) * 8.5, Math.sin(i * 0.45) * 8.5, 1.5, 1.5, '#ffb830');
    },
    thistleGiant(g) {
      for (let i = 0; i < 14; i++) leaf(g, 0, 0, (i / 14) * TAU, i % 2 ? 43 : 34, 6, i % 2 ? '#6c9070' : '#4c7256');
      disc(g, 23, '#a8bc84', '#3f5a3c');
      for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; leaf(g, Math.cos(a) * 18, Math.sin(a) * 18, a, 9, 1.5, '#e0e8b8', false); }
      for (let i = 0; i < 110; i++) leaf(g, 0, 0, i * 2.4, 10 + (i % 7) * 2.1, 1.2, ['#9a2cc0', '#c04ae0', '#e88cff', '#ffc4ff'][i % 4], false);
    },
    moonflowerGiant(g) {
      ellipse(g, 0, 0, 44, 44, radial(g, 0, 0, 44, [[0, 'rgba(210,225,255,.75)'], [1, 'rgba(160,190,255,0)']]));
      petals(g, 9, 41, 9, '#8ea4e8', '#d4e0ff');
      petals(g, 9, 32, 8, '#c8d4ff', '#ffffff', 0.35);
      petals(g, 9, 19, 4.6, '#eef2ff', '#ffffff', 0.1);
      disc(g, 8.5, '#fffce0', '#b8b4f0');
      for (let i = 0; i < 9; i++) star(g, Math.cos(i * 0.7) * 14, Math.sin(i * 0.7) * 14, 2.4, '#fff8c0', i);
    },
    sunflowerGiant(g) {
      petals(g, 18, 34, 6.5, '#e89a0a', '#ffc41a');
      petals(g, 18, 28, 5.5, '#ffd01e', '#ffec6a', 0.175);
      disc(g, 14, '#a8681c', '#3a1c06');
      for (let i = 1; i < 90; i++) {
        const a = i * 2.39996, d = Math.sqrt(i) * 1.35;
        ellipse(g, Math.cos(a) * d, Math.sin(a) * d, 1.1, 1.1, i % 3 ? '#e0a028' : '#4a2808');
      }
    },
  };

  const plantCache = new Map();
  const PS = 112;
  const isGiant = (species) => species.endsWith('Giant');
  // Endgegner blühen mehrfach vergrößert und brauchen feinere Bilder.
  const sharpness = (species) => (isGiant(species) ? 3 : 1.4);
  // Diese Arten füllen ihren Platz allein, von den übrigen stehen drei Blüten beisammen.
  const SOLITARY = ['lavender', 'fern', 'bluebell', 'mushroomflower', 'foxglove', 'oakling', 'clover', 'waterlily', 'heather', 'cottongrass', 'orchid'];

  function paintPlant(g, species, growth) {
    const head = heads[species];
    if (!head) throw new Error('Unbekannte Pflanze: ' + species);
    const giant = isGiant(species);
    const rand = rng(hash(species));
    const stem = ease(growth / 0.55), bloom = pop((growth - 0.4) / 0.6);
    const n = giant ? 9 : 6, reach = giant ? 40 : 18;
    ellipse(g, 3, 4, reach * 0.8 * stem, reach * 0.65 * stem, 'rgba(25,40,10,.2)');
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand() * 0.6;
      leaf(g, 0, 0, a + (1 - stem) * 2, reach * (0.85 + rand() * 0.4) * stem, reach * 0.27 * stem, ['#3f8a34', '#57a53c', '#347a30'][i % 3]);
    }
    if (bloom <= 0) {
      if (growth > 0.15) ellipse(g, 0, 0, 5 * stem, 5 * stem, '#8cc44a');
      return;
    }
    const spots = giant || SOLITARY.includes(species)
      ? [[0, 0, 1]]
      : [[-7, 5, 0.66], [9, 2, 0.58], [0, -6, 1]];
    for (const [x, y, s] of spots) {
      g.save();
      g.translate(x * stem, y * stem);
      g.scale(s * bloom, s * bloom);
      g.rotate((1 - bloom) * 1.6 + x);
      ellipse(g, 2, 3, 9, 8, 'rgba(25,40,10,.22)');
      head(g);
      g.restore();
    }
  }

  function drawPlant(g, { x, y, scale = 1, species, growth = 1, sway = 0 }) {
    g.save();
    g.translate(x, y);
    g.rotate(sway);
    g.scale(scale, scale);
    if (growth < 1) paintPlant(g, species, growth);
    else {
      let s = plantCache.get(species);
      if (!s) {
        const sharp = sharpness(species);
        s = canvas(PS * sharp, PS * sharp);
        const sg = s.getContext('2d');
        sg.scale(sharp, sharp);
        sg.translate(PS / 2, PS / 2);
        paintPlant(sg, species, 1);
        plantCache.set(species, s);
      }
      g.drawImage(s, -PS / 2, -PS / 2, PS, PS);
    }
    g.restore();
  }

  /* ---------------- Hindernisse ---------------- */

  function leafMass(g, rand, x, y, r, colors, count, size) {
    for (let i = 0; i < count; i++) {
      const a = rand() * TAU, d = Math.sqrt(rand()) * r;
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      // Licht von links oben.
      const light = clamp(0.5 - (px - x + py - y) / (r * 2.4) + (rand() - 0.5) * 0.5);
      leaf(g, px, py, a + (rand() - 0.5) * 1.6, size * (0.7 + rand() * 0.6), size * 0.36, colors[Math.min(colors.length - 1, Math.floor(light * colors.length))], size > 13);
    }
  }

  const comb = (g, x, y, r, fill, rim, width = 3) => {
    g.beginPath();
    for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos((i / 6) * TAU) * r, y + Math.sin((i / 6) * TAU) * r);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = rim;
    g.lineWidth = width;
    g.stroke();
  };

  // Jeder Maler bekommt (g, hindernis, palette, zufall, nachbarn). Mit den Nachbarn richten sich Stämme und Wurzeln aus.
  const painters = {
    tree: (g, o, p, rand) => trunk(g, o, rand, '#6a4422', '#9a6c38'),
    pine: (g, o, p, rand) => {
      for (let i = 0; i < 40; i++) {
        const a = rand() * TAU, d = o.r * (1 + rand() * 1.1);
        leaf(g, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, rand() * TAU, 9, 1, i % 2 ? '#a8703c' : '#7c4c28', false);
      }
      trunk(g, o, rand, '#5a2e1c', '#a8623c');
      for (let i = 0; i < 9; i++) {
        const a = rand() * TAU, d = o.r * rand() * 0.75;
        blob(g, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, o.r * 0.24, rand, i % 2 ? '#c07c50' : '#7a4028', 0.3, 7);
      }
    },
    rock: (g, o, p, rand) => {
      const n = 9, turn = rand() * TAU;
      const rim = Array.from({ length: n }, (_, i) => {
        const a = turn + (i / n) * TAU, d = o.r * (0.98 + rand() * 0.22);
        return { x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d };
      });
      const top = rim.map((q) => ({ x: o.x - o.r * 0.12 + (q.x - o.x) * 0.56, y: o.y - o.r * 0.16 + (q.y - o.y) * 0.54 }));
      ellipse(g, o.x + o.r * 0.22, o.y + o.r * 0.3, o.r * 1.14, o.r * 1.04, 'rgba(10,15,20,.36)');
      rim.forEach((q, i) => {
        const next = (i + 1) % n;
        // Jede Flanke bekommt ihr Licht nach ihrer Richtung, die Sonne steht links oben.
        const facing = Math.atan2((q.y + rim[next].y) / 2 - o.y, (q.x + rim[next].x) / 2 - o.x);
        const light = clamp(0.5 - Math.cos(facing - Math.PI / 4) * 0.5 + (rand() - 0.5) * 0.16);
        polygon(g, [q, rim[next], top[next], top[i]], light > 0.5 ? mix(p.rock[1], p.rock[0], light * 2 - 1) : mix(p.rock[2], p.rock[1], light * 2));
      });
      polygon(g, top, mix(p.rock[1], p.rock[0], 0.62));
      g.strokeStyle = rgba(p.rock[2], 0.55);
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(top[1].x, top[1].y);
      g.lineTo(o.x + (rand() - 0.5) * o.r * 0.5, o.y + (rand() - 0.5) * o.r * 0.4);
      g.lineTo(top[5].x, top[5].y);
      g.stroke();
      for (let i = 0; i < 10; i++) ellipse(g, o.x + (rand() - 0.6) * o.r, o.y + (rand() - 0.7) * o.r * 0.9, 1.6 + rand() * 4, 1.4 + rand() * 2.6, rgba(p.lichen, 0.6), rand() * 3);
    },
    reed: (g, o, p, rand) => {
      softSpot(g, o.x + 4, o.y + 10, o.r * 1.1, '#0f1905', 0.4);
      const stalks = Array.from({ length: 24 }, () => ({ x: (rand() - 0.5) * o.r * 1.7, y: (rand() - 0.5) * o.r * 1.4 })).sort((a, b) => a.y - b.y);
      stalks.forEach(({ x, y }, i) => {
        const lean = x * 0.35 + (rand() - 0.5) * 12, len = 26 + rand() * 20;
        leaf(g, o.x + x, o.y + y + 12, Math.atan2(-len, lean), len, 2.6, p.leaves[1 + (i % 3)], false);
        if (i % 4) return;
        g.strokeStyle = p.leaves[0];
        g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(o.x + x, o.y + y + 12); g.lineTo(o.x + x + lean * 0.5, o.y + y - len * 0.75); g.stroke();
        ellipse(g, o.x + x + lean * 0.5, o.y + y - len * 0.75, 3, 7.5, '#6a3c1c');
        ellipse(g, o.x + x + lean * 0.5 - 0.9, o.y + y - len * 0.8, 0.9, 4.6, '#b07a44');
      });
    },
    mushroom: (g, o, p, rand) => {
      const [light, body, dark] = [['#ff9a74', '#d8402c', '#86181c'], ['#f4c88c', '#b8743a', '#6a3a1c'], ['#fff0d0', '#dcb888', '#94683c']][o.seed % 3];
      const small = rand() * TAU;
      for (const [x, y, r] of [[o.x + Math.cos(small) * o.r * 0.95, o.y + Math.sin(small) * o.r * 0.85, o.r * 0.42], [o.x, o.y, o.r * 1.08]]) {
        ellipse(g, x + r * 0.2, y + r * 0.32, r * 1.05, r * 0.98, 'rgba(10,15,5,.4)');
        blob(g, x, y, r, rand, dark, 0.05, 14);
        blob(g, x - r * 0.04, y - r * 0.05, r * 0.93, rand, radial(g, x - r * 0.4, y - r * 0.45, r * 1.7, [[0, light], [0.45, body], [1, dark]]), 0.05, 14);
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4, d = r * Math.sqrt(i / 10) * 0.82;
          blob(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.08 + rand() * 0.07), rand, 'rgba(255,248,228,.92)', 0.2, 7);
        }
        ellipse(g, x - r * 0.4, y - r * 0.5, r * 0.28, r * 0.13, 'rgba(255,255,255,.4)', -0.7);
      }
    },
    tussock: (g, o, p, rand) => {
      ellipse(g, o.x + 5, o.y + 8, o.r * 1.15, o.r, 'rgba(10,15,5,.34)');
      blob(g, o.x, o.y, o.r * 0.95, rand, p.leaves[0], 0.14, 12);
      for (let i = 0; i < 90; i++) {
        const a = rand() * TAU, d = o.r * rand() * 0.55, len = o.r * (0.55 + rand() * 0.5);
        const light = clamp(0.5 - Math.cos(a - Math.PI / 4) * 0.35 + rand() * 0.3);
        leaf(g, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, a + (rand() - 0.5) * 0.5, len, 1.9, p.leaves[1 + Math.min(2, Math.floor(light * 3))], false);
      }
    },
    root: (g, o, p, rand, neighbours) => {
      const angle = rootAngle(o, neighbours, rand);
      const reach = o.r * 1.75, bend = (rand() - 0.5) * o.r * 0.8;
      g.save();
      g.translate(o.x, o.y);
      g.rotate(angle);
      g.lineCap = 'round';
      const arm = (dx, dy, wide, color) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(-reach + dx, -wide + dy);
        g.quadraticCurveTo(dx, -wide * 0.85 + bend + dy, reach + dx, -bend * 0.4 - wide * 0.4 + dy);
        g.quadraticCurveTo(reach + wide * 0.5 + dx, -bend * 0.4 + dy, reach + dx, -bend * 0.4 + wide * 0.4 + dy);
        g.quadraticCurveTo(dx, wide * 0.85 + bend + dy, -reach + dx, wide + dy);
        g.quadraticCurveTo(-reach - wide * 0.6 + dx, dy, -reach + dx, -wide + dy);
        g.fill();
      };
      arm(5, 8, o.r * 0.62, 'rgba(10,8,0,.34)');
      arm(0, 0, o.r * 0.58, '#4a2f1a');
      arm(0, -2, o.r * 0.44, '#7e5630');
      arm(-2, -5, o.r * 0.18, '#b4854e');
      for (const s of [-1, 1]) leaf(g, o.r * 0.3 * s, bend * 0.4, s * 0.9, o.r * 1.2, o.r * 0.13, '#5e3d20', false);
      g.restore();
    },
    sickTree: (g, o, p, rand) => {
      softSpot(g, o.x, o.y, o.r * 3.6, '#4a1c6a', 0.55);
      trunk(g, o, rand, '#3c2c40', '#6a5470');
      for (let i = 0; i < 8; i++) {
        const a = rand() * TAU, d = o.r * (0.3 + rand() * 0.8);
        const x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d, r = 2.5 + rand() * o.r * 0.14;
        ellipse(g, x, y, r, r * 1.2, radial(g, x - 1, y - 1, r * 1.4, [[0, '#f4ff9a'], [0.6, '#9ac02a'], [1, '#43501a']]));
      }
    },
    bush: (g, o, p, rand) => bush(g, o, p, rand, p.leaves, 1.25),
    shrub: (g, o, p, rand) => {
      bush(g, o, p, rand, [p.leaves[1], p.leaves[2], p.leaves[3], mix(p.leaves[3], '#ffffff', 0.25)], 1.12);
      for (let i = 0; i < 9; i++) {
        const x = o.x + (rand() - 0.5) * o.r * 1.5, y = o.y + (rand() - 0.5) * o.r * 1.5;
        ellipse(g, x, y, 3.4, 3.4, '#8a5424');
        ellipse(g, x - 1, y - 1, 1.5, 1.5, '#d89a50');
      }
    },
    bramble: (g, o, p, rand) => {
      bush(g, o, p, rand, ['#203c1e', '#2e5226', '#3f6a2c', '#588436'], 1.18);
      g.strokeStyle = '#6a2c3a';
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const a = rand() * TAU, b = a + 1.6 + rand() * 2;
        const x0 = o.x + Math.cos(a) * o.r, y0 = o.y + Math.sin(a) * o.r, x1 = o.x + Math.cos(b) * o.r, y1 = o.y + Math.sin(b) * o.r;
        const cx = o.x + (rand() - 0.5) * o.r, cy = o.y + (rand() - 0.5) * o.r;
        g.beginPath();
        g.moveTo(x0, y0);
        g.quadraticCurveTo(cx, cy, x1, y1);
        g.stroke();
        for (let t = 0.2; t < 0.9; t += 0.2) {
          const u = 1 - t;
          leaf(g, u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1, rand() * TAU, 6, 1.6, '#e8d0a8', false);
        }
      }
      for (let i = 0; i < 6; i++) {
        const x = o.x + (rand() - 0.5) * o.r * 1.4, y = o.y + (rand() - 0.5) * o.r * 1.4;
        for (let k = 0; k < 5; k++) ellipse(g, x + Math.cos(k * 1.26) * 3, y + Math.sin(k * 1.26) * 3, 2.6, 2.6, '#35154a');
        ellipse(g, x - 1, y - 1, 1.4, 1.4, '#c8a0e8');
      }
    },
    stone: (g, o, p, rand) => {
      const seed = Math.floor(rand() * 1e6);
      blob(g, o.x + o.r * 0.18, o.y + o.r * 0.26, o.r * 1.1, rng(seed), 'rgba(20,30,15,.3)', 0.14, 9);
      blob(g, o.x, o.y, o.r * 1.08, rng(seed), radial(g, o.x - o.r * 0.45, o.y - o.r * 0.5, o.r * 2, [[0, '#dcdccf'], [0.5, '#98998e'], [1, '#55584f']]), 0.14, 9);
      blob(g, o.x - o.r * 0.25, o.y - o.r * 0.3, o.r * 0.5, rand, 'rgba(255,255,240,.22)', 0.3, 7);
      for (let i = 0; i < 14; i++) ellipse(g, o.x + (rand() - 0.2) * o.r, o.y + (rand() - 0.1) * o.r * 0.9, 2 + rand() * 3, 2 + rand() * 2, rgba('#6f9a3a', 0.7));
    },
    log: (g, o, p, rand, neighbours) => {
      const len = o.r * 2.3, w = o.r * 0.82;
      g.save();
      g.translate(o.x, o.y);
      const turn = chainAngle(o, neighbours) ?? (rand() - 0.5) * 1.2;
      // Setzt sich der Stamm nach rechts fort, bleibt die Schnittfläche weg.
      const cut = !neighbours.some((n) => n !== o && n.kind === 'log' && Math.hypot(n.x - o.x - Math.cos(turn) * 62, n.y - o.y - Math.sin(turn) * 62) < 30);
      g.rotate(turn);
      ellipse(g, 6, w * 0.55, len * 0.55, w, 'rgba(20,25,10,.28)');
      const gr = g.createLinearGradient(0, -w, 0, w);
      gr.addColorStop(0, '#a87a44'); gr.addColorStop(0.35, '#8a5c30'); gr.addColorStop(1, '#46290f');
      g.fillStyle = gr;
      g.beginPath();
      g.roundRect(-len / 2, -w, len, w * 2, w * 0.45);
      g.fill();
      g.strokeStyle = 'rgba(40,20,5,.55)';
      g.lineWidth = 1.6;
      for (let i = 0; i < 9; i++) {
        const y = (rand() - 0.5) * w * 1.7, x = -len / 2 + rand() * len * 0.6;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + len * 0.15, y + (rand() - 0.5) * 6, x + len * 0.3, y); g.stroke();
      }
      if (cut) for (let i = 3; i > 0; i--) ellipse(g, len / 2 - 4, 0, i * w * 0.13, i * w * 0.3, ['#7a5028', '#c89a60', '#e0b878'][i % 3]);
      for (let i = 0; i < 22; i++) ellipse(g, -len * 0.3 + rand() * len * 0.45, -w * 0.75 + rand() * 8, 3 + rand() * 4, 3, ['#5f8a2c', '#86b040'][i % 2]);
      g.restore();
    },
    stump: (g, o, p, rand) => {
      trunk(g, o, rand, '#6a4422', '#8a5c30');
      for (let i = 5; i > 0; i--) ellipse(g, o.x - i * 0.5, o.y - i * 0.4, o.r * 0.16 * i, o.r * 0.15 * i, i % 2 ? '#d8ae70' : '#b0844c');
      g.strokeStyle = 'rgba(70,40,15,.7)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(o.x, o.y); g.lineTo(o.x + o.r * 0.6, o.y + o.r * 0.35); g.stroke();
    },
    combWall: (g, o, p, rand) => {
      ellipse(g, o.x + 5, o.y + 8, o.r * 1.1, o.r * 1.05, 'rgba(10,5,0,.35)');
      comb(g, o.x, o.y, o.r * 1.18, mix(p.wall, '#000000', 0.25), mix(p.rim, '#000000', 0.2), o.r * 0.1);
      comb(g, o.x, o.y, o.r * 0.8, radial(g, o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 1.3, [[0, mix(p.wall, '#ffffff', 0.2)], [1, mix(p.wall, '#000000', 0.3)]]), p.rim, o.r * 0.12);
      if (rand() < 0.35) ellipse(g, o.x - o.r * 0.2, o.y - o.r * 0.25, o.r * 0.22, o.r * 0.13, 'rgba(255,240,180,.35)', -0.6);
    },
    combBroken: (g, o, p, rand) => {
      ellipse(g, o.x + 4, o.y + 7, o.r, o.r * 0.9, 'rgba(10,5,0,.4)');
      comb(g, o.x, o.y, o.r * 1.1, mix(p.wall, '#000000', 0.35), mix(p.rim, '#000000', 0.35), o.r * 0.14);
      blob(g, o.x + (rand() - 0.5) * o.r * 0.6, o.y + (rand() - 0.5) * o.r * 0.6, o.r * 0.62, rand, '#120a05', 0.45, 8);
      for (let i = 0; i < 5; i++) {
        const a = rand() * TAU, d = o.r * (1 + rand() * 0.6);
        g.save();
        g.translate(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d);
        g.rotate(rand() * TAU);
        g.beginPath(); g.moveTo(0, -7); g.lineTo(9, 3); g.lineTo(-5, 6); g.closePath();
        g.fillStyle = mix(p.wall, '#000000', 0.2);
        g.fill();
        g.restore();
      }
      drip(g, o.x, o.y + o.r * 0.5, o.r * 0.18, o.r * 0.9, p.honey);
    },
    combIntact: (g, o, p) => {
      softSpot(g, o.x, o.y, o.r * 3, '#ffd45a', 0.55);
      comb(g, o.x, o.y, o.r * 1.15, '#d8901a', '#ffe9a0', o.r * 0.16);
      comb(g, o.x, o.y, o.r * 0.72, radial(g, o.x - 4, o.y - 4, o.r, [[0, '#fffbe0'], [0.5, '#ffd240'], [1, '#e08a10']]), '#fff2bc', 2);
    },
    honeyPuddle: (g, o, p, rand) => {
      const seed = Math.floor(rand() * 1e6);
      blob(g, o.x + 2, o.y + 3, o.r * 1.04, rng(seed), 'rgba(60,30,0,.35)', 0.28, 10, 0.82);
      blob(g, o.x, o.y, o.r, rng(seed), radial(g, o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 1.5, [[0, '#ffe27a'], [0.55, p.honey], [1, '#8a5408']]), 0.28, 10, 0.82);
      ellipse(g, o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.3, o.r * 0.1, 'rgba(255,255,230,.65)', -0.4);
    },
  };

  function polygon(g, points, fill) {
    g.beginPath();
    points.forEach((q) => g.lineTo(q.x, q.y));
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }

  // Reihen gleicher Hindernisse sollen als ein langes Stück erscheinen: Richtung zum nächsten Glied, sonst null.
  function chainAngle(o, neighbours) {
    const links = neighbours.filter((n) => n !== o && n.kind === o.kind && Math.hypot(n.x - o.x, n.y - o.y) < o.r * 2.8);
    if (!links.length) return null;
    const near = links.reduce((a, b) => (Math.hypot(a.x - o.x, a.y - o.y) <= Math.hypot(b.x - o.x, b.y - o.y) ? a : b));
    // Immer nach rechts ausgerichtet, sonst zeigen die Schnittflächen einer Reihe hin und her.
    const a = Math.atan2(near.y - o.y, near.x - o.x);
    return Math.cos(a) < 0 ? a + Math.PI : a;
  }

  // Wurzeln laufen vom nächsten Stamm weg.
  function rootAngle(o, neighbours, rand) {
    const from = (n) => Math.hypot(n.x - o.x, n.y - o.y) - n.r;
    const trunks = neighbours.filter((n) => ['tree', 'sickTree', 'pine', 'stump'].includes(n.kind) && from(n) < 130);
    if (!trunks.length) return chainAngle(o, neighbours) ?? rand() * TAU;
    const near = trunks.reduce((a, b) => (from(a) <= from(b) ? a : b));
    return Math.atan2(o.y - near.y, o.x - near.x);
  }

  function drip(g, x, y, w, len, color) {
    g.beginPath();
    g.moveTo(x - w * 0.5, y);
    g.quadraticCurveTo(x - w * 0.2, y + len * 0.7, x - w, y + len);
    g.arc(x, y + len, w, Math.PI, 0, true);
    g.quadraticCurveTo(x + w * 0.2, y + len * 0.7, x + w * 0.5, y);
    g.fillStyle = color;
    g.fill();
    ellipse(g, x - w * 0.3, y + len - w * 0.2, w * 0.22, w * 0.35, 'rgba(255,250,210,.7)');
  }

  function trunk(g, o, rand, dark, light) {
    ellipse(g, o.x + o.r * 0.25, o.y + o.r * 0.3, o.r * 1.15, o.r * 1.05, 'rgba(15,20,5,.35)');
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + rand() * 0.6;
      leaf(g, o.x + Math.cos(a) * o.r * 0.5, o.y + Math.sin(a) * o.r * 0.5, a, o.r * (0.9 + rand() * 0.6), o.r * 0.3, dark, false);
    }
    const seed = Math.floor(rand() * 1e6);
    blob(g, o.x, o.y, o.r, rng(seed), radial(g, o.x - o.r * 0.4, o.y - o.r * 0.4, o.r * 1.8, [[0, light], [1, dark]]), 0.12, 13);
    g.strokeStyle = 'rgba(30,15,5,.5)';
    g.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = rand() * TAU;
      g.beginPath();
      g.arc(o.x, o.y, o.r * (0.3 + rand() * 0.6), a, a + 0.5 + rand());
      g.stroke();
    }
  }

  function bush(g, o, p, rand, colors, spread) {
    const r = o.r * spread;
    const seed = Math.floor(rand() * 1e6);
    blob(g, o.x + r * 0.16, o.y + r * 0.24, r * 1.02, rng(seed), 'rgba(15,35,5,.3)', 0.16, 13);
    blob(g, o.x, o.y, r * 0.95, rng(seed), colors[0], 0.16, 13);
    leafMass(g, rand, o.x, o.y, r * 0.94, colors.slice(0, 3), Math.round(r * 2.2), 11);
    for (const [dx, dy, k] of [[-0.3, -0.25, 0.55], [0.32, -0.05, 0.45], [-0.05, 0.35, 0.42]]) leafMass(g, rand, o.x + dx * r, o.y + dy * r, r * k, colors.slice(1), Math.round(r * 0.75), 10);
  }

  // Die Burgmauer im Nadelwald ist aus Wespenpapier, nicht aus Baumstümpfen.
  const localPainters = {
    waspCastle: {
      stump: (g, o, p, rand) => {
        ellipse(g, o.x + 6, o.y + 9, o.r * 1.35, o.r * 1.25, 'rgba(15,12,10,.36)');
        const bands = ['#5c5650', '#c4b8a4', '#8a8074', '#e4dac4', '#a4988a', '#efe6d2'];
        bands.forEach((color, i) => blob(g, o.x - i * 1.2, o.y - i * 1.6, o.r * (1.32 - i * 0.2), rand, color, 0.09, 12));
        ellipse(g, o.x - 6, o.y - 8, o.r * 0.2, o.r * 0.18, '#2c2622');
      },
    },
  };

  // Flache Lachen: erst alle Ränder, dann alle Flächen, damit Nachbarn zusammenlaufen.
  const puddleLayers = {
    mud: [
      (g, o, p) => softSpot(g, o.x, o.y, o.r * 1.6, p.mud[0], 0.85),
      (g, o, p, rand) => blob(g, o.x, o.y, o.r * 1.12, rand, mix(p.mud[1], p.mud[2], 0.16), 0.2, 15, 0.92),
      (g, o, p, rand) => blob(g, o.x + 1, o.y + 2, o.r * 1.06, rand, p.mud[1], 0.2, 15, 0.92),
      (g, o, p, rand) => {
        softSpot(g, o.x - o.r * 0.1, o.y + o.r * 0.1, o.r * 0.85, p.mud[0], 0.75);
        // Nasser Glanz und Blasen: Hier bleibt man stecken.
        for (let i = 0; i < 3; i++) {
          const x = o.x + (rand() - 0.5) * o.r * 1.2, y = o.y + (rand() - 0.5) * o.r, r = o.r * (0.14 + rand() * 0.2);
          g.lineWidth = 1.4;
          for (const k of [1, 0.6]) {
            g.strokeStyle = rgba(p.mud[2], 0.34);
            g.beginPath(); g.ellipse(x, y, r * 1.5 * k, r * 0.7 * k, 0, 0, TAU); g.stroke();
          }
        }
        for (let i = 0; i < 6; i++) {
          const x = o.x + (rand() - 0.5) * o.r * 1.4, y = o.y + (rand() - 0.5) * o.r * 1.2, r = 1.5 + rand() * 3;
          ellipse(g, x, y, r, r, mix(p.mud[1], p.mud[2], 0.25));
          ellipse(g, x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.3, rgba(p.mud[2], 0.9));
        }
      },
    ],
    resinPuddle: [
      (g, o) => softSpot(g, o.x, o.y, o.r * 1.45, '#4a2000', 0.5),
      (g, o, p, rand) => {
        blob(g, o.x, o.y, o.r * 1.06, rand, rgba(mix(p.resin, '#4a2000', 0.4), 0.8), 0.3, 13, 0.88);
        for (let i = 0; i < 5; i++) ellipse(g, o.x + Math.cos(i * 1.9) * o.r * 1.2, o.y + Math.sin(i * 1.9) * o.r, 3 + rand() * 5, 3 + rand() * 4, rgba(p.resin, 0.85));
      },
      (g, o, p, rand) => {
        // In der Mitte klar, am Rand dick: So liegt das Harz flach, statt sich zu wölben.
        blob(g, o.x, o.y, o.r * 0.97, rand, radial(g, o.x, o.y, o.r * 1.1, [[0, rgba('#ffc850', 0.7)], [0.7, rgba(p.resin, 0.8)], [1, rgba(mix(p.resin, '#7a3a00', 0.4), 0.95)]]), 0.3, 13, 0.88);
        for (const [dx, dy, k] of [[-0.35, -0.4, 0.26], [0.3, 0.2, 0.18], [-0.2, 0.35, 0.12]]) ellipse(g, o.x + dx * o.r, o.y + dy * o.r, o.r * k, o.r * k * 0.24, 'rgba(255,250,215,.6)', -0.25);
        for (let i = 0; i < 5; i++) {
          const x = o.x + (rand() - 0.5) * o.r, y = o.y + (rand() - 0.4) * o.r * 0.8, r = 2 + rand() * 4;
          g.strokeStyle = 'rgba(255,240,180,.7)';
          g.lineWidth = 1.2;
          g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
        }
      },
    ],
  };

  function paintStanding(g, o, theme, neighbours) {
    const paint = localPainters[theme]?.[o.kind] ?? painters[o.kind];
    if (!paint) throw new Error('Unbekanntes Hindernis: ' + o.kind);
    paint(g, o, palette(theme), rng(o.seed), neighbours);
  }

  // Büsche bestehen aus hunderten Blättern und stehen in Hecken zu Dutzenden. Wenige Fassungen, einmal gemalt und
  // dann kopiert, sparen beim Start des Levels die meiste Zeit.
  const LEAFY = ['bush', 'shrub', 'bramble'], LEAFY_VARIANTS = 8, LEAFY_REACH = 2;
  function leafyStamp(g, theme) {
    const sharp = g.getTransform().a, images = new Map();
    return (o) => {
      const variant = o.seed % LEAFY_VARIANTS, key = [o.kind, o.r, variant].join(), reach = o.r * LEAFY_REACH;
      if (!images.has(key)) {
        const image = canvas(reach * 2 * sharp, reach * 2 * sharp), c = image.getContext('2d');
        c.scale(sharp, sharp);
        paintStanding(c, { ...o, x: reach, y: reach, seed: variant + 1 }, theme, []);
        images.set(key, image);
      }
      const image = images.get(key), snap = (v) => Math.round((v - reach) * sharp) / sharp;
      g.drawImage(image, snap(o.x), snap(o.y), image.width / sharp, image.height / sharp);
    };
  }

  function paintObstacles(g, obstacles, theme) {
    for (const [kind, layers] of Object.entries(puddleLayers)) {
      const flat = obstacles.filter((o) => o.kind === kind);
      // Alle Lagen würfeln gleich, damit Rand und Fläche denselben Umriss haben.
      for (const paint of layers) for (const o of flat) paint(g, o, palette(theme), rng(o.seed));
    }
    const standing = obstacles.filter((o) => !puddleLayers[o.kind]).sort((a, b) => a.y - b.y);
    const stampLeafy = leafyStamp(g, theme);
    for (const o of standing) {
      if (LEAFY.includes(o.kind)) stampLeafy(o);
      else paintStanding(g, o, theme, obstacles);
    }
  }

  const crownCache = new Map();
  // Kantenlänge eines Kronenbilds im Verhältnis zum Kronenradius.
  const CROWN = 110, CROWN_SPAN = 2.4;
  const crownPainters = {
    tree: (g, rand, leaves) => broadCrown(g, rand, leaves, '#f4ffb0'),
    sickTree: (g, rand) => {
      broadCrown(g, rand, ['#33264a', '#4c3a62', '#6c567a', '#8c8458'], '#c890ff');
      for (let i = 0; i < 14; i++) {
        const x = (rand() - 0.5) * CROWN * 1.5, y = (rand() - 0.5) * CROWN * 1.5;
        glow(g, x, y, 13, '#c8ff40', 0.55);
        ellipse(g, x, y, 3.2, 4, '#d8f05a');
      }
    },
    pine: needleCrown,
  };

  // Kronen teilen sich wenige Varianten, das spart Speicher bei vielen Bäumen. kind ist die Art des Hindernisses.
  function crownSprite(theme, kind, variant) {
    const paint = crownPainters[kind];
    if (!paint) throw new Error('Keine Krone für: ' + kind);
    const key = theme + kind + variant;
    let s = crownCache.get(key);
    if (s) return s;
    s = canvas(CROWN * CROWN_SPAN, CROWN * CROWN_SPAN);
    const g = s.getContext('2d');
    g.translate(s.width / 2, s.height / 2);
    paint(g, rng(hash(key)), palette(theme).leaves);
    crownCache.set(key, s);
    return s;
  }

  function broadCrown(g, rand, colors, shine) {
    const clumps = [[0, 0, 0.66]];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + rand() * 0.6;
      clumps.push([Math.cos(a) * CROWN * 0.6, Math.sin(a) * CROWN * 0.6, 0.38 + rand() * 0.12]);
    }
    clumps.sort((a, b) => b[0] + b[1] - (a[0] + a[1]));
    for (const [x, y, k] of clumps) {
      const r = CROWN * k;
      blob(g, x, y, r * 0.92, rand, colors[0], 0.14, 14);
      leafMass(g, rand, x, y, r, colors, Math.round(r * 2.4), 17);
      softSpot(g, x - r * 0.3, y - r * 0.35, r * 0.8, shine, 0.22);
    }
  }

  // Nadelbaum von oben: Astquirle, nach innen kürzer und heller, in der Mitte die Spitze.
  function needleCrown(g, rand, colors) {
    const whorls = 5;
    for (let k = 0; k < whorls; k++) {
      const reach = CROWN * (1.04 - k * 0.19), arms = 11 - k, turn = rand() * TAU;
      for (let i = 0; i < arms; i++) {
        const a = turn + (i / arms) * TAU + (rand() - 0.5) * 0.2, len = reach * (0.84 + rand() * 0.16);
        const light = clamp(0.5 - Math.cos(a - Math.PI / 4) * 0.4);
        const shade = mix(colors[Math.min(2, k >> 1)], colors[Math.min(3, (k >> 1) + 1)], light);
        g.save();
        g.rotate(a);
        g.fillStyle = 'rgba(5,15,10,.3)';
        g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.7, len * 0.24); g.lineTo(len, 6); g.lineTo(len * 0.7, -len * 0.1); g.fill();
        for (let d = len * 0.14; d < len; d += 5) {
          const wide = Math.sin(clamp(d / len) * 2.75) * len * 0.21 + 3;
          for (const s of [-1, 1]) leaf(g, d, 0, s * 0.85, wide * 1.35, 2.3, rand() < 0.3 ? mix(shade, '#ffffff', 0.12) : shade, false);
        }
        g.strokeStyle = 'rgba(60,35,20,.45)';
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.86, 0); g.stroke();
        g.restore();
      }
    }
    for (let i = 0; i < 8; i++) leaf(g, 0, 0, i * 0.785, 15, 3, colors[3], false);
    ellipse(g, 0, 0, 4, 4, mix(colors[3], '#ffffff', 0.4));
  }

  /* ---------------- Gemalte Szenen ---------------- */

  // Seitenansicht für Titel und Schluss: rundlich, mit großen Augen.
  function portrait(g, x, y, s, { facing = 1, t = 0, juna = false, sitting = false }) {
    const l = looks[juna ? 'juna' : 'nela'];
    g.save();
    g.translate(x, y + Math.sin(t * 2.2 + (juna ? 1.7 : 0)) * (sitting ? 1.2 : 7) * s);
    g.scale(s * facing, s);
    const wing = (a, len, al) => {
      g.save(); g.translate(-6, -20); g.rotate(a + (sitting ? 0 : Math.sin(t * 34) * 0.16)); g.globalAlpha = al;
      wingShape(g, len, 0, '#e8f6ff'); g.restore();
    };
    wing(-2.0, 58, 0.75);
    // Beine
    g.strokeStyle = l.leg; g.lineWidth = 4; g.lineCap = 'round';
    for (const [bx, k] of [[-22, -1], [-6, 0], [10, 1]]) {
      g.beginPath(); g.moveTo(bx, 16); g.lineTo(bx + 6 + k * 3, sitting ? 27 : 31); g.lineTo(bx + (sitting ? 15 : 3 + k * 5), sitting ? 30 : 40); g.stroke();
    }
    // Hinterleib
    g.beginPath(); g.moveTo(-66, 16); g.lineTo(-52, 4); g.lineTo(-50, 16); g.fillStyle = '#2a1808'; g.fill();
    const body = () => { g.beginPath(); g.ellipse(-30, 6, 29, 22, -0.22, 0, TAU); };
    body();
    g.fillStyle = radial(g, -26, -6, 48, [[0, l.light], [0.45, l.body], [1, '#a86208']]);
    g.fill();
    g.save(); body(); g.clip();
    g.strokeStyle = l.stripe; g.lineWidth = 7.5;
    for (const sx of [-20, -35, -50]) { g.beginPath(); g.moveTo(sx, -28); g.quadraticCurveTo(sx - 15, 6, sx - 1, 40); g.stroke(); }
    g.restore();
    // Brust mit Pelz
    const rand = rng(juna ? 5 : 3);
    ellipse(g, 0, -2, 18, 19, l.fuzz);
    g.lineWidth = 1.6;
    for (let i = 0; i < 130; i++) {
      const a = rand() * TAU, d = 8 + rand() * 11;
      g.strokeStyle = mix(mix(l.fuzz, '#ffffff', 0.45), mix(l.fuzz, '#8a4a08', 0.45), clamp(0.5 + Math.sin(a) * 0.6));
      g.beginPath(); g.moveTo(Math.cos(a) * d, -2 + Math.sin(a) * d); g.lineTo(Math.cos(a) * (d + 4), -2 + Math.sin(a) * (d + 4)); g.stroke();
    }
    // Kopf
    ellipse(g, 24, -18, 23, 22, radial(g, 32, -26, 36, [[0, '#ffd870'], [0.55, l.face], [1, '#a8600c']]));
    g.strokeStyle = l.head; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(17, -38); g.quadraticCurveTo(12, -60, 27, -63); g.stroke();
    g.beginPath(); g.moveTo(30, -38);
    if (juna) { g.lineTo(39, -56); g.lineTo(52, -50); g.stroke(); ellipse(g, 52, -50, 4, 4, l.head); }
    else { g.quadraticCurveTo(36, -60, 50, -60); g.stroke(); ellipse(g, 50, -60, 4, 4, l.head); }
    ellipse(g, 27, -63, 4, 4, l.head);
    for (const [ex, ry] of [[22, 9.5], [39, 8]]) {
      ellipse(g, ex, -20, ry * 0.75, ry, '#1c0f08');
      ellipse(g, ex + 2, -24, 2.8, 3.2, '#fff');
      ellipse(g, ex - 2, -16, 1.3, 1.3, '#fff');
    }
    ellipse(g, 16, -8, 5, 3.2, 'rgba(255,100,90,.45)');
    g.strokeStyle = '#4a2408'; g.lineWidth = 2;
    g.beginPath(); g.arc(32, -10, 6, 0.35, Math.PI - 0.5); g.stroke();
    if (juna) {
      g.fillStyle = '#2f7ada';
      g.beginPath(); g.moveTo(8, -6); g.quadraticCurveTo(22, 14, 39, 2); g.quadraticCurveTo(24, 6, 16, -10); g.fill();
      leaf(g, 12, 2, 2.5, 30, 8, '#2a6fd0');
      leaf(g, 12, 4, 1.9, 22, 6, '#3d8ae8');
    } else for (let i = -1; i <= 1; i++) leaf(g, 22, -37, -1.8 + i * 0.55, 13, 3.5, '#ffe58a', false);
    wing(-2.45, 52, 0.92);
    g.restore();
  }

  function sky(g, w, h, stops) {
    const gr = g.createLinearGradient(0, 0, 0, h);
    stops.forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }

  function hill(g, w, h, top, amp, seed, color) {
    const rand = rng(seed);
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, top);
    for (let x = 0; x <= w; x += w / 7) g.quadraticCurveTo(x + w / 14, top + (rand() - 0.6) * amp * 2, x + w / 7, top + (rand() - 0.5) * amp);
    g.lineTo(w + w / 7, h);
    g.fillStyle = color;
    g.fill();
  }

  function treeline(g, w, y, size, seed, colors) {
    const rand = rng(seed);
    for (let x = -size; x < w + size; x += size * 0.7) {
      const r = size * (0.65 + rand() * 0.6), cy = y - r * 0.5 + rand() * size * 0.3;
      g.fillStyle = colors[0];
      g.fillRect(x - r * 0.08, cy, r * 0.16, r * 1.4);
      for (const [dx, dy, k] of [[0, 0, 1], [-0.55, 0.3, 0.7], [0.55, 0.28, 0.72]]) blob(g, x + dx * r, cy + dy * r, r * k * 0.75, rand, colors[0], 0.16, 14);
      for (let i = 0; i < 3; i++) blob(g, x - r * 0.2 + rand() * r * 0.25, cy - r * 0.25 + i * r * 0.12, r * (0.36 - i * 0.07), rand, colors[1], 0.3, 10);
    }
  }

  // Wabennest, das an einem Ast hängt. rebuilt: 0 = zerbrochen, 1 = heil, dazwischen wächst es Wabe für Wabe.
  const HIVE_ROWS = [2, 4, 5, 5, 4, 3, 2];
  const HIVE_CELLS = HIVE_ROWS.flatMap((n, row) => Array.from({ length: n }, (_, i) => ({ x: (i - (n - 1) / 2) * 30, y: row * 26 + 12, top: row === 0 })));

  function hive(g, x, y, s, rebuilt) {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    if (rebuilt > 0) glow(g, 0, 70, 150, '#ffcc50', 0.5 * rebuilt);
    const ruinRand = rng(11), wholeRand = rng(11);
    HIVE_CELLS.forEach((cell, i) => {
      // Beide Fassungen würfeln in jeder Zelle, damit eine Zelle ihr Aussehen behält, während das Nest wächst.
      const ruin = ruinedCell(ruinRand, cell), whole = wholeCell(wholeRand);
      const look = i < Math.round(rebuilt * HIVE_CELLS.length) ? whole : ruin;
      if (look) paintHiveCell(g, cell, look);
    });
    if (rebuilt < 0.5) { drip(g, -28, 110, 5, 44, '#c88a1c'); drip(g, 34, 92, 4, 30, '#c88a1c'); }
    if (rebuilt < 1) { glow(g, 14, 90, 46, '#ffd860', 0.9); comb(g, 14, 90, 13, '#ffd240', '#fff2b0', 3); }
    g.restore();
  }

  // null steht für eine herausgebrochene Wabe.
  function ruinedCell(rand, { top }) {
    if (rand() < 0.28 && !top) return null;
    return { fill: mix('#4a2c10', '#8a5a1c', rand()), rim: '#2a1606', core: rand() < 0.4 && { fill: '#160b03', rim: '#3a2008' } };
  }

  function wholeCell(rand) {
    return { fill: mix('#e89c1c', '#ffd050', rand()), rim: '#ffe8a0', core: rand() < 0.4 && { fill: '#fff0a8', rim: '#ffc838' } };
  }

  function paintHiveCell(g, { x, y }, { fill, rim, core }) {
    g.save();
    g.translate(x, y);
    g.rotate(Math.PI / 2);
    comb(g, 0, 0, 17.5, fill, rim, 3);
    if (core) comb(g, 0, 0, 9, core.fill, core.rim, 2);
    g.restore();
  }

  // Unbewegte Bildteile werden je Größe und Pixeldichte einmal gemalt. Name -> Bild.
  const sceneLayers = new Map();
  let sceneSize = '';
  function sceneLayer(g, name, w, h, paint) {
    const ratio = g.getTransform().a;
    const size = w + 'x' + h + '@' + ratio;
    if (size !== sceneSize) {
      sceneLayers.clear();
      sceneSize = size;
    }
    let s = sceneLayers.get(name);
    if (!s) {
      s = canvas(w * ratio, h * ratio);
      const layer = s.getContext('2d');
      layer.scale(ratio, ratio);
      paint(layer);
      sceneLayers.set(name, s);
    }
    g.drawImage(s, 0, 0, w, h);
  }

  function meadowGrass(g, w, h, y, seed) {
    const rand = rng(seed);
    g.lineCap = 'round';
    for (let i = 0; i < w / 4; i++) {
      const x = rand() * w, by = y + rand() * (h - y), len = 14 + rand() * 46;
      g.strokeStyle = ['#2c5a24', '#4a7c2c', '#6c9a38', '#98b048'][Math.floor(rand() * 4)];
      g.lineWidth = 2.5 + rand() * 2;
      g.beginPath(); g.moveTo(x, by + 8); g.quadraticCurveTo(x, by - len * 0.6, x + (rand() - 0.5) * 24, by - len); g.stroke();
    }
  }

  function meadowFlowers(g, w, h, y, seed, t, lush) {
    const rand = rng(seed + 1);
    const species = ['daisy', 'poppy', 'cornflower', 'tulip', 'rose'];
    for (let i = 0; i < w / (lush ? 26 : 90); i++) {
      const x = rand() * w, by = y + rand() * (h - y);
      drawPlant(g, { x, y: by, scale: 0.6 + ((by - y) / (h - y)) * 0.9, species: species[i % species.length], sway: Math.sin(t * 1.3 + i) * 0.08 });
    }
  }

  function paintTitleFar(g, w, h) {
    const u = h / 720;
    sky(g, w, h, [[0, '#35508a'], [0.35, '#7c8cc0'], [0.58, '#f4b884'], [0.75, '#ffdc98']]);
    glow(g, w * 0.7, h * 0.56, 340 * u, '#ff9a40', 0.6);
    ellipse(g, w * 0.7, h * 0.57, 54 * u, 54 * u, '#fff0c0');
    hill(g, w, h, h * 0.62, 70 * u, 2, '#7a86a0');
    treeline(g, w, h * 0.66, 62 * u, 4, ['#3d5c54', '#54765c']);
    hill(g, w, h, h * 0.685, 28 * u, 5, '#6c8c40');
  }

  // Großer Baum mit dem Nest, davor das Gras.
  function paintTitleNear(g, w, h, healed) {
    const u = h / 720;
    g.fillStyle = '#35200f';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.05, 0); g.quadraticCurveTo(w * 0.04, h * 0.6, w * 0.11, h); g.lineTo(0, h); g.fill();
    g.strokeStyle = '#35200f'; g.lineCap = 'round'; g.lineWidth = 30 * u;
    g.beginPath(); g.moveTo(w * 0.03, h * 0.24); g.quadraticCurveTo(w * 0.12, h * 0.14, w * 0.27, h * 0.2); g.stroke();
    const rand = rng(9);
    leafMass(g, rand, w * 0.03, h * 0.04, 170 * u, ['#1f3f22', '#2f5a2c', '#48762f', '#7a9a3c'], 280, 30 * u);
    leafMass(g, rand, w * 0.27, h * 0.16, 60 * u, ['#1f3f22', '#2f5a2c', '#48762f', '#7a9a3c'], 60, 24 * u);
    hive(g, w * 0.19, h * 0.185, 1.25 * u, healed ? 1 : 0);
    meadowGrass(g, w, h, h * 0.8, 12);
  }

  /** healed: sobald das Nest wieder steht, mit Blumenwiese und Juna. */
  function drawTitleBackdrop(g, w, h, t, healed) {
    const u = h / 720;
    const rand = rng(10);
    sceneLayer(g, 'titleFar', w, h, (layer) => paintTitleFar(layer, w, h));
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 0.19 + t * 0.004) % 1.2) * w - w * 0.1, cy = h * (0.1 + (i % 3) * 0.1);
      for (let k = 0; k < 4; k++) glow(g, cx + k * 46 * u, cy + Math.sin(k) * 10 * u, (60 - k * 7) * u, '#ffd8c0', 0.28, false);
    }
    sceneLayer(g, 'titleNear' + healed, w, h, (layer) => paintTitleNear(layer, w, h, healed));
    meadowFlowers(g, w, h, h * 0.8, 12, t, healed);
    if (healed) {
      swarmAround(g, w * 0.19, h * 0.32, u, t, 6);
      portrait(g, w * 0.86 + Math.sin(t * 0.7 + 1) * 12 * u, h * 0.67, 1.6 * u, { facing: -1, t, juna: true });
    }
    portrait(g, w * 0.64 + Math.sin(t * 0.7) * 16 * u, h * 0.7, 1.75 * u, { facing: healed ? 1 : -1, t });
    for (let i = 0; i < 40; i++) {
      const x = (rand() * w + t * (8 + (i % 5) * 4)) % w, y = h * (0.35 + rand() * 0.6) + Math.sin(t + i) * 14;
      glow(g, x, y, (4 + (i % 3) * 3) * u, '#ffe880', 0.7);
    }
  }

  // Rückkehrerinnen, die um das heile Nest schwirren.
  function swarmAround(g, x, y, u, t, count) {
    for (let i = 0; i < count; i++) {
      const a = t * (0.5 + (i % 3) * 0.2) + i * 2.4;
      drawBee(g, { x: x + Math.cos(a) * (120 + i * 9) * u, y: y + Math.sin(a * 1.3) * (60 + i * 6) * u, angle: Math.atan2(Math.cos(a * 1.3) * 0.6, -Math.sin(a)), scale: 0.75 * u, look: 'resident' + (i % 6), wingT: t + i, shadow: false });
    }
  }

  function paintEndingStill(g, w, h) {
    const u = h / 720;
    sky(g, w, h, [[0, '#2e2a62'], [0.3, '#8a4a80'], [0.52, '#f0785a'], [0.68, '#ffc86a']]);
    const rand = rng(21);
    glow(g, w * 0.5, h * 0.6, 420 * u, '#ff9040', 0.65);
    ellipse(g, w * 0.5, h * 0.61, 92 * u, 92 * u, radial(g, w * 0.5, h * 0.58, 100 * u, [[0, '#fffbe0'], [1, '#ffd060']]));
    hill(g, w, h, h * 0.62, 60 * u, 14, '#8a5678');
    treeline(g, w, h * 0.66, 54 * u, 15, ['#4a3458', '#664466']);
    hill(g, w, h, h * 0.69, 30 * u, 16, '#5a6a34');
    // Ast mit dem wieder aufgebauten Nest
    g.strokeStyle = '#3a2210'; g.lineCap = 'round'; g.lineWidth = 38 * u;
    g.beginPath(); g.moveTo(w + 20, h * 0.05); g.quadraticCurveTo(w * 0.86, h * 0.14, w * 0.73, h * 0.11); g.stroke();
    leafMass(g, rand, w * 0.97, h * 0.02, 170 * u, ['#27361e', '#40522a', '#687230', '#b09040'], 260, 30 * u);
    leafMass(g, rand, w * 0.73, h * 0.09, 56 * u, ['#27361e', '#40522a', '#687230', '#b09040'], 46, 24 * u);
    hive(g, w * 0.8, h * 0.135, 1.2 * u, 1);
    meadowGrass(g, w, h, h * 0.79, 18);
  }

  function drawEnding(g, w, h, t) {
    const u = h / 720;
    const rand = rng(21);
    sceneLayer(g, 'ending', w, h, (layer) => paintEndingStill(layer, w, h));
    // Sterne nur links, rechts hängt der Ast mit dem Nest davor.
    for (let i = 0; i < 30; i++) {
      const a = 0.35 + Math.sin(t * 1.5 + i) * 0.3;
      ellipse(g, rand() * w * 0.66, rand() * h * 0.24, 1.6, 1.6, rgba('#fff8e0', a));
    }
    swarmAround(g, w * 0.8, h * 0.27, u, t, 9);
    meadowFlowers(g, w, h, h * 0.79, 18, t, true);
    // gemeinsames Blatt, auf dem beide sitzen. Hochkant richtet sich das Paar nach der Breite.
    const v = Math.min(u, w / 560);
    g.save();
    g.translate(w * 0.5, h * 0.79);
    g.scale(v, v);
    ellipse(g, 0, 38, 300, 34, 'rgba(40,20,20,.3)');
    leaf(g, -340, 4, 0.016, 680, 96, '#3f7a2c', false);
    leaf(g, -316, 0, 0.008, 632, 64, '#5c9c38', false);
    g.strokeStyle = 'rgba(210,240,150,.45)';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(-290, 2); g.quadraticCurveTo(0, 10, 290, 4); g.stroke();
    g.restore();
    glow(g, w * 0.5, h * 0.7, 210 * u, '#ffc870', 0.35);
    portrait(g, w * 0.5 - 112 * v, h * 0.79 - 68 * v, 2.15 * v, { facing: 1, t, sitting: true });
    portrait(g, w * 0.5 + 112 * v, h * 0.79 - 68 * v, 2.15 * v, { facing: -1, t, juna: true, sitting: true });
    for (let i = 0; i < 46; i++) {
      const x = rand() * w + Math.sin(t * 0.6 + i) * 30, y = h * (0.45 + rand() * 0.5) + Math.cos(t * 0.8 + i * 2) * 20;
      glow(g, x, y, (5 + (i % 4) * 3) * u, '#ffe070', 0.55 + Math.sin(t * 2 + i) * 0.35);
    }
  }

  BG.art = {
    // Wesen, Pflanzen, Landschaft
    drawBee, drawPlant, drawStatus, isGiant, crownSprite, CROWN_SPAN, palette, paintObstacles, hive, HIVE_CELLS,
    // gemalte Szenen
    drawTitleBackdrop, drawEnding, sceneLayer,
    // Werkzeuge
    canvas, rng, hash, clamp, ease, mix, rgba, ellipse, blob, blobPath, traceBlob, radial, softSpot, glow, star, leaf, oakLeaf, acorn, petals, disc,
    comb, polygon, leafMass,
  };
})();
