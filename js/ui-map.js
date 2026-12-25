// Karte einer Welt: der gewundene Weg, Nelas Flug darauf und die Enthüllung des Kreises.
(() => {
  const BG = (globalThis.BG ??= {});
  const { el, skillsButton, pointsAdvice } = BG.ui;

  const FLIGHT_SECONDS = 1.7;
  // Die Enthüllung: erst fällt der Nebel, dann erwachen die Blumen, dann fliegt Nela heim.
  const UNVEIL_SECONDS = 4.2;
  // Vor der ersten Station wartet Nela am Nest, in fremden Welten ein Stück vom Rand der Karte entfernt.
  const NEST = -1;
  const ENTRANCE = -0.35;
  const PICK_RADIUS = 26;
  const CLEAR_ENOUGH = 0.5;

  const clamp01 = (value) => Math.max(0, Math.min(1, value));
  const ease = (k) => k * k * (3 - 2 * k);

  /** Nela und, sobald sie dabei ist, Juna schräg hinter ihr. */
  function drawTravellers(g, pos, heading, t, scale, withJuna) {
    if (withJuna) {
      const behind = heading + 2.2;
      BG.art.drawInsect(g, { x: pos.x + Math.cos(behind) * 66 * scale, y: pos.y + Math.sin(behind) * 66 * scale, angle: heading, scale: 1.05 * scale, look: 'juna', wingT: t + 0.4, overlay: false });
    }
    BG.art.drawInsect(g, { x: pos.x, y: pos.y, angle: heading, scale: 1.25 * scale, look: 'nela', wingT: t, overlay: false });
  }

  const travellerScale = (w, h) => Math.max(0.55, Math.min(w, h) / 720);

  /** Der gestrichelte Ring um das gewählte Ziel. */
  function drawChoice(g, { x, y }, r, t) {
    g.save();
    g.strokeStyle = '#fff8d0';
    g.lineWidth = 4;
    g.setLineDash([10, 8]);
    g.lineDashOffset = -t * 24;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  /** Was die Tafel vom Bild übrig lässt, in CSS-Pixeln: rechts daneben im Querformat, darüber im Hochformat. */
  function freeArea(panel, width, height) {
    const box = panel.getBoundingClientRect();
    return width > height ? { w: Math.floor(box.left), h: height } : { w: width, h: Math.floor(box.top) };
  }

  /**
   * getSave(), getSize() -> { width, height }.
   * actions: { startLevel(index), openAtlas(), openSkills(back), showTitle() }
   */
  function createWorldMap({ ui, play, getSave, getSize, actions }) {
    let world = null;
    let at = NEST;
    let cursor = 0;
    // Stelle des Wegs, auf die die Kamera blickt; sie gleitet nach.
    let look = NEST;
    let flight = null;
    let unveiling = null;
    let area = null;
    let view = null;

    const levelIndex = (step) => world.levels[step];
    const levelAt = (step) => BG.levels[levelIndex(step)];
    const openCount = () => BG.progress.openLevels(getSave(), world.id).length;
    const clearedCount = () => world.levels.filter((index) => getSave().cleared[BG.levels[index].id]).length;
    const isFreed = () => getSave().freedWorlds.includes(world.id);

    /** from: Station, an der Nela wartet; ohne Angabe dort, wo sie zuletzt gewonnen hat. */
    function open(worldId, from) {
      world = BG.worlds.find(({ id }) => id === worldId);
      if (!world) throw new Error('ui-map.js: unbekannte Welt "' + worldId + '"');
      if (openCount() === 0) throw new Error('ui-map.js: Die Welt "' + worldId + '" ist noch nicht offen');
      at = from ?? (clearedCount() > 0 ? clearedCount() - 1 : world.map.nest ? NEST : ENTRANCE);
      cursor = Math.min(clearedCount(), openCount() - 1);
      flight = null;
      unveiling = null;
      look = lookTarget();
      showPanel();
    }

    /* ---------- Tafel ---------- */

    function scoreText(level) {
      const save = getSave();
      const best = save.rescued[level.id];
      if (best === undefined) return '';
      const full = BG.progress.fullScore(level.id, BG.progress.tierOf(save, world.id));
      return best >= full ? 'Alle gerettet' : 'Gerettet: ' + best + ' von ' + full + ' Punkten';
    }

    function showPanel() {
      const save = getSave();
      const level = levelAt(cursor);
      const reopen = () => showPanel();
      const knowsAtlas = BG.progress.hasReached(save, 'worlds');
      const panel = ui.openPanel({
        overline: world.name + ' · Level ' + (cursor + 1),
        title: level.name,
        subtitle: level.subtitle,
        className: 'map',
        body: [el('p', 'note', scoreText(level)), ...pointsAdvice(save)],
        buttons: [
          { id: 'previous', label: '‹', action: () => moveCursor(-1), className: 'step' },
          { id: 'fly', label: 'Losfliegen', action: () => flyTo(cursor), className: 'main' },
          { id: 'following', label: '›', action: () => moveCursor(1), className: 'step' },
          skillsButton(save, () => actions.openSkills(reopen)),
          ...(knowsAtlas ? [{ id: 'atlas', label: 'Waldkarte', action: actions.openAtlas }] : []),
          { id: 'title', label: 'Zum Titel', action: actions.showTitle },
        ],
        focusId: 'fly',
        onEscape: knowsAtlas ? actions.openAtlas : actions.showTitle,
        onKey: (code) => {
          if (['ArrowLeft', 'KeyA'].includes(code)) moveCursor(-1);
          else if (['ArrowRight', 'KeyD'].includes(code)) moveCursor(1);
          else return false;
          return true;
        },
      });
      panel.querySelector('[data-id=previous]').disabled = cursor === 0;
      panel.querySelector('[data-id=following]').disabled = cursor === openCount() - 1;
      measure(panel);
    }

    function measure(panel) {
      const { width, height } = getSize();
      area = panel ? freeArea(panel, width, height) : { w: width, h: height };
    }

    function moveCursor(step) {
      const next = cursor + step;
      if (next < 0 || next >= openCount()) return;
      cursor = next;
      play('menuMove');
      showPanel();
    }

    /* ---------- Flug ---------- */

    function flyTo(step) {
      const arrive = () => {
        at = step;
        flight = null;
        actions.startLevel(levelIndex(step));
      };
      if (step === at) return arrive();
      flight = { from: at, to: step, time: 0, duration: Math.min(3.4, FLIGHT_SECONDS * Math.sqrt(Math.abs(step - at))), arrive };
      play('dash');
      ui.openPanel({
        className: 'flying', subtitle: levelAt(step).name,
        buttons: [{ id: 'skip', label: 'Flug überspringen', action: arrive, className: 'small' }],
        onEscape: arrive,
      });
    }

    /** Nach dem letzten Level der Lichtung: Der Nebel fällt, der Kreis wird sichtbar, die Blumen erwachen. */
    function unveil(done) {
      world = BG.worlds.find(({ map }) => map.nest);
      at = look = world.levels.length - 1;
      const seconds = UNVEIL_SECONDS + BG.art.AWAKENING_SECONDS;
      flight = { from: at, to: world.levels.length, time: -seconds, duration: FLIGHT_SECONDS, arrive: done };
      unveiling = { time: 0, seconds, caption: 0 };
      measure(null);
      const panel = ui.openPanel({
        className: 'awakening', subtitle: 'Der Nebel hebt sich.',
        buttons: [{ id: 'skip', label: 'Überspringen', action: done, className: 'small' }],
        onEscape: done,
      });
      unveiling.text = panel.querySelector('.subtitle');
    }

    const CAPTIONS = [
      [0, 'Der Nebel hebt sich.'],
      [UNVEIL_SECONDS * 0.62, 'Der ganze weite Weg war ein Kreis. In seiner Mitte: das Nest.'],
      [UNVEIL_SECONDS + 1.5, 'Aus jeder Blume schlüpft eine ausgeschlafene Biene, und Wabe für Wabe wächst das Nest.'],
    ];
    function advanceUnveiling(dt) {
      const before = unveiling.time;
      unveiling.time += dt;
      if (before < UNVEIL_SECONDS && unveiling.time >= UNVEIL_SECONDS) play('exitOpened');
      const [, text] = CAPTIONS.filter(([from]) => unveiling.time >= from).at(-1);
      if (unveiling.text.textContent !== text) unveiling.text.textContent = text;
    }

    /* ---------- Bild ---------- */

    // Die nächste Station passt neben Nela ins Bild. Nur zu ferneren schwenkt die Kamera hinüber.
    function lookTarget() {
      if (flight) return Math.min(positionOfNela(), world.levels.length - 1);
      return cursor === (at < 0 ? 0 : at + 1) ? at : cursor;
    }
    const positionOfNela = () => (flight
      ? flight.from + (flight.to - flight.from) * ease(clamp01(flight.time / flight.duration))
      : at);

    function drawNela(g, t, scale) {
      const visibility = view.clarity(Math.min(positionOfNela(), world.levels.length - 1));
      if (visibility < CLEAR_ENOUGH) return;
      const position = positionOfNela();
      const spot = view.toScreen(BG.art.mapPoint(world, position));
      const isFlying = flight && flight.time > 0;
      let heading = -Math.PI / 2;
      if (isFlying) {
        const [low, high] = [Math.min(flight.from, flight.to), Math.max(flight.from, flight.to)];
        const beside = (step) => view.toScreen(BG.art.mapPoint(world, Math.max(low, Math.min(high, position + step))));
        const nudge = 0.02 * Math.sign(flight.to - flight.from);
        const [back, ahead] = [beside(-nudge), beside(nudge)];
        heading = Math.atan2(ahead.y - back.y, ahead.x - back.x);
      }
      const rise = isFlying ? 0 : view.stationR + 12 * scale;
      drawTravellers(g, { x: spot.x, y: spot.y - rise }, heading, t, scale, getSave().helperRecruited);
    }

    function draw(g, dt, t) {
      const { width, height } = getSize();
      if (unveiling) advanceUnveiling(dt);
      if (flight) flight.time += dt;
      look += (lookTarget() - look) * (1 - Math.exp(-dt * 6));
      // Am Ziel einrasten: Ein ruhender Ausschnitt muss nicht je Bild neu gemalt werden.
      if (Math.abs(lookTarget() - look) < 0.002) look = lookTarget();
      const overview = unveiling ? clamp01(unveiling.time / UNVEIL_SECONDS) : Number(isFreed());
      view = BG.art.mapView(area.w, area.h, world, { focus: BG.art.mapPoint(world, look), overview });
      const { chapter } = getSave();
      BG.art.drawWorldMap(g, width, height, {
        world, view, cleared: clearedCount(), revealed: openCount(), healed: isFreed(),
        rebuilt: isFreed() && !unveiling && chapter !== 'interlude', t,
      });
      if (unveiling && unveiling.time > UNVEIL_SECONDS) BG.art.drawAwakening(g, width, height, unveiling.time - UNVEIL_SECONDS);
      if (!flight) drawChoice(g, view.toScreen(world.map.route[cursor]), view.stationR * 1.7, t);
      drawNela(g, t, travellerScale(area.w, area.h));
      if (flight && flight.time >= flight.duration) flight.arrive();
    }

    /** Station unter einem Punkt des Bildschirms oder null. */
    function pick(x, y) {
      if (flight || !view) return null;
      let best = null;
      let bestGap = Math.max(PICK_RADIUS, view.stationR * 1.4);
      for (let step = 0; step < openCount(); step++) {
        const spot = view.toScreen(world.map.route[step]);
        const gap = Math.hypot(spot.x - x, spot.y - y);
        if (view.clarity(step) < CLEAR_ENOUGH || gap >= bestGap) continue;
        best = step;
        bestGap = gap;
      }
      return best;
    }

    /** Der erste Klick wählt eine Station, der zweite fliegt hin. */
    function choose(step) {
      if (step === cursor) return flyTo(step);
      moveCursor(step - cursor);
    }

    function resized() {
      if (flight) measure(null);
      else showPanel();
    }

    return { open, unveil, draw, pick, choose, resized };
  }

  Object.assign(BG.ui, { createWorldMap, drawTravellers, drawChoice, travellerScale, freeArea });
})();
