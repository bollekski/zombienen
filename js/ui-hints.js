// Welcher Hinweis gerade hilft. Er nennt Tasten oder die Knöpfe für den Finger, je nachdem, womit gespielt wird.
(() => {
  const BG = (globalThis.BG ??= {});

  const CONTROLS = {
    keys: {
      fly: 'mit WASD oder den Pfeiltasten', sting: 'Halte Linksklick oder Leertaste gedrückt', pollen: 'Rechtsklick oder Q',
      dash: 'drück Shift', dashes: 'Shift weicht aus', talk: ' (E)', press: 'drück E',
    },
    touch: {
      fly: 'mit dem linken Daumen', sting: 'Halte „Stechen“ gedrückt', pollen: '„Pollen“',
      dash: 'tipp auf „Ausweichen“', dashes: '„Ausweichen“ bringt dich weg', talk: '', press: 'tipp auf „Ansprechen“',
    },
  };
  const JUNA_STEP = 4;
  // Endgegner: Name im Satz und das Fürwort dazu. Jeder muss dreimal gelähmt und bestäubt werden.
  const BOSSES = {
    queen: ['Die Königin', 'sie'], stagKing: ['Der Hirschkönig', 'ihn'], dragonMother: ['Die Libellenmutter', 'sie'],
    waspQueen: ['Die Wespenkönigin', 'sie'], moonMoth: ['Die Mondmotte', 'sie'],
  };
  const ROUNDS = ['dreimal', 'zweimal', 'einmal'];
  const BOSS_NEAR = 300;

  function bossHint(world) {
    const boss = world.zombies.find((z) => z.boss);
    if (!boss) return '';
    if (!BOSSES[boss.type]) throw new Error('ui-hints.js: kein Name für den Endgegner "' + boss.type + '", in BOSSES ergänzen');
    const [name, pronoun] = BOSSES[boss.type];
    if (!boss.dormant) return name + ' ist wach. Lähme und bestäube ' + pronoun + ' noch ' + ROUNDS[boss.phase - 1] + '.';
    const near = Math.hypot(boss.x - world.player.x, boss.y - world.player.y) < BOSS_NEAR;
    return near ? name + ' schläft im Harz und erwacht erst, wenn alle anderen blühen.' : '';
  }

  function ruinHint(world, say) {
    if (world.exit.open) return 'Der Ausgang ist offen. Flieg nach rechts hinaus.';
    if (world.zombies.some((z) => z.dormant)) return 'Flieg ' + say.fly + ' zur leuchtenden Wabe.';
    if (world.zombies.some((z) => z.state === 'paralyzed')) return 'Gelähmt! Jetzt Pollenstaub: ' + say.pollen + '.';
    return 'Der Zombie klebt fest. ' + say.sting + ' und stich zu.';
  }

  function nestHint(world, say) {
    if (world.stage === 'festival') return 'Alle sind da. Plaudere mit ihnen, und wenn du so weit bist, flieg zur Königin.';
    return 'Die Königin erwartet dich. Flieg zu ihr und ' + say.press + '.';
  }

  function levelHint(world, say, needsDodge) {
    const p = world.player;
    const { world: worldId, step } = BG.levels[world.levelIndex];
    const isFirst = worldId === 'clearing' && step === 0;
    const isJunas = worldId === 'clearing' && step === JUNA_STEP;
    if (p.pollen < BG.config.pollen.cost && world.zombies.some((z) => z.state === 'paralyzed')) return 'Zu wenig Pollen. Bleib dicht an einer Blume.';
    if (isFirst && needsDodge) return 'Roter Fächer: gleich beißt er. Flieg heraus oder ' + say.dash + '.';
    const waiting = world.npcs.find((n) => !n.talked);
    if (waiting?.name === 'juna' && isJunas) return 'Jemand schimpft in deiner Nähe. Sieh nach' + say.talk + '.';
    if (waiting && world.time < 30) return 'Hier wartet jemand Gesundes auf dich. Flieg hin und sprich' + say.talk + '.';
    const aboutBoss = bossHint(world);
    if (aboutBoss) return aboutBoss;
    if (world.zombiesLeft > 0 && world.zombiesLeft <= 3) return 'Fast geschafft. Die Pfeile am Rand zeigen zu den letzten Zombies.';
    if (isFirst && world.time < 25) return 'Stechen, lähmen, bestäuben. ' + say.dashes + '.';
    return '';
  }

  /** mode: 'keys' | 'touch'. needsDodge: Nela wurde getroffen und ist noch nie ausgewichen. */
  function hintFor(world, { mode, needsDodge }) {
    const say = CONTROLS[mode];
    const target = world.interactTarget;
    // Mit dem Finger trägt der Knopf selbst die Beschriftung.
    if (target && target.kind !== 'exit') {
      if (mode === 'touch') return '';
      return target.kind === 'letter' ? 'E: Duftbrief lesen' : 'E: Ansprechen';
    }
    if (world.kind === 'nestRuined') return ruinHint(world, say);
    if (world.kind === 'nestRestored') return nestHint(world, say);
    return levelHint(world, say, needsDodge);
  }

  Object.assign(BG.ui, { hintFor });
})();
