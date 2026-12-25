// Verhalten der Zombies je Zustand.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { TAU, between, dist, angleTo, turnToward, emit } = parts.core;
  const { lineClear, slowFactor, move } = parts.terrain;
  const { steer } = parts.nav;
  const { bark } = parts.bees;
  const { alert, wake } = parts.zombies;
  const { startWindup, chooseAttack, launchAttack, continueAttack, trackTarget } = parts.attacks;

  // Endgegner schlafen, bis alle anderen verwandelt sind: Sie sind der Höhepunkt und der Schluss.
  function wakeBoss(world) {
    const boss = world.zombies.find((z) => z.boss && z.dormant);
    if (!boss || world.zombiesLeft !== 1) return;
    boss.dormant = false;
    boss.state = 'recover';
    emit(world, 'bossAwakes', boss, { bossType: boss.type });
    bark(world, boss.type === 'queen' ? 'queen' : 'boss', true);
  }

  function targetFor(world, z) {
    const p = world.player;
    const h = world.helper;
    // Mücken wollen Pollen, und den trägt nur Nela.
    if (C.zombie[z.type].attacks?.includes('drain')) return p;
    if (h && h.state !== 'dazed' && dist(z, h) * 1.5 < dist(z, p)) return h;
    return p;
  }

  // ---------- Zustände: Jeder setzt, wohin der Zombie in diesem Schritt will. ----------

  const ZOMBIE_STATES = {
    wander(world, z, dt, ctx) {
      z.goalT -= dt;
      if (z.goalT <= 0) {
        z.goalT = between(world, 1.5, 3.5);
        const goal = {
          x: z.home.x + between(world, -C.wanderRadius, C.wanderRadius),
          y: z.home.y + between(world, -C.wanderRadius, C.wanderRadius),
        };
        if (lineClear(world, z, goal, z.r)) z.goal = goal;
      }
      if (dist(z, z.goal) > 12) {
        const dir = steer(world, z, z.goal);
        ctx.wantX = dir.x * ctx.speed * 0.35;
        ctx.wantY = dir.y * ctx.speed * 0.35;
      }
      const seesBee = ctx.gap < world.difficulty.sight && (ctx.gap < 160 || lineClear(world, z, ctx.target, 4));
      if (seesBee || (ctx.def.tends && findPatient(world, z))) alert(world, z);
    },

    chase(world, z, dt, ctx) {
      if (z.buried) digToTarget(world, z, dt, ctx);
      else if (z.faded) reappear(world, z, dt, ctx);
      else if (ctx.def.tends && tendPatient(world, z, ctx)) return;
      else if (ctx.gap > C.leash && !z.boss && !z.summoned) giveUp(z);
      else {
        chaseTarget(world, z, ctx);
        chooseAttack(world, z, ctx.target, ctx.gap);
      }
    },

    windup(world, z, dt, ctx) {
      z.stateT += dt * ctx.haste / (ctx.def.windup * world.difficulty.windup * (z.hurried ? C.repeatWindup : 1));
      ctx.accel = 12;
      // Die Richtung rastet früh ein, damit Ausweichen belohnt wird.
      if (z.attackKind !== 'tend' && z.stateT < (z.buried ? C.attack.digLock : 0.6)) {
        trackTarget(world, z, ctx.target, dt);
        if (z.buried) dig(world, z, ctx);
      }
      if (z.stateT < 1) return;
      z.hurried = false;
      launchAttack(world, z);
    },

    attack(world, z, dt, ctx) {
      continueAttack(world, z, dt, ctx);
    },

    recover(world, z, dt, ctx) {
      const pause = ctx.def.openFor?.[z.attackKind] ?? ctx.def.recover;
      z.stateT += dt * ctx.haste / (pause * world.difficulty.windup);
      if (ctx.def.retreats) {
        const away = angleTo(ctx.target, z);
        ctx.wantX = Math.cos(away) * ctx.speed * 0.8;
        ctx.wantY = Math.sin(away) * ctx.speed * 0.8;
      }
      if (z.stateT >= 1) {
        z.state = 'chase';
        z.stateT = 0;
        z.cooldown = Math.max(z.cooldown, between(world, ...(ctx.def.rest ?? C.rest)));
      }
    },

    stagger(world, z, dt) {
      z.stateT += dt / z.staggerFor;
      if (z.stateT >= 1) {
        z.state = 'chase';
        z.stateT = 0;
      }
    },
  };

  function giveUp(z) {
    z.state = 'wander';
    z.home = { x: z.x, y: z.y };
    z.goal = { x: z.x, y: z.y };
  }

  function chaseTarget(world, z, ctx) {
    if (!ctx.def.keep && ctx.gap < z.r + ctx.target.r + 8) return;
    const dir = chaseDirection(world, z, ctx);
    ctx.wantX = dir.x * ctx.speed;
    ctx.wantY = dir.y * ctx.speed;
  }

  const rotate = (dir, a) => ({
    x: dir.x * Math.cos(a) - dir.y * Math.sin(a),
    y: dir.x * Math.sin(a) + dir.y * Math.cos(a),
  });

  // Manche halten Abstand, andere stürmen im Bogen oder taumelnd an, alle übrigen kommen geradewegs.
  function chaseDirection(world, z, { def, target, gap }) {
    const dir = steer(world, z, target);
    const side = z.id % 2 ? 1 : -1;
    if (def.keep && lineClear(world, z, target, 6)) {
      if (gap < def.keep[0]) return { x: -dir.x, y: -dir.y };
      if (gap < def.keep[1]) return { x: -dir.y * 0.5, y: dir.x * 0.5 };
    } else if (def.weave && gap > 130 && lineClear(world, z, target, z.r + 30)) {
      return rotate(dir, def.weave === 'flank' ? side * 0.8 : Math.sin(world.time * 5 + z.id) * 0.9);
    }
    return dir;
  }

  // ---------- Amme ----------

  function findPatient(world, z) {
    return world.zombies
      .filter((o) => o.state === 'paralyzed' && !o.boss && dist(o, z) < C.attack.tendSight)
      .sort((a, b) => dist(a, z) - dist(b, z))[0];
  }

  // Läuft zum nächsten Gelähmten und weckt ihn. Liefert, ob es einen gibt, um den sie sich kümmert.
  function tendPatient(world, z, ctx) {
    const patient = z.cooldown > 0 ? undefined : findPatient(world, z);
    if (!patient) return false;
    const near = z.r + patient.r;
    if (dist(z, patient) < Math.max(C.attack.tendRange, near + 10)) {
      startWindup(world, z, 'tend', patient);
      z.patientId = patient.id;
      return true;
    }
    const dir = steer(world, z, patient);
    ctx.wantX = dir.x * ctx.speed * 1.2;
    ctx.wantY = dir.y * ctx.speed * 1.2;
    return true;
  }

  // ---------- Verschwinden und Auftauchen ----------

  function dig(world, z, ctx) {
    const dir = steer(world, z, ctx.target);
    const speed = Math.min(C.attack.digSpeed * world.difficulty.speed, ctx.gap * 6);
    ctx.wantX = dir.x * speed;
    ctx.wantY = dir.y * speed;
    ctx.accel = 10;
  }

  function digToTarget(world, z, dt, ctx) {
    z.hideT -= dt;
    dig(world, z, ctx);
    if (ctx.gap < 36 || z.hideT <= 0) startWindup(world, z, 'erupt', ctx.target);
  }

  // Taucht an freier Stelle neben dem Ziel wieder auf und blitzt.
  function reappear(world, z, dt, ctx) {
    z.hideT -= dt;
    if (z.hideT > 0) return;
    const turn = between(world, 0, TAU);
    for (let i = 0; i < 8; i++) {
      const a = turn + i * (TAU / 8);
      const reach = C.attack.fadeDistance + z.r - 13;
      const spot = { x: ctx.target.x + Math.cos(a) * reach, y: ctx.target.y + Math.sin(a) * reach };
      const inside = spot.x > z.r && spot.y > z.r && spot.x < world.width - z.r && spot.y < world.height - z.r;
      if (!inside || !lineClear(world, ctx.target, spot, z.r)) continue;
      Object.assign(z, spot, { vx: 0, vy: 0 });
      break;
    }
    z.faded = false;
    startWindup(world, z, 'flash', ctx.target);
  }

  // ---------- Schritt ----------

  function sleepOff(world, z, dt) {
    z.stateT += dt / (world.difficulty.paralyze * world.effects.player.paralysis * (z.boss ? 1.3 : 1));
    if (z.stateT >= 1) wake(world, z);
  }

  // Der Panzer wirkt nicht, solange der Käfer nach dem Rammstoß offen liegt.
  function isArmored(z, def) {
    if (!def.armor || z.state === 'paralyzed' || z.state === 'stagger') return false;
    return !(z.state === 'recover' && def.openFor[z.attackKind]);
  }

  // Liefert, ob der Käfer noch im Panzer sitzt.
  function restInShell(z, dt) {
    if (!z.shelled) return false;
    z.hideT -= dt;
    if (z.hideT > 0) return true;
    z.shelled = false;
    z.state = 'chase';
    z.stateT = 0;
    z.cooldown = 0.3;
    return false;
  }

  function updateZombie(world, z, dt) {
    const def = C.zombie[z.type];
    z.slow = Math.max(0, z.slow - dt);
    z.cooldown = Math.max(0, z.cooldown - dt);
    z.armored = isArmored(z, def);
    if (z.state === 'paralyzed') {
      sleepOff(world, z, dt);
      return;
    }
    if (z.stuck || z.dormant) return;
    if (restInShell(z, dt)) {
      z.vx = z.vy = 0;
      return;
    }

    const target = targetFor(world, z);
    const haste = 1 + Math.max(0, z.phase - 1) * C.phaseHaste;
    const ground = { drag: 1, water: def.water ?? C.waterSlow, flow: def.water ? 0 : C.zombieFlow, wind: 1 };
    const speed = def.speed * world.difficulty.speed * haste * slowFactor(world, z, ground) * (z.slow > 0 ? 0.45 : 1);
    const ctx = { def, target, gap: dist(z, target), haste, speed, wantX: 0, wantY: 0, accel: 7 };
    ZOMBIE_STATES[z.state](world, z, dt, ctx);
    if (z.airborne) {
      z.angle = z.attackAngle;
      return;
    }

    z.x += z.kx * dt;
    z.y += z.ky * dt;
    const decay = Math.max(0, 1 - 9 * dt);
    z.kx *= decay;
    z.ky *= decay;
    move(world, z, ctx.wantX, ctx.wantY, dt, ctx.accel, ground);
    face(z, target, def, dt);
  }

  function face(z, target, def, dt) {
    if (z.state === 'windup' || z.state === 'attack') z.angle = z.attackAngle;
    else if (z.state !== 'wander') z.angle = def.turn ? turnToward(z.angle, angleTo(z, target), def.turn * dt) : angleTo(z, target);
    else if (Math.hypot(z.vx, z.vy) > 8) z.angle = Math.atan2(z.vy, z.vx);
  }

  parts.enemies = { wakeBoss, updateZombie };
})();
