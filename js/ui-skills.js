// Der Skilltree: Waben je Zweig, dazu eine Ecke mit Wirkung, Kosten und Knöpfen für den gewählten Skill.
(() => {
  const BG = (globalThis.BG ??= {});
  const { el, icon, neighbour, DIRECTIONS } = BG.ui;

  // Platz im Zweig: [Spalte 0..1, Reihe]. Auf Handys im Querformat liegt der Baum auf der Seite, dann tauschen beide.
  const PLACES = {
    stingPower: [0.5, 0], stingReach: [0, 1], stingSpeed: [1, 1], paralysis: [0, 2],
    wingSpeed: [0.5, 0], dashCooldown: [0, 1], stormWings: [1, 1], dashShield: [0, 2],
    honeyHeart: [0, 0], pollenBag: [1, 0], waxArmor: [0, 1], pollenCloud: [1, 1],
    junaSting: [0, 0], junaPollen: [1, 0], junaHeart: [0.5, 1], junaRescue: [0.5, 2],
    ramSting: [0, 0], honeyShot: [1, 0], bloomBurst: [0, 1], beetleShell: [1, 1],
    dragonGlide: [0, 2], tripleSting: [1, 2], glowFlash: [0.5, 3],
  };
  // Die beiden Plätze für Techniken: auf dem Knopf und in der Kopfzeile
  const SLOT_NAMES = { keys: ['Taste R', 'Taste F'], touch: ['Platz 1', 'Platz 2'] };
  const SLOT_MARKS = { keys: ['R', 'F'], touch: ['1', '2'] };
  const SVG = 'http://www.w3.org/2000/svg';

  const skillOf = (id) => BG.skills.tree.find((skill) => skill.id === id);
  const pointsText = (count) => (count === 1 ? '1 Punkt' : count + ' Punkte');

  function placeOf(id) {
    if (!PLACES[id]) throw new Error('ui-skills.js: kein Platz für den Skill "' + id + '", in PLACES ergänzen');
    return PLACES[id];
  }

  // Verbindungen von einem Skill zu dem, den er voraussetzt. Einheiten: Spalten und Reihen.
  function drawLinks(skills, rows) {
    const links = skills.flatMap(({ id, requires }) => requires.map((from) => [placeOf(from), placeOf(id)]));
    const upright = links.map(([[a, b], [c, d]]) => 'M' + (a + 0.5) + ' ' + (b + 0.36) + 'L' + (c + 0.5) + ' ' + (d + 0.36));
    const lying = links.map(([[a, b], [c, d]]) => 'M' + (b + 0.5) + ' ' + (a + 0.36) + 'L' + (d + 0.5) + ' ' + (c + 0.36));
    return [['upright', upright, '0 0 2 ' + rows], ['lying', lying, '0 0 ' + rows + ' 2']].map(([name, lines, viewBox]) => {
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('class', 'links ' + name);
      svg.setAttribute('viewBox', viewBox);
      svg.setAttribute('preserveAspectRatio', 'none');
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', lines.join(''));
      svg.append(path);
      return svg;
    });
  }

  /**
   * ui, play: Oberfläche und Klang. getSave() liefert den Spielstand, changed() speichert ihn.
   * getMode(): 'keys' | 'touch'. open(back) zeigt den Baum, back() schließt ihn.
   */
  function createSkillTree({ ui, play, getSave, changed, getMode }) {
    let nodes = new Map();
    let selected = null;
    let box = null;
    let parts = null;
    let confirming = false;

    const stateOf = (id) => BG.progress.skillState(getSave(), id);

    function createNode(skill) {
      const [column, row] = placeOf(skill.id);
      const node = ui.button('', (e) => {
        // Klick und Finger wählen nur aus, die Bestätigungstaste lernt sofort.
        if (e.detail === 0) learn(skill.id);
        else select(skill.id);
      }, { className: 'skill' });
      node.dataset.skill = skill.id;
      node.style.setProperty('--column', column * 2 + 1);
      node.style.setProperty('--row', row + 1);
      node.append(el('span', 'cell', el('span', 'hex', icon(skill.id))), el('span', 'pips', ...skill.costs.map(() => el('i'))), el('span', 'name', skill.name));
      nodes.set(skill.id, node);
      return node;
    }

    function createBranch(branch) {
      const skills = BG.skills.tree.filter((skill) => skill.branch === branch.id);
      const rows = Math.max(...skills.map(({ id }) => placeOf(id)[1])) + 1;
      const grid = el('div', 'grid', ...drawLinks(skills, rows), ...skills.map(createNode));
      grid.style.setProperty('--rows', rows);
      const section = el('section', 'branch', el('h2', '', branch.name), grid);
      section.dataset.branch = branch.id;
      return section;
    }

    function createTab(branch) {
      const tab = ui.button(branch.name, () => select(BG.skills.tree.find((skill) => skill.branch === branch.id).id), { className: 'tab' });
      tab.dataset.branch = branch.id;
      return tab;
    }

    /* ---------- Handlungen ---------- */

    function select(id) {
      selected = id;
      confirming = false;
      refresh();
    }

    function learn(id) {
      selected = id;
      const { buyable } = stateOf(id);
      if (buyable) {
        BG.progress.buySkill(getSave(), id);
        changed();
        play('transformed');
      } else {
        play('pollenEmpty');
      }
      refresh();
    }

    function equip(slot, id) {
      BG.progress.equip(getSave(), slot, id);
      changed();
      play('pickup');
      refresh();
    }

    // Der erste Druck fragt nach, der zweite verteilt um.
    function respec() {
      confirming = !confirming;
      if (!confirming) {
        BG.progress.respec(getSave());
        changed();
        play('exitOpened');
      }
      refresh();
    }

    /* ---------- Anzeige ---------- */

    function refreshNode(id, node) {
      const { rank, maxRank, buyable, reason } = stateOf(id);
      node.classList.toggle('learned', rank > 0);
      node.classList.toggle('full', rank === maxRank);
      node.classList.toggle('buyable', buyable);
      node.classList.toggle('selected', id === selected);
      [...node.querySelectorAll('.pips i')].forEach((pip, i) => pip.classList.toggle('on', i < rank));
      node.setAttribute('aria-label', skillOf(id).name + ', Rang ' + rank + ' von ' + maxRank + (reason ? '. ' + reason : ', lernbar'));
    }

    function equipButtons(id) {
      const { equipped } = getSave();
      return SLOT_NAMES[getMode()].map((name, slot) => {
        const isOn = equipped[slot] === id;
        const node = ui.button((isOn ? '✓ ' : '') + name, () => equip(slot, isOn ? null : id), { id: 'slot' + slot, className: isOn ? 'on' : '' });
        node.setAttribute('aria-label', isOn ? 'Von ' + name + ' ablegen' : 'Auf ' + name + ' legen');
        return node;
      });
    }

    function costText({ cost, reason }) {
      if (cost === null) return reason;
      return 'Nächster Rang: ' + pointsText(cost) + '.' + (reason ? ' ' + reason : '');
    }

    function detail(id) {
      const skill = skillOf(id);
      const state = stateOf(id);
      const isTechnique = skill.branch === 'technique';
      const learned = state.rank > 0;
      const actions = [
        ...(state.buyable ? [ui.button('Lernen (' + pointsText(state.cost) + ')', () => learn(id), { id: 'learn' })] : []),
        ...(isTechnique && learned ? [el('div', 'slots', ...equipButtons(id))] : []),
      ];
      return [
        el('div', 'about',
          el('h2', '', skill.name, el('small', '', ' Rang ' + state.rank + ' von ' + state.maxRank)),
          el('p', '', skill.text),
          ...(isTechnique && learned ? [el('p', 'teach', BG.story.teach[id])] : []),
          el('p', state.buyable ? 'cost' : 'cost locked', costText(state))),
        el('div', 'actions', ...actions),
      ];
    }

    function loadout() {
      const { equipped } = getSave();
      return SLOT_MARKS[getMode()].map((mark, slot) => mark + ': ' + (equipped[slot] ? skillOf(equipped[slot]).name : 'frei')).join(' · ');
    }

    function refresh() {
      const save = getSave();
      const { free, spent } = BG.progress.points(save);
      const branch = skillOf(selected).branch;
      const focusedId = parts.detail.contains(document.activeElement) ? document.activeElement.dataset.id : null;
      parts.points.textContent = free === 1 ? '1 freier Punkt' : free + ' freie Punkte';
      parts.loadout.textContent = loadout();
      parts.loadout.hidden = !BG.skills.tree.some(({ id, branch: owner }) => owner === 'technique' && save.skills[id]);
      parts.respec.textContent = confirming ? 'Wirklich alles neu verteilen?' : 'Umverteilen';
      parts.respec.hidden = spent === 0;
      for (const [id, node] of nodes) refreshNode(id, node);
      for (const part of box.querySelectorAll('[data-branch]')) part.classList.toggle('active', part.dataset.branch === branch);
      parts.detail.replaceChildren(...detail(selected));
      if (focusedId || !box.contains(document.activeElement) || document.activeElement.offsetParent === null) {
        ui.focus(parts.detail.querySelector('[data-id=' + (focusedId ?? 'none') + ']') ?? nodes.get(selected));
      }
    }

    // Pfeiltasten springen zur nächsten Wabe in dieser Richtung und wählen sie gleich aus.
    function onKey(code) {
      const direction = DIRECTIONS[code];
      if (!direction) return false;
      const centerOf = (node) => {
        const rect = node.getBoundingClientRect();
        return { node, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      };
      const spots = ui.focusables().map(centerOf);
      const next = neighbour(spots.filter(({ node }) => node !== document.activeElement), centerOf(document.activeElement), direction);
      if (!next) return true;
      ui.focus(next.node);
      play('menuMove');
      if (next.node.dataset.skill) select(next.node.dataset.skill);
      return true;
    }

    function firstChoice() {
      const buyable = BG.skills.tree.find(({ id }) => stateOf(id).buyable);
      return selected ?? (buyable ?? BG.skills.tree[0]).id;
    }

    function open(back) {
      nodes = new Map();
      confirming = false;
      parts = {
        points: el('strong', 'points'), loadout: el('p', 'loadout'), detail: el('aside', 'detail'),
        respec: ui.button('Umverteilen', respec, { id: 'respec', className: 'small' }),
      };
      const close = ui.button('Fertig', back, { id: 'back', className: 'small' });
      box = ui.openPanel({
        className: 'skills',
        body: [
          el('header', '', el('h1', '', 'Skilltree'), parts.points, parts.loadout, parts.respec, close),
          el('nav', 'tabs', ...BG.skills.branches.map(createTab)),
          el('div', 'tree', ...BG.skills.branches.map(createBranch)),
          parts.detail,
        ],
        onKey, onEscape: back,
      });
      selected = firstChoice();
      refresh();
      ui.focus(nodes.get(selected));
    }

    return { open };
  }

  Object.assign(BG.ui, { createSkillTree });
})();
