// Anzeige im Spiel: Herzen, Vorräte, Techniken, Zähler, Hinweise und kurze Meldungen.
(() => {
  const BG = (globalThis.BG ??= {});
  const { el, icon } = BG.ui;

  const ABILITY_KEYS = ['R', 'F'];

  const setText = (target, text) => {
    if (target.textContent !== text) target.textContent = text;
  };
  const setFill = (target, share) => {
    const width = Math.round(Math.max(0, Math.min(1, share)) * 100) + '%';
    if (target.style.width !== width) target.style.width = width;
  };

  function gauge(name, label) {
    const fill = el('i');
    const text = el('span', '', label);
    return { node: el('div', 'gauge ' + name, text, el('b', 'bar', fill)), fill, text };
  }

  function createHud() {
    const hearts = el('div', 'hearts');
    const pollen = gauge('pollen', 'Pollen');
    const dash = gauge('dash for-keys', 'Ausweichen');
    const juna = gauge('juna', 'Juna');
    const abilities = el('div', 'abilities for-keys');
    const status = el('div', 'card status', hearts, pollen.node, dash.node, juna.node, abilities);
    const count = el('strong');
    const place = el('span');
    const goal = el('div', 'card goal', count, place);
    const hint = el('div', 'hint');
    const toast = el('div', 'toast');
    const node = el('div', 'hud', status, goal, toast, hint);
    node.hidden = true;
    const cards = [status, goal, hint, toast];
    let toastTimer = 0;
    let heartKey = '';
    let abilityKey = '';
    let abilityFills = [];

    // Fliegt Nela unter eine Tafel, wird die Tafel durchscheinend.
    function fadeOver({ x, y }) {
      for (const card of cards) {
        const box = card.getBoundingClientRect();
        const covers = x > box.left - 40 && x < box.right + 40 && y > box.top - 40 && y < box.bottom + 40;
        card.classList.toggle('faded', covers);
      }
    }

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

    function updateAbilities(list) {
      const key = list.map((ability) => ability?.id).join('|');
      if (key !== abilityKey) {
        abilityKey = key;
        abilityFills = list.map(() => el('i'));
        abilities.replaceChildren(...list.flatMap((ability, i) => (ability
          ? [el('div', 'ability', el('kbd', '', ABILITY_KEYS[i]), icon(ability.id), el('b', 'bar', abilityFills[i]))]
          : [])));
      }
      list.forEach((ability, i) => {
        if (ability) setFill(abilityFills[i], 1 - ability.cd / ability.cdMax);
      });
    }

    function updateJuna(helper) {
      juna.node.hidden = !helper;
      if (!helper) return;
      const dazed = helper.state === 'dazed';
      setText(juna.text, dazed ? 'Benommen' : 'Juna');
      setFill(juna.fill, dazed ? helper.stateT : helper.hp / helper.maxHp);
    }

    return {
      node,
      /** playerAt: Nelas Bildschirmposition in CSS-Pixeln. */
      update(world, { title, hintText, playerAt, dt }) {
        const p = world.player;
        updateHearts(p.hp, p.maxHp);
        setFill(pollen.fill, p.pollen / p.maxPollen);
        pollen.node.classList.toggle('empty', p.pollen < BG.config.pollen.cost);
        setFill(dash.fill, 1 - p.dashCd / p.dashCdMax);
        updateJuna(world.helper);
        updateAbilities(p.abilities);
        setText(count, world.kind === 'level' ? 'Zombies ' + world.zombiesLeft + ' / ' + world.zombiesTotal : '');
        setText(place, title);
        setText(hint, hintText);
        hint.hidden = !hintText;
        toastTimer -= dt;
        toast.hidden = toastTimer <= 0;
        // Auf Handys teilen sich beide den Platz oben in der Mitte.
        hint.classList.toggle('waiting', !toast.hidden);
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

  Object.assign(BG.ui, { createHud });
})();
