// Ablauf des Spiels: Bildschirme, Spielstand, Schleife und alles, was zwischen Simulation und Oberfläche vermittelt.
(() => {
  const BG = (globalThis.BG ??= {});
  const { progress } = BG;
  const { panels } = BG.ui;

  const SAVE_KEY = 'zombienen';
  const DT = 1 / 60;
  const MAX_STEPS = 5;
  const RESULT_DELAY = 1.8;
  // Nach einem Endgegner zeigt die Kamera, was aus ihm wurde, in Level 10 vorher den heilenden Baum.
  const FINALE_SECONDS = 3;
  const FINALE_TREE_SECONDS = 2.8;
  const BOSS_CUTAWAY_SECONDS = 2;
  const REBAKE_DELAY_MS = 150;
  const MAX_CANVAS_WIDTH = 2560;
  const DEFEATS_BEFORE_OFFER = 2;
  const STORAGE_FAULTS = {
    SecurityError: 'der Browser den Speicher für diese Seite sperrt',
    QuotaExceededError: 'der Speicher des Browsers voll ist',
  };
  // Dunklere Abschnitte der Lichtung, sonst klingt jede Welt nach sich selbst.
  const CLEARING_MOODS = { edge: 'forest', forest: 'forest', brook: 'forest', sickgrove: 'grove', rain: 'grove', returning: 'grove' };
  const NESTS = {
    ruined: { title: 'Das zerstörte Nest', mood: 'nest', arrival: 'prologue' },
    interlude: { title: 'Daheim', mood: 'ending', arrival: 'homecoming' },
    festival: { title: 'Das Fest', mood: 'festival', arrival: 'festivalArrival' },
  };

  const gameCanvas = document.getElementById('game');
  const sceneCanvas = document.getElementById('scene');
  const scene = sceneCanvas.getContext('2d');
  const renderer = BG.render.create(gameCanvas);
  const audio = BG.audio.create();
  // Vor der Oberfläche: So kennt input eine Taste schon, wenn sie eine Tafel schließt, und kann sie verwerfen.
  const input = BG.input.create(gameCanvas, { screenToWorld: renderer.screenToWorld, onMode: showMode });
  const ui = BG.ui.create(document.getElementById('ui'), audio.play);
  const touch = BG.ui.createTouch(document.getElementById('touch'), { input, canvas: gameCanvas, onPause: pause });

  let save = progress.create();
  // 'title' | 'error' | 'map' | 'atlas' | 'skills' | 'play' | 'pause' | 'won' | 'lost' | 'ending' | 'credits'
  let screen = 'title';
  let world = null;
  let events = [];
  let autopilot = null;
  let accumulator = 0;
  let resultTimer = 0;
  // Restzeit eines Kameraschwenks, der das Spiel anhält
  let cutaway = 0;
  // Ob Nela nach dem ersten Treffer das Ausweichen gelernt hat: 'unknown' | 'needed' | 'known'
  let dodging = 'unknown';
  let turnTipShown = false;
  // Ob der laufende Versuch noch nicht im Spielstand steht
  let attemptOpen = false;
  const lastBark = new Map();
  // Wie oft Nela jeden Gast schon angesprochen hat
  const guestTalks = new Map();
  let clock = 0;
  let width = 0;
  let height = 0;

  const context = { ui, play: audio.play, getSave: () => save, getSize: () => ({ width, height }) };
  const worldMap = BG.ui.createWorldMap({ ...context, actions: { startLevel, openAtlas: () => showAtlas(BG.worlds[0].id), openSkills, showTitle } });
  const atlas = BG.ui.createAtlas({ ...context, actions: { enterWorld: (id) => showWorldMap(id), goHome: () => startNest('festival'), openSkills, showTitle } });
  const skillTree = BG.ui.createSkillTree({ ...context, changed: persist, getMode: () => input.mode });
  // Karten zeichnen sich selbst und sagen, was unter dem Zeiger liegt.
  const maps = { map: worldMap, atlas };
  // Hinter dem Skilltree bleibt die Karte stehen, von der er geöffnet wurde.
  let backdrop = null;

  /* ---------- Spielstand und Einstellungen ---------- */

  let storageFault = null;
  const storageWarning = () => 'Dein Fortschritt kann nicht gespeichert werden, weil ' + storageFault + '. Spielen geht trotzdem.';

  // Führt einen Speicherzugriff aus. Ein gesperrter oder voller Speicher wird gemeldet, das Spiel läuft weiter.
  function withStorage(access) {
    try {
      return access();
    } catch (error) {
      const reason = STORAGE_FAULTS[error.name];
      if (!reason) throw error;
      const isNew = storageFault !== reason;
      storageFault = reason;
      // Auf dem Titel steht die Warnung fest in der Tafel.
      if (isNew && screen !== 'title') ui.notify(storageWarning());
      return null;
    }
  }

  function persist() {
    withStorage(() => {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
      storageFault = null;
    });
  }

  function applySettings() {
    audio.setVolume(save.settings.volume);
    audio.setMuted(save.settings.muted);
  }

  function boot() {
    resize();
    const text = withStorage(() => localStorage.getItem(SAVE_KEY));
    let problem = null;
    try {
      if (text !== null) save = progress.parse(text);
    } catch (error) {
      problem = error;
    }
    applySettings();
    if (problem) showBrokenSave(problem);
    else showTitle();
    requestAnimationFrame(loop);
  }

  function showBrokenSave(problem) {
    enterScene('error');
    const reset = () => {
      withStorage(() => localStorage.removeItem(SAVE_KEY));
      save = progress.create();
      applySettings();
      showTitle();
    };
    ui.openPanel(panels.brokenSave({ reason: problem.message, actions: { reset } }));
  }

  function showMode(mode) {
    document.body.classList.toggle('touch', mode === 'touch');
  }

  /* ---------- Bildschirme ohne Spielwelt ---------- */

  function enterScene(name) {
    creditOpenAttempt();
    screen = name;
    backdrop = name;
    world = null;
    events = [];
    ui.closeDialog();
    ui.closePanel();
    ui.hud.show(false);
    sceneCanvas.hidden = false;
    sceneCanvas.style.cursor = '';
    gameCanvas.hidden = true;
    audio.setBuzz(null);
  }

  function showTitle() {
    enterScene('title');
    audio.setMood('clearing');
    ui.openPanel(panels.title({
      save, warning: storageFault && storageWarning(),
      actions: {
        newGame: confirmNewGame, resume: continueGame,
        controls: () => showControls(showTitle), sound: () => showSound(showTitle),
      },
    }));
  }

  function continueGame() {
    const { chapter } = save;
    if (chapter === 'clearing') showWorldMap('clearing');
    else if (chapter === 'interlude') showUnveiling();
    else showAtlas('clearing');
  }

  function confirmNewGame() {
    const start = () => {
      save = progress.create(save.settings);
      dodging = 'unknown';
      startNest('ruined');
      persist();
    };
    if (save.chapter === 'prologue') start();
    else ui.openPanel(panels.overwrite({ actions: { back: showTitle, start } }));
  }

  function showControls(back) {
    ui.openPanel(panels.controls({ touch: input.mode === 'touch', back }));
  }

  function showSound(back) {
    const change = (patch) => {
      Object.assign(save.settings, patch);
      applySettings();
      persist();
    };
    ui.openPanel(panels.sound({ settings: save.settings, change, reopen: () => showSound(back), back }));
  }

  /* ---------- Karten ---------- */

  function showWorldMap(worldId, from) {
    enterScene('map');
    audio.setMood(worldId);
    worldMap.open(worldId, from);
  }

  function showAtlas(from) {
    enterScene('atlas');
    audio.setMood('clearing');
    atlas.open(from);
  }

  function showUnveiling() {
    enterScene('map');
    audio.setMood('ending');
    worldMap.unveil(() => startNest('interlude'));
  }

  function showHomeward(from) {
    enterScene('atlas');
    audio.setMood('ending');
    atlas.flyHome(from, () => startNest('festival'));
  }

  /** back() öffnet die Tafel wieder, von der aus der Skilltree aufging. */
  function openSkills(back) {
    const from = screen;
    screen = 'skills';
    ui.hud.show(false);
    skillTree.open(() => {
      screen = from;
      back();
    });
  }

  const mapInUse = () => (screen === 'map' || screen === 'atlas' ? maps[screen] : null);

  sceneCanvas.addEventListener('mousemove', (e) => {
    const map = mapInUse();
    sceneCanvas.style.cursor = map && map.pick(e.clientX, e.clientY) !== null ? 'pointer' : '';
  });
  sceneCanvas.addEventListener('click', (e) => {
    const map = mapInUse();
    const hit = map ? map.pick(e.clientX, e.clientY) : null;
    if (hit !== null) map.choose(hit);
  });

  /* ---------- Spielwelten ---------- */

  const isBossLevel = (index) => BG.worlds.some(({ levels }) => levels.at(-1) === index);
  const hasOriginTree = () => world.obstacles.some((o) => o.origin);

  function resultDelay() {
    if (world.kind !== 'level' || !isBossLevel(world.levelIndex)) return RESULT_DELAY;
    return FINALE_SECONDS + (hasOriginTree() ? FINALE_TREE_SECONDS : 0);
  }

  function enterWorld(next, mood) {
    creditOpenAttempt();
    world = next;
    attemptOpen = world.kind === 'level';
    screen = 'play';
    backdrop = null;
    events = [];
    accumulator = 0;
    resultTimer = resultDelay();
    cutaway = 0;
    ui.closeDialog();
    ui.closePanel();
    ui.hud.clearToast();
    ui.hud.show(true);
    sceneCanvas.hidden = true;
    gameCanvas.hidden = false;
    renderer.reset(world);
    input.releaseActions();
    audio.setMood(mood);
  }

  const seed = () => Date.now() | 0;

  function startNest(stage) {
    const { mood, arrival } = NESTS[stage];
    guestTalks.clear();
    enterWorld(BG.sim.createNest({ stage, seed: seed(), upgrades: save.upgrades, skills: save.skills }), mood);
    say(arrival);
  }

  function startLevel(index, { intro = true, tier } = {}) {
    const level = BG.levels[index];
    if (!level) throw new Error('main.js: Level ' + index + ' gibt es nicht, nur 0 bis ' + (BG.levels.length - 1));
    enterWorld(BG.sim.createLevel({
      levelIndex: index, seed: seed(), tier: tier ?? progress.tierOf(save, level.world),
      upgrades: save.upgrades, skills: save.skills, equipped: save.equipped,
      helperRecruited: save.helperRecruited, gentle: save.settings.gentle,
    }), CLEARING_MOODS[level.id] ?? level.world);
    if (intro) sayAll(introsOf(level), adviseTurning);
    else adviseTurning();
  }

  function introsOf({ id }) {
    if (id === 'edge' && save.helperRecruited) return ['introAgain:edge'];
    return id === 'returning' ? ['intro:returning', 'junaFinal'] : ['intro:' + id];
  }

  // Einmal je Sitzung: Hochkant geht, quer sieht man mehr.
  function adviseTurning() {
    if (turnTipShown || input.mode !== 'touch' || height <= width) return;
    turnTipShown = true;
    ui.hud.say('Tipp: Quer gehalten siehst du mehr vom Wald.', 5);
  }

  /* ---------- Gespräche ---------- */

  function say(id, after, dialog = BG.story.dialogs[id], options) {
    if (!dialog) throw new Error('main.js: Dialog "' + id + '" fehlt in story.js');
    audio.setBuzz(null);
    ui.openDialog(dialog, (choice) => {
      input.releaseActions();
      if (world?.status === 'playing') renderer.lookAt(null);
      after?.(choice);
    }, { onShow: showObstacle, ...options });
  }

  function sayAll([id, ...rest], after) {
    if (id === undefined) after();
    else say(id, () => sayAll(rest, after));
  }

  function showObstacle(kind) {
    const p = world.player;
    const [nearest] = world.obstacles.filter((o) => o.kind === kind)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    if (!nearest) throw new Error('main.js: Der Dialog zeigt "' + kind + '", das gibt es in dieser Welt nicht');
    renderer.lookAt(nearest);
  }

  function talkToJuna(dialogId) {
    say(dialogId, (choice) => {
      if (choice === 'take') {
        BG.sim.recruitHelper(world);
        save.helperRecruited = true;
        persist();
      }
      say(choice === 'take' ? 'junaTake' : 'junaAlone');
    });
  }

  function talkToResident(id) {
    const { lines } = BG.story.dialogs.resident;
    const { look } = world.npcs.find((n) => n.id === id);
    say('resident', undefined, { lines: [{ ...lines[id % lines.length], look }] });
  }

  // Wer mehrere Zeilen hat, erzählt beim nächsten Mal die nächste.
  function talkToGuest(type) {
    const lines = BG.story.dialogs.guest.byKey[type];
    if (!lines) throw new Error('main.js: Der Gast "' + type + '" hat in story.js nichts zu sagen');
    const count = guestTalks.get(type) ?? 0;
    guestTalks.set(type, count + 1);
    say('guest', undefined, { lines: [lines[count % lines.length]] });
  }

  function acceptMission() {
    progress.finishInterlude(save);
    persist();
    showAtlas('clearing');
  }

  function talkTo({ name, dialogId, id, type }) {
    if (dialogId === 'junaMeet' || dialogId === 'junaAgain') talkToJuna(dialogId);
    else if (dialogId === 'resident') talkToResident(id);
    else if (dialogId === 'guest') talkToGuest(type);
    else if (dialogId === 'queenSends') say(dialogId, acceptMission);
    else if (dialogId === 'queenFestival') say(dialogId, showEnding);
    else if (dialogId === 'letter') say(dialogId, () => BG.sim.markTaskReceived(world));
    else say(dialogId, () => receiveGift(name));
  }

  // Die Simulation lässt eine Verbesserung sofort wirken, hier wird sie gemeldet und gespeichert.
  function receiveGift(name) {
    const { upgrade, points } = progress.takeGift(save, name);
    if (!upgrade && !points) return;
    persist();
    audio.play('helperJoined');
    ui.hud.say(upgrade ? BG.story.upgrades[upgrade] : points + ' Punkte für den Skilltree', 5);
  }

  /* ---------- Ereignisse ---------- */

  function react(event) {
    audio.play(event.type, event);
    if (event.type === 'interact') talkTo(event.target);
    else if (event.type === 'helperBark') ui.hud.say('Juna: ' + pickBark(event.key));
    else if (event.type === 'transformed' && world.kind === 'nestRuined') say('tutorialDone');
    else if (event.type === 'bossAwakes') {
      cutaway = BOSS_CUTAWAY_SECONDS;
      renderer.lookAt(event);
      audio.setMood('boss');
    } else if (event.type === 'playerHurt' && dodging === 'unknown') dodging = 'needed';
    else if (event.type === 'dash' && dodging === 'needed') dodging = 'known';
  }

  // Kein Spruch kommt zweimal hintereinander.
  function pickBark(key) {
    const all = BG.story.barks[key];
    if (!all) throw new Error('main.js: Spruch "' + key + '" fehlt in story.js');
    const fresh = all.filter((text) => text !== lastBark.get(key));
    const text = fresh[Math.floor(Math.random() * fresh.length)];
    lastBark.set(key, text);
    return text;
  }

  /* ---------- Ende eines Levels ---------- */

  function finishWorld() {
    if (world.kind === 'level') return finishLevel();
    progress.finishPrologue(save);
    persist();
    showWorldMap('clearing');
  }

  // Wer ein Level verlässt oder neu beginnt, behält die Punkte der schon Geretteten.
  function creditOpenAttempt() {
    if (!attemptOpen) return;
    attemptOpen = false;
    const { score, healedTypes, stats } = world;
    progress.recordAbandoned(save, { levelId: BG.levels[world.levelIndex].id, score, healedTypes, stats });
    persist();
  }

  const techniquesTaughtBy = (types) => BG.skills.tree.filter(({ teacher }) => types.includes(teacher)).map(({ id }) => id);

  function finishLevel() {
    const level = BG.levels[world.levelIndex];
    const won = world.status === 'won';
    const isFirstWin = won && !save.cleared[level.id];
    const known = save.healedTypes;
    const { score, healedTypes, stats } = world;
    const result = progress.recordAttempt(save, { levelId: level.id, won, score, healedTypes, stats });
    attemptOpen = false;
    persist();
    const newTechniques = techniquesTaughtBy(healedTypes.filter((type) => !known.includes(type)));
    const outcome = { level, seconds: stats.time, rescued: world.zombiesTotal, newTechniques, ...result };
    screen = won ? 'won' : 'lost';
    audio.setBuzz(null);
    if (won) sayAll(talksAfter(outcome, isFirstWin), () => showVictory(outcome));
    else showDefeat(outcome);
  }

  function talksAfter({ level, worldFreed, allFreed }, isFirstWin) {
    const friendship = 'friend:' + level.id;
    return [
      ...(worldFreed ? ['freed:' + level.world] : []),
      ...(isFirstWin && world.helper && BG.story.dialogs[friendship] ? [friendship] : []),
      ...(allFreed ? ['sendHome:' + level.world] : []),
    ];
  }

  // Solange der Kreis noch nicht enthüllt ist, führt auch jedes weitere Level der Lichtung dorthin.
  function nextAfter({ level, worldFreed, allFreed }) {
    if (allFreed) return { id: 'home', label: 'Heimfliegen', action: () => showHomeward(level.world) };
    if (save.chapter === 'interlude') return { id: 'home', label: 'Hinter den Baum sehen', action: showUnveiling };
    if (worldFreed) return { id: 'next', label: 'Weiter zur Waldkarte', action: () => showAtlas(level.world) };
    return { id: 'next', label: 'Weiter zur Karte', action: () => leaveLevel(level) };
  }

  function leaveLevel({ world: worldId, step }) {
    if (save.chapter === 'interlude') showUnveiling();
    else showWorldMap(worldId, step);
  }

  function repeatLevel() {
    startLevel(world.levelIndex, { intro: false, tier: world.tier });
  }

  function showVictory(outcome) {
    ui.hud.show(false);
    ui.openPanel(panels.victory({
      save, outcome, next: nextAfter(outcome),
      actions: { again: repeatLevel, skills: () => openSkills(() => showVictory(outcome)) },
    }));
  }

  const defeatsAt = (level) => save.stats.defeats[level.id] ?? 0;

  function showDefeat(outcome) {
    ui.hud.show(false);
    ui.openPanel(panels.defeat({
      save, outcome, mode: input.mode, offerGentle: defeatsAt(outcome.level) >= DEFEATS_BEFORE_OFFER && !save.settings.gentle,
      actions: {
        again: repeatLevel, leave: () => leaveLevel(outcome.level),
        gentle: () => { save.settings.gentle = true; persist(); repeatLevel(); },
        skills: () => openSkills(() => showDefeat(outcome)),
      },
    }));
  }

  /* ---------- Pause ---------- */

  // Nach dem letzten Zombie oder dem letzten Herz steht das Ergebnis fest, eine Pause würde es verschlucken.
  function pause() {
    if (screen !== 'play' || ui.dialogOpen || world.status !== 'playing') return;
    screen = 'pause';
    audio.setBuzz(null);
    showPause();
  }

  function resume() {
    screen = 'play';
    ui.closePanel();
    input.releaseActions();
  }

  // null, solange der sanfte Flug noch nicht angeboten wurde
  function gentleChoice() {
    if (world.kind !== 'level') return null;
    const { gentle } = save.settings;
    return gentle || defeatsAt(BG.levels[world.levelIndex]) >= DEFEATS_BEFORE_OFFER ? gentle : null;
  }

  function toggleGentle() {
    save.settings.gentle = !save.settings.gentle;
    world.gentle = save.settings.gentle;
    persist();
    showPause();
  }

  function leaveWorld() {
    if (world.kind === 'level') return { leaveLabel: 'Zur Karte', leave: () => leaveLevel(BG.levels[world.levelIndex]) };
    if (world.stage === 'festival') return { leaveLabel: 'Zur Waldkarte', leave: () => showAtlas('clearing') };
    return { leaveLabel: 'Zum Titel', leave: showTitle };
  }

  function showPause() {
    const { leaveLabel, leave } = leaveWorld();
    ui.openPanel(panels.pause({
      canRestart: world.kind === 'level', gentle: gentleChoice(), leaveLabel,
      actions: {
        resume, restart: repeatLevel, toggleGentle, leave,
        sound: () => showSound(showPause), controls: () => showControls(showPause),
      },
    }));
  }

  addEventListener('keydown', (e) => {
    // Offene Tafeln und Dialoge fangen ihre Tasten selbst ab, hier kommt nur das freie Spiel an.
    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) pause();
  });

  function pauseOnLeave() {
    touch.release();
    input.reset();
    pause();
  }
  addEventListener('blur', pauseOnLeave);
  document.addEventListener('visibilitychange', () => {
    audio.setSuspended(document.hidden);
    if (document.hidden) pauseOnLeave();
  });

  // Wer mitten im Level neu lädt, behält seine Geretteten. Hält der Browser die Seite nur vor, geht der Versuch weiter.
  addEventListener('pagehide', (e) => {
    if (!e.persisted) creditOpenAttempt();
  });

  /* ---------- Schluss ---------- */

  function showEnding() {
    enterScene('ending');
    audio.setMood('ending');
    say('ending', () => {
      progress.finishGame(save);
      persist();
      ui.openPanel({ className: 'ending', buttons: [{ id: 'credits', label: 'Abspann', action: showCredits }] });
    }, undefined, { top: true });
  }

  function showCredits() {
    screen = 'credits';
    ui.openPanel(panels.credits({ save, actions: { toTitle: showTitle } }));
  }

  /* ---------- Schleife ---------- */

  function stepWorld(dt) {
    accumulator += dt;
    for (let n = 0; accumulator >= DT; n++) {
      if (n === MAX_STEPS || ui.dialogOpen) {
        accumulator = 0;
        return;
      }
      accumulator -= DT;
      BG.sim.step(world, autopilot ? autopilot(world) : input.read(world), DT);
      events.push(...world.events);
      for (const event of world.events) react(event);
    }
  }

  function advanceCutaway(dt) {
    cutaway -= dt;
    if (cutaway <= 0) renderer.lookAt(null);
  }

  // Am Rand des Bildes bleibt vom Baum etwas zu sehen, wenn er nah genug steht.
  function showFinale() {
    const tree = world.obstacles.find((o) => o.origin);
    const bloom = world.plants.find((p) => BG.art.isGiant(p.species));
    if (tree && resultTimer > FINALE_SECONDS) return renderer.lookAt(tree);
    if (!tree) return renderer.lookAt(bloom);
    const toward = (delta, most) => Math.max(-most, Math.min(most, delta / 2));
    renderer.lookAt({ x: bloom.x + toward(tree.x - bloom.x, 300), y: bloom.y + 60 + toward(tree.y - bloom.y, 80) });
  }

  function awaitResult(dt) {
    resultTimer -= dt;
    if (resultTimer <= 0) finishWorld();
    else if (world.kind === 'level' && world.status === 'won' && isBossLevel(world.levelIndex)) showFinale();
  }

  const placeName = () => (world.kind === 'level' ? BG.levels[world.levelIndex].name : NESTS[world.stage].title);

  function playFrame(dt) {
    const running = screen === 'play' && !ui.dialogOpen;
    if (running && cutaway > 0) advanceCutaway(dt);
    else if (running) stepWorld(dt);
    renderer.frame(world, { dt: running || ui.dialogOpen || screen === 'won' || screen === 'lost' ? dt : 0, events, touch: input.mode === 'touch' });
    events = [];
    const p = world.player;
    const flying = screen === 'play' && !ui.dialogOpen && world.status === 'playing';
    audio.setBuzz(flying ? Math.min(1, Math.hypot(p.vx, p.vy) / BG.config.player.speed) : null);
    touch.update(world, flying && cutaway <= 0);
    ui.hud.update(world, {
      title: placeName(),
      hintText: flying ? BG.ui.hintFor(world, { mode: input.mode, needsDodge: dodging === 'needed' }) : '',
      playerAt: renderer.worldToScreen(p.x, p.y),
      dt,
    });
    if (running && !ui.dialogOpen && world.status !== 'playing') awaitResult(dt);
  }

  function sceneFrame(dt) {
    if (maps[backdrop]) maps[backdrop].draw(scene, dt, clock);
    else if (backdrop === 'ending') BG.art.drawEnding(scene, width, height, clock);
    else BG.art.drawTitleBackdrop(scene, width, height, clock, progress.hasReached(save, 'worlds'));
  }

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
    last = now;
    clock += dt;
    if (world) {
      playFrame(dt);
    } else {
      touch.update(null, false);
      sceneFrame(dt);
    }
    ui.animate(clock);
  }

  let rebakeTimer = 0;
  function resize() {
    width = innerWidth;
    height = innerHeight;
    // Auf großen Schirmen reicht eine gröbere Auflösung, sonst bricht die Bildrate auf schwachen Rechnern ein.
    const ratio = Math.min(devicePixelRatio, 1.5, MAX_CANVAS_WIDTH / width);
    sceneCanvas.width = Math.round(width * ratio);
    sceneCanvas.height = Math.round(height * ratio);
    scene.setTransform(ratio, 0, 0, ratio, 0, 0);
    renderer.resize(width, height, ratio);
    ui.layout(width, height);
    mapInUse()?.resized();
    // Beim Ziehen am Fensterrand kommen viele Ereignisse, der Boden wird erst danach neu gemalt.
    clearTimeout(rebakeTimer);
    rebakeTimer = setTimeout(renderer.refine, REBAKE_DELAY_MS);
  }
  addEventListener('resize', resize);
  // Safari gibt den Ton erst beim Loslassen des Fingers frei.
  for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, audio.unlock, true);

  /* ---------- Zum Testen ---------- */

  function winLevel() {
    if (world?.kind !== 'level') throw new Error('winLevel: kein Level aktiv');
    const level = BG.levels[world.levelIndex];
    ui.closeDialog();
    ui.closePanel();
    ui.hud.show(true);
    screen = 'play';
    world.score = progress.fullScore(level.id, world.tier);
    world.healedTypes = [...new Set([...world.healedTypes, ...world.zombies.map((z) => z.type)])];
    world.zombies = [];
    world.zombiesLeft = 0;
    world.status = 'won';
    resultTimer = 0;
  }

  function setSave(patch) {
    creditOpenAttempt();
    save = progress.parse(JSON.stringify({ ...save, ...patch }));
    persist();
    applySettings();
    showTitle();
    return save;
  }

  // Befreit Welten in dieser Reihenfolge, als hätte Nela dort alle gerettet.
  function freeWorlds(worldIds) {
    const stats = { stings: 0, transformed: 0, damageTaken: 0, helperTransformed: 0, time: 0 };
    progress.finishPrologue(save);
    for (const worldId of worldIds) {
      for (const index of BG.worlds.find(({ id }) => id === worldId).levels) {
        const { id, groups } = BG.levels[index];
        const healedTypes = groups.flatMap(([, , letters]) => [...letters].map((letter) => BG.zombieTypes[letter]));
        progress.recordAttempt(save, { levelId: id, won: true, score: progress.fullScore(id, progress.tierOf(save, worldId)), healedTypes, stats });
      }
      if (worldId === 'clearing') progress.finishInterlude(save);
    }
    return setSave({});
  }

  BG.debug = {
    get world() { return world; },
    get screen() { return ui.dialogOpen ? 'dialog' : screen; },
    get save() { return save; },
    /** Setzt einzelne Felder des Spielstands und zeigt den Titel. */
    setSave,
    freeWorlds,
    /** tier: Stufe 0..3 jenseits der Lichtung, sonst gilt der Spielstand. */
    startLevel: (index, options) => startLevel(index, options),
    /** stage: 'ruined' | 'interlude' | 'festival' */
    startNest,
    showWorldMap, showAtlas, showUnveiling, showHomeward, showEnding, winLevel,
    /** fn(world) liefert ein input, null gibt die Steuerung zurück. */
    setAutopilot(fn) { autopilot = fn; },
  };

  boot();
})();
