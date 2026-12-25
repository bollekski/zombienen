// Tafeln des Spiels als Beschreibung für ui.openPanel. Was die Knöpfe tun, reicht main.js herein.
(() => {
  const BG = (globalThis.BG ??= {});
  const { el, icon } = BG.ui;

  const clockText = (seconds) => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0') + '\xa0min';
  const table = (rows) => el('dl', 'keys', ...rows.flatMap(([what, value]) => [el('dt', '', what), el('dd', '', String(value))]));
  const pointsText = (count) => (count === 1 ? 'Ein Punkt' : count + ' Punkte');
  const skillNamed = (id) => BG.skills.tree.find((skill) => skill.id === id);
  const capitalized = (name) => name[0].toUpperCase() + name.slice(1);

  /** Beschriftung des Skilltree-Knopfs mit den freien Punkten. */
  function skillsButton(save, action) {
    const { free } = BG.progress.points(save);
    const buyable = BG.skills.tree.some(({ id }) => BG.progress.skillState(save, id).buyable);
    return { id: 'skills', label: free > 0 ? 'Skilltree (' + free + ')' : 'Skilltree', action, className: buyable ? 'inviting' : '' };
  }

  /** Ein Satz, solange Nela etwas lernen könnte. Ungenutzte Punkte rächen sich spätestens gegen Ende der Lichtung. */
  function pointsAdvice(save) {
    const canLearn = BG.skills.tree.some(({ id }) => BG.progress.skillState(save, id).buyable);
    return canLearn ? [el('p', 'advice', pointsText(BG.progress.points(save).free) + ' frei für den Skilltree')] : [];
  }

  function titleLine(save) {
    if (save.chapter === 'finished') return 'Ein heiles Nest, zwei beste Freundinnen und ein Wald voller Gäste';
    if (BG.progress.hasReached(save, 'worlds')) return 'Ein heiles Nest, zwei Freundinnen und ein Wald, der noch Hilfe braucht';
    return 'Eine kleine Biene, ein kaputtes Nest und eine Wiese, die noch wachsen muss';
  }

  function title({ save, warning, actions }) {
    const buttons = [{ id: 'new', label: 'Neues Spiel', action: actions.newGame }];
    if (save.chapter !== 'prologue') buttons.unshift({ id: 'continue', label: 'Weiterspielen', action: actions.resume });
    buttons.push({ id: 'controls', label: 'Steuerung', action: actions.controls }, { id: 'sound', label: 'Ton', action: actions.sound });
    return {
      title: 'Zombienen',
      subtitle: titleLine(save),
      body: [
        ...(warning ? [el('p', 'warning', warning)] : []),
        el('p', 'turn-tip', 'Tipp: Quer gehalten siehst du mehr.'),
      ],
      buttons, className: 'title',
    };
  }

  function overwrite({ actions }) {
    return {
      title: 'Neu anfangen?',
      body: [el('p', '', 'Dein bisheriger Spielstand wird überschrieben.')],
      buttons: [{ id: 'back', label: 'Zurück', action: actions.back }, { id: 'overwrite', label: 'Überschreiben', action: actions.start }],
      onEscape: actions.back,
    };
  }

  function brokenSave({ reason, actions }) {
    return {
      title: 'Der Spielstand ist unlesbar',
      body: [el('p', '', 'Grund: ' + reason), el('p', '', 'Du kannst neu anfangen. Der alte Spielstand wird dabei gelöscht.')],
      buttons: [{ id: 'reset', label: 'Neu anfangen', action: actions.reset }],
    };
  }

  const KEY_ROWS = [
    ['Fliegen', 'WASD oder Pfeiltasten'], ['Zielen', 'Maus, sonst Flugrichtung'], ['Stechen', 'Linksklick oder Leertaste, gedrückt halten'],
    ['Pollenstaub', 'Rechtsklick oder Q'], ['Ausweichen', 'Shift, sobald es am Boden rot aufleuchtet'], ['Techniken', 'R und F'],
    ['Ansprechen', 'E'], ['Pause', 'Esc oder P'],
  ];
  const TOUCH_ROWS = [
    ['Fliegen', 'Daumen links auflegen und ziehen'], ['Stechen', 'Knopf rechts, gedrückt halten'],
    ['Pollenstaub', 'Knopf „Pollen“'], ['Ausweichen', 'Knopf, sobald es am Boden rot aufleuchtet'],
    ['Techniken', 'Zwei Knöpfe, sobald du welche gelernt hast'], ['Zielen', 'Macht Nela selbst'],
  ];

  function controls({ touch, back }) {
    return {
      title: 'Steuerung',
      body: [
        table(touch ? TOUCH_ROWS : KEY_ROWS),
        el('p', '', 'Stich die Zombies, bis sie gelähmt sind, dann bestäube sie. Pollen lädst du an Blumen nach.'),
      ],
      buttons: [{ id: 'back', label: 'Zurück', action: back }],
      onEscape: back,
    };
  }

  /** change(patch) übernimmt neue Einstellungen. */
  function sound({ settings, change, reopen, back }) {
    const slider = el('input', 'honey-slider');
    Object.assign(slider, { type: 'range', min: 0, max: 100, step: 10 });
    slider.value = Math.round(settings.volume * 100);
    const value = el('span', '', slider.value + ' %');
    slider.addEventListener('input', () => {
      change({ volume: slider.value / 100 });
      value.textContent = slider.value + ' %';
    });
    return {
      title: 'Ton',
      body: [el('label', 'volume', el('span', '', 'Lautstärke'), slider, value)],
      buttons: [
        { id: 'mute', label: settings.muted ? 'Ton ist aus' : 'Ton ist an', action: () => { change({ muted: !settings.muted }); reopen(); } },
        { id: 'back', label: 'Zurück', action: back },
      ],
      onEscape: back,
    };
  }

  function pause({ canRestart, gentle, leaveLabel, actions }) {
    const buttons = [{ id: 'resume', label: 'Weiter', action: actions.resume }];
    if (canRestart) buttons.push({ id: 'restart', label: 'Level neu starten', action: actions.restart });
    buttons.push({ id: 'sound', label: 'Ton', action: actions.sound }, { id: 'controls', label: 'Steuerung', action: actions.controls });
    if (gentle !== null) buttons.push({ id: 'gentle', label: 'Sanfter Flug: ' + (gentle ? 'an' : 'aus'), action: actions.toggleGentle });
    buttons.push({ id: 'leave', label: leaveLabel, action: actions.leave });
    return { title: 'Pause', buttons, className: 'pause', onEscape: actions.resume };
  }

  /* ---------- Ergebnis eines Levels ---------- */

  function gainLines({ pointsGained, newTechniques }) {
    return [
      ...(pointsGained > 0 ? [el('p', 'gain', '+ ' + pointsText(pointsGained) + ' für den Skilltree')] : []),
      ...newTechniques.map((id) => el('div', 'taught', el('span', 'hex', icon(id)), el('p', '', el('strong', '', 'Neue Technik: ' + skillNamed(id).name), el('br'), BG.story.teach[id]))),
    ];
  }

  function missedEnvoy(save, level) {
    if (!level.npc || save.giftsTaken.includes(level.npc.name)) return [];
    return [el('p', '', capitalized(level.npc.name) + ' hätte dir hier noch etwas geschenkt. Ein zweiter Besuch lohnt sich.')];
  }

  /** outcome: Ergebnis aus finishLevel in main.js. next: { id, label, action } führt die Geschichte weiter. */
  function victory({ save, outcome, next, actions }) {
    const { level, rescued, seconds, worldFreed } = outcome;
    const world = BG.worlds.find(({ id }) => id === level.world);
    const kind = level.world === 'clearing' ? 'Bienen' : 'Insekten';
    return {
      title: worldFreed ? world.name + ' ist frei!' : 'Level geschafft!',
      subtitle: level.name,
      body: [
        el('p', '', rescued + ' ' + kind + ' schlafen jetzt als Pflanzen. Zeit: ' + clockText(seconds) + '.'),
        ...gainLines(outcome),
        ...missedEnvoy(save, level),
      ],
      buttons: [next, skillsButton(save, actions.skills), { id: 'again', label: 'Noch einmal', action: actions.again }],
      className: 'result',
    };
  }

  const LOSS_TIP = {
    keys: 'Tipp: Leuchtet es am Boden rot auf, kommt gleich ein Angriff. Flieg heraus oder drück Shift.',
    touch: 'Tipp: Leuchtet es am Boden rot auf, kommt gleich ein Angriff. Flieg heraus oder tipp auf „Ausweichen“.',
  };

  function defeat({ save, outcome, mode, offerGentle, actions }) {
    const buttons = [{ id: 'retry', label: 'Noch einmal', action: actions.again }];
    if (offerGentle) buttons.push({ id: 'gentle', label: 'Sanfter Flug (weniger Schaden)', action: actions.gentle });
    buttons.push(skillsButton(save, actions.skills), { id: 'toMap', label: 'Zur Karte', action: actions.leave });
    return {
      title: 'Nela braucht eine Verschnaufpause',
      subtitle: 'Nichts ist verloren. Die Zombies warten geduldig.',
      body: [
        ...gainLines(outcome),
        el('p', '', LOSS_TIP[mode]),
        ...pointsAdvice(save),
        ...(offerGentle ? [el('p', '', 'Zweimal hart gelandet? Der sanfte Flug halbiert den Schaden und lässt sich in der Pause wieder abschalten.')] : []),
      ],
      buttons, className: 'result',
    };
  }

  function credits({ save, actions }) {
    const { stats, freedWorlds } = save;
    const names = freedWorlds.map((id) => BG.worlds.find((world) => world.id === id).name);
    return {
      title: 'Ende',
      subtitle: 'Nela und Juna, beste Freundinnen. Und der ganze Wald ist wieder wach.',
      body: [
        table([
          ['Zombies in Pflanzen verwandelt', stats.transformed], ['davon von Juna', stats.helperTransformed],
          ['Stiche', stats.stings], ['Flugzeit', clockText(stats.time)],
          ['Verschnaufpausen', Object.values(stats.defeats).reduce((sum, n) => sum + n, 0)],
          ['Euer Weg', names.join(', ')],
        ]),
        el('p', '', 'Danke fürs Mitfliegen.'),
      ],
      buttons: [{ id: 'toTitle', label: 'Zum Titel', action: actions.toTitle }],
      className: 'credits',
    };
  }

  Object.assign(BG.ui, {
    skillsButton, pointsAdvice,
    panels: { title, overwrite, brokenSave, controls, sound, pause, victory, defeat, credits },
  });
})();
