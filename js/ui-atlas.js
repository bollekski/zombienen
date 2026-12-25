// Die Waldkarte: Hier wählt der Spieler, welchem Volk er als Nächstes hilft.
(() => {
  const BG = (globalThis.BG ??= {});
  const { el, skillsButton, DIRECTIONS, drawTravellers, drawChoice, travellerScale, freeArea } = BG.ui;

  const FLIGHT_SECONDS = 1.5;
  const HOMEWARD_SECONDS = 6.5;
  const HOME = 'clearing';
  // Grundton hinter der Tafel, wie der Waldboden der Karte
  const FOREST = '#23482a';

  const ease = (k) => k * k * (3 - 2 * k);
  const worldOf = (id) => BG.worlds.find((world) => world.id === id);

  /** actions: { enterWorld(worldId), goHome(), openSkills(back), showTitle() } */
  function createAtlas({ ui, play, getSave, getSize, actions }) {
    let here = HOME;
    let cursor = HOME;
    let flight = null;
    let area = null;

    const isHomecoming = () => ['homecoming', 'finished'].includes(getSave().chapter);
    const isFreed = (id) => getSave().freedWorlds.includes(id);

    /** from: Welt, über der Nela gerade ist. */
    function open(from) {
      if (!BG.progress.hasReached(getSave(), 'worlds')) throw new Error('ui-atlas.js: Die Waldkarte öffnet sich erst nach dem Zwischenakt');
      here = from;
      flight = null;
      cursor = isHomecoming() ? HOME : BG.worlds.find(({ id }) => !isFreed(id)).id;
      showPanel();
    }

    /* ---------- Tafel ---------- */

    function strength(id) {
      const tier = BG.progress.tierOf(getSave(), id);
      const row = el('p', 'strength', 'Stärke der Gegner ');
      for (let i = 0; i < 4; i++) row.append(el('i', i <= tier ? 'on' : ''));
      return row;
    }

    function describe(id) {
      const { levels, people } = worldOf(id);
      const save = getSave();
      const done = levels.filter((index) => save.cleared[BG.levels[index].id]).length;
      if (id === HOME && isHomecoming()) return [el('p', 'note', 'Alle Geretteten warten im Nest auf euch.')];
      if (isFreed(id)) return [el('p', 'note', 'Befreit. Hier leben: ' + people + '.')];
      return [
        el('p', 'note', people + ' brauchen Hilfe. ' + (done ? done + ' von ' + levels.length + ' Leveln geschafft.' : '')),
        strength(id),
      ];
    }

    function showPanel() {
      const { name, subtitle, freedSubtitle } = worldOf(cursor);
      const festive = cursor === HOME && isHomecoming();
      const panel = ui.openPanel({
        overline: 'Waldkarte', title: name, subtitle: isFreed(cursor) ? freedSubtitle : subtitle, className: 'map atlas',
        body: describe(cursor),
        buttons: [
          ...(festive ? [{ id: 'festival', label: getSave().chapter === 'finished' ? 'Zum Fest' : 'Heimfliegen', action: () => fly(HOME, actions.goHome), className: 'main' }] : []),
          { id: 'fly', label: isFreed(cursor) ? 'Besuchen' : 'Hinfliegen', action: () => fly(cursor, () => actions.enterWorld(cursor)), className: festive ? '' : 'main' },
          skillsButton(getSave(), openSkills),
          { id: 'title', label: 'Zum Titel', action: actions.showTitle },
        ],
        onEscape: actions.showTitle, onKey,
      });
      measure(panel);
    }

    function measure(panel) {
      const { width, height } = getSize();
      area = panel ? freeArea(panel, width, height) : { w: width, h: height };
    }

    // Der Skilltree deckt die Karte rechts nicht ab, deshalb füllt sie dahinter den ganzen Schirm.
    function openSkills() {
      measure(null);
      actions.openSkills(showPanel);
    }

    const spots = () => BG.art.atlasSpots(area.w, area.h);

    // Links und rechts springen zum nächsten Ort in dieser Richtung, hoch und runter gehören den Knöpfen.
    function onKey(code) {
      const direction = DIRECTIONS[code];
      if (!direction?.[0]) return false;
      const places = Object.entries(spots()).map(([id, spot]) => ({ id, ...spot }));
      const inOrder = places.sort((a, b) => a.x - b.x || a.y - b.y);
      const next = inOrder[(inOrder.findIndex(({ id }) => id === cursor) + direction[0] + inOrder.length) % inOrder.length];
      select(next.id);
      return true;
    }

    function select(id) {
      cursor = id;
      play('menuMove');
      showPanel();
    }

    /* ---------- Flug ---------- */

    function fly(target, done) {
      const arrive = () => {
        here = target;
        flight = null;
        done();
      };
      if (target === here) return arrive();
      startFlight({ to: target, seconds: FLIGHT_SECONDS, followers: [], arrive, caption: worldOf(target).name });
    }

    /** Vom letzten Geretteten heim zum Nest, alle Völker im Gefolge. */
    function flyHome(from, done) {
      here = from;
      cursor = HOME;
      const healed = getSave().healedTypes.filter((type) => type !== 'queen').map((type) => 'healed:' + type);
      measure(null);
      startFlight({ to: HOME, seconds: HOMEWARD_SECONDS, followers: healed, arrive: done, caption: 'Heim zum Nest, und der halbe Wald fliegt mit.' });
    }

    function startFlight({ to, seconds, followers, arrive, caption }) {
      flight = { from: here, to, time: 0, seconds, followers, arrive };
      play('dash');
      ui.openPanel({
        className: followers.length ? 'awakening' : 'flying', subtitle: caption,
        buttons: [{ id: 'skip', label: 'Flug überspringen', action: arrive, className: 'small' }],
        onEscape: arrive,
      });
    }

    // Ein sanfter Bogen zwischen zwei Orten. delay: Rückstand der Nachzügler in Sekunden.
    function flightPoint(delay) {
      const { from, to, time, seconds } = flight;
      const k = Math.max(0, Math.min(1, (time - delay) / (seconds - (flight.followers.length ? 2 : 0))));
      const places = spots();
      const at = (q) => {
        const a = places[from], b = places[to], e = ease(q);
        const bend = Math.sin(e * Math.PI) * 0.14;
        return { x: a.x + (b.x - a.x) * e - (b.y - a.y) * bend, y: a.y + (b.y - a.y) * e + (b.x - a.x) * bend };
      };
      const back = at(Math.max(0, k - 0.02));
      const ahead = at(Math.min(1, k + 0.02));
      return { ...at(k), heading: Math.atan2(ahead.y - back.y, ahead.x - back.x), k };
    }

    function drawFollowers(g, t, scale) {
      flight.followers.forEach((look, i) => {
        const { x, y, heading, k } = flightPoint(0.35 + i * 0.09);
        if (k === 0) return;
        const side = (i % 2 ? 1 : -1) * (16 + (i % 5) * 13) * scale;
        BG.art.drawInsect(g, {
          x: x - Math.sin(heading) * side, y: y + Math.cos(heading) * side + Math.sin(t * 4 + i) * 4,
          angle: heading, scale: 26 * scale / BG.art.insectReach(look), look, wingT: t + i, state: 'chase', overlay: false,
        });
      });
    }

    /* ---------- Bild ---------- */

    function draw(g, dt, t) {
      const { width, height } = getSize();
      g.fillStyle = FOREST;
      g.fillRect(0, 0, width, height);
      BG.art.drawAtlas(g, area.w, area.h, { freed: getSave().freedWorlds, t });
      const scale = travellerScale(area.w, area.h);
      const withJuna = getSave().helperRecruited;
      if (flight) {
        flight.time += dt;
        const { x, y, heading } = flightPoint(0);
        drawFollowers(g, t, scale);
        drawTravellers(g, { x, y }, heading, t, scale, withJuna);
        if (flight.time >= flight.seconds) flight.arrive();
        return;
      }
      const places = spots();
      drawChoice(g, places[cursor], places[cursor].r * 1.12, t);
      drawTravellers(g, { x: places[here].x, y: places[here].y + places[here].r * 0.45 }, -Math.PI / 2, t, scale, withJuna);
    }

    function pick(x, y) {
      if (flight || !area) return null;
      const hit = Object.entries(spots()).find(([, spot]) => Math.hypot(spot.x - x, spot.y - y) < spot.r * 1.1);
      return hit ? hit[0] : null;
    }

    /** Der erste Klick wählt einen Ort, der zweite fliegt hin. */
    function choose(id) {
      if (id !== cursor) return select(id);
      if (id === HOME && isHomecoming()) fly(HOME, actions.goHome);
      else fly(id, () => actions.enterWorld(id));
    }

    function resized() {
      if (flight) measure(null);
      else showPanel();
    }

    return { open, flyHome, draw, pick, choose, resized };
  }

  Object.assign(BG.ui, { createAtlas });
})();
