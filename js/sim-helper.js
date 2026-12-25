// Juna: folgt Nela, sticht, stäubt und weicht aus.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { random, dist, angleTo, emit, puff } = parts.core;
  const { lineClear, slowFactor, move } = parts.terrain;
  const { steer } = parts.nav;
  const { bark } = parts.bees;
  const { isGone, stingZombie, transform } = parts.zombies;

  function createHelper(world, x, y) {
    const { maxHp, rescues } = world.effects.helper;
    return {
      id: world.nextId++, name: 'juna', x, y, vx: 0, vy: 0, angle: 0, r: C.helper.r, hp: maxHp, maxHp, rescues,
      state: 'fly', stateT: 0, stingCd: 1, pollinateCd: 3, invuln: 0, barkCd: 3, idle: 0, stingDone: false,
    };
  }

  function updateHelper(world, dt) {
    const h = world.helper;
    if (!h) return;
    for (const timer of ['invuln', 'stingCd', 'pollinateCd', 'barkCd']) h[timer] = Math.max(0, h[timer] - dt);
    if (h.state === 'dazed') {
      recoverHelper(world, dt);
      return;
    }
    advanceHelperSting(h, dt);
    const danger = findHelperDanger(world);
    if (danger) {
      evadeWithHelper(world, danger, dt);
      return;
    }
    const helpless = findHelpless(world);
    const enemy = helpless ?? findHelperEnemy(world);
    moveHelper(world, enemy, dt);
    if (helpless) helperPollinate(world, helpless);
    else if (enemy) helperSting(world, enemy);
    chatWhenIdle(world, enemy, dt);
  }

  function recoverHelper(world, dt) {
    const h = world.helper;
    h.stateT += dt / world.effects.helper.dazedTime;
    h.vx = h.vy = 0;
    if (h.stateT < 1) return;
    h.state = 'fly';
    h.stateT = 0;
    h.hp = h.maxHp;
    h.invuln = 1.5;
    emit(world, 'helperRecovered', h);
    bark(world, 'recovered', true);
  }

  // Juna kämpft nur in Nelas Nähe: So unterstützt sie, räumt aber kein Level allein.
  function closestForHelper(world, wanted) {
    const h = world.helper;
    return world.zombies
      .filter((z) => !z.dormant && wanted(z) && dist(z, world.player) < C.helper.engageRange && lineClear(world, h, z, h.r))
      .sort((a, b) => dist(a, h) - dist(b, h))[0];
  }

  function findHelpless(world) {
    if (world.helper.pollinateCd > 0) return undefined;
    return closestForHelper(world, (z) => z.state === 'paralyzed' && z.stateT >= C.helper.pollinateAfter);
  }

  const findHelperEnemy = (world) => closestForHelper(world, (z) => z.state !== 'paralyzed' && z.state !== 'wander' && !isGone(z));

  // Angekündigten Angriffen weicht Juna aus, sonst wäre sie öfter benommen als hilfreich.
  function findHelperDanger(world) {
    const h = world.helper;
    const threatens = (z) => z.state === 'attack' || (z.state === 'windup' && z.stateT > C.helper.noticeWindup);
    return world.zombies.find((z) => threatens(z)
      && dist(dangerSpot(z), h) < (z.targetX === null ? z.r : 0) + h.r + C.helper.evadeReach[z.attackKind]);
  }

  // Sprünge und Ausbrüche treffen am angekündigten Punkt, alles andere beim Zombie selbst.
  const dangerSpot = (z) => (z.targetX === null ? z : { x: z.targetX, y: z.targetY });

  function evadeWithHelper(world, z, dt) {
    const h = world.helper;
    const away = angleTo(dangerSpot(z), h);
    let a;
    if (z.attackKind === 'charge' || z.attackKind === 'dart') {
      // Vor einem Stoß auf gerader Bahn hilft nur der Schritt zur Seite.
      a = z.attackAngle + (Math.sin(away - z.attackAngle) < 0 ? -1 : 1) * (Math.PI / 2);
    } else {
      // Beim Zurückweichen hält sie auf Nela zu, sonst lockt sie die Zombies Biss für Biss von ihr fort.
      const home = Math.sin(angleTo(h, world.player) - away);
      a = away + (home < 0 ? -1 : 1) * 0.9;
    }
    const speed = C.helper.speed * slowFactor(world, h);
    move(world, h, Math.cos(a) * speed, Math.sin(a) * speed, dt, 10);
    h.angle = angleTo(h, z);
  }

  // Beim Gespräch stellt sich Juna schräg hinter Nela, damit sie das Gegenüber nicht verdeckt.
  function besideTalkingPlayer(world, partner) {
    const p = world.player;
    const back = angleTo(partner, p);
    const side = Math.sin(angleTo(p, world.helper) - back) < 0 ? -1 : 1;
    const a = back + side * 1.1;
    return { x: p.x + Math.cos(a) * 58, y: p.y + Math.sin(a) * 58 };
  }

  function helperPlace(world) {
    const p = world.player;
    if (world.interactTarget?.kind === 'npc') return { goal: besideTalkingPlayer(world, world.interactTarget), want: 8 };
    return { goal: { x: p.x - Math.cos(p.angle) * 55, y: p.y - Math.sin(p.angle) * 55 + 20 }, want: 24 };
  }

  function moveHelper(world, enemy, dt) {
    const h = world.helper;
    const p = world.player;
    const { goal, want } = enemy ? { goal: enemy, want: enemy.r + h.r + 4 } : helperPlace(world);
    const gap = dist(h, goal);
    const dir = gap > want ? steer(world, h, goal) : { x: 0, y: 0 };
    const speed = C.helper.speed * slowFactor(world, h) * (gap > 320 ? 1.5 : 1);
    move(world, h, dir.x * speed, dir.y * speed, dt, 8);
    h.angle = enemy ? angleTo(h, enemy) : Math.hypot(h.vx, h.vy) > 30 ? Math.atan2(h.vy, h.vx) : p.angle;
  }

  function advanceHelperSting(h, dt) {
    if (h.state !== 'sting') return;
    h.stateT += dt / C.player.stingDur;
    if (h.stateT < 1) return;
    h.state = 'fly';
    h.stateT = 0;
  }

  function helperPollinate(world, z) {
    const h = world.helper;
    if (dist(h, z) >= z.r + 45) return;
    h.pollinateCd = world.effects.helper.pollinateCd;
    puff(world, z.x, z.y, 30);
    transform(world, z, true);
  }

  function helperSting(world, z) {
    const h = world.helper;
    if (h.stingCd > 0 || dist(h, z) >= z.r + h.r + 20) return;
    h.stingCd = C.helper.stingCd;
    h.state = 'sting';
    h.stateT = 0;
    emit(world, 'helperSting', h);
    if (random(world) < 0.2) bark(world, 'sting');
    stingZombie(world, z, world.effects.helper.stingPower, h);
  }

  function chatWhenIdle(world, enemy, dt) {
    const h = world.helper;
    h.idle = enemy ? 0 : h.idle + dt;
    if (h.idle <= 18) return;
    h.idle = 0;
    bark(world, 'follow');
  }

  parts.helper = { createHelper, updateHelper };
})();
