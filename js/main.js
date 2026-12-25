// Ablauf des Spiels: Bildschirme, Spielstand, Schleife und alles, was zwischen Simulation und Oberfläche vermittelt.
(() => {
  const BG = (globalThis.BG ??= {});

  const SAVE_KEY = 'zombienen';
  const SAVE_VERSION = 1;
  const DT = 1 / 60;
  const MAX_STEPS = 5;
  const FLIGHT_SECONDS = 1.7;
  const RESULT_DELAY = 1.8;
  // Im letzten Level zeigt die Kamera vor dem Gespräch erst den heilenden Baum, dann die Sonnenblume.
  const FINALE_DELAY = 5;
  const FINALE_TREE_SECONDS = 2.8;
  const QUEEN_CUTAWAY_SECONDS = 2;
  const JUNA_LEVEL = 4;
  const LAST_LEVEL = 9;
  const REBAKE_DELAY_MS = 150;
  const STORAGE_FAULTS = {
    SecurityError: 'der Browser den Speicher für diese Seite sperrt',
    QuotaExceededError: 'der Speicher des Browsers voll ist',
  };
  const DODGE_TIP = 'Roter Fächer: gleich beißt er. Flieg heraus oder drück Shift.';
  const MAX_CANVAS_WIDTH = 2560;
  // unlocked: 0 = Prolog offen, 1..10 = wählbare Level, 11 = Kreis geschlossen, Heimkehr wählbar.
  const HOMECOMING = 11;
  const MOOD_BY_LEVEL = ['meadow', 'meadow', 'meadow', 'meadow', 'forest', 'forest', 'forest', 'grove', 'grove', 'queen'];
  const STAT_KEYS = ['stings', 'transformed', 'damageTaken', 'helperTransformed', 'time'];
  const UPGRADE_KEYS = ['longSting', 'bigPollen', 'extraHeart', 'swiftWings'];

  const newUpgrades = () => Object.fromEntries(UPGRADE_KEYS.map((key) => [key, false]));
  const newSettings = () => ({ volume: 0.7, muted: false, gentle: false });
  const newSave = (settings = newSettings()) => ({
    version: SAVE_VERSION, unlocked: 0, upgrades: newUpgrades(), helperRecruited: false,
    stats: { ...Object.fromEntries(STAT_KEYS.map((key) => [key, 0])), defeats: Array(10).fill(0) },
    settings, finished: false,
  });

  function parseJson(text) {
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new Error('Die gespeicherten Daten sind beschädigt', { cause });
    }
  }

  function parseSave(text) {
    const data = parseJson(text);
    const check = (ok, field) => {
      if (!ok) throw new Error('Feld "' + field + '" ist ungültig');
    };
    check(data !== null && typeof data === 'object', 'Wurzel');
    check(data.version === SAVE_VERSION, 'version');
    check(Number.isInteger(data.unlocked) && data.unlocked >= 0 && data.unlocked <= HOMECOMING, 'unlocked');
    check(UPGRADE_KEYS.every((key) => typeof data.upgrades?.[key] === 'boolean'), 'upgrades');
    check(typeof data.helperRecruited === 'boolean', 'helperRecruited');
    check(STAT_KEYS.every((key) => Number.isFinite(data.stats?.[key])), 'stats');
    check(Array.isArray(data.stats.defeats) && data.stats.defeats.length === 10 && data.stats.defeats.every(Number.isInteger), 'stats.defeats');
    check(Number.isFinite(data.settings?.volume) && data.settings.volume >= 0 && data.settings.volume <= 1, 'settings.volume');
    check(typeof data.settings.muted === 'boolean' && typeof data.settings.gentle === 'boolean', 'settings');
    check(typeof data.finished === 'boolean', 'finished');
    return data;
  }

  const gameCanvas = document.getElementById('game');
  const sceneCanvas = document.getElementById('scene');
  const scene = sceneCanvas.getContext('2d');
  const renderer = BG.render.create(gameCanvas);
  const audio = BG.audio.create();
  // Vor der Oberfläche: So kennt input eine Taste schon, wenn sie eine Tafel schließt, und kann sie verwerfen.
  const input = BG.input.create(gameCanvas, renderer.screenToWorld);
  const ui = BG.ui.create(document.getElementById('ui'), audio.play);
  const map = BG.ui.createMap();
  const { el } = ui;

  let save = newSave();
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
  const lastBark = new Map();
  let clock = 0;
  let width = 0;
  let height = 0;
  // Zustand der Karte
  let at = 'nest';
  let cursor = 0;
  let flight = null;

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
      if (text !== null) save = parseSave(text);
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
    ui.openPanel({
      title: 'Der Spielstand ist unlesbar',
      body: [el('p', '', 'Grund: ' + problem.message), el('p', '', 'Du kannst neu anfangen. Der alte Spielstand wird dabei gelöscht.')],
      buttons: [{ id: 'reset', label: 'Neu anfangen', action: () => { withStorage(() => localStorage.removeItem(SAVE_KEY)); save = newSave(); applySettings(); showTitle(); } }],
    });
  }

  /* ---------- Bildschirme ohne Welt ---------- */

  function enterScene(name) {
    screen = name;
    world = null;
    events = [];
    flight = null;
    ui.closeDialog();
    ui.closePanel();
    ui.hud.show(false);
    sceneCanvas.hidden = false;
    gameCanvas.hidden = true;
    audio.setBuzz(null);
  }

  function showTitle() {
    enterScene('title');
    audio.setMood('meadow');
    const buttons = [{ id: 'new', label: 'Neues Spiel', action: confirmNewGame }];
    if (save.unlocked > 0) buttons.unshift({ id: 'continue', label: 'Weiterspielen', action: continueGame });
    buttons.push(
      { id: 'controls', label: 'Steuerung', action: () => showControls(showTitle) },
      { id: 'sound', label: 'Ton', action: () => showSound(showTitle) },
    );
    ui.openPanel({
      title: 'Zombienen',
      subtitle: save.finished
        ? 'Ein heiles Nest, zwei beste Freundinnen und eine Wiese in voller Blüte'
        : 'Eine kleine Biene, ein kaputtes Nest und eine Wiese, die noch wachsen muss',
      body: storageFault ? [el('p', 'warning', storageWarning())] : [],
      buttons,
      className: 'title',
    });
  }

  function continueGame() {
    // Nela wartet dort, wo sie zuletzt gewonnen hat.
    at = save.unlocked >= 2 ? save.unlocked - 2 : 'nest';
    showMap();
  }

  function confirmNewGame() {
    const start = () => {
      save = newSave(save.settings);
      dodging = 'unknown';
      startPrologue();
      persist();
    };
    if (save.unlocked === 0) return start();
    ui.openPanel({
      title: 'Neu anfangen?',
      body: [el('p', '', 'Dein bisheriger Spielstand wird überschrieben.')],
      buttons: [{ id: 'back', label: 'Zurück', action: showTitle }, { id: 'overwrite', label: 'Überschreiben', action: start }],
      onEscape: showTitle,
    });
  }

  function showControls(back) {
    const rows = [
      ['Fliegen', 'WASD oder Pfeiltasten'], ['Zielen', 'Maus, sonst Flugrichtung'], ['Stechen', 'Linksklick oder Leertaste, gedrückt halten'],
      ['Pollenstaub', 'Rechtsklick oder Q'], ['Ausweichen', 'Shift, sobald es am Boden rot aufleuchtet'], ['Ansprechen', 'E'], ['Pause', 'Esc oder P'],
    ];
    ui.openPanel({
      title: 'Steuerung',
      body: [
        el('dl', 'keys', ...rows.flatMap(([what, keys]) => [el('dt', '', what), el('dd', '', keys)])),
        el('p', '', 'Stich die Zombies, bis sie gelähmt sind, dann bestäube sie. Pollen lädst du an Blumen nach.'),
      ],
      buttons: [{ id: 'back', label: 'Zurück', action: back }],
      onEscape: back,
    });
  }

  function showSound(back) {
    const slider = el('input', 'honey-slider');
    Object.assign(slider, { type: 'range', min: 0, max: 100, step: 10 });
    slider.value = Math.round(save.settings.volume * 100);
    const value = el('span', '', slider.value + ' %');
    slider.addEventListener('input', () => {
      save.settings.volume = slider.value / 100;
      value.textContent = slider.value + ' %';
      applySettings();
      persist();
    });
    ui.openPanel({
      title: 'Ton',
      body: [el('label', 'volume', el('span', '', 'Lautstärke'), slider, value)],
      buttons: [
        {
          id: 'mute', label: save.settings.muted ? 'Ton ist aus' : 'Ton ist an',
          action: () => { save.settings.muted = !save.settings.muted; applySettings(); persist(); showSound(back); },
        },
        { id: 'back', label: 'Zurück', action: back },
      ],
      onEscape: back,
    });
  }

  /* ---------- Karte ---------- */

  const stationOf = (unlocked) => (unlocked >= HOMECOMING ? 'nest' : unlocked - 1);
  const lastSelectable = () => Math.min(save.unlocked, 10) - 1;

  function showMap() {
    enterScene('map');
    audio.setMood('meadow');
    cursor = stationOf(save.unlocked);
    openMapPanel();
  }

  function moveCursor(step) {
    const choices = Array.from({ length: lastSelectable() + 1 }, (_, i) => i);
    if (save.unlocked >= HOMECOMING) choices.push('nest');
    cursor = choices[(choices.indexOf(cursor) + step + choices.length) % choices.length];
    audio.play('menuMove');
    openMapPanel();
  }

  function openMapPanel() {
    const home = cursor === 'nest';
    const level = home ? null : BG.levels[cursor];
    ui.openPanel({
      title: home ? 'Heimkehr' : 'Level ' + (cursor + 1) + ': ' + level.name,
      subtitle: home ? 'Der Kreis ist geschlossen. Das Nest wartet.' : level.subtitle,
      className: 'map',
      body: [el('p', 'note', 'Ziel wählen: Pfeiltasten oder Klick')],
      buttons: [
        { id: 'fly', label: home ? 'Heimfliegen' : 'Losfliegen', action: () => flyTo(cursor) },
        { id: 'back', label: 'Zum Titel', action: showTitle },
      ],
      onEscape: showTitle,
      onKey: (code) => {
        if (['ArrowLeft', 'KeyA'].includes(code)) moveCursor(-1);
        else if (['ArrowRight', 'KeyD'].includes(code)) moveCursor(1);
        else return false;
        return true;
      },
    });
  }

  function flyTo(target) {
    const arrive = () => {
      at = target;
      flight = null;
      if (target === 'nest') startEpilogue();
      else startLevel(target);
    };
    if (target === at) return arrive();
    // Beim ersten Heimflug erwachen die Bienen aus ihren Blumen und bauen das Nest wieder auf.
    const awakening = target === 'nest' && !save.finished;
    const duration = awakening ? BG.art.AWAKENING_SECONDS + FLIGHT_SECONDS : FLIGHT_SECONDS;
    flight = { from: at, to: target, time: 0, duration, awakening, arrive };
    audio.play(awakening ? 'exitOpened' : 'dash');
    ui.openPanel({
      className: 'map ' + (awakening ? 'awakening' : 'flying'),
      subtitle: awakening ? 'Aus jeder Blume schlüpft eine ausgeschlafene Biene, und Wabe für Wabe wächst das Nest.' : '',
      buttons: [{ id: 'skip', label: 'Flug überspringen', action: arrive }],
      onEscape: arrive,
    });
  }

  // Nela fliegt erst los, wenn das Schauspiel davor zu Ende ist.
  const flightShare = ({ time, duration }) => Math.max(0, Math.min(1, 1 - (duration - time) / FLIGHT_SECONDS));

  function destinationAt(e) {
    if (screen !== 'map' || flight) return null;
    const hit = map.pick(e.clientX, e.clientY, width, height);
    if (hit === null) return null;
    const allowed = hit === 'nest' ? save.unlocked >= HOMECOMING : hit <= lastSelectable();
    return allowed ? hit : null;
  }

  sceneCanvas.addEventListener('mousemove', (e) => {
    sceneCanvas.style.cursor = destinationAt(e) === null ? '' : 'pointer';
  });
  sceneCanvas.addEventListener('click', (e) => {
    const hit = destinationAt(e);
    if (hit === null) return;
    if (hit === cursor) return flyTo(hit);
    cursor = hit;
    audio.play('menuMove');
    openMapPanel();
  });

  /* ---------- Welten ---------- */

  function enterWorld(next, mood) {
    world = next;
    screen = 'play';
    events = [];
    flight = null;
    accumulator = 0;
    resultTimer = world.levelIndex === LAST_LEVEL ? FINALE_DELAY : RESULT_DELAY;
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

  function startPrologue() {
    enterWorld(BG.sim.createNest({ restored: false, seed: seed(), upgrades: save.upgrades }), 'nest');
    say('prologue');
  }

  function startLevel(index, { intro = true } = {}) {
    at = index;
    enterWorld(BG.sim.createLevel({
      levelIndex: index, seed: seed(), upgrades: save.upgrades,
      helperRecruited: save.helperRecruited, gentle: save.settings.gentle,
    }), MOOD_BY_LEVEL[index]);
    if (!intro) return;
    const again = index === JUNA_LEVEL && save.helperRecruited;
    say('level' + (index + 1) + (again ? 'Again' : ''), () => {
      if (index === LAST_LEVEL) say('junaFinal');
    });
  }

  function startEpilogue() {
    at = 'nest';
    enterWorld(BG.sim.createNest({ restored: true, seed: seed(), upgrades: save.upgrades }), 'ending');
    say('homecoming');
  }

  function say(id, after, dialog = BG.story.dialogs[id], options) {
    if (!dialog) throw new Error('main.js: Dialog "' + id + '" fehlt in story.js');
    audio.setBuzz(null);
    ui.openDialog(dialog, (choice) => {
      input.releaseActions();
      if (world?.status === 'playing') renderer.lookAt(null);
      after?.(choice);
    }, { onShow: showObstacle, ...options });
  }

  function showObstacle(kind) {
    const p = world.player;
    const [nearest] = world.obstacles.filter((o) => o.kind === kind)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    if (!nearest) throw new Error('main.js: Der Dialog zeigt "' + kind + '", das gibt es in dieser Welt nicht');
    renderer.lookAt(nearest);
  }

  /* ---------- Ereignisse ---------- */

  function talkTo({ name, dialogId, id }) {
    if (dialogId === 'junaMeet' || dialogId === 'junaAgain') {
      say(dialogId, (choice) => {
        if (choice === 'take') {
          BG.sim.recruitHelper(world);
          save.helperRecruited = true;
          persist();
        }
        say(choice === 'take' ? 'junaTake' : 'junaAlone');
      });
    } else if (name === 'resident') {
      const { lines } = BG.story.dialogs.resident;
      const { look } = world.npcs.find((n) => n.id === id);
      say(dialogId, undefined, { lines: [{ ...lines[id % lines.length], look }] });
    } else if (dialogId === 'queenHealed') {
      say(dialogId, showEnding);
    } else if (dialogId === 'letter') {
      say(dialogId, () => BG.sim.markTaskReceived(world));
    } else {
      say(dialogId, announceUpgrades);
    }
  }

  // Die Simulation vergibt Verbesserungen sofort, hier werden sie gemeldet und gespeichert.
  function announceUpgrades() {
    const gained = UPGRADE_KEYS.filter((key) => world.upgrades[key] && !save.upgrades[key]);
    if (!gained.length) return;
    for (const key of gained) save.upgrades[key] = true;
    persist();
    audio.play('helperJoined');
    ui.hud.say(gained.map((key) => BG.story.upgrades[key]).join(' · '), 5);
  }

  function react(event) {
    audio.play(event.type);
    if (event.type === 'interact') talkTo(event.target);
    else if (event.type === 'helperBark') ui.hud.say('Juna: ' + pickBark(event.key));
    else if (event.type === 'transformed' && world.kind === 'nestRuined') say('tutorialDone');
    else if (event.type === 'queenAwakes') {
      cutaway = QUEEN_CUTAWAY_SECONDS;
      renderer.lookAt(event);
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

  const QUEEN_ROUNDS = ['dreimal', 'zweimal', 'einmal'];
  function queenHint() {
    const queen = world.zombies.find((z) => z.type === 'queen');
    if (!queen) return '';
    if (!queen.dormant) return 'Die Königin ist wach. Lähme und bestäube sie noch ' + QUEEN_ROUNDS[queen.phase - 1] + '.';
    const near = Math.hypot(queen.x - world.player.x, queen.y - world.player.y) < 300;
    return near ? 'Die Königin schläft im Harz. Sie erwacht erst, wenn alle anderen blühen.' : '';
  }

  function hintFor() {
    const p = world.player;
    const target = world.interactTarget;
    if (target?.kind === 'letter') return 'E: Duftbrief lesen';
    if (target?.kind === 'npc') return 'E: Ansprechen';
    if (world.kind === 'nestRestored') return 'Die Königin erwartet dich. Flieg zu ihr und drück E.';
    if (world.kind === 'nestRuined') {
      if (world.exit.open) return 'Der Ausgang ist offen. Flieg nach rechts hinaus.';
      if (world.zombies.some((z) => z.dormant)) return 'Flieg mit WASD oder den Pfeiltasten zur leuchtenden Wabe.';
      if (world.zombies.some((z) => z.state === 'paralyzed')) return 'Gelähmt! Jetzt Pollenstaub: Rechtsklick oder Q.';
      return 'Der Zombie klebt fest. Halte Linksklick oder Leertaste gedrückt und stich zu.';
    }
    if (p.pollen < BG.config.pollen.cost && world.zombies.some((z) => z.state === 'paralyzed')) return 'Zu wenig Pollen. Bleib dicht an einer Blume.';
    if (world.levelIndex === 0 && dodging === 'needed') return DODGE_TIP;
    const waiting = world.npcs.find((n) => !n.talked);
    if (waiting && world.levelIndex === JUNA_LEVEL && waiting.name === 'juna') return 'Jemand schimpft in deiner Nähe. Sieh nach (E).';
    if (waiting && world.time < 30) return 'Hier wartet eine gesunde Biene auf dich. Sprich sie an (E).';
    const aboutQueen = queenHint();
    if (aboutQueen) return aboutQueen;
    if (world.zombiesLeft > 0 && world.zombiesLeft <= 3) return 'Fast geschafft. Die Pfeile am Rand zeigen zu den letzten Zombies.';
    if (world.levelIndex === 0 && world.time < 25) return 'Stechen, lähmen, bestäuben. Shift weicht aus.';
    return '';
  }

  /* ---------- Ende eines Levels ---------- */

  function recordStats() {
    for (const key of STAT_KEYS) save.stats[key] += world.stats[key];
  }

  function finishWorld() {
    if (world.kind === 'nestRuined') {
      save.unlocked = Math.max(save.unlocked, 1);
      persist();
      at = 'nest';
      return showMap();
    }
    recordStats();
    if (world.status === 'lost') return showDefeat();
    const index = world.levelIndex;
    save.unlocked = Math.max(save.unlocked, index + 2);
    if (index === LAST_LEVEL) save.helperRecruited = true;
    persist();
    screen = 'won';
    audio.setBuzz(null);
    if (index >= JUNA_LEVEL && world.helper) say('friend' + (index + 1), showVictory);
    else showVictory();
  }

  const clockText = (seconds) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') + '\xa0min';

  function showVictory() {
    const index = world.levelIndex;
    const { stats } = world;
    const body = [el('p', '', stats.transformed + ' Bienen schlafen jetzt als Pflanzen. Zeit: ' + clockText(stats.time) + '.')];
    const missed = world.npcs.find((n) => BG.config.gifts[n.name] && !save.upgrades[BG.config.gifts[n.name]]);
    if (missed) {
      const name = missed.name[0].toUpperCase() + missed.name.slice(1);
      body.push(el('p', '', name + ' hätte dir hier noch etwas geschenkt. Ein zweiter Besuch lohnt sich.'));
    }
    const next = index === LAST_LEVEL
      ? { id: 'home', label: 'Heimfliegen', action: () => { enterScene('map'); cursor = null; flyTo('nest'); } }
      : { id: 'next', label: 'Weiter zur Karte', action: showMap };
    ui.openPanel({
      title: index === LAST_LEVEL ? 'Der letzte Baum ist geheilt!' : 'Level geschafft!',
      subtitle: BG.levels[index].name,
      body,
      buttons: [next, { id: 'again', label: 'Noch einmal', action: () => startLevel(index, { intro: false }) }],
    });
  }

  function showDefeat() {
    const index = world.levelIndex;
    save.stats.defeats[index]++;
    persist();
    screen = 'lost';
    audio.setBuzz(null);
    const retry = () => startLevel(index, { intro: false });
    const buttons = [{ id: 'retry', label: 'Noch einmal', action: retry }, { id: 'toMap', label: 'Zur Karte', action: showMap }];
    const offer = save.stats.defeats[index] >= 2 && !save.settings.gentle;
    if (offer) buttons.splice(1, 0, { id: 'gentle', label: 'Sanfter Flug (weniger Schaden)', action: () => { save.settings.gentle = true; persist(); retry(); } });
    ui.openPanel({
      title: 'Nela braucht eine Verschnaufpause',
      subtitle: 'Nichts ist verloren. Die Zombies warten geduldig.',
      body: [
        el('p', '', 'Tipp: Leuchtet ein roter Fächer auf, beißt der Zombie gleich. Flieg heraus oder drück Shift.'),
        ...(offer ? [el('p', '', 'Zweimal hart gelandet? Der sanfte Flug halbiert den Schaden und lässt sich in der Pause wieder abschalten.')] : []),
      ],
      buttons,
    });
  }

  /* ---------- Pause ---------- */

  const gentleAvailable = () => world.kind === 'level' && (save.settings.gentle || save.stats.defeats[world.levelIndex] >= 2);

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

  function showPause() {
    const buttons = [{ id: 'resume', label: 'Weiter', action: resume }];
    if (world.kind === 'level') buttons.push({ id: 'restart', label: 'Level neu starten', action: () => startLevel(world.levelIndex, { intro: false }) });
    buttons.push(
      { id: 'sound', label: 'Ton', action: () => showSound(showPause) },
      { id: 'controls', label: 'Steuerung', action: () => showControls(showPause) },
    );
    if (gentleAvailable()) {
      buttons.push({
        id: 'gentle', label: 'Sanfter Flug: ' + (save.settings.gentle ? 'an' : 'aus'),
        action: () => {
          save.settings.gentle = !save.settings.gentle;
          world.gentle = save.settings.gentle;
          persist();
          showPause();
        },
      });
    }
    buttons.push(save.unlocked > 0
      ? { id: 'toMap', label: 'Zur Karte', action: showMap }
      : { id: 'toTitle', label: 'Zum Titel', action: showTitle });
    ui.openPanel({ title: 'Pause', buttons, className: 'pause', onEscape: resume });
  }

  addEventListener('keydown', (e) => {
    // Offene Tafeln und Dialoge fangen ihre Tasten selbst ab, hier kommt nur das freie Spiel an.
    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) pause();
  });

  function pauseOnLeave() {
    input.reset();
    pause();
  }
  addEventListener('blur', pauseOnLeave);
  document.addEventListener('visibilitychange', () => {
    audio.setSuspended(document.hidden);
    if (document.hidden) pauseOnLeave();
  });

  /* ---------- Schluss ---------- */

  function showEnding() {
    enterScene('ending');
    audio.setMood('ending');
    say('ending', () => {
      save.finished = true;
      persist();
      ui.openPanel({ className: 'ending', buttons: [{ id: 'credits', label: 'Abspann', action: showCredits }] });
    }, undefined, { top: true });
  }

  function showCredits() {
    screen = 'credits';
    const { stats } = save;
    const rows = [
      ['Bienen in Pflanzen verwandelt', stats.transformed], ['davon von Juna', stats.helperTransformed],
      ['Stiche', stats.stings], ['Flugzeit', clockText(stats.time)],
      ['Verschnaufpausen', stats.defeats.reduce((sum, n) => sum + n, 0)],
    ];
    ui.openPanel({
      title: 'Ende',
      subtitle: 'Nela und Juna, beste Freundinnen. Und alle Bienen sind wieder wach.',
      body: [el('dl', 'keys', ...rows.flatMap(([what, value]) => [el('dt', '', what), el('dd', '', String(value))])),
        el('p', '', 'Danke fürs Mitfliegen.')],
      buttons: [{ id: 'toTitle', label: 'Zum Titel', action: showTitle }],
      className: 'credits',
    });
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
      BG.sim.step(world, autopilot ? autopilot(world) : input.read(), DT);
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
    const bloom = world.plants.find((p) => p.species === 'sunflowerGiant');
    const toward = (delta, most) => Math.max(-most, Math.min(most, delta / 2));
    renderer.lookAt(resultTimer > FINALE_DELAY - FINALE_TREE_SECONDS
      ? tree
      : { x: bloom.x + toward(tree.x - bloom.x, 300), y: bloom.y + 60 + toward(tree.y - bloom.y, 80) });
  }

  function playFrame(dt) {
    const running = screen === 'play' && !ui.dialogOpen;
    if (running && cutaway > 0) advanceCutaway(dt);
    else if (running) stepWorld(dt);
    renderer.frame(world, { dt: screen === 'pause' ? 0 : dt, events });
    events = [];
    const p = world.player;
    const flying = screen === 'play' && !ui.dialogOpen && world.status === 'playing';
    audio.setBuzz(flying ? Math.min(1, Math.hypot(p.vx, p.vy) / BG.config.player.speed) : null);
    ui.hud.update(world, {
      title: world.kind === 'level' ? BG.levels[world.levelIndex].name : world.kind === 'nestRuined' ? 'Das zerstörte Nest' : 'Daheim',
      hintText: flying ? hintFor() : '',
      playerAt: renderer.worldToScreen(p.x, p.y),
      dt,
    });
    if (running && !ui.dialogOpen && world.status !== 'playing') {
      resultTimer -= dt;
      if (resultTimer <= 0) finishWorld();
      else if (world.levelIndex === LAST_LEVEL && world.status === 'won') showFinale();
    }
  }

  function sceneFrame(dt) {
    const g = scene;
    if (screen === 'map') {
      if (flight) flight.time += dt;
      map.draw(g, width, height, clock, {
        progress: Math.max(0, save.unlocked - 1), rebuilt: save.finished, cursor: flight ? flight.to : cursor, at,
        flight: flight && { from: flight.from, to: flight.to, k: flightShare(flight), awakening: flight.awakening ? flight.time : null },
        withJuna: save.helperRecruited,
      });
      if (flight && flight.time >= flight.duration) flight.arrive();
    } else if (screen === 'ending' || screen === 'credits') {
      BG.art.drawEnding(g, width, height, clock);
    } else {
      BG.art.drawTitleBackdrop(g, width, height, clock, save.finished);
    }
  }

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
    last = now;
    clock += dt;
    if (world) playFrame(dt);
    else sceneFrame(dt);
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
    ui.setScale(Math.min(width / 1280, height / 720));
    // Beim Ziehen am Fensterrand kommen viele Ereignisse, der Boden wird erst danach neu gemalt.
    clearTimeout(rebakeTimer);
    rebakeTimer = setTimeout(renderer.refine, REBAKE_DELAY_MS);
  }
  addEventListener('resize', resize);
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, audio.unlock, true);

  BG.debug = {
    get world() { return world; },
    get screen() { return ui.dialogOpen ? 'dialog' : screen; },
    startLevel: (index) => startLevel(index),
    startPrologue,
    startEpilogue,
    showEnding,
    winLevel() {
      if (!world) throw new Error('winLevel: kein Level aktiv');
      ui.closeDialog();
      ui.closePanel();
      screen = 'play';
      world.zombies = [];
      world.zombiesLeft = 0;
      world.status = 'won';
      resultTimer = 0;
    },
    setAutopilot(fn) { autopilot = fn; },
  };

  boot();
})();
