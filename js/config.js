// Alle Spielwerte an einem Ort, damit das Balancing ohne Eingriff in die Logik geht.
(() => {
  const BG = (globalThis.BG ??= {});

  // Angriffsfolgen der Endgegner: `times` ist die Zahl der Wiederholungen ohne Pause dazwischen.
  const once = (...kinds) => kinds.map((kind) => ({ kind, times: 1 }));
  const queenFans = { 1: [-0.28, 0, 0.28], 2: [-0.28, 0, 0.28], 3: [-0.5, -0.25, 0, 0.25, 0.5] };

  BG.config = {
    // Wer Nela welche Verbesserung schenkt.
    gifts: { moos: 'bigPollen', bernstein: 'extraHeart', distel: 'longSting', tau: 'swiftWings' },
    navCell: 40,
    navClearance: 20,
    wideClearance: 40,
    // Grundwerte ohne Skills und Geschenke. Die abgeleiteten Werte liefert BG.skills.effects.
    player: {
      r: 14, speed: 235, swiftSpeed: 270, accel: 11, maxHp: 5, maxPollen: 100, bigMaxPollen: 150,
      startPollen: 50, invuln: 0.9,
      stingCd: 0.36, stingDur: 0.22, stingReach: 44, longReach: 60, stingArc: 1.0, stingPower: 1, longPower: 1.35,
      stingLunge: 170,
      dashSpeed: 640, dashDur: 0.18, dashInvuln: 0.3, dashCd: 1.2, swiftDashCd: 0.85,
    },
    pollen: { cost: 34, cd: 0.45, reach: 50, radius: 56, bigRadius: 76, life: 0.8, slow: 1.2 },
    flower: { gatherRange: 34, rate: 34, capacity: 70, regrow: 0.045, species: ['daisy', 'poppy', 'cornflower', 'tulip', 'lavender', 'bluebell'] },
    honey: { heal: 1.5, dropChance: 0.22 },
    helper: {
      r: 13, speed: 250, maxHp: 5, stingCd: 1.6, stingPower: 0.7, pollinateCd: 11,
      pollinateAfter: 0.2, engageRange: 250, dazedTime: 5, barkGap: 7,
      rescueHp: 2, rescueInvuln: 2.5,
      // Ab diesem Anteil der Ankündigung weicht sie aus, je Angriffsart in dieser Entfernung.
      noticeWindup: 0.4,
      evadeReach: {
        bite: 80, charge: 300, burst: 240, spit: 0, tend: 0, dart: 420, leap: 70, combo: 120, erupt: 75,
        drain: 0, flash: 110, summon: 0,
      },
    },
    resident: { speed: 120, greetRange: 95 },
    // Der festgeklebte Zombie im Prolog soll das Stechen zeigen, nicht das Ausdauern.
    tutorialDefense: 3,

    // Wirkung der Techniken je Rang. cd in Sekunden, power als Vielfaches eines einfachen Stichs.
    abilities: {
      ramSting: { cd: [9, 7], power: [2.2, 3.4], speed: [760, 820], seconds: [0.26, 0.3] },
      honeyShot: { cd: [6, 4.5], power: [2, 3.2], slow: [2, 3], speed: [520, 560], life: [1.1, 1.2] },
      bloomBurst: { cd: [7, 5], radius: [165, 210], clouds: [2, 1], seconds: [0.9, 1.3] },
      beetleShell: { cd: [26, 22], hits: [1, 2], seconds: [4, 5] },
      dragonGlide: { cd: [10, 8], speed: [1.6, 1.8], seconds: [3, 4] },
      tripleSting: { cd: [7, 5.5], power: [0.9, 1.3], seconds: [0.12, 0.11] },
      glowFlash: { cd: [12, 10], radius: [170, 220], seconds: [1.2, 1.8] },
    },
    honeyShotR: 10,
    shieldInvuln: 0.6,

    // speed in Einheiten je Sekunde, windup/recover in Sekunden. Freiwillige Angaben:
    // keep     hält diesen Abstand              weave   'flank' im Bogen, 'wobble' taumelnd
    // heavy    taumelt nicht bei Treffern       push    Rückstoß bei Treffern
    // armor    Anteil, den Stiche von vorn noch ausrichten; turn Drehung in Radiant je Sekunde
    // close    Angriff aus nächster Nähe, sonst ließe sich ein Endgegner mit Mindestabstand umklammern
    // openFor  Pause nach bestimmten Angriffen, in der der Panzer nichts nützt
    // shellAfter/shellTime  so viele Treffer, dann so lange im Panzer; shellPhase ab welcher Phase
    // water    Tempo im Wasser                  rest    Spanne bis zum nächsten Angriff
    zombie: {
      shuffler: { r: 16, defense: 9, speed: 92, windup: 0.65, recover: 0.9, attacks: ['bite'] },
      runner: { r: 14, defense: 6, speed: 168, windup: 0.5, recover: 1.0, attacks: ['bite'], weave: 'flank' },
      nurse: { r: 15, defense: 5, speed: 112, windup: 1.5, recover: 1.2, attacks: [], tends: true, keep: [230, 360] },
      spitter: { r: 16, defense: 8, speed: 105, windup: 0.75, recover: 1.5, attacks: ['spit'], keep: [210, 340] },
      drone: { r: 22, defense: 14, speed: 80, windup: 0.95, recover: 1.5, attacks: ['bite', 'charge'], heavy: true, push: 90 },
      splitter: { r: 17, defense: 9, speed: 105, windup: 0.6, recover: 1.0, attacks: ['bite'] },
      stag: {
        r: 22, defense: 15, speed: 84, windup: 0.85, recover: 1.1, attacks: ['bite', 'charge'], heavy: true, push: 60,
        armor: 0.15, turn: 2.2, openFor: { charge: 2.6 },
      },
      ladybug: {
        r: 14, defense: 10, speed: 168, windup: 0.5, recover: 0.9, attacks: ['bite'], weave: 'flank',
        shellAfter: 3, shellTime: 1.5,
      },
      dragonfly: { r: 15, defense: 7, speed: 135, windup: 0.9, recover: 2.0, attacks: ['dart'], keep: [170, 300], water: 1 },
      strider: { r: 15, defense: 8, speed: 118, windup: 0.75, recover: 1.2, attacks: ['bite', 'leap'], water: 1.5 },
      wasp: { r: 15, defense: 10, speed: 172, windup: 0.55, recover: 1.2, attacks: ['combo'], weave: 'flank' },
      borer: { r: 14, defense: 8, speed: 95, windup: 1.0, recover: 1.9, attacks: ['erupt'], digs: true },
      mosquito: {
        r: 9, defense: 4, speed: 165, windup: 0.45, recover: 1.4, attacks: ['drain'], weave: 'wobble',
        retreats: true, rest: [0.6, 1.6],
      },
      firefly: { r: 13, defense: 9, speed: 120, windup: 0.95, recover: 1.6, attacks: ['flash'] },
      queen: {
        r: 40, defense: 18, speed: 88, windup: 0.85, recover: 1.3, heavy: true, push: 30, boss: true, close: 'bite', fans: queenFans,
        phases: { 1: once('spit', 'spit', 'charge'), 2: once('spit', 'charge', 'burst'), 3: once('spit', 'charge', 'burst') },
      },
      stagKing: {
        r: 40, defense: 22, speed: 96, windup: 0.85, recover: 1, heavy: true, push: 25, boss: true, close: 'bite',
        armor: 0.25, turn: 2.0, openFor: { charge: 2.3 }, shellAfter: 8, shellTime: 1.6, shellPhase: 2,
        summon: { type: 'ladybug', count: 2 },
        phases: {
          1: once('charge'),
          2: [...once('charge', 'summon'), { kind: 'charge', times: 2 }],
          3: [{ kind: 'charge', times: 3 }, ...once('burst', 'summon')],
        },
      },
      dragonMother: {
        r: 36, defense: 15, speed: 120, windup: 0.95, recover: 2.0, heavy: true, push: 40, boss: true, water: 1, close: 'bite',
        summon: { type: 'strider', count: 2 },
        phases: {
          1: once('dart', 'leap'),
          2: [{ kind: 'dart', times: 2 }, ...once('leap', 'summon')],
          3: [{ kind: 'dart', times: 3 }, { kind: 'leap', times: 2 }, ...once('summon')],
        },
      },
      waspQueen: {
        r: 36, defense: 14, speed: 120, windup: 0.85, recover: 1.8, heavy: true, push: 40, boss: true, fans: queenFans,
        summon: { type: 'wasp', count: 1 },
        phases: {
          1: once('combo', 'spit'),
          2: once('combo', 'erupt', 'spit', 'summon'),
          3: [{ kind: 'combo', times: 2 }, { kind: 'erupt', times: 3 }, ...once('spit', 'summon')],
        },
      },
      moonMoth: {
        r: 38, defense: 12, speed: 105, windup: 1.05, recover: 1.7, heavy: true, push: 35, boss: true, water: 1,
        summon: { type: 'mosquito', count: 2 },
        phases: {
          1: once('flash', 'burst'),
          2: [{ kind: 'flash', times: 2 }, ...once('summon', 'burst')],
          3: [{ kind: 'flash', times: 3 }, ...once('burst', 'summon')],
        },
      },
    },
    push: 230,
    rest: [0.2, 0.9],
    armorArc: 1.15,
    // Je Phase wird ein Endgegner um diesen Anteil schneller.
    phaseHaste: 0.18,
    // Wiederholte Angriffe einer Folge kündigen sich kürzer an.
    repeatWindup: 0.7,
    maxSummoned: 4,
    bossScore: 5,
    attack: {
      biteRange: 26, biteDur: 0.2, biteLunge: 230,
      spitMax: 340, resinSpeed: 310, resinR: 8, resinLife: 1.8,
      chargeMin: 80, chargeMax: 330, chargeSpeed: 520, chargeDur: 0.6,
      burstRadius: 190, burstReach: 266,
      dartMin: 60, dartMax: 390, dartSpeed: 900, dartDur: 0.48,
      leapMin: 80, leapMax: 270, leapDur: 0.45, leapRadius: 54,
      comboRange: 50, comboDur: 0.84, comboLunge: 330, comboTurn: 0.6,
      eruptRadius: 60, digRange: 420, digSpeed: 205, digMax: 3.5, digLock: 0.5,
      flashRadius: 108, fadeRange: 330, fadeTime: 0.9, fadeDistance: 84,
      tendSight: 560, tendRange: 78, tendRest: 3.5,
      drainAmount: 16,
      bossRange: 480,
      // Schaden als Vielfaches des Level-Schadens.
      damage: { bite: 1, spit: 1, charge: 1.7, dart: 1.15, leap: 1.1, combo: 0.75, erupt: 1.2, flash: 1 },
      // Winkel der gespuckten Harzklumpen, je Phase der Königin
      spitFan: [0], queenFans,
    },
    wanderRadius: 90,
    leash: 700,
    spore: { radius: 82, life: 3.2, arm: 0.65 },
    ring: { warn: 1.0, grow: 0.9, maxR: 210, width: 16 },
    gust: { calm: 5.5, blow: 2.6, force: 105 },
    waterSlow: 0.6,
    // Zombies treiben nur zum Teil mit der Strömung, sonst kämen langsame nie gegen sie an.
    zombieFlow: 0.5,
    curveSteps: 14,
    talkGap: 32,
    // So weit greift das Zielen beim Tippen. Der Honigschuss fliegt 572 Einheiten, auf Rang 2 672.
    assistRange: { sting: 260, pollen: 220, honeyShot: 520 },
  };

  // Die Lichtung, je Level: Tempo, Schaden (Herzen), Abwehr-Faktor, Lähmdauer, Ankündigungs-Faktor,
  // gleichzeitige Angreifer, Sichtweite. Jede Reihe wird nur schwerer.
  const speed = [0.84, 0.88, 0.92, 0.96, 1.0, 1.04, 1.08, 1.12, 1.16, 1.2];
  const damage = [0.5, 0.5, 0.55, 0.65, 0.82, 0.98, 1.18, 1.26, 1.34, 1.4];
  const defense = [0.8, 0.92, 1.05, 1.2, 1.35, 1.5, 1.64, 1.68, 1.74, 1.77];
  const paralyze = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.6];
  const windup = [1.6, 1.4, 1.25, 1.12, 1.02, 0.98, 0.94, 0.9, 0.86, 0.83];
  const attackers = [1, 2, 2, 2, 3, 3, 3, 3, 3, 3];
  const sight = [280, 290, 300, 310, 320, 330, 340, 350, 360, 370];
  const clearing = speed.map((value, i) => ({
    speed: value, damage: damage[i], defense: defense[i], paralyze: paralyze[i],
    windup: windup[i], attackers: attackers[i], sight: sight[i], pulse: 8.5 - i * 0.3,
  }));

  // Die übrigen Welten: Grundwert, Zuwachs je Level der Welt, Zuwachs je Stufe.
  const beyond = {
    speed: [1.1, 0.03, 0.07], damage: [1.88, 0.06, 0.41], defense: [1.85, 0.04, 0.34], paralyze: [6.8, -0.2, -0.35],
    windup: [0.9, -0.02, -0.055], attackers: [3.3, 0.15, 0.6], sight: [340, 8, 10], pulse: [6.4, -0.2, -0.3],
  };
  const MAX_TIER = 3;

  // Schwierigkeit eines Levels; `tier` zählt die zuvor befreiten Welten jenseits der Lichtung.
  BG.config.difficultyFor = (levelIndex, tier) => {
    const level = BG.levels[levelIndex];
    if (!level) throw new Error(`Unbekanntes Level: ${levelIndex}`);
    const highest = level.world === 'clearing' ? 0 : MAX_TIER;
    if (!Number.isInteger(tier) || tier < 0 || tier > highest) {
      throw new Error(`Level ${level.id} kennt die Stufen 0 bis ${highest}, nicht ${tier}`);
    }
    if (level.world === 'clearing') return clearing[level.step];
    return Object.fromEntries(Object.entries(beyond).map(
      ([key, [base, perStep, perTier]]) => {
        const value = base + perStep * level.step + perTier * tier;
        return [key, key === 'attackers' ? Math.floor(value) : value];
      }));
  };
})();
