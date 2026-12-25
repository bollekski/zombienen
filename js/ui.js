// DOM-Oberfläche: Tafeln, Dialoge, Anzeige im Spiel und die Karte. Den Ablauf steuert main.js.
(() => {
  const BG = (globalThis.BG ??= {});

  // Verhindert, dass eine im Kampf gehämmerte Taste eine frisch geöffnete Tafel sofort wegklickt.
  const GUARD_MS = 300;
  const PREV = ['ArrowUp', 'KeyW', 'ArrowLeft', 'KeyA'];
  const NEXT = ['ArrowDown', 'KeyS', 'ArrowRight', 'KeyD'];
  const CONFIRM = ['Enter', 'NumpadEnter', 'Space', 'KeyE'];
  const MENU_KEYS = [...PREV, ...NEXT, ...CONFIRM, 'Escape', 'KeyP'];
  const NOTICE_MS = 9000;

  function el(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  // Brustbild: Kopf mit Fühlern oben, der Hinterleib verschwindet unter dem Rand.
  function drawPortrait(g, look, t) {
    const scale = 5.2;
    const isQueen = look === 'queen';
    // Von oben gesehen verdeckt die Krone der Königin ihre Augen. Im Porträt sitzt sie deshalb auf dem Kopf.
    BG.art.drawBee(g, {
      x: 110, y: 118 + 17 * scale, angle: -Math.PI / 2, scale,
      look: isQueen ? 'nela' : look, wingT: t, overlay: false, shadow: false,
    });
    if (isQueen) drawCrown(g, 110, 106 + Math.sin(t * 5 + 5.5) * 1.6 * scale);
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
    const hud = createHud();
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
    const focusables = () => [...topNode().querySelectorAll('button, input')];

    function focus(node) {
      if (node && node !== document.activeElement) node.focus({ preventScroll: true });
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
      const node = e.target.closest('button');
      if (node && node !== document.activeElement) {
        focus(node);
        sound('menuMove');
      }
    });
    root.addEventListener('click', (e) => {
      if (e.target.closest('button')) sound('menuSelect');
    });

    /* ---------- Tafeln ---------- */

    function closePanel() {
      panelLayer.replaceChildren();
      panel = null;
    }

    /** onKey(code) darf Tasten vor der Fokussteuerung übernehmen, onEscape reagiert auf Esc. */
    function openPanel({ title, subtitle, body = [], buttons = [], className = '', onKey, onEscape }) {
      closePanel();
      const box = el('section', 'panel ' + className);
      if (title) box.append(el('h1', '', title));
      if (subtitle) box.append(el('p', 'subtitle', subtitle));
      box.append(...body);
      box.append(el('div', 'buttons', ...buttons.map((b) => button(b.label, b.action, b))));
      panelLayer.append(box);
      panel = { box, onKey, onEscape };
      openedAt = performance.now();
      focus(box.querySelector('button, input'));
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
      portrait.width = portrait.height = 220;
      const next = button('Weiter', (e) => { e.stopPropagation(); advance(); }, { className: 'next' });
      const box = el('section', 'dialog' + (top ? ' top' : ''), portrait,
        el('div', 'speech', el('h2', 'speaker'), el('p', 'text'), el('div', 'choices')),
        next, el('p', 'skip', 'Leertaste: weiter · Esc: überspringen'));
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
      if (slider && ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) return;
      e.preventDefault();
      if (e.code === 'Escape' || (e.code === 'KeyP' && !dialog)) {
        if (e.repeat) return;
        if (dialog) skip();
        else panel.onEscape?.();
      } else if (!dialog && panel.onKey?.(e.code)) {
        return;
      } else if (PREV.includes(e.code)) {
        moveFocus(-1);
      } else if (NEXT.includes(e.code)) {
        moveFocus(1);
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
      notify, el, openPanel, closePanel, openDialog, animate, hud,
      closeDialog() {
        dialog = null;
        dialogLayer.replaceChildren();
      },
      get dialogOpen() { return dialog !== null; },
      /** share: Fenstergröße im Verhältnis zu 1280×720. Schrift wächst gebremst mit, damit sie überall lesbar bleibt. */
      setScale(share) {
        root.style.zoom = Math.max(0.7, share > 1 ? 1 + (share - 1) * 0.7 : share);
      },
    };
  }

  /* ---------- Anzeige im Spiel ---------- */

  function createHud() {
    const hearts = el('div', 'hearts');
    const pollen = el('i');
    const dash = el('i');
    const junaBar = el('i');
    const junaName = el('span', '', 'Juna');
    const juna = el('div', 'gauge juna', junaName, el('b', 'bar', junaBar));
    const status = el('div', 'card status', hearts,
      el('div', 'gauge pollen', el('span', '', 'Pollen'), el('b', 'bar', pollen)),
      el('div', 'gauge dash', el('span', '', 'Ausweichen'), el('b', 'bar', dash)),
      juna);
    const count = el('strong');
    const place = el('span');
    const goal = el('div', 'card goal', count, place);
    const hint = el('div', 'hint');
    const toast = el('div', 'toast');
    const node = el('div', 'hud', status, goal, toast, hint);
    node.hidden = true;
    let toastTimer = 0;
    let heartKey = '';
    const cards = [status, goal, hint, toast];

    // Fliegt Nela unter eine Tafel, wird die Tafel durchscheinend.
    function fadeOver({ x, y }) {
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        const covers = x > box.left - 40 && x < box.right + 40 && y > box.top - 40 && y < box.bottom + 40;
        card.classList.toggle('faded', covers);
      }
    }

    const setText = (target, text) => {
      if (target.textContent !== text) target.textContent = text;
    };
    const setFill = (target, share) => {
      const width = Math.round(Math.max(0, Math.min(1, share)) * 100) + '%';
      if (target.style.width !== width) target.style.width = width;
    };

    function updateHearts(hp, maxHp) {
      const key = hp + '/' + maxHp;
      if (key === heartKey) return;
      heartKey = key;
      hearts.replaceChildren(...Array.from({ length: maxHp }, (_, i) => {
        const fill = el('i');
        setFill(fill, hp - i);
        return el('span', 'heart', fill);
      }));
    }

    return {
      node,
      /** playerAt: Nelas Bildschirmposition in CSS-Pixeln. */
      update(world, { title, hintText, playerAt, dt }) {
        const p = world.player;
        updateHearts(p.hp, p.maxHp);
        setFill(pollen, p.pollen / p.maxPollen);
        pollen.parentElement.classList.toggle('empty', p.pollen < BG.config.pollen.cost);
        setFill(dash, 1 - p.dashCd / p.dashCdMax);
        const h = world.helper;
        juna.hidden = !h;
        if (h) {
          setText(junaName, h.state === 'dazed' ? 'Benommen' : 'Juna');
          setFill(junaBar, h.state === 'dazed' ? h.stateT : h.hp / h.maxHp);
        }
        const level = world.kind === 'level';
        setText(count, level ? 'Zombies ' + world.zombiesLeft + ' / ' + world.zombiesTotal : '');
        setText(place, title);
        setText(hint, hintText);
        hint.hidden = !hintText;
        toastTimer -= dt;
        toast.hidden = toastTimer <= 0;
        fadeOver(playerAt);
      },
      say(text, seconds = 3) {
        toast.textContent = text;
        toastTimer = seconds;
      },
      clearToast() { toastTimer = 0; },
      show(visible) { node.hidden = !visible; },
    };
  }

  /* ---------- Karte ---------- */

  // Positionen: 'nest' oder Stationsnummer 0..9.
  function createMap() {
    const stations = (w, h) => BG.art.mapStations(w, h);
    const angleOf = (i) => Math.PI / 2 + ((i + 0.5) / 10) * Math.PI * 2;

    function spot(at, w, h) {
      return at === 'nest' ? { x: w / 2, y: h / 2 } : stations(w, h)[at];
    }

    // Zwischen Stationen fliegt Nela auf dem Rundweg, vom und zum Nest geradewegs.
    function between(from, to, k, w, h) {
      if (from === 'nest' || to === 'nest') {
        const a = spot(from, w, h);
        const b = spot(to, w, h);
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
      const a = angleOf(from) + (angleOf(to) - angleOf(from)) * k;
      return { x: w / 2 + Math.cos(a) * w * 0.34, y: h / 2 + Math.sin(a) * h * 0.34 };
    }

    function drawBees(g, pos, heading, t, scale, withJuna) {
      if (withJuna) {
        // Schräg hinter Nela, damit sich die beiden nicht verdecken.
        const behind = heading + 2.2;
        BG.art.drawBee(g, { x: pos.x + Math.cos(behind) * 66 * scale, y: pos.y + Math.sin(behind) * 66 * scale, angle: heading, scale: 1.05 * scale, look: 'juna', wingT: t + 0.4, overlay: false });
      }
      BG.art.drawBee(g, { x: pos.x, y: pos.y, angle: heading, scale: 1.25 * scale, look: 'nela', wingT: t, overlay: false });
    }

    return {
      /** flight: { from, to, k, awakening }; awakening zählt beim Heimflug die Sekunden seit dem Aufblühen, sonst null. */
      draw(g, w, h, t, { progress, rebuilt, cursor, at, flight, withJuna }) {
        BG.art.drawMapBackdrop(g, w, h, progress, rebuilt);
        if (flight && flight.awakening !== null) BG.art.drawAwakening(g, w, h, flight.awakening);
        const scale = Math.min(w, h) / 720;
        if (cursor !== null) {
          const c = spot(cursor, w, h);
          g.strokeStyle = '#fff8d0';
          g.lineWidth = 4;
          g.setLineDash([10, 8]);
          g.lineDashOffset = -t * 24;
          g.beginPath();
          g.arc(c.x, c.y, (cursor === 'nest' ? 74 : 38) * scale, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }
        let pos = spot(at, w, h);
        pos = { x: pos.x, y: pos.y - 34 * scale };
        let heading = -Math.PI / 2;
        if (flight) {
          const ease = (k) => k * k * (3 - 2 * k);
          pos = between(flight.from, flight.to, ease(flight.k), w, h);
          const ahead = between(flight.from, flight.to, Math.min(1, ease(flight.k) + 0.02), w, h);
          if (ahead.x !== pos.x || ahead.y !== pos.y) heading = Math.atan2(ahead.y - pos.y, ahead.x - pos.x);
        }
        drawBees(g, pos, heading, t, scale, withJuna);
      },
      /** Liefert 'nest', eine Stationsnummer oder null. */
      pick(x, y, w, h) {
        const reach = Math.min(w, h) / 720;
        const hit = stations(w, h).findIndex((s) => Math.hypot(s.x - x, s.y - y) < 44 * reach);
        if (hit >= 0) return hit;
        return Math.hypot(w / 2 - x, h / 2 - 40 * reach - y) < 90 * reach ? 'nest' : null;
      },
    };
  }

  BG.ui = { create, createMap };
})();
