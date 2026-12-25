// Skilltree: was Nela und Juna lernen können und was es bewirkt.
(() => {
  const BG = (globalThis.BG ??= {});
  const C = BG.config;

  const branches = [
    { id: 'power', name: 'Kraft' },
    { id: 'speed', name: 'Schnelligkeit' },
    { id: 'gear', name: 'Ausrüstung' },
    { id: 'friend', name: 'Juna' },
    { id: 'technique', name: 'Techniken' },
  ];

  const skill = (branch, id, name, costs, text, { requires = [] } = {}) =>
    ({ id, branch, name, text, costs, requires, teacher: null });
  // short passt auf den runden Knopf für den Finger.
  const technique = (id, name, short, costs, text, teacher) =>
    ({ ...skill('technique', id, name, costs, text), short, teacher });

  const tree = [
    skill('power', 'stingPower', 'Kräftiger Stich', [3, 4, 6, 8], 'Stiche wirken je Rang 10 % stärker.'),
    skill('power', 'stingReach', 'Langer Stachel', [3, 5, 7], 'Der Stachel reicht je Rang ein Stück weiter.', { requires: ['stingPower'] }),
    skill('power', 'stingSpeed', 'Schneller Stich', [4, 6, 8], 'Die Pause zwischen zwei Stichen wird je Rang 7 % kürzer.', { requires: ['stingPower'] }),
    skill('power', 'paralysis', 'Tiefe Lähmung', [2, 3, 5], 'Gelähmte bleiben je Rang 15 % länger liegen.', { requires: ['stingReach'] }),

    skill('speed', 'wingSpeed', 'Starke Flügel', [2, 3, 5, 7], 'Nela fliegt je Rang 6 % schneller.'),
    skill('speed', 'dashCooldown', 'Wendigkeit', [2, 4, 6], 'Ausweichen ist je Rang 15 % früher wieder bereit.', { requires: ['wingSpeed'] }),
    skill('speed', 'dashShield', 'Wirbelflug', [4, 6], 'Beim Ausweichen ist Nela je Rang 0,2 Sekunden länger unverwundbar.', { requires: ['dashCooldown'] }),
    skill('speed', 'stormWings', 'Sturmfest', [2, 4], 'Wind, Wasser und Schlamm bremsen je Rang 35 % weniger.', { requires: ['wingSpeed'] }),

    skill('gear', 'honeyHeart', 'Honigherz', [4, 6, 9], 'Ein Herz mehr je Rang.'),
    skill('gear', 'pollenBag', 'Pollenkorb', [2, 3, 5], 'Je Rang passen 20 Pollen mehr hinein.'),
    skill('gear', 'pollenCloud', 'Feiner Staub', [3, 4, 6], 'Die Pollenwolke wird je Rang größer.', { requires: ['pollenBag'] }),
    skill('gear', 'waxArmor', 'Wachspanzer', [5, 7, 9], 'Treffer schaden je Rang 8 % weniger.', { requires: ['honeyHeart'] }),

    skill('friend', 'junaSting', 'Junas Stachel', [3, 5, 7], 'Junas Stiche wirken je Rang 30 % stärker.'),
    skill('friend', 'junaPollen', 'Junas Pollenbeutel', [3, 4, 6], 'Juna kann je Rang 20 % früher wieder stäuben.'),
    skill('friend', 'junaHeart', 'Dickkopf', [3, 5], 'Juna hält je Rang zwei Herzen mehr aus und ist kürzer benommen.'),
    skill('friend', 'junaRescue', 'Beste Freundin', [12], 'Einmal je Level fängt Juna Nela auf, statt dass sie verliert.', { requires: ['junaHeart'] }),

    technique('ramSting', 'Rammstich', 'Rammen', [5, 8], 'Ein Stoß nach vorn, der alle auf der Bahn trifft.', 'drone'),
    technique('honeyShot', 'Honigschuss', 'Honig', [5, 8], 'Ein Schuss aus der Ferne. Er sticht und bremst.', 'spitter'),
    technique('bloomBurst', 'Blütenkranz', 'Kranz', [3, 5], 'Ein Pollenring rund um Nela, Wache niesen und taumeln kurz. Kostet Pollen für zwei Wolken, auf Rang 2 nur für eine.', 'splitter'),
    technique('beetleShell', 'Käferpanzer', 'Panzer', [5, 8], 'Fängt einige Sekunden lang einen Treffer ab, auf Rang 2 zwei.', 'stag'),
    technique('dragonGlide', 'Libellenflug', 'Gleiten', [5, 8], 'Kurz viel schneller, auch über Wasser und Schlamm.', 'dragonfly'),
    technique('tripleSting', 'Dreifachstich', 'Dreifach', [5, 8], 'Drei schnelle Stiche hintereinander.', 'wasp'),
    technique('glowFlash', 'Glimmerblitz', 'Blitz', [5, 8], 'Ein Blitz, der alle ringsum taumeln lässt.', 'firefly'),
  ];

  const byId = new Map(tree.map((entry) => [entry.id, entry]));
  const UPGRADES = Object.values(C.gifts);

  function checkInput(skills, upgrades) {
    for (const [id, rank] of Object.entries(skills)) {
      const entry = byId.get(id);
      if (!entry) throw new Error(`Unbekannter Skill: ${id}`);
      if (!Number.isInteger(rank) || rank < 0 || rank > entry.costs.length) {
        throw new Error(`Skill ${id} hat die Ränge 0 bis ${entry.costs.length}, nicht ${rank}`);
      }
    }
    for (const key of Object.keys(upgrades)) if (!UPGRADES.includes(key)) throw new Error(`Unbekannte Verbesserung: ${key}`);
  }

  // Gelernte Techniken mit den Werten ihres Rangs.
  function abilityEffects(skills) {
    const learned = {};
    for (const [id, values] of Object.entries(C.abilities)) {
      const rank = skills[id];
      if (!rank) continue;
      learned[id] = { rank, ...Object.fromEntries(Object.entries(values).map(([key, perRank]) => [key, perRank[rank - 1]])) };
    }
    return learned;
  }

  // Alle abgeleiteten Werte für Nela und Juna. Geschenke setzen den Grundwert, Skills bauen darauf auf.
  function effects(skills, upgrades) {
    checkInput(skills, upgrades);
    const rank = (id) => skills[id] ?? 0;
    const { player, pollen, helper } = C;
    return {
      player: {
        stingPower: (upgrades.longSting ? player.longPower : player.stingPower) * (1 + 0.1 * rank('stingPower')),
        stingReach: (upgrades.longSting ? player.longReach : player.stingReach) + 6 * rank('stingReach'),
        stingCd: player.stingCd * (1 - 0.07 * rank('stingSpeed')),
        paralysis: 1 + 0.15 * rank('paralysis'),
        speed: (upgrades.swiftWings ? player.swiftSpeed : player.speed) * (1 + 0.06 * rank('wingSpeed')),
        dashCd: (upgrades.swiftWings ? player.swiftDashCd : player.dashCd) * (1 - 0.15 * rank('dashCooldown')),
        dashInvuln: player.dashInvuln + 0.2 * rank('dashShield'),
        // Anteil, mit dem Wind, Wasser und Schlamm noch wirken.
        drag: 1 - 0.35 * rank('stormWings'),
        maxHp: player.maxHp + (upgrades.extraHeart ? 1 : 0) + rank('honeyHeart'),
        maxPollen: (upgrades.bigPollen ? player.bigMaxPollen : player.maxPollen) + 20 * rank('pollenBag'),
        pollenRadius: (upgrades.bigPollen ? pollen.bigRadius : pollen.radius) + 10 * rank('pollenCloud'),
        damageTaken: 1 - 0.08 * rank('waxArmor'),
      },
      helper: {
        stingPower: helper.stingPower * (1 + 0.3 * rank('junaSting')),
        pollinateCd: helper.pollinateCd * (1 - 0.2 * rank('junaPollen')),
        maxHp: helper.maxHp + 2 * rank('junaHeart'),
        dazedTime: helper.dazedTime * (1 - 0.25 * rank('junaHeart')),
        rescues: rank('junaRescue'),
      },
      abilities: abilityEffects(skills),
    };
  }

  BG.skills = { tree, branches, effects };
})();
