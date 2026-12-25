// Tastatur und Maus im Spielgeschehen. Menüs hören selbst zu (ui.js).
(() => {
  const BG = (globalThis.BG ??= {});

  const KEYS = {
    up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    sting: ['Space'], pollen: ['KeyQ'], dash: ['ShiftLeft', 'ShiftRight'], interact: ['KeyE'],
  };
  const DIRECTION_KEYS = new Set([...KEYS.up, ...KEYS.down, ...KEYS.left, ...KEYS.right]);
  // So lange muss die Maus ruhen, bis ein Tastenangriff wieder in Flugrichtung zielt.
  const MOUSE_IDLE_MS = 3000;

  function create(canvas, screenToWorld) {
    const held = new Set();
    // Kurzes Antippen zwischen zwei Simulationsschritten darf nicht verloren gehen.
    const tapped = new Set();
    let mouse = null;
    let mouseAims = false;
    let mouseMovedAt = 0;

    const press = (code) => { held.add(code); tapped.add(code); };
    const moveMouse = (e) => {
      mouse = { x: e.clientX, y: e.clientY };
      mouseAims = true;
      mouseMovedAt = performance.now();
    };

    // In der Erfassungsphase, damit gehaltene Tasten auch bei offenen Tafeln und Dialogen bekannt bleiben.
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      press(e.code);
      const attack = e.code === 'Space' || e.code === 'KeyQ';
      if (attack && performance.now() - mouseMovedAt > MOUSE_IDLE_MS) mouseAims = false;
    }, true);
    addEventListener('keyup', (e) => held.delete(e.code), true);
    addEventListener('mousemove', moveMouse);
    canvas.addEventListener('mousedown', (e) => {
      moveMouse(e);
      press('Mouse' + e.button);
      e.preventDefault();
    });
    addEventListener('mouseup', (e) => held.delete('Mouse' + e.button));
    addEventListener('contextmenu', (e) => e.preventDefault());

    function reset() {
      held.clear();
      tapped.clear();
    }

    // Nach einer Tafel fliegt Nela mit der gehaltenen Richtung weiter, sticht aber nicht mit der Taste, die sie schloss.
    function releaseActions() {
      tapped.clear();
      for (const code of held) if (!DIRECTION_KEYS.has(code)) held.delete(code);
    }

    function read() {
      const down = (code) => held.has(code) || tapped.has(code);
      const on = (action) => KEYS[action].some(down);
      const aim = mouseAims ? screenToWorld(mouse.x, mouse.y) : null;
      const input = {
        moveX: Number(on('right')) - Number(on('left')),
        moveY: Number(on('down')) - Number(on('up')),
        aimX: aim && aim.x,
        aimY: aim && aim.y,
        sting: on('sting') || down('Mouse0'),
        pollen: on('pollen') || down('Mouse2'),
        dash: on('dash'),
        interact: on('interact'),
      };
      tapped.clear();
      return input;
    }

    return { read, reset, releaseActions };
  }

  BG.input = { create };
})();
