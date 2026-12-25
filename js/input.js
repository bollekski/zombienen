// Tastatur, Maus und Finger im Spielgeschehen. Menüs hören selbst zu (ui.js), die Knöpfe für Finger malt ui-touch.js.
(() => {
  const BG = (globalThis.BG ??= {});

  // Die Kennungen mit "Touch" drückt ui-touch.js.
  const KEYS = {
    up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    sting: ['Space', 'Mouse0', 'TouchSting'], pollen: ['KeyQ', 'Mouse2', 'TouchPollen'],
    dash: ['ShiftLeft', 'ShiftRight', 'TouchDash'], interact: ['KeyE', 'TouchInteract'],
    ability1: ['KeyR', 'TouchAbility1'], ability2: ['KeyF', 'TouchAbility2'],
  };
  const DIRECTION_KEYS = new Set([...KEYS.up, ...KEYS.down, ...KEYS.left, ...KEYS.right]);
  // So lange muss die Maus ruhen, bis ein Tastenangriff wieder in Flugrichtung zielt.
  const MOUSE_IDLE_MS = 3000;
  // Nach einer Berührung schickt der Browser nachgeahmte Mausereignisse. So lange zählen sie nicht als Maus.
  const ECHO_MS = 1000;
  // Ein Stich trifft erst einige Schritte nach dem Tippen, so lange bleibt Nela dem Ziel zugewandt.
  const STEADY_STEPS = 18;

  /** onMode('touch' | 'keys') meldet, womit gerade gespielt wird. */
  function create(canvas, { screenToWorld, onMode }) {
    const held = new Set();
    // Kurzes Antippen zwischen zwei Simulationsschritten darf nicht verloren gehen.
    const tapped = new Set();
    let mode = 'keys';
    let touchedAt = -Infinity;
    let stick = { x: 0, y: 0 };
    let steady = 0;
    let mouse = null;
    let mouseAims = false;
    let mouseMovedAt = 0;

    function setMode(next) {
      if (mode === next) return;
      mode = next;
      reset();
      onMode(mode);
    }

    const press = (code) => { held.add(code); tapped.add(code); };
    const release = (code) => held.delete(code);
    const isEcho = () => performance.now() - touchedAt < ECHO_MS;
    const moveMouse = (e) => {
      if (isEcho()) return;
      setMode('keys');
      mouse = { x: e.clientX, y: e.clientY };
      mouseAims = true;
      mouseMovedAt = performance.now();
    };

    function noticeFinger(e) {
      if (e.pointerType === 'mouse') return;
      touchedAt = performance.now();
      setMode('touch');
    }
    for (const type of ['pointerdown', 'pointerup']) addEventListener(type, noticeFinger, true);

    // In der Erfassungsphase, damit gehaltene Tasten auch bei offenen Tafeln und Dialogen bekannt bleiben.
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      setMode('keys');
      press(e.code);
      const attacks = [...KEYS.sting, ...KEYS.pollen, ...KEYS.ability1, ...KEYS.ability2].includes(e.code);
      if (attacks && performance.now() - mouseMovedAt > MOUSE_IDLE_MS) mouseAims = false;
    }, true);
    addEventListener('keyup', (e) => release(e.code), true);
    addEventListener('mousemove', moveMouse);
    canvas.addEventListener('mousedown', (e) => {
      if (isEcho()) return;
      moveMouse(e);
      press('Mouse' + e.button);
      e.preventDefault();
    });
    addEventListener('mouseup', (e) => release('Mouse' + e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());

    function reset() {
      held.clear();
      tapped.clear();
      stick = { x: 0, y: 0 };
      steady = 0;
    }

    // Nach einer Tafel fliegt Nela mit der gehaltenen Richtung weiter, sticht aber nicht mit der Taste, die sie schloss.
    function releaseActions() {
      tapped.clear();
      steady = 0;
      for (const code of held) if (!DIRECTION_KEYS.has(code)) held.delete(code);
    }

    // Mit dem Finger zielt Nela selbst: Pollen auf den nächsten Gelähmten, alles andere auf den nächsten Wachen.
    // Der Honigschuss reicht weiter als der Stachel und sucht sich sein Ziel deshalb in größerem Umkreis.
    function assistedAim(world, on) {
      if (KEYS.pollen.some((code) => tapped.has(code))) return BG.sim.aimAssist(world, 'pollen');
      const shoots = world.player.abilities.some((ability, slot) => ability?.id === 'honeyShot' && on('ability' + (slot + 1)));
      if (shoots) return BG.sim.aimAssist(world, 'honeyShot');
      if (on('sting') || on('ability1') || on('ability2')) steady = STEADY_STEPS;
      if (steady === 0) return null;
      steady--;
      return BG.sim.aimAssist(world, 'sting');
    }

    function mouseAim() {
      return mouseAims ? screenToWorld(mouse.x, mouse.y) : null;
    }

    function read(world) {
      const on = (action) => KEYS[action].some((code) => held.has(code) || tapped.has(code));
      const aim = mode === 'touch' ? assistedAim(world, on) : mouseAim();
      const input = {
        moveX: Number(on('right')) - Number(on('left')) || stick.x,
        moveY: Number(on('down')) - Number(on('up')) || stick.y,
        aimX: aim && aim.x,
        aimY: aim && aim.y,
      };
      for (const action of ['sting', 'pollen', 'dash', 'interact', 'ability1', 'ability2']) input[action] = on(action);
      tapped.clear();
      return input;
    }

    return {
      read, reset, releaseActions, press, release,
      /** Ausschlag des Steuerknüppels, je Achse -1..1. */
      setStick(x, y) { stick = { x, y }; },
      get mode() { return mode; },
    };
  }

  BG.input = { create };
})();
