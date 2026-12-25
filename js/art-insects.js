// Alle Wesen des Spiels aus der Vogelperspektive: Käfer, Libellen, Wespen, Mücken, Falter und ihre Beauftragten.
// Bienen zeichnet weiterhin art.js, drawInsect reicht sie dorthin weiter.
//
// Maße sind Welt-Einheiten bei Größe 1, der Kopf zeigt nach rechts. Jede Art wird je Aussehen, Färbung und
// Bewegungsphase einmal gemalt und danach nur noch kopiert.
(() => {
  const BG = (globalThis.BG ??= {});
  const TAU = Math.PI * 2;
  const { canvas, rng, hash, clamp, mix, rgba, ellipse, radial, softSpot, glow, leaf, petals, disc, acorn, oakLeaf } = BG.art;

  /* ---------------- Formen ---------------- */

  const SIDES = [-1, 1];

  function line(g, points, color, width) {
    g.beginPath();
    points.forEach((p) => g.lineTo(...p));
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.stroke();
  }

  function curve(g, [x0, y0], bends, color, width) {
    g.beginPath();
    g.moveTo(x0, y0);
    for (const b of bends) g.quadraticCurveTo(...b);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.stroke();
  }

  // Beine einer Seite als [Hüfte, Knie, Fuß], die andere ist gespiegelt. step -1..1 setzt sie im Wechsel vor und zurück.
  function legs(g, color, width, joints, step = 0) {
    for (const s of SIDES)
      joints.forEach(([[hx, hy], [kx, ky], [fx, fy]], i) => {
        const shift = step * ((i + (s > 0 ? 1 : 0)) % 2 ? 1 : -1);
        line(g, [[hx, hy * s], [kx + shift * 0.5, ky * s], [fx + shift, fy * s]], color, width);
        line(g, [[kx + shift * 0.5, ky * s], [fx + shift, fy * s]], mix(color, '#000000', 0.25), width * 0.72);
      });
  }

  // Körperteil mit Lichtkante, Kernfarbe und dunklem Saum.
  function part(g, path, { x, y, r, light, body, dark, width = 1.4 }) {
    path();
    g.fillStyle = radial(g, x, y, r, [[0, light], [0.45, body], [1, mix(body, dark, 0.55)]]);
    g.fill();
    g.strokeStyle = rgba(dark, 0.85);
    g.lineWidth = width;
    g.stroke();
  }

  function within(g, path, paint) {
    g.save();
    path();
    g.clip();
    paint();
    g.restore();
  }

  const oval = (g, x, y, rx, ry, rot = 0) => () => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); };

  // Kranke Augen glimmen ungleich groß, gesunde sind dunkel und tragen Lichtpunkte.
  function eyes(g, l, x, y, r, tilt = 0.4) {
    for (const s of SIDES) {
      if (l.sick) {
        ellipse(g, x, y * s, r * 1.1, r * 0.9, '#1d1228', s * tilt);
        const iris = s < 0 ? 0.7 : 0.5;
        ellipse(g, x + r * 0.15, y * s, r * iris, r * iris * 0.88, l.eye);
      } else {
        ellipse(g, x, y * s, r * 1.15, r * 0.95, l.eye, s * tilt);
        ellipse(g, x + r * 0.35, y * s - r * 0.32, r * 0.36, r * 0.36, '#ffffff');
        ellipse(g, x - r * 0.35, y * s + r * 0.32, r * 0.17, r * 0.17, '#ffffff');
      }
    }
  }

  // Virusharz: glimmende Perlen in violetten Höfen, dazwischen feine Adern.
  function virus(g, l, beads) {
    if (!l.sick) return;
    beads.forEach(([x, y, r], i) => {
      const next = beads[i + 1];
      if (next) curve(g, [x, y], [[(x + next[0]) / 2 + 3, (y + next[1]) / 2 - 3, next[0], next[1]]], 'rgba(86,34,120,.6)', Math.max(0.8, r * 0.4));
    });
    for (const [x, y, r] of beads) {
      ellipse(g, x, y, r * 1.7, r * 1.5, 'rgba(74,32,104,.6)');
      ellipse(g, x, y, r, r * 0.92, radial(g, x - r * 0.3, y - r * 0.3, r * 1.4, [[0, '#f6ffb0'], [0.5, '#bfe83c'], [1, '#5f8a1c']]));
    }
  }

  // Pelz aus kurzen Strichen, oben hell und unten im Schatten.
  function fur(g, x, y, rx, ry, color, dark, rand, len = 3) {
    ellipse(g, x, y, rx, ry, mix(color, dark, 0.45));
    g.lineCap = 'round';
    g.lineWidth = Math.max(0.8, len * 0.32);
    for (let i = 0; i < rx * ry * 1.5; i++) {
      const a = rand() * TAU, d = Math.sqrt(rand());
      const px = x + Math.cos(a) * d * rx, py = y + Math.sin(a) * d * ry;
      const shade = clamp((py - y + ry) / (ry * 2) + (rand() - 0.5) * 0.4);
      g.strokeStyle = mix(mix(color, '#ffffff', 0.3), mix(color, dark, 0.4), shade);
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(a) * len - len * 0.3, py + Math.sin(a) * len);
      g.stroke();
    }
  }

  // Langer Hautflügel entlang +x. Kranke Flügel sind ausgefranst und fleckig.
  function membrane(g, len, wid, l, { spot = false, tip = 0.75 } = {}) {
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(len * 0.25, -wid * 0.75, len * tip, -wid * 0.95, len, -wid * 0.2);
    if (l.sick) for (const [u, v] of [[0.88, 0.02], [0.93, 0.4], [0.76, 0.18], [0.7, 0.62], [0.52, 0.3], [0.42, 0.6], [0.25, 0.25]]) g.lineTo(len * u, wid * v);
    else g.bezierCurveTo(len * 1.02, wid * 0.75, len * 0.35, wid * 0.8, 0, 0);
    g.closePath();
    const sheen = g.createLinearGradient(0, 0, len, 0);
    sheen.addColorStop(0, rgba(l.wing, 0.72));
    sheen.addColorStop(1, rgba(mix(l.wing, '#ffffff', 0.25), l.sick ? 0.4 : 0.5));
    g.fillStyle = sheen;
    g.fill();
    g.strokeStyle = l.sick ? 'rgba(62,38,88,.85)' : rgba(l.vein, 0.85);
    g.lineWidth = 1;
    g.stroke();
    g.beginPath();
    g.moveTo(1, 0);
    g.quadraticCurveTo(len * 0.5, -wid * 0.42, len * 0.94, -wid * 0.2);
    g.moveTo(len * 0.2, -wid * 0.12);
    g.quadraticCurveTo(len * 0.5, wid * 0.2, len * 0.72, wid * 0.16);
    for (const u of [0.35, 0.5, 0.65, 0.8]) {
      g.moveTo(len * u, -wid * 0.5);
      g.lineTo(len * (u - 0.05), wid * 0.12);
    }
    g.lineWidth = 0.55;
    g.stroke();
    if (spot) ellipse(g, len * 0.88, -wid * 0.28, len * 0.05, wid * 0.13, l.sick ? '#4a2a60' : l.accent);
    if (l.sick) ellipse(g, len * 0.56, -wid * 0.12, len * 0.06, wid * 0.14, 'rgba(50,28,72,.5)');
  }

  // Setzt einen Flügel beidseitig an. angle ist die Richtung auf der rechten Seite, beat -1..1 der Schlag.
  function wingPair(g, x, y, angle, beat, paint) {
    for (const s of SIDES) {
      g.save();
      g.translate(x, y * s);
      g.scale(1, s);
      g.rotate(angle + beat * 0.13);
      g.scale(1, 1 - Math.abs(beat) * 0.12);
      paint(s);
      g.restore();
    }
  }

  function feelers(g, color, points, width = 1.6, tip = 1.8) {
    const [from, bend, to] = points;
    for (const s of SIDES) {
      curve(g, [from[0], from[1] * s], [[bend[0], bend[1] * s, to[0], to[1] * s]], color, width);
      if (tip) ellipse(g, to[0], to[1] * s, tip, tip, color);
    }
  }

  /* ---------------- Arten ---------------- */

  // Jede Malfunktion bekommt das Aussehen l und die Haltung:
  // beat -1..1 Flügel- oder Beinschlag, still: liegt reglos, open: Panzer steht offen, shelled: in den Panzer gezogen.

  function paintStag(g, l, { beat, still, open, shelled }, rand) {
    const spread = still ? 5 : 0;
    if (!shelled) {
      legs(g, l.limb, 3.4, [
        [[12, 11], [20, 25], [31 + spread, 31]], [[0, 13], [-2, 29], [-8, 39 + spread]], [[-13, 12], [-25, 26], [-37 - spread, 34]],
      ], beat * 5);
      for (const s of SIDES) line(g, [[25, 9 * s], [33, 18 * s], [31, 26 * s]], l.limb, 1.8);
      for (const s of SIDES) for (let i = 0; i < 3; i++) ellipse(g, 32.4 - i * 1.3, (21 + i * 2.6) * s, 2.2, 1.5, l.limb, s * 0.6);
      antlers(g, l);
    }
    // Kopf
    const head = () => { g.beginPath(); g.moveTo(18, -11); g.quadraticCurveTo(31, -14, 32, -5); g.lineTo(32, 5); g.quadraticCurveTo(31, 14, 18, 11); g.closePath(); };
    if (!shelled) {
      part(g, head, { x: 26, y: -5, r: 17, light: mix(l.head, '#ffffff', 0.3), body: l.head, dark: l.dark, width: 1.6 });
      eyes(g, l, 26, 10, 4);
    }
    // Hinterleib und Flügel zeigen sich nur unter offenem Panzer.
    if (open) {
      part(g, oval(g, -16, 0, 23, 14), { x: -14, y: -4, r: 26, light: l.sick ? '#e0cbe6' : '#ffe2a8', body: l.sick ? '#a88ab0' : '#e8a860', dark: l.dark });
      for (let i = 0; i < 4; i++) line(g, [[-5 - i * 7, -12 + i], [-7 - i * 7, 0], [-5 - i * 7, 12 - i]], 'rgba(90,45,40,.5)', 1.4);
      wingPair(g, 2, 7, 2.55, beat, () => membrane(g, 46, 15, l));
    }
    for (const s of SIDES) {
      g.save();
      g.translate(5, 0);
      g.scale(1, s);
      if (open) g.rotate(-0.5);
      const wing = () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(-1, 16); g.bezierCurveTo(-14, 23, -40, 18, -47, 0); g.closePath(); };
      part(g, wing, { x: -14, y: s < 0 ? 11 : 5, r: 40, light: l.light, body: l.body, dark: l.dark, width: 1.8 });
      within(g, wing, () => {
        for (let i = 1; i < 4; i++) curve(g, [0, i * 4.4], [[-24, i * 5.6, -46, 0]], rgba(l.dark, 0.32), 1);
        softSpot(g, -13, s < 0 ? 12 : 5, 11, '#ffffff', l.sick ? 0.2 : 0.42);
        for (let i = 0; i < 9; i++) ellipse(g, -4 - rand() * 36, rand() * 17, 0.8 + rand(), 0.7, rgba(l.dark, 0.35));
      });
      g.restore();
    }
    // Halsschild
    const shield = () => { g.beginPath(); g.moveTo(4, -15); g.quadraticCurveTo(13, -20, 21, -13); g.quadraticCurveTo(24, 0, 21, 13); g.quadraticCurveTo(13, 20, 4, 15); g.quadraticCurveTo(7, 0, 4, -15); g.closePath(); };
    part(g, shield, { x: 12, y: -8, r: 25, light: l.light, body: mix(l.body, l.head, 0.45), dark: l.dark, width: 1.8 });
    softSpot(g, 13, -9, 6, '#ffffff', l.sick ? 0.22 : 0.5);
    virus(g, l, [[-12, -9, 2.8], [-25, -4, 2.1], [-30, 7, 2.6], [-8, 9, 1.8]]);
  }

  // Das Geweih macht den Hirschkäfer: weiter Bogen, Spitze nach innen, ein Zacken je Seite, beim König drei.
  function antlers(g, l) {
    const tines = l.tines ?? 1;
    for (const s of SIDES) {
      const horn = () => {
        g.beginPath();
        g.moveTo(28, 3 * s);
        g.bezierCurveTo(33, 15 * s, 40, 23 * s, 50, 20 * s);
        g.quadraticCurveTo(61, 17 * s, 63, 6 * s);
        g.quadraticCurveTo(55, 13 * s, 49, 12 * s);
        if (tines > 1) { g.lineTo(49, 6 * s); g.lineTo(44, 11.5 * s); }
        g.lineTo(43, 4.5 * s);
        g.lineTo(38.5, 10 * s);
        g.quadraticCurveTo(35, 7 * s, 32, 2 * s);
        g.closePath();
      };
      if (tines > 1) for (const [x, y, tx, ty] of [[38, 17, 35, 30], [50, 19, 53, 32]]) {
        g.beginPath();
        g.moveTo(x - 3.5, y * s);
        g.quadraticCurveTo(x, (y + 6) * s, tx, ty * s);
        g.quadraticCurveTo(x + 5, (y + 6) * s, x + 4, y * s);
        g.fillStyle = l.horn;
        g.fill();
        g.strokeStyle = rgba(l.dark, 0.85);
        g.lineWidth = 1.2;
        g.stroke();
      }
      part(g, horn, { x: 45, y: 14 * s, r: 24, light: mix(l.horn, '#ffffff', 0.45), body: l.horn, dark: l.dark, width: 1.5 });
    }
  }

  function paintLadybug(g, l, { beat, shelled }, rand) {
    if (!shelled) {
      legs(g, l.limb, 2.6, [[[8, 11], [14, 18], [19, 21]], [[-2, 13], [-3, 21], [-6, 25]], [[-11, 11], [-17, 17], [-22, 21]]], beat * 4);
      feelers(g, l.limb, [[18, 3], [23, 4], [26, 9]], 1.5, 2);
      ellipse(g, 15.5, 0, 6.5, 7.5, l.head);
      for (const s of SIDES) ellipse(g, 13.5, 6.8 * s, 3.4, 2.8, l.cheek, s * 0.5);
      eyes(g, l, 18, 4.2, 2.9);
      const collar = () => { g.beginPath(); g.moveTo(6, -13); g.quadraticCurveTo(15, -12, 14.5, 0); g.quadraticCurveTo(15, 12, 6, 13); g.closePath(); };
      part(g, collar, { x: 10, y: -5, r: 16, light: mix(l.head, '#ffffff', 0.25), body: l.head, dark: l.dark });
      for (const s of SIDES) ellipse(g, 9.8, 8.6 * s, 2.8, 3, l.cheek);
    } else {
      // Rand des Panzers sitzt auf dem Boden auf.
      ellipse(g, -2, 1, 21.5, 20.5, rgba(l.dark, 0.9));
      ellipse(g, 15.5, 0, 3.6, 7, l.head);
    }
    const r = shelled ? 19.5 : 17.5;
    const dome = oval(g, -3, 0, r, r * 0.95);
    part(g, dome, { x: -1, y: -7, r: r * 1.75, light: l.light, body: l.body, dark: l.dark, width: 1.7 });
    within(g, dome, () => {
      const spots = [[7, 0, 3.6], [1, 9.5, 3.8], [1, -9.5, 3.8], [-9, 5.6, 3.4], [-9, -5.6, 3.4], [-14, 12, 2.8], [-14, -12, 2.8]];
      for (const [x, y, size] of spots) {
        const wobble = l.sick ? 1.25 : 1;
        ellipse(g, x, y, size * wobble, size * 0.94, l.spot, rand());
        if (l.sick) ellipse(g, x, y, size * 0.42, size * 0.42, '#c4ec40');
      }
      line(g, [[r - 3, 0], [-r - 3, 0]], l.dark, 1.5);
      softSpot(g, 2, -8, 7.5, '#ffffff', l.sick ? 0.3 : 0.75);
      softSpot(g, 5, 7, 4.5, '#ffffff', l.sick ? 0.1 : 0.3);
    });
    if (shelled) {
      g.beginPath();
      g.ellipse(-3, 0, r - 2.4, r * 0.95 - 2.4, 0, -2.4, -0.9);
      g.strokeStyle = 'rgba(255,255,255,.85)';
      g.lineWidth = 2.2;
      g.lineCap = 'round';
      g.stroke();
    }
    virus(g, l, [[-7, -13, 1.8], [-17, 1, 2]]);
  }

  function paintDragonfly(g, l, { beat, still }) {
    legs(g, l.limb, 1.7, [[[12, 5], [19, 10], [24, 8]], [[8, 6], [10, 13], [5, 16]]]);
    const droop = still ? 0.35 : 0;
    wingPair(g, 1, 6, 1.86 + droop, -beat, () => membrane(g, 47, 17, l, { spot: true, tip: 0.6 }));
    wingPair(g, 8, 6, 1.32 + droop, beat, () => membrane(g, 52, 13, l, { spot: true }));
    // Der Hinterleib verjüngt sich und endet in zwei Zangen.
    for (const s of SIDES) line(g, [[-58, 1.5 * s], [-64, 3.4 * s]], l.dark, 1.8);
    for (let i = 7; i >= 0; i--) {
      const x = -4 - i * 7.4, w = i > 5 ? 4.8 : i === 0 ? 5.6 : 3.9;
      part(g, oval(g, x, 0, 4.9, w), { x: x + 1, y: -2, r: 8, light: l.light, body: i % 2 ? mix(l.body, l.accent, 0.45) : l.body, dark: l.dark, width: 1 });
    }
    part(g, oval(g, 6, 0, 12.5, 9.5), { x: 7, y: -4, r: 17, light: l.light, body: l.body, dark: l.dark });
    for (const s of SIDES) curve(g, [-2, 4.5 * s], [[6, 7 * s, 14, 4 * s]], l.accent, 2.2);
    ellipse(g, 20, 0, 5, 6, l.head);
    // Augen fast so groß wie der Kopf
    for (const s of SIDES) {
      const y = 5.4 * s;
      if (l.sick) {
        ellipse(g, 20.5, y, 6.6, 6, '#1d1228');
        ellipse(g, 21.3, y, s < 0 ? 4.4 : 3.4, s < 0 ? 4 : 3.1, l.eye);
        ellipse(g, 21.6, y, 1.4, 1.4, '#2a1838');
      } else {
        ellipse(g, 20.5, y, 6.8, 6.2, radial(g, 22, y - 2, 9, [[0, mix(l.eye, '#ffffff', 0.55)], [0.5, l.eye], [1, mix(l.eye, '#000000', 0.5)]]));
        ellipse(g, 22, y, 2.6, 2.8, '#140c10');
        ellipse(g, 23.2, y - 1.6, 1.5, 1.5, '#ffffff');
      }
    }
    virus(g, l, [[4, -3, 2.3], [-12, 1, 1.8], [-34, -1, 1.7], [-49, 1, 2]]);
  }

  function paintStrider(g, l, { beat }) {
    const sweep = beat * 6;
    const feet = [[[5, 3], [20, 21], [43 + sweep, 33]], [[-3, 3], [-19, 22], [-43 + sweep, 34]], [[13, 3], [21, 7], [28, 4]]];
    // Die Füße stehen in kleinen Dellen, als läge überall Wasser.
    for (const s of SIDES) for (const [, , [x, y]] of feet.slice(0, 2)) {
      ellipse(g, x, y * s, 6.5, 4.4, 'rgba(190,232,255,.3)');
      g.beginPath();
      g.ellipse(x, y * s, 6.5, 4.4, 0, 0, TAU);
      g.strokeStyle = 'rgba(230,248,255,.6)';
      g.lineWidth = 1;
      g.stroke();
    }
    for (const s of SIDES) for (const [hip, knee, foot] of feet) {
      line(g, [[hip[0], hip[1] * s], [knee[0], knee[1] * s], [foot[0], foot[1] * s]], l.dark, 3);
      line(g, [[hip[0], hip[1] * s], [knee[0], knee[1] * s], [foot[0], foot[1] * s]], l.limb, 1.7);
      ellipse(g, knee[0], knee[1] * s, 1.9, 1.9, l.accent);
    }
    const hull = () => { g.beginPath(); g.moveTo(18, 0); g.bezierCurveTo(15, -12, -8, -12, -30, 0); g.bezierCurveTo(-8, 12, 15, 12, 18, 0); g.closePath(); };
    part(g, hull, { x: 0, y: -4, r: 25, light: l.light, body: l.body, dark: l.dark });
    within(g, hull, () => {
      for (const s of SIDES) curve(g, [14, 7 * s], [[-6, 9.5 * s, -28, 0]], l.accent, 2.4);
      for (let i = 0; i < 4; i++) line(g, [[-4 - i * 5, -8], [-6 - i * 5, 0], [-4 - i * 5, 8]], rgba(l.dark, 0.45), 1.1);
      softSpot(g, 3, -3, 6, '#ffffff', l.sick ? 0.2 : 0.55);
    });
    ellipse(g, 18, 0, 6.4, 6.8, radial(g, 19, -2, 10, [[0, l.light], [1, l.head]]));
    eyes(g, l, 19.5, 6, 4.5);
    feelers(g, l.limb, [[21, 1.8], [28, 3], [32, 9]], 1.4, 1.5);
    virus(g, l, [[2, -2, 2], [-9, 2, 1.7], [-18, 0, 1.3]]);
  }

  function paintWasp(g, l, { beat, still }, rand) {
    legs(g, l.limb, 2, [[[11, 6], [18, 14], [23, 19]], [[5, 7], [4, 17], [0, 23]], [[0, 6], [-9, 15], [-19, 21]]]);
    // Stachel: lang und blank, vor ihm soll man Respekt haben.
    g.beginPath();
    g.moveTo(-34, -2.4);
    g.lineTo(-49, 0);
    g.lineTo(-34, 2.4);
    g.fillStyle = l.sick ? '#c4e23c' : '#3a2008';
    g.fill();
    const tail = () => { g.beginPath(); g.moveTo(-5, 0); g.bezierCurveTo(-8, -15, -25, -13, -38, 0); g.bezierCurveTo(-25, 13, -8, 15, -5, 0); g.closePath(); };
    part(g, tail, { x: -13, y: -5, r: 25, light: l.light, body: l.body, dark: l.dark, width: 1.5 });
    within(g, tail, () => {
      g.fillStyle = l.stripe;
      for (let i = 0; i < 4; i++) {
        const x = -9 - i * 7.2;
        g.beginPath();
        g.moveTo(x + 1.2, -15);
        g.lineTo(x - 1.8, -15);
        g.lineTo(x - 2.4, -3);
        g.lineTo(x - 5, 0);
        g.lineTo(x - 2.4, 3);
        g.lineTo(x - 1.8, 15);
        g.lineTo(x + 1.2, 15);
        g.lineTo(x + 0.4, 0);
        g.closePath();
        g.fill();
      }
      softSpot(g, -14, -6, 7, '#ffffff', l.sick ? 0.18 : 0.5);
    });
    line(g, [[0, 0], [-7, 0]], l.stripe, 3.4);
    // Brust: dunkel mit zwei hellen Keilen
    fur(g, 5, 0, 10, 8.6, l.fuzz, l.dark, rand, 2.2);
    for (const s of SIDES) line(g, [[10, 6 * s], [2, 5 * s]], l.body, 2.6);
    ellipse(g, 0, 0, 2, 3.6, l.body);
    // Kopf breit, mit Kiefern
    for (const s of SIDES) curve(g, [22, 3.6 * s], [[28, 4 * s, 27.5, 0.6 * s]], l.dark, 2.3);
    part(g, oval(g, 18, 0, 6.2, 9), { x: 20, y: -3, r: 11, light: l.light, body: l.body, dark: l.dark });
    ellipse(g, 16.2, 0, 2.6, 5, l.stripe);
    eyes(g, l, 18, 7, 4, 0.1);
    feelers(g, l.antenna, [[21, 3], [31, 5], [33, 15]], 2.2, 1.5);
    const rest = still ? 0.12 : 0;
    wingPair(g, 4, 5, 2.55 + rest, beat, () => membrane(g, 30, 9, l));
    wingPair(g, 7, 6, 2.2 + rest, -beat, () => membrane(g, 41, 11.5, l, { spot: true }));
    virus(g, l, [[-12, 6, 2.1], [-20, -5, 2.2], [-28, 2, 1.6]]);
  }

  function paintBorer(g, l, { beat }, rand) {
    legs(g, l.limb, 3, [[[13, 9], [19, 16], [25, 18]], [[2, 11], [1, 18], [-3, 22]], [[-10, 11], [-17, 17], [-22, 20]]], beat * 3.4);
    feelers(g, l.limb, [[22, 4], [28, 5], [29, 11]], 1.8, 3.4);
    for (const s of SIDES) curve(g, [22, 4.4 * s], [[30, 5 * s, 29, 0.8 * s]], l.dark, 3);
    ellipse(g, 20, 0, 6, 8, l.head);
    eyes(g, l, 22, 5.6, 3);
    // Walze mit gezacktem Absturz am Ende
    const barrel = () => {
      g.beginPath();
      g.moveTo(5, -13);
      g.lineTo(-19, -13);
      g.quadraticCurveTo(-27, -12, -28, -8);
      for (const [x, y] of [[-23, -5.6], [-28, -3], [-23, 0], [-28, 3], [-23, 5.6]]) g.lineTo(x, y);
      g.lineTo(-28, 8);
      g.quadraticCurveTo(-27, 12, -19, 13);
      g.lineTo(5, 13);
      g.closePath();
    };
    part(g, barrel, { x: -8, y: -7, r: 32, light: l.light, body: l.body, dark: l.dark, width: 1.7 });
    within(g, barrel, () => {
      for (let i = -3; i <= 3; i++) for (let k = 0; k < 9; k++) ellipse(g, 2 - k * 3.1, i * 3.5, 0.8, 0.65, rgba(l.dark, 0.6));
      line(g, [[5, 0], [-24, 0]], rgba(l.dark, 0.8), 1.2);
      softSpot(g, -6, -7, 8, '#ffffff', l.sick ? 0.16 : 0.42);
    });
    // Der Halsschild sitzt wie eine Kapuze über dem Kopf.
    const hood = () => { g.beginPath(); g.moveTo(3, -14); g.bezierCurveTo(16, -15.5, 21, -9, 20, 0); g.bezierCurveTo(21, 9, 16, 15.5, 3, 14); g.quadraticCurveTo(6, 0, 3, -14); g.closePath(); };
    part(g, hood, { x: 11, y: -6, r: 24, light: l.light, body: mix(l.body, l.head, 0.35), dark: l.dark, width: 1.7 });
    within(g, hood, () => {
      for (let i = 0; i < 34; i++) ellipse(g, 5 + rand() * 14, (rand() - 0.5) * 26, 0.9, 0.7, rgba(l.dark, 0.45));
      softSpot(g, 11, -7, 6.5, '#ffffff', l.sick ? 0.2 : 0.45);
    });
    // Sägemehl auf dem Rücken
    for (let i = 0; i < 8; i++) ellipse(g, -18 + rand() * 30, (rand() - 0.5) * 20, 1.5, 0.9, l.dust, rand() * 3);
    virus(g, l, [[8, 5, 2.2], [-6, 6, 1.7], [-15, -6, 2.2]]);
  }

  function paintMosquito(g, l, { beat, still }, rand) {
    const reach = still ? 2 : 0;
    for (const s of SIDES)
      for (const [knee, foot] of [[[11, 13], [18, 23 + reach]], [[-1, 16], [-5, 28 + reach]], [[-11, 13], [-23, 23 + reach]]]) {
        line(g, [[1, 3 * s], [knee[0], knee[1] * s], [foot[0], foot[1] * s]], l.limb, 1.5);
        line(g, [[(knee[0] + foot[0]) / 2, ((knee[1] + foot[1]) / 2) * s], [foot[0], foot[1] * s]], l.accent, 1.5);
      }
    // Der Bauch schimmert vom geraubten Pollen.
    part(g, oval(g, -11, 0, 11.5, 5.4), { x: -10, y: -2, r: 14, light: l.light, body: l.body, dark: l.dark, width: 1.1 });
    ellipse(g, -13, 0.5, 6.5, 3.2, rgba(l.belly, 0.75));
    for (let i = 0; i < 4; i++) line(g, [[-5 - i * 4, -4.4 + i * 0.4], [-6 - i * 4, 0], [-5 - i * 4, 4.4 - i * 0.4]], rgba(l.dark, 0.6), 1.1);
    fur(g, 2, 0, 6.6, 6, l.fuzz, l.dark, rand, 1.9);
    // Rüssel und gefiederte Fühler
    line(g, [[11, 0], [27, 0]], l.dark, 2);
    line(g, [[12, -0.4], [25, -0.4]], l.accent, 0.8);
    for (const s of SIDES) {
      curve(g, [11, 2 * s], [[16, 4 * s, 19, 10 * s]], l.limb, 1.1);
      for (let i = 1; i <= 4; i++) line(g, [[12 + i * 1.6, (2 + i * 1.7) * s], [16 + i * 1.7, (2.4 + i * 1.3) * s]], l.limb, 0.7);
    }
    ellipse(g, 10, 0, 4, 4.4, l.head);
    eyes(g, l, 11, 3.4, 3.2);
    const rest = still ? 0.2 : 0;
    wingPair(g, 1, 3, 2.42 + rest, beat, () => membrane(g, 27, 8, l));
    virus(g, l, [[3, -2, 1.5], [-16, -1, 1.3]]);
  }

  function paintFirefly(g, l, { beat, still }) {
    legs(g, l.limb, 2, [[[9, 7], [15, 14], [21, 16]], [[1, 8], [0, 16], [-4, 21]], [[-7, 7], [-13, 15], [-19, 19]]]);
    if (!still) wingPair(g, 1, 6, 2.05, beat, () => membrane(g, 33, 13, l));
    // Laterne
    part(g, oval(g, -21, 0, 11, 8), { x: -23, y: -1, r: 14, light: '#ffffff', body: l.lamp, dark: l.lampRim, width: 1.4 });
    for (let i = 0; i < 2; i++) line(g, [[-17 - i * 6, -7 + i], [-18.5 - i * 6, 0], [-17 - i * 6, 7 - i]], rgba(l.lampRim, 0.7), 1.2);
    for (const s of SIDES) {
      g.save();
      g.translate(4, 0);
      g.scale(1, s);
      g.rotate(still ? -0.05 : -0.27);
      const cover = () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 9); g.bezierCurveTo(-10, 12.5, -21, 11, -25, 3); g.quadraticCurveTo(-20, 0, 0, 0); g.closePath(); };
      part(g, cover, { x: -8, y: s < 0 ? 7 : 3, r: 24, light: l.light, body: l.body, dark: l.dark, width: 1.4 });
      curve(g, [-1, 8], [[-12, 11, -23, 4]], l.accent, 1.5);
      curve(g, [-1, 4], [[-12, 5.4, -22, 2.4]], rgba(l.light, 0.6), 0.9);
      g.restore();
    }
    feelers(g, l.limb, [[18, 2.4], [25, 4], [30, 12]], 1.7, 1.4);
    ellipse(g, 16, 0, 5, 5.8, l.head);
    eyes(g, l, 18, 4.2, 3.4);
    // Halbrunder Schild wie ein Hütchen über dem Kopf
    const brim = () => { g.beginPath(); g.moveTo(3, -10.5); g.bezierCurveTo(15, -11.5, 17.5, -4, 17, 0); g.bezierCurveTo(17.5, 4, 15, 11.5, 3, 10.5); g.closePath(); };
    part(g, brim, { x: 9, y: -4, r: 17, light: mix(l.accent, '#ffffff', 0.4), body: l.accent, dark: l.dark, width: 1.4 });
    ellipse(g, 9, 0, 4, 3.6, l.dark);
    softSpot(g, 8, -6, 4, '#ffffff', l.sick ? 0.2 : 0.55);
    virus(g, l, [[-5, 6, 1.8], [-12, -6, 1.8], [11, 6, 1.4]]);
  }

  function paintMoth(g, l, { beat, still }, rand) {
    const fold = still ? 0.28 : 0;
    // Flügel stehen beim Schlag schräg und wirken dann schmaler.
    const lift = 1 - (still ? 0.12 : (beat + 1) * 0.13);
    for (const s of SIDES) {
      g.save();
      g.translate(2, 6 * s);
      g.scale(1, s * lift);
      g.rotate(fold);
      hindWing(g, l);
      foreWing(g, l);
      g.restore();
    }
    // Leib aus weichem Pelz mit Ringen
    fur(g, -19, 0, 20, 8.4, l.fuzz, l.dark, rand, 4);
    for (let i = 0; i < 4; i++) line(g, [[-12 - i * 6.5, -7 + i * 0.6], [-14 - i * 6.5, 0], [-12 - i * 6.5, 7 - i * 0.6]], rgba(l.body, 0.7), 2.4);
    legs(g, l.limb, 2.2, [[[14, 6], [23, 12], [30, 11]]]);
    fur(g, 6, 0, 13, 12, mix(l.fuzz, '#ffffff', l.sick ? 0.05 : 0.35), l.dark, rand, 5);
    // Kammfühler
    for (const s of SIDES) {
      curve(g, [23, 4 * s], [[34, 8 * s, 40, 23 * s]], l.horn, 2.2);
      for (let i = 0; i < 9; i++) {
        const u = 0.15 + i * 0.1, x = 23 * (1 - u) ** 2 + 68 * u * (1 - u) + 40 * u * u, y = 4 * (1 - u) ** 2 + 16 * u * (1 - u) + 23 * u * u;
        const len = 9 * Math.sin(u * Math.PI * 0.85);
        line(g, [[x - len * 0.7, (y + len * 0.5) * s], [x, y * s], [x + len, (y - len * 0.1) * s]], l.horn, 1.2);
      }
    }
    fur(g, 20, 0, 7.5, 8.5, l.fuzz, l.dark, rand, 2.6);
    eyes(g, l, 23, 6.6, 5);
    virus(g, l, [[8, -5, 2.4], [-8, 3, 2], [-22, -2, 2.4]]);
  }

  function wingGradient(g, x, y, r, l) {
    return radial(g, x, y, r, [[0, l.light], [0.55, l.body], [1, mix(l.body, l.dark, l.sick ? 0.5 : 0.3)]]);
  }

  function foreWing(g, l) {
    const shape = () => {
      g.beginPath();
      g.moveTo(4, 0);
      g.bezierCurveTo(22, 14, 40, 50, 34, 84);
      if (l.sick) for (const [x, y] of [[22, 74], [18, 82], [6, 66], [0, 72], [-8, 56]]) g.lineTo(x, y);
      else g.quadraticCurveTo(4, 84, -8, 58);
      g.quadraticCurveTo(-20, 34, -14, 6);
      g.closePath();
    };
    shape();
    g.fillStyle = wingGradient(g, 6, 18, 74, l);
    g.fill();
    within(g, shape, () => {
      curve(g, [40, 60], [[14, 64, -16, 34]], rgba(l.accent, 0.85), 3.4);
      curve(g, [36, 72], [[8, 74, -18, 44]], rgba(l.accent, 0.4), 2);
      for (const [x, y] of [[30, 76], [22, 66], [10, 58]]) curve(g, [2, 6], [[x * 0.7, y * 0.4, x, y]], rgba(l.dark, 0.25), 1.1);
    });
    // Purpurner Vorderrand
    curve(g, [4, 0], [[30, 24, 35, 70]], l.edge, 3.6);
    shape();
    g.strokeStyle = rgba(l.dark, 0.75);
    g.lineWidth = 1.6;
    g.stroke();
    eyeSpot(g, l, 14, 42, 9);
  }

  function hindWing(g, l) {
    const shape = () => {
      g.beginPath();
      g.moveTo(-4, 2);
      g.bezierCurveTo(-4, 30, -14, 52, -32, 50);
      // Langer geschwungener Schweif
      g.bezierCurveTo(-46, 50, -56, 38, -84, 44);
      g.bezierCurveTo(-94, 46, -92, 32, -80, 32);
      g.bezierCurveTo(-58, 32, -50, 22, -36, 16);
      g.quadraticCurveTo(-20, 6, -4, 2);
      g.closePath();
    };
    shape();
    g.fillStyle = wingGradient(g, -14, 16, 78, l);
    g.fill();
    within(g, shape, () => curve(g, [-6, 40], [[-30, 42, -40, 18]], rgba(l.accent, 0.75), 3));
    shape();
    g.strokeStyle = rgba(l.dark, 0.75);
    g.lineWidth = 1.6;
    g.stroke();
    eyeSpot(g, l, -24, 31, 6.5);
    if (l.sick) for (const [x, y, r] of [[-40, 40, 3.4], [-14, 24, 2.6]]) ellipse(g, x, y, r, r * 0.8, 'rgba(24,10,40,.5)');
  }

  // Auf den Flügeln steht der Mond: hell mit dunkler Sichel.
  function eyeSpot(g, l, x, y, r) {
    ellipse(g, x, y, r * 1.25, r * 1.25, l.edge);
    ellipse(g, x, y, r, r, l.moon);
    ellipse(g, x + r * 0.3, y - r * 0.12, r * 0.72, r * 0.78, mix(l.edge, '#000000', 0.45));
    ellipse(g, x - r * 0.4, y - r * 0.4, r * 0.2, r * 0.2, '#ffffff');
  }

  /* ---------------- Zierde ---------------- */

  function at(g, x, y, angle, size, paint) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.scale(size, size);
    paint();
    g.restore();
  }

  function crownRing(g, x, r, points, color, rim) {
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * TAU, d = i % 2 ? r * 0.62 : r;
      g.lineTo(x + Math.cos(a) * d, Math.sin(a) * d);
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = rim;
    g.lineWidth = 1;
    g.lineJoin = 'round';
    g.stroke();
  }

  const adornments = {
    none() {},
    // Geheilte tragen ein Blatt oder eine Blüte aus der Zeit als Pflanze.
    sprig(g, l, rand, x, size) {
      at(g, x, 0, 0, size, () => {
        leaf(g, 0, -1, 2.5, 13, 4, '#6fb03a');
        leaf(g, 0, 1, -2.7, 11, 3.6, '#8cc84a');
        petals(g, 5, 5.2, 2.6, l.bloom, mix(l.bloom, '#ffffff', 0.5));
        disc(g, 2.2, '#fff0a0', '#e0a020');
      });
    },
    eichel(g) {
      oakLeaf(g, 9, 2, 2.75, 28, '#7aa838');
      oakLeaf(g, 9, -3, -2.6, 24, '#98c04a');
      at(g, 14, 0, 0.5, 1.5, () => acorn(g, 0, 0, 1));
    },
    welle(g) {
      at(g, 6, 0, 0, 1.15, () => {
        petals(g, 9, 9, 3.4, '#ffc4e0', '#ffffff');
        petals(g, 6, 5.8, 2.6, '#ff94c4', '#ffd8ea', 0.4);
        disc(g, 2.6, '#fff4b0', '#f0b828');
      });
    },
    zimt(g) {
      // Rotes Tuch und zwei Zimtstangen am Rücken
      for (const [y, a] of [[-2.4, 0.18], [2.2, -0.1]]) at(g, -4, y, a, 1, () => {
        g.fillStyle = '#9a5424';
        g.fillRect(-10, -1.9, 19, 3.8);
        g.fillStyle = '#c47c3c';
        g.fillRect(-10, -1.9, 19, 1.4);
      });
      line(g, [[-5, -5], [-5, 5]], '#f0e2c0', 1.6);
      leaf(g, 10, 4, 2.5, 19, 4.6, '#c0302c');
      leaf(g, 10, 3, 2.85, 14, 3.8, '#e04a3c');
      g.beginPath();
      g.ellipse(11, 0, 2.6, 8, 0, -Math.PI * 0.6, Math.PI * 0.6);
      g.strokeStyle = '#d43c34';
      g.lineWidth = 4.6;
      g.stroke();
    },
    funke(g) {
      // Schal in Dämmerblau und ein Stern auf dem Schild
      leaf(g, 5, 5, 2.4, 19, 4.6, '#4a56c0');
      leaf(g, 5, 5, 2.8, 14, 3.8, '#6a7ae0');
      g.beginPath();
      g.ellipse(5, 0, 2.8, 10, 0, -Math.PI * 0.62, Math.PI * 0.62);
      g.strokeStyle = '#5a68d4';
      g.lineWidth = 4.4;
      g.stroke();
      BG.art.star(g, 11, 0, 5, '#ffe65a', 0.3);
    },
    stagKing(g, l, rand) {
      // Moos und Rinde auf den Schultern, darüber ein Kranz aus Eichenlaub, krank aus dürrem Geäst
      for (let i = 0; i < 16; i++) ellipse(g, -30 + rand() * 30, (rand() - 0.5) * 26, 2 + rand() * 2, 1.5 + rand(), l.sick ? ['#5a5a34', '#747040', '#4a4438'][i % 3] : ['#7aa838', '#94c04a', '#5e8a2c'][i % 3]);
      const count = 9;
      for (let i = 0; i < count; i++) {
        const a = Math.PI * 0.5 + (i / (count - 1)) * Math.PI;
        const x = 14 + Math.cos(a) * 11, y = Math.sin(a) * 13;
        if (l.sick) line(g, [[x, y], [x + Math.cos(a) * (6 + rand() * 4), y + Math.sin(a) * (6 + rand() * 4)]], '#3a2a34', 2);
        else oakLeaf(g, x, y, a, 13, ['#e0a030', '#a8c048', '#d87828'][i % 3]);
      }
      crownRing(g, 13, 9.5, 7, l.sick ? '#8a7a3a' : '#ffd23c', l.sick ? '#3a2a40' : '#9a6208');
      ellipse(g, 13, 0, 3.2, 3.2, l.sick ? '#c24ad8' : '#4cb04a');
    },
    dragonMother(g, l) {
      // Seerose im Nacken und ein breiter Schwanzfächer
      for (const a of [2.55, 3.14, 3.73]) leaf(g, -56, 0, a, 21, 7, l.sick ? '#6a5a86' : '#58d0c4');
      at(g, 5, 0, 0, 1, () => {
        petals(g, 10, 13, 4, l.sick ? '#8a6aa0' : '#ffb4d8', l.sick ? '#b49ac4' : '#ffffff');
        petals(g, 7, 8.5, 3.2, l.sick ? '#a884b4' : '#ff8cc0', l.sick ? '#c8b0d0' : '#ffe0ee', 0.3);
        disc(g, 3.6, l.sick ? '#d8f060' : '#fff4b0', l.sick ? '#5f8a1c' : '#f0b828');
      });
    },
    waspQueen(g, l, rand) {
      // Halskrause aus Wespenpapier, davor die Krone
      for (let i = 0; i < 20; i++) {
        const a = Math.PI * 0.42 + (i / 19) * Math.PI * 1.16;
        leaf(g, 12 + Math.cos(a) * 5, Math.sin(a) * 6, a, 11 + rand() * 4, 3, l.sick ? ['#b8aab8', '#8e8296'][i % 2] : ['#f0e4cc', '#d4c0a0'][i % 2]);
      }
      crownRing(g, 14, 7.5, 6, l.sick ? '#9a8a3a' : '#ffd23c', l.sick ? '#3a2a40' : '#9a6208');
      ellipse(g, 14, 0, 2.4, 2.4, l.sick ? '#c24ad8' : '#ff5a4a');
    },
    moonMoth(g, l) {
      // Sichel auf der Brust
      g.beginPath();
      g.arc(6, 0, 7, 0.75, TAU - 0.75);
      g.quadraticCurveTo(3, 0, 6 + 7 * Math.cos(0.75), 7 * Math.sin(0.75));
      g.closePath();
      g.fillStyle = l.moon;
      g.fill();
      g.strokeStyle = l.edge;
      g.lineWidth = 1.2;
      g.stroke();
    },
  };

  /* ---------------- Aussehen ---------------- */

  // paint: Malfunktion; reach: halbe Kantenlänge des Bildes; r: Kollisionsradius bei Größe 1
  // rate/steps: Tempo und Zahl der Bewegungsphasen; crawls: läuft, statt zu flattern; ground: Schatten [Länge, Breite, Versatz]
  // armor: lässt den Panzer nach dem Rammstoß offen; lamp: Leuchtpunkt [x, Radius]
  const flyer = { rate: 47, steps: 3 };
  const crawler = { rate: 15, steps: 5, crawls: true };
  const species = {
    stag: { ...crawler, paint: paintStag, reach: 68, r: 22, ground: [38, 19, -8], sprig: [12, 1.2], armor: true },
    ladybug: { ...crawler, paint: paintLadybug, reach: 34, r: 14, ground: [22, 17], sprig: [11, 0.8] },
    dragonfly: { ...flyer, paint: paintDragonfly, reach: 70, r: 15, ground: [40, 9, -16], sprig: [6, 0.9] },
    strider: { rate: 9, steps: 5, crawls: true, paint: paintStrider, reach: 56, r: 15, ground: [24, 7], sprig: [5, 0.8] },
    wasp: { ...flyer, paint: paintWasp, reach: 54, r: 15, ground: [30, 11, -8], sprig: [6, 0.8] },
    borer: { ...crawler, paint: paintBorer, reach: 36, r: 14, ground: [27, 14], sprig: [11, 0.9] },
    mosquito: { ...flyer, paint: paintMosquito, reach: 34, r: 7.6, ground: [17, 6], sprig: [3, 0.6] },
    firefly: { ...flyer, paint: paintFirefly, reach: 46, r: 13, ground: [25, 10, -6], sprig: [9, 0.75], lamp: [-22, 24] },
    moth: { rate: 6, steps: 7, paint: paintMoth, reach: 100, r: 38, ground: [42, 40] },
  };
  // Endgegner sind die Großen ihrer Art.
  const grown = (kind, size, changes) => {
    const base = species[kind];
    return { ...base, reach: base.reach * size, r: changes.r, ground: base.ground.map((v) => v * size), zoom: size, boss: true, ...changes };
  };
  const bosses = {
    stagKing: grown('stag', 1.62, { r: 40, rate: 9 }),
    dragonMother: grown('dragonfly', 1.6, { r: 36, reach: 126 }),
    waspQueen: grown('wasp', 1.95, { r: 36 }),
    moonMoth: grown('moth', 1.12, { r: 38 }),
  };

  const sick = (o) => ({ sick: true, eye: '#d8ff4a', dark: '#241a30', limb: '#3c3048', wing: '#c3b5d6', ...o });
  const well = (o) => ({ sick: false, eye: '#1c0f08', dark: '#2c1408', limb: '#3a1d10', wing: '#e4f6ff', vein: '#5a82aa', ...o });

  const colors = {
    stag: {
      zombie: sick({ body: '#665e80', light: '#a59cbc', head: '#463c5a', horn: '#a89c8c' }),
      healed: well({ body: '#8a3c1a', light: '#e08a4a', head: '#4a2212', horn: '#a8401c', bloom: '#fff0b0' }),
    },
    ladybug: {
      zombie: sick({ body: '#96708a', light: '#d0aec2', head: '#3a2e48', cheek: '#a8a0b0', spot: '#2c2038' }),
      healed: well({ body: '#e23420', light: '#ff8a62', head: '#241410', cheek: '#fff4e0', spot: '#241410', bloom: '#ffffff' }),
    },
    dragonfly: {
      zombie: sick({ body: '#6f7f6a', light: '#b8c69c', accent: '#64447e', head: '#443a54' }),
      healed: well({ body: '#1ea4c8', light: '#a4f0f0', accent: '#1c4c9c', head: '#175a78', eye: '#2cb88c', dark: '#0c2c48', limb: '#1a3450', wing: '#d8f8ff', bloom: '#b48cff' }),
    },
    strider: {
      zombie: sick({ body: '#7a7690', light: '#bcb8cc', accent: '#8a5aa8', head: '#4c425e', limb: '#5c5070' }),
      healed: well({ body: '#4a7ea8', light: '#d0ecf8', accent: '#8ce0f0', head: '#2c587c', dark: '#16304a', limb: '#3c6488', bloom: '#ffb4d8' }),
    },
    wasp: {
      zombie: sick({ body: '#a8b058', light: '#dce094', stripe: '#3c2850', fuzz: '#54446a', antenna: '#6c5684' }),
      healed: well({ body: '#ffc81c', light: '#fff08c', stripe: '#24140c', fuzz: '#4a3018', antenna: '#e07820', wing: '#ffdca0', vein: '#a06420', bloom: '#d080e8' }),
    },
    borer: {
      zombie: sick({ body: '#746476', light: '#b4a4b0', head: '#42364e', dust: '#c8bca4' }),
      healed: well({ body: '#a0622c', light: '#e8b474', head: '#5a2c14', dust: '#ffe2ac', bloom: '#e898c8' }),
    },
    mosquito: {
      zombie: sick({ body: '#8a8496', light: '#c8c2d0', belly: '#c4e83c', accent: '#b8aac8', fuzz: '#6c5c80', head: '#463a56', limb: '#483c58' }),
      healed: well({ body: '#8c9cb0', light: '#dce8f4', belly: '#ffd84a', accent: '#f0f4f8', fuzz: '#a4b0c4', head: '#4c5870', dark: '#28303e', limb: '#4a5468', bloom: '#ffffff' }),
    },
    firefly: {
      zombie: sick({ body: '#4e4462', light: '#8e82a4', accent: '#9a6c94', head: '#362c46', lamp: '#b8e83c', lampRim: '#4c6a1c', shine: '#b8f03c' }),
      healed: well({ body: '#4a3428', light: '#8e6c50', accent: '#f08038', head: '#2c1a14', lamp: '#ffe858', lampRim: '#a87814', shine: '#ffe45a', bloom: '#e8a4ff' }),
    },
    stagKing: {
      zombie: sick({ body: '#5a5274', light: '#9c92b8', head: '#3c324e', horn: '#b4a890', tines: 3 }),
      healed: well({ body: '#7a3014', light: '#e89a4c', head: '#421c0e', horn: '#b45a20', tines: 3 }),
    },
    dragonMother: {
      zombie: sick({ body: '#5e7470', light: '#a8c0ac', accent: '#6c4488', head: '#3c3650' }),
      healed: well({ body: '#12a08c', light: '#b0f8d8', accent: '#146088', head: '#10605c', eye: '#e8a020', dark: '#083038', limb: '#12444c', wing: '#d0fff4', vein: '#38908c' }),
    },
    waspQueen: {
      zombie: sick({ body: '#a4a450', light: '#dcd890', stripe: '#3a2050', fuzz: '#5e4678', antenna: '#74588c' }),
      healed: well({ body: '#ffb818', light: '#ffec80', stripe: '#2c120c', fuzz: '#6a3416', antenna: '#e8641c', wing: '#ffd090', vein: '#a05c18' }),
    },
    moonMoth: {
      zombie: sick({ body: '#75688e', light: '#aaa0b8', accent: '#94ac50', edge: '#3c2456', moon: '#d8f070', fuzz: '#948aa4', horn: '#4a3a5e' }),
      healed: well({ body: '#a4dcc8', light: '#f0fff0', accent: '#f0b8d8', edge: '#7a4c9c', moon: '#fff6c0', fuzz: '#f8f4ea', horn: '#c89850', dark: '#4a4a7c', limb: '#8a7ca0' }),
    },
  };

  const looks = {};
  for (const [type, { zombie, healed }] of Object.entries(colors)) {
    const kind = species[type] ?? bosses[type];
    looks['zombie:' + type] = { kind, ...zombie, adorn: kind.boss ? type : 'none' };
    looks['healed:' + type] = { kind, ...healed, adorn: kind.boss ? type : 'sprig' };
  }
  Object.assign(looks, {
    eichel: { kind: species.stag, ...colors.stag.healed, body: '#a8622a', light: '#f0b870', horn: '#c47834', head: '#5a3016', adorn: 'eichel' },
    welle: { kind: species.strider, ...colors.strider.healed, body: '#38a0b4', light: '#d4fcf4', accent: '#fff0a0', limb: '#2c7888', head: '#1c6478', adorn: 'welle' },
    zimt: { kind: species.wasp, ...colors.wasp.healed, body: '#e89438', light: '#ffd898', stripe: '#5a2814', fuzz: '#8a4c24', adorn: 'zimt' },
    funke: { kind: species.firefly, ...colors.firefly.healed, body: '#3c3c6c', light: '#8c90d0', accent: '#ffb84a', lamp: '#fff08a', shine: '#ffec78', adorn: 'funke' },
  });
  // Beauftragte und Geheilte stehen in ihrer natürlichen Größe da, gemessen an diesen üblichen Radien.
  const GUEST_R = 15, BOSS_GUEST_R = 34;

  /* ---------------- Bilder ---------------- */

  // Bildpunkte je Welt-Einheit im gemalten Vorbild, danach wird nur noch verkleinert.
  const FINE = 3, FINE_BOSS = 2.4;
  const frames = new Map();

  function paintInsect(g, look, l, pose) {
    const rand = rng(hash(look));
    const { paint, zoom = 1, sprig } = l.kind;
    g.scale(zoom, zoom);
    paint(g, l, pose, rand);
    if (!pose.shelled || l.kind.boss) adornments[l.adorn](g, l, rand, ...(l.adorn === 'sprig' ? sprig : []));
    if (l.sick && !pose.still && !pose.shelled) eyeGlow(g, l);
  }

  const EYES = { stag: [27, 10, 7], ladybug: [18, 4.2, 5.5], dragonfly: [21, 5.4, 9], strider: [20, 6, 7.5], wasp: [18, 7, 7], borer: [22, 5.6, 5.5], mosquito: [11, 3.4, 5.5], firefly: [18, 4.2, 6], moth: [23, 6.6, 9] };
  const paintedBy = new Map(Object.entries(species).map(([name, kind]) => [kind.paint, name]));
  function eyeGlow(g, l) {
    const [x, y, r] = EYES[paintedBy.get(l.kind.paint)];
    for (const s of SIDES) glow(g, x, y * s, r, l.eye, 0.7);
  }

  const TINTS = { flash: 'rgba(255,70,50,.6)', white: 'rgba(255,255,255,.8)', pale: 'rgba(165,185,235,.38)' };

  // pose: { step: Phase, still, open, shelled }
  function frameOf(look, l, variant, pose) {
    const key = look + '|' + variant + '|' + pose.step + (pose.still ? 's' : '') + (pose.open ? 'o' : '') + (pose.shelled ? 'p' : '');
    let image = frames.get(key);
    if (image) return image;
    const { reach, boss, steps } = l.kind, fine = boss ? FINE_BOSS : FINE;
    image = canvas(reach * 2 * fine, reach * 2 * fine);
    const g = image.getContext('2d');
    if (variant === 'normal') {
      g.scale(fine, fine);
      g.translate(reach, reach);
      paintInsect(g, look, l, { ...pose, beat: pose.still ? 0 : (pose.step / (steps - 1)) * 2 - 1 });
    } else {
      g.drawImage(frameOf(look, l, 'normal', pose), 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = TINTS[variant];
      g.fillRect(0, 0, image.width, image.height);
    }
    image.key = key;
    frames.set(key, image);
    return image;
  }

  // Gedrehte Fassungen in Gerätepixeln. Endgegner sind dafür zu groß, sie werden je Bild gedreht: Es gibt nur einen.
  const TURNS = 48, MAX_TURNED_PIXELS = 14e6;
  const turned = new Map();
  let turnedPixels = 0;
  function turnedFrame(frame, reach, turn, size) {
    const key = frame.key + '|' + turn + '|' + size;
    let image = turned.get(key);
    if (image) return image;
    if (turnedPixels > MAX_TURNED_PIXELS) {
      turned.clear();
      turnedPixels = 0;
    }
    const side = Math.ceil((reach * 2 * size) / 20);
    image = canvas(side, side);
    const g = image.getContext('2d');
    g.translate(side / 2, side / 2);
    g.rotate((turn / TURNS) * TAU);
    g.scale(size / 20, size / 20);
    g.drawImage(frame, -reach, -reach, reach * 2, reach * 2);
    turned.set(key, image);
    turnedPixels += side * side;
    return image;
  }

  /* ---------------- Haltung ---------------- */

  const MOVING = new Set(['wander', 'chase', 'attack', 'dash']);

  function bodyPose({ state, stateT, wingT, angle, look }) {
    const pose = { lunge: 0, sx: 1, sy: 1, jitter: 0, rot: angle, variant: 'normal' };
    const wave = (rate) => Math.sin(wingT * rate);
    switch (state) {
      case 'windup': {
        const k = clamp(stateT);
        return { ...pose, jitter: wave(70) * 2 * k, sx: 1 - 0.12 * k, sy: 1 + 0.12 * k, variant: wave(14 + k * 26) > 0.2 ? 'flash' : 'normal' };
      }
      case 'attack': return { ...pose, sx: 1.16, sy: 0.92, lunge: 4 };
      case 'stagger': return { ...pose, rot: angle + wave(34) * 0.3, variant: stateT < 0.35 ? 'white' : 'normal' };
      case 'paralyzed': return { ...pose, variant: 'pale', jitter: stateT > 0.75 ? wave(60) * 2 : 0 };
      case 'wander': return { ...pose, rot: angle + Math.sin(wingT * 3 + hash(look)) * 0.09 };
      default: return pose;
    }
  }

  function framePose(kind, { state, wingT, armored, shelled }) {
    const still = state === 'paralyzed' || state === 'dead' || state === 'dazed';
    const resting = still || shelled || (kind.crawls && !MOVING.has(state));
    const step = resting ? (kind.steps - 1) / 2 : Math.round((Math.sin(wingT * kind.rate) * 0.5 + 0.5) * (kind.steps - 1));
    return { step, still, shelled, open: Boolean(kind.armor) && state === 'recover' && armored === false };
  }

  function shadowUnder(g, l, x, y, rot, scale, height, alpha) {
    const [rx, ry, offset = 0] = l.kind.ground;
    const shrink = 1 / (1 + height * 0.006), cx = x + Math.cos(rot) * offset * scale, cy = y + Math.sin(rot) * offset * scale;
    g.fillStyle = 'rgba(25,30,10,' + alpha + ')';
    g.beginPath();
    g.ellipse(cx + height * 0.35 * scale, cy + height * 0.8 * scale, rx * scale * shrink, ry * scale * shrink, rot, 0, TAU);
    g.fill();
  }

  /**
   * Zeichnet jedes Wesen. Bienen gehen an drawBee.
   * Zusätzlich zu den Angaben von drawBee: armored, shelled wie im Zombie; lift hebt das Wesen im Sprung über seinen Schatten.
   */
  function drawInsect(g, options) {
    const l = looks[options.look];
    if (!l) return BG.art.drawBee(g, options);
    const {
      x, y, angle = 0, scale = 1, look, wingT = 0, state = 'fly', stateT = 0, overlay = true, shadow = true,
      armored = true, shelled = false, lift = 0,
    } = options;
    const { kind } = l;
    const body = bodyPose({ state, stateT, wingT, angle, look });
    const pose = framePose(kind, { state, wingT, armored, shelled });
    const grounded = kind.crawls || pose.still;
    const bob = grounded ? 0 : Math.sin(wingT * 5 + x * 0.05) * 1.8;

    if (shadow) shadowUnder(g, l, x, y, body.rot, scale, (grounded ? 6 : 19) + lift / scale, lift > 0 ? 0.2 : 0.27);
    g.save();
    g.translate(x + body.jitter * scale, y + bob * scale - lift);
    const m = g.getTransform();
    const frame = frameOf(look, l, body.variant, pose);
    const straight = m.b === 0 && m.c === 0 && body.sx === 1 && body.sy === 1 && lift === 0;
    if (straight && !kind.boss) {
      const turn = ((Math.round((body.rot / TAU) * TURNS) % TURNS) + TURNS) % TURNS;
      const image = turnedFrame(frame, kind.reach, turn, Math.round(scale * m.a * 20));
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(image, Math.round(m.e - image.width / 2), Math.round(m.f - image.height / 2));
    } else {
      g.rotate(body.rot);
      const size = scale * (1 + lift * 0.004);
      g.scale(size, size);
      g.translate(body.lunge, 0);
      g.scale(body.sx, body.sy);
      g.drawImage(frame, -kind.reach, -kind.reach, kind.reach * 2, kind.reach * 2);
    }
    g.restore();
    if (kind.lamp) drawLamp(g, l, x, y + bob * scale - lift, body.rot, scale, wingT, pose.still);
    if (overlay) BG.art.drawStatus(g, { x, y, scale: (scale * kind.r) / (kind.boss ? 18 : 13), state, stateT, wingT });
  }

  // Die Laterne des Glühwürmchens atmet, krank flackert sie.
  function drawLamp(g, l, x, y, rot, scale, wingT, still) {
    const [offset, r] = l.kind.lamp;
    const pulse = l.sick ? 0.5 + 0.3 * Math.sin(wingT * 11) * Math.sin(wingT * 7.3) : 0.65 + 0.3 * Math.sin(wingT * 2.6);
    glow(g, x + Math.cos(rot) * offset * scale, y + Math.sin(rot) * offset * scale, r * scale, l.shine, still ? 0.2 : pulse);
  }

  /** Größe, in der ein Wesen zu seinem Kollisionsradius passt. */
  function insectScale(look, r) {
    const l = looks[look];
    if (!l) return r / (look.endsWith('queen') ? 18 : look.startsWith('resident') ? 16 : 13);
    if (look.startsWith('zombie:')) return r / l.kind.r;
    return r / (l.kind.boss ? BOSS_GUEST_R : GUEST_R);
  }

  /** Halbe Ausdehnung bei Größe 1, etwa um ein Wesen in einen Bilderrahmen einzupassen. */
  function insectReach(look) {
    const l = looks[look];
    if (!l) return look.endsWith('queen') ? 46 : 36;
    return l.kind.reach;
  }

  /** Malt die häufigsten Bilder im Voraus, damit im Gefecht nichts stockt. */
  function prepareInsects(names) {
    for (const look of names) {
      const l = looks[look];
      if (!l) continue;
      const { steps, armor, crawls } = l.kind;
      for (let step = 0; step < steps; step++)
        for (const variant of ['normal', 'flash']) frameOf(look, l, variant, { step, still: false, shelled: false, open: false });
      const middle = (steps - 1) / 2;
      frameOf(look, l, 'pale', { step: middle, still: true, shelled: false, open: false });
      if (crawls) frameOf(look, l, 'normal', { step: middle, still: false, shelled: true, open: false });
      if (armor) frameOf(look, l, 'normal', { step: middle, still: false, shelled: false, open: true });
    }
  }

  Object.assign(BG.art, { drawInsect, insectScale, insectReach, prepareInsects });
})();
