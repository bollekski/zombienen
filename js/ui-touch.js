// Bedienung mit dem Finger: links ein schwebender Steuerknüppel, rechts die Knöpfe.
(() => {
  const BG = (globalThis.BG ??= {});
  const { el, icon } = BG.ui;

  const BUTTONS = [
    { name: 'sting', code: 'TouchSting', label: 'Stechen' },
    { name: 'pollen', code: 'TouchPollen', label: 'Pollen' },
    { name: 'dash', code: 'TouchDash', label: 'Ausweichen' },
    { name: 'ability1', code: 'TouchAbility1', label: '' },
    { name: 'ability2', code: 'TouchAbility2', label: '' },
    { name: 'interact', code: 'TouchInteract', label: 'Ansprechen' },
  ];
  // Weg des Daumens bis zum vollen Ausschlag und der Teil davon, der noch als Ruhe gilt, in CSS-Pixeln
  const STICK_REACH = 48;
  const STICK_REST = 7;

  function createTouch(root, { input, canvas, onPause }) {
    const nodes = {};
    for (const { name, code, label } of BUTTONS) {
      nodes[name] = el('div', 'touch-button ' + name, el('i', 'cooldown'), el('span', 'symbol'), el('span', 'label', label));
      nodes[name].dataset.code = code;
      nodes[name].setAttribute('role', 'button');
      if (label) nodes[name].querySelector('.symbol').append(icon(name));
    }
    const pause = el('div', 'touch-button pause', icon('pause'));
    pause.setAttribute('role', 'button');
    pause.setAttribute('aria-label', 'Pause');
    const knob = el('div', 'knob');
    const stick = el('div', 'stick', knob);
    root.append(stick, pause, ...Object.values(nodes));

    // Je Finger entweder ein Knopf { node } oder der Steuerknüppel { x, y }, das ist seine Mitte.
    const fingers = new Map();
    let playing = false;

    const stickFinger = () => [...fingers.values()].find((finger) => !finger.node);

    function placeStick({ x, y }, dx, dy) {
      stick.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    }

    // Zieht der Daumen über den Rand hinaus, wandert die Mitte mit. So wendet Nela sofort.
    function steer(finger, x, y) {
      const gap = Math.hypot(x - finger.x, y - finger.y);
      if (gap > STICK_REACH) {
        const over = (gap - STICK_REACH) / gap;
        finger.x += (x - finger.x) * over;
        finger.y += (y - finger.y) * over;
      }
      const dx = x - finger.x;
      const dy = y - finger.y;
      placeStick(finger, dx, dy);
      if (gap < STICK_REST) input.setStick(0, 0);
      else input.setStick(dx / STICK_REACH, dy / STICK_REACH);
    }

    function pressButton(e, node) {
      fingers.set(e.pointerId, { node });
      node.classList.add('down');
      input.press(node.dataset.code);
    }

    function startStick(e) {
      const finger = { x: e.clientX, y: e.clientY };
      fingers.set(e.pointerId, finger);
      stick.classList.add('held');
      steer(finger, e.clientX, e.clientY);
    }

    addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      // Der Steuerknüppel zählt auch während Dialog und Kamerafahrt: Wer den Daumen schon auflegt, fliegt danach sofort los.
      if (e.target === canvas && e.clientX < innerWidth / 2 && !stickFinger()) return startStick(e);
      if (!playing) return;
      if (pause.contains(e.target)) {
        e.preventDefault();
        return onPause();
      }
      const node = e.target.closest?.('[data-code]');
      if (node) pressButton(e, node);
    });
    addEventListener('pointermove', (e) => {
      const finger = fingers.get(e.pointerId);
      if (finger && !finger.node) steer(finger, e.clientX, e.clientY);
    });

    function lift(e) {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      fingers.delete(e.pointerId);
      letGo(finger);
    }
    function letGo(finger) {
      if (finger.node) {
        finger.node.classList.remove('down');
        input.release(finger.node.dataset.code);
      } else {
        stick.classList.remove('held');
        input.setStick(0, 0);
      }
    }
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, lift, true);
    // Safari vergrößert die Seite sonst trotz allem mit zwei Fingern.
    addEventListener('gesturestart', (e) => e.preventDefault());

    function cool(node, share) {
      const left = Math.round(Math.max(0, Math.min(1, share)) * 100);
      if (node.dataset.left === String(left)) return;
      node.dataset.left = left;
      node.style.setProperty('--left', left + '%');
    }

    function showAbility(node, ability) {
      node.hidden = !ability;
      if (!ability) return;
      if (node.dataset.ability !== ability.id) {
        node.dataset.ability = ability.id;
        node.querySelector('.symbol').replaceChildren(icon(ability.id));
        node.querySelector('.label').textContent = BG.skills.tree.find(({ id }) => id === ability.id).short;
      }
      cool(node, ability.cd / ability.cdMax);
    }

    root.hidden = true;
    return {
      /** Je Bild. active: Nela fliegt gerade; nur dann wirken die Knöpfe. */
      update(world, active) {
        playing = active;
        root.hidden = !active || input.mode !== 'touch';
        if (root.hidden) return;
        const p = world.player;
        cool(nodes.dash, p.dashCd / p.dashCdMax);
        nodes.pollen.classList.toggle('empty', p.pollen < BG.config.pollen.cost);
        showAbility(nodes.ability1, p.abilities[0]);
        showAbility(nodes.ability2, p.abilities[1]);
        const target = world.interactTarget;
        nodes.interact.hidden = !target || target.kind === 'exit';
        const label = nodes.interact.querySelector('.label');
        const text = target?.kind === 'letter' ? 'Lesen' : 'Ansprechen';
        if (label.textContent !== text) label.textContent = text;
      },
      /** Lässt alle Finger los, etwa wenn das Fenster den Fokus verliert. */
      release() {
        for (const finger of fingers.values()) letGo(finger);
        fingers.clear();
      },
    };
  }

  Object.assign(BG.ui, { createTouch });
})();
