// Alle Spielwerte an einem Ort, damit das Balancing ohne Eingriff in die Logik geht.
(() => {
  const BG = (globalThis.BG ??= {});

  BG.config = {
    // Wer Nela welche Verbesserung schenkt.
    gifts: { moos: 'bigPollen', bernstein: 'extraHeart', distel: 'longSting', tau: 'swiftWings' },
    navCell: 40,
    navClearance: 20,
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
      // Ab diesem Anteil der Ankündigung weicht sie aus, je Angriffsart in dieser Entfernung.
      noticeWindup: 0.4, evadeReach: { bite: 80, charge: 300, burst: 240, spit: 0 },
    },
    resident: { speed: 120, greetRange: 95 },
    // Der festgeklebte Zombie im Prolog soll das Stechen zeigen, nicht das Ausdauern.
    tutorialDefense: 3,
    zombie: {
      // speed in Einheiten je Sekunde, windup/recover in Sekunden
      shuffler: { r: 16, defense: 9, speed: 92, windup: 0.65, recover: 0.9, attack: 'bite' },
      runner: { r: 14, defense: 6, speed: 168, windup: 0.5, recover: 1.0, attack: 'bite' },
      spitter: { r: 16, defense: 8, speed: 105, windup: 0.75, recover: 1.5, attack: 'spit' },
      drone: { r: 22, defense: 14, speed: 80, windup: 0.95, recover: 1.5, attack: 'charge' },
      splitter: { r: 17, defense: 9, speed: 105, windup: 0.6, recover: 1.0, attack: 'bite' },
      queen: { r: 40, defense: 18, speed: 88, windup: 0.85, recover: 1.3, attack: 'spit' },
    },
    attack: {
      biteRange: 26, biteDur: 0.2, biteLunge: 230,
      spitMin: 210, spitMax: 340, resinSpeed: 310, resinR: 8, resinLife: 1.8,
      chargeMin: 80, chargeMax: 330, chargeSpeed: 520, chargeDur: 0.6,
      burstRadius: 190, burstReach: 266,
      // Winkel der gespuckten Harzklumpen, je Phase der Königin
      spitFan: [0], queenFans: { 1: [-0.28, 0, 0.28], 2: [-0.28, 0, 0.28], 3: [-0.5, -0.25, 0, 0.25, 0.5] },
    },
    wanderRadius: 90,
    leash: 700,
    spore: { radius: 82, life: 3.2, arm: 0.65 },
    ring: { warn: 1.0, grow: 0.9, maxR: 210, width: 16 },
    gust: { calm: 5.5, blow: 2.6, force: 105 },
    waterSlow: 0.6,
    curveSteps: 14,
    talkGap: 32,
  };

  // Je Level: Tempo, Schaden (Herzen), Abwehr-Faktor, Lähmdauer, Ankündigungs-Faktor,
  // gleichzeitige Angreifer, Sichtweite. Jede Reihe wird nur schwerer.
  const speed = [0.84, 0.88, 0.92, 0.96, 1.0, 1.04, 1.08, 1.12, 1.16, 1.2];
  const damage = [0.5, 0.5, 0.5, 0.5, 0.6, 0.65, 0.68, 0.72, 0.82, 0.92];
  const defense = [0.75, 0.88, 1.0, 1.15, 1.24, 1.27, 1.27, 1.3, 1.32, 1.32];
  const paralyze = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.6];
  const windup = [1.6, 1.4, 1.25, 1.12, 1.02, 0.98, 0.94, 0.9, 0.86, 0.83];
  const attackers = [1, 2, 2, 2, 3, 3, 3, 3, 3, 3];
  const sight = [280, 290, 300, 310, 320, 330, 340, 350, 360, 370];
  BG.config.difficulty = speed.map((value, i) => ({
    speed: value, damage: damage[i], defense: defense[i], paralyze: paralyze[i],
    windup: windup[i], attackers: attackers[i], sight: sight[i],
  }));
})();
