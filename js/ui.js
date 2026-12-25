// DOM-Oberfläche: Tafeln, Dialoge und ihre Bedienung. Die Teile liegen in ui-*.js, den Ablauf steuert main.js.
(() => {
  const BG = (globalThis.BG ??= {});

  // Verhindert, dass eine im Kampf gehämmerte Taste eine frisch geöffnete Tafel sofort wegklickt.
  const GUARD_MS = 300;
  const DIRECTIONS = {
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0],
    ArrowDown: [0, 1], KeyS: [0, 1], ArrowRight: [1, 0], KeyD: [1, 0],
  };
  const CONFIRM = ['Enter', 'NumpadEnter', 'Space', 'KeyE'];
  const MENU_KEYS = [...Object.keys(DIRECTIONS), ...CONFIRM, 'Escape', 'KeyP'];
  const NOTICE_MS = 9000;
  // Unterhalb dieser kurzen Seite gilt die gedrängte Anordnung für Handys.
  const COMPACT_BELOW = 520;

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  /** Der nächste Punkt { x, y } in einer Richtung, null am Rand. Seitlicher Versatz zählt mehr als Entfernung. */
  function neighbour(spots, from, [dx, dy]) {
    let best = null;
    let bestCost = Infinity;
    for (const spot of spots) {
      const along = (spot.x - from.x) * dx + (spot.y - from.y) * dy;
      const across = Math.abs((spot.x - from.x) * dy) + Math.abs((spot.y - from.y) * dx);
      const cost = along + across * 2.2;
      if (along <= 4 || cost >= bestCost) continue;
      best = spot;
      bestCost = cost;
    }
    return best;
  }

  const PORTRAIT = 220;

  // Brustbild einer Biene: Kopf mit Fühlern oben, der Hinterleib verschwindet unter dem Rand.
  function drawBeePortrait(g, look, t) {
    const scale = 5.2;
    const isQueen = look === 'queen';
    // Von oben gesehen verdeckt die Krone der Königin ihre Augen. Im Porträt sitzt sie deshalb auf dem Kopf.
    BG.art.drawInsect(g, {
      x: 110, y: 118 + 17 * scale, angle: -Math.PI / 2, scale,
      look: isQueen ? 'nela' : look, wingT: t, overlay: false, shadow: false,
    });
    if (isQueen) drawCrown(g, 110, 106 + Math.sin(t * 5 + 5.5) * 1.6 * scale);
  }

  const BEE_LOOKS = ['nela', 'juna', 'moos', 'bernstein', 'distel', 'tau', 'queen'];
  const isBee = (look) => BEE_LOOKS.includes(look) || look.startsWith('resident')
    || ['shuffler', 'runner', 'nurse', 'spitter', 'drone', 'splitter'].some((type) => look === 'healed:' + type);

  // Käfer und alle übrigen passen als Ganzes in den Rahmen.
  function drawPortrait(g, look, t) {
    if (isBee(look)) return drawBeePortrait(g, look, t);
    BG.art.drawInsect(g, {
      x: PORTRAIT / 2, y: PORTRAIT / 2 + 4, angle: -Math.PI / 2, scale: 100 / BG.art.insectReach(look),
      look, wingT: t, overlay: false, shadow: false,
    });
  }

  function drawCrown(g, x, y) {
    g.save();
    g.translate(x, y);
    g.beginPath();
    g.moveTo(-34, 0);
    for (const [px, py] of [[-40, -36], [-20, -18], [0, -46], [20, -18], [40, -36], [34, 0]]) g.lineTo(px, py);
    g.quadraticCurveTo(0, 12, -34, 0);
    const gold = g.createLinearGradient(0, -46, 0, 8);
    gold.addColorStop(0, '#ffeb8a');
    gold.addColorStop(1, '#f0a818');
    g.fillStyle = gold;
    g.strokeStyle = '#8a520c';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    g.fill();
    g.stroke();
    g.fillStyle = '#ff5a7a';
    g.beginPath();
    g.arc(0, -8, 6, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function create(root, sound) {
    const hud = BG.ui.createHud();
    const panelLayer = el('div', 'layer');
    const dialogLayer = el('div', 'layer');
    const notice = el('div', 'notice');
    notice.hidden = true;
    root.append(hud.node, panelLayer, dialogLayer, notice);

    let panel = null;
    let dialog = null;
    let openedAt = 0;

    const guarded = () => performance.now() - openedAt < GUARD_MS;
    function button(label, action, { id, className = '' } = {}) {
      const node = el('button', 'wax ' + className, label);
      node.type = 'button';
      if (id) node.dataset.id = id;
      node.addEventListener('click', (e) => {
        // Tasten lösen Knöpfe über click() mit detail 0 aus, für sie prüft schon die Tastensteuerung.
        if (e.detail > 0 && guarded()) e.stopPropagation();
        else action(e);
      });
      return node;
    }

    const topNode = () => (dialog ? dialog.box : panel && panel.box);
    // Verborgene Knöpfe und solche, für die es eine Taste gibt (quiet), überspringt die Tastensteuerung.
    const focusables = () => [...topNode().querySelectorAll('button:not(.quiet), input')].filter((node) => node.offsetParent !== null);

    function focus(node) {
      if (node && node !== document.activeElement) node.focus({ preventScroll: true });
      node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    function moveFocus(step) {
      const list = focusables();
      if (!list.length) return;
      const at = list.indexOf(document.activeElement);
      focus(list[at < 0 ? 0 : (at + step + list.length) % list.length]);
      sound('menuMove');
    }

    // mousemove statt mouseover: Eine ruhende Maus soll keinen Knopf wählen, nur weil unter ihr eine Tafel aufgeht.
    root.addEventListener('mousemove', (e) => {
      const node = e.target.closest('button:not(.quiet)');
      if (node && node !== document.activeElement) {
        node.focus({ preventScroll: true });
        sound('menuMove');
      }
    });
    root.addEventListener('click', (e) => {
      if (e.target.closest('button')) sound('menuSelect');
    });

    // Liegt der Daumen noch auf dem Steuerknüppel, schickt der Browser für jeden weiteren Finger keinen Klick.
    const extraFingers = new Map();
    root.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' && !e.isPrimary) extraFingers.set(e.pointerId, e.target);
    });
    addEventListener('pointerup', (e) => {
      const node = extraFingers.get(e.pointerId);
      extraFingers.delete(e.pointerId);
      if (!node?.isConnected || node.closest('button:disabled') || !node.contains(document.elementFromPoint(e.clientX, e.clientY))) return;
      // detail 1 wie bei einer echten Berührung, damit die Schutzzeit gilt.
      node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    });
    addEventListener('pointercancel', (e) => extraFingers.delete(e.pointerId));

    /* ---------- Tafeln ---------- */

    function closePanel() {
      panelLayer.replaceChildren();
      panel = null;
    }

    /**
     * onKey(code) darf Tasten vor der Fokussteuerung übernehmen, onEscape reagiert auf Esc.
     * focusId nennt den Knopf, der zuerst gewählt ist. Liefert das Element der Tafel.
     */
    function openPanel({ title, overline, subtitle, body = [], buttons = [], className = '', focusId, onKey, onEscape }) {
      closePanel();
      const box = el('section', 'panel ' + className);
      if (overline) box.append(el('p', 'overline', overline));
      if (title) box.append(el('h1', '', title));
      if (subtitle) box.append(el('p', 'subtitle', subtitle));
      box.append(...body);
      box.append(el('div', 'buttons', ...buttons.map((b) => button(b.label, b.action, b))));
      panelLayer.append(box);
      panel = { box, onKey, onEscape };
      openedAt = performance.now();
      focus(box.querySelector(focusId ? '[data-id=' + focusId + ']' : 'button:not(.quiet), input'));
      return box;
    }

    /* ---------- Dialoge ---------- */

    function showLine() {
      const { lines, index, box } = dialog;
      const { speaker, text, show, look = BG.story.portraits[speaker] } = lines[index];
      if (look === undefined) throw new Error('ui.js: kein Porträt für "' + speaker + '", in story.portraits ergänzen');
      dialog.look = look;
      box.querySelector('.portrait').hidden = look === null;
      box.querySelector('.speaker').textContent = look === null ? '' : speaker;
      box.querySelector('.text').textContent = text;
      box.classList.toggle('narrator', look === null);
      if (show) dialog.onShow(show);
      const last = index === lines.length - 1;
      const choices = box.querySelector('.choices');
      choices.replaceChildren();
      const asking = last && Boolean(dialog.choice);
      box.querySelector('.next').hidden = asking;
      box.querySelector('.skip').hidden = asking;
      if (asking) {
        choices.append(el('p', 'prompt', dialog.choice.prompt), ...dialog.choice.options.map(
          (option) => button(option.label, () => finish(option.id), { id: option.id })));
      }
      openedAt = performance.now();
      focus(box.querySelector(asking ? '.choices button' : '.next'));
    }

    function finish(choiceId) {
      const { done } = dialog;
      dialog = null;
      dialogLayer.replaceChildren();
      if (panel) focus(panel.box.querySelector('button'));
      done(choiceId);
    }

    function advance() {
      if (dialog.index < dialog.lines.length - 1) {
        dialog.index++;
        showLine();
      } else if (!dialog.choice) finish(null);
    }

    function skip() {
      if (!dialog.choice) return finish(null);
      dialog.index = dialog.lines.length - 1;
      showLine();
    }

    /** onShow(name) meldet, worauf die Kamera bei einer Zeile schwenken soll. */
    function openDialog({ lines, choice }, done, { top = false, onShow } = {}) {
      const portrait = el('canvas', 'portrait');
      portrait.width = portrait.height = PORTRAIT;
      const inDialog = (action) => (e) => { e.stopPropagation(); action(); };
      const next = button('Weiter', inDialog(advance), { className: 'next' });
      const skipAll = button('Überspringen', inDialog(skip), { className: 'skip quiet' });
      skipAll.append(el('span', 'for-keys', ' (Esc)'));
      const box = el('section', 'dialog' + (top ? ' top' : ''), portrait,
        el('div', 'speech', el('h2', 'speaker'), el('p', 'text'), el('div', 'choices')), next, skipAll);
      box.addEventListener('click', (e) => {
        if (!e.target.closest('button') && !guarded()) advance();
      });
      dialogLayer.replaceChildren(box);
      dialog = { box, lines, choice, done, onShow, index: 0, look: null };
      showLine();
    }

    function animate(t) {
      if (!dialog || dialog.look === null) return;
      const canvas = dialog.box.querySelector('.portrait');
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, canvas.width, canvas.height);
      drawPortrait(g, dialog.look, t);
    }

    /* ---------- Tasten ---------- */

    // In der Erfassungsphase, damit Menütasten nicht zusätzlich im Spiel ankommen.
    addEventListener('keydown', (e) => {
      if (!dialog && !panel) return;
      e.stopPropagation();
      // Was kein Menü auswertet, gehört dem Browser: Neu laden, Vollbild, Kürzel.
      if (!MENU_KEYS.includes(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      const slider = document.activeElement?.type === 'range';
      const direction = DIRECTIONS[e.code];
      if (slider && direction?.[0]) return;
      e.preventDefault();
      if (e.code === 'Escape' || (e.code === 'KeyP' && !dialog)) {
        if (e.repeat) return;
        if (dialog) skip();
        else panel.onEscape?.();
      } else if (!dialog && panel.onKey?.(e.code)) {
        return;
      } else if (direction) {
        moveFocus(direction[0] + direction[1]);
      } else if (CONFIRM.includes(e.code) && !e.repeat && !guarded()) {
        const node = document.activeElement;
        if (topNode().contains(node) && node.tagName === 'BUTTON') node.click();
        else if (dialog) advance();
      }
    }, true);
    // Sonst klickt das Loslassen der Leertaste den fokussierten Knopf ein zweites Mal.
    addEventListener('keyup', (e) => {
      if (e.code === 'Space') e.preventDefault();
    }, true);

    let noticeTimer = 0;
    function notify(text) {
      notice.textContent = text;
      notice.hidden = false;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => { notice.hidden = true; }, NOTICE_MS);
    }

    return {
      notify, button, focus, focusables, openPanel, closePanel, openDialog, animate, hud,
      closeDialog() {
        dialog = null;
        dialogLayer.replaceChildren();
      },
      get dialogOpen() { return dialog !== null; },
      /** Handys und alles Hochkante haben eine eigene Anordnung, sonst wächst die Schrift gebremst mit dem Fenster (1280×720 = 1). */
      layout(width, height) {
        const short = Math.min(width, height);
        const share = Math.min(width / 1280, height / 720);
        const isPortrait = height > width;
        const compact = short < COMPACT_BELOW || isPortrait;
        root.classList.toggle('compact', compact);
        root.classList.toggle('portrait', isPortrait);
        const zoom = compact
          ? Math.max(0.85, Math.min(1.2, short / 360), Math.min(1.7, short / 480))
          : Math.max(0.8, share > 1 ? 1 + (share - 1) * 0.7 : share);
        root.style.zoom = zoom;
        root.style.setProperty('--zoom', zoom);
      },
    };
  }

  BG.ui = { create, el, neighbour, DIRECTIONS };
})();
