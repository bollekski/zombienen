// Angriffe der Zombies, von der Ankündigung bis zum Treffer.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const A = C.attack;
  const { TAU, between, dist, clamp, angleTo, angleDiff, turnToward, emit, addSporeRing } = parts.core;
  const { lineClear, collide } = parts.terrain;
  const { hitBees, drainPlayer } = parts.bees;
  const { addZombie, wake } = parts.zombies;

  const RING_AT_ONCE = C.ring.warn;

  const damageOf = (world, kind) => world.difficulty.damage * A.damage[kind];
  const mouthOf = (z) => ({ x: z.x + Math.cos(z.attackAngle) * z.r, y: z.y + Math.sin(z.attackAngle) * z.r });
  const inBite = (z, target, gap, range = A.biteRange) => gap < z.r + target.r + range;
  const spotOf = (z) => ({ x: z.targetX, y: z.targetY });
  // Wer sich langsam dreht, greift nur an, was er vor sich hat.
  const isFacing = (z, target) => !C.zombie[z.type].turn || angleDiff(z.angle, angleTo(z, target)) < 0.4;

  function lunge(z, ctx, speed, accel = 30) {
    ctx.wantX = Math.cos(z.attackAngle) * speed;
    ctx.wantY = Math.sin(z.attackAngle) * speed;
    ctx.accel = accel;
  }

  // Jede Angriffsart:
  // ready(world, z, target, gap)  passt sie gerade?
  // seconds                       Dauer nach der Ankündigung
  // reach(z)                      Länge oder Radius der Ankündigung
  // spot(z, target)               Zielpunkt am Boden, solange er noch wandert
  // launch, during, finish        Beginn, jeder Schritt, Ende
  const ATTACKS = {
    bite: {
      seconds: A.biteDur,
      ready: (world, z, target, gap) => inBite(z, target, gap) && isFacing(z, target),
      reach: (z) => z.r + A.biteRange * 0.7 + A.biteLunge * A.biteDur,
      during(world, z, ctx) {
        lunge(z, ctx, A.biteLunge);
        if (!z.hitDone && z.stateT > 0.3) z.hitDone = hitBees(world, mouthOf(z), A.biteRange * 0.7, damageOf(world, 'bite'));
      },
    },

    drain: {
      seconds: A.biteDur,
      ready: (world, z, target, gap) => inBite(z, target, gap),
      reach: (z) => z.r + A.biteRange * 0.7 + A.biteLunge * A.biteDur,
      during(world, z, ctx) {
        lunge(z, ctx, A.biteLunge);
        if (!z.hitDone && z.stateT > 0.3) z.hitDone = drainPlayer(world, mouthOf(z), A.biteRange * 0.7, A.drainAmount);
      },
    },

    combo: {
      seconds: A.comboDur,
      ready: (world, z, target, gap) => inBite(z, target, gap, A.comboRange),
      reach: (z) => z.r + A.biteRange * 0.7 + A.comboLunge * A.comboDur / 6,
      launch(world, z) {
        z.beat = 0;
      },
      during(world, z, ctx) {
        const beat = Math.min(2, Math.floor(z.stateT * 3));
        if (beat !== z.beat) {
          z.beat = beat;
          z.hitDone = false;
          z.attackAngle = turnToward(z.attackAngle, angleTo(z, ctx.target), A.comboTurn);
          emit(world, 'zombieAttack', z, { attackKind: 'combo' });
        }
        const within = z.stateT * 3 - beat;
        lunge(z, ctx, within < 0.5 ? A.comboLunge : 0);
        if (!z.hitDone && within > 0.2) z.hitDone = hitBees(world, mouthOf(z), A.biteRange * 0.7, damageOf(world, 'combo'));
      },
    },

    charge: {
      seconds: A.chargeDur,
      ready: (world, z, target, gap) => gap > A.chargeMin && gap < (z.boss ? A.bossRange : A.chargeMax)
        && isFacing(z, target) && lineClear(world, z, target, z.r),
      reach: () => A.chargeSpeed * A.chargeDur,
      during(world, z, ctx) {
        lunge(z, ctx, A.chargeSpeed);
        if (!z.hitDone) z.hitDone = hitBees(world, z, z.r, damageOf(world, 'charge'));
      },
    },

    dart: {
      seconds: A.dartDur,
      ready: (world, z, target, gap) => gap > A.dartMin && gap < (z.boss ? A.bossRange : A.dartMax)
        && lineClear(world, z, target, z.r),
      reach: () => A.dartSpeed * A.dartDur,
      during(world, z, ctx) {
        lunge(z, ctx, A.dartSpeed, 60);
        if (!z.hitDone) z.hitDone = hitBees(world, z, z.r, damageOf(world, 'dart'));
      },
    },

    spit: {
      seconds: 0.25,
      ready: (world, z, target, gap) => gap < (z.boss ? A.bossRange : A.spitMax + 40) && lineClear(world, z, target, 6),
      reach: () => A.spitMax,
      launch(world, z) {
        const mouth = (angle) => ({ x: z.x + Math.cos(angle) * z.r, y: z.y + Math.sin(angle) * z.r });
        for (const off of z.fan) {
          const angle = z.attackAngle + off;
          world.projectiles.push({
            id: world.nextId++, kind: 'resin', ...mouth(angle),
            vx: Math.cos(angle) * A.resinSpeed, vy: Math.sin(angle) * A.resinSpeed, r: A.resinR, life: A.resinLife,
          });
        }
      },
    },

    burst: {
      seconds: 0.25,
      ready: (world, z, target, gap) => gap < A.burstRadius * 1.6,
      reach: () => A.burstReach,
      launch(world, z) {
        addSporeRing(world, z, A.burstReach, RING_AT_ONCE);
        emit(world, 'sporePulse', z);
      },
    },

    leap: {
      seconds: A.leapDur,
      ready: (world, z, target, gap) => gap > A.leapMin && gap < (z.boss ? A.bossRange : A.leapMax),
      reach: (z) => A.leapRadius + (z.boss ? 30 : 0),
      spot: (z, target) => ({ x: target.x, y: target.y }),
      launch(world, z) {
        z.airborne = true;
        z.leapFrom = { x: z.x, y: z.y };
      },
      during(world, z) {
        const t = clamp(z.stateT, 0, 1);
        z.x = z.leapFrom.x + (z.targetX - z.leapFrom.x) * t;
        z.y = z.leapFrom.y + (z.targetY - z.leapFrom.y) * t;
      },
      finish(world, z) {
        Object.assign(z, spotOf(z), { airborne: false, vx: 0, vy: 0 });
        collide(world, z);
        emit(world, 'leapLand', spotOf(z), { radius: z.reach });
        hitBees(world, spotOf(z), z.reach - 10, damageOf(world, 'leap'));
      },
    },

    // Borkenkäfer brechen selbst hervor; ein Endgegner lässt den Boden unter seinem Ziel aufbrechen.
    erupt: {
      seconds: 0.3,
      ready: (world, z, target, gap) => gap < (z.boss ? A.bossRange : A.digRange),
      reach: () => A.eruptRadius,
      spot: (z, target) => (z.buried ? { x: z.x, y: z.y } : { x: target.x, y: target.y }),
      launch(world, z) {
        if (z.buried) Object.assign(z, spotOf(z), { buried: false });
        emit(world, 'erupt', spotOf(z), { radius: z.reach });
        hitBees(world, spotOf(z), z.reach - 10, damageOf(world, 'erupt'));
      },
    },

    flash: {
      seconds: 0.25,
      ready: (world, z, target, gap) => gap < (z.boss ? A.bossRange : A.fadeRange),
      reach: (z) => A.flashRadius + (z.boss ? 40 : 0),
      launch(world, z) {
        emit(world, 'flash', z, { radius: z.reach });
        hitBees(world, z, z.reach - 10, damageOf(world, 'flash'));
      },
    },

    summon: {
      seconds: 0.4,
      ready: (world) => world.zombies.filter((z) => z.summoned).length < C.maxSummoned,
      reach: (z) => z.r + 60,
      launch(world, z) {
        const { type, count } = C.zombie[z.type].summon;
        const turn = between(world, 0, TAU);
        for (let i = 0; i < count; i++) {
          const a = turn + (i / count) * TAU;
          const follower = addZombie(world, type, z.x + Math.cos(a) * (z.r + 45), z.y + Math.sin(a) * (z.r + 45));
          Object.assign(follower, { summoned: true, state: 'chase', cooldown: 1 });
        }
        emit(world, 'summoned', z, { zombieType: type, count });
      },
    },

    // Die Amme weckt einen Gelähmten. Ist er inzwischen verwandelt, geht sie leer aus.
    tend: {
      seconds: 0.25,
      reach: () => A.tendRange,
      launch(world, z) {
        const patient = world.zombies.find((o) => o.id === z.patientId && o.state === 'paralyzed');
        z.cooldown = A.tendRest;
        if (!patient) return;
        wake(world, patient);
        emit(world, 'tended', patient, { zombieId: patient.id });
      },
    },
  };

  function fanOf(z) {
    const fans = C.zombie[z.type].fans;
    return fans ? fans[z.phase] : A.spitFan;
  }

  function startWindup(world, z, kind, target) {
    const attack = ATTACKS[kind];
    const spot = attack.spot?.(z, target);
    Object.assign(z, {
      state: 'windup', stateT: 0, attackKind: kind, hitDone: false, reach: attack.reach(z),
      attackAngle: C.zombie[z.type].turn ? z.angle : angleTo(z, target),
      targetX: spot ? spot.x : null, targetY: spot ? spot.y : null, fan: kind === 'spit' ? fanOf(z) : null,
    });
  }

  // Manche Angriffe beginnen damit, dass der Zombie verschwindet.
  function beginAttack(world, z, kind, target) {
    if (kind === 'erupt' && C.zombie[z.type].digs) {
      z.buried = true;
      z.hideT = A.digMax;
      emit(world, 'burrow', z, { zombieId: z.id });
    } else if (kind === 'flash') {
      z.faded = true;
      z.hideT = A.fadeTime;
    } else {
      startWindup(world, z, kind, target);
    }
  }

  function chooseAttack(world, z, target, gap) {
    if (z.cooldown > 0 || isCrowded(world)) return;
    if (z.boss) {
      chooseBossAttack(world, z, target, gap);
      return;
    }
    const kind = C.zombie[z.type].attacks.find((k) => ATTACKS[k].ready(world, z, target, gap));
    if (kind) beginAttack(world, z, kind, target);
  }

  function isCrowded(world) {
    const busy = world.zombies.filter((o) => o.buried || o.faded
      || (o.attackKind !== 'tend' && (o.state === 'windup' || o.state === 'attack'))).length;
    return busy >= world.difficulty.attackers;
  }

  function chooseBossAttack(world, z, target, gap) {
    const def = C.zombie[z.type];
    const pattern = def.phases[z.phase];
    const next = pattern[z.attackCount % pattern.length];
    const ready = ATTACKS[next.kind].ready(world, z, target, gap);
    if (def.close && next.kind !== 'burst' && next.kind !== 'summon' && ATTACKS[def.close].ready(world, z, target, gap)) {
      startWindup(world, z, def.close, target);
    } else if (ready) {
      z.repeat = next.times - 1;
      z.attackCount++;
      beginAttack(world, z, next.kind, target);
    } else if (next.kind === 'summon') {
      z.attackCount++;
    }
  }

  function launchAttack(world, z) {
    z.state = 'attack';
    z.stateT = 0;
    emit(world, 'zombieAttack', z, { attackKind: z.attackKind });
    ATTACKS[z.attackKind].launch?.(world, z);
  }

  // Ein Schritt des laufenden Angriffs; danach folgt die Wiederholung oder die Erholung.
  function continueAttack(world, z, dt, ctx) {
    const attack = ATTACKS[z.attackKind];
    attack.during?.(world, z, ctx);
    z.stateT += dt / attack.seconds;
    if (z.stateT < 1) return;
    attack.finish?.(world, z);
    z.hurried = z.repeat > 0;
    if (z.hurried) {
      z.repeat--;
      beginAttack(world, z, z.attackKind, ctx.target);
      if (z.faded) z.state = 'chase';
      return;
    }
    z.state = 'recover';
    z.stateT = 0;
  }

  // Zielt während der Ankündigung nach, solange der Angriff noch nicht festliegt.
  function trackTarget(world, z, target, dt) {
    const { turn } = C.zombie[z.type];
    const wanted = aimAt(z, target);
    z.attackAngle = turn ? turnToward(z.attackAngle, wanted, turn * dt) : wanted;
    const spot = ATTACKS[z.attackKind].spot?.(z, target);
    if (spot) Object.assign(z, { targetX: spot.x, targetY: spot.y });
  }

  function aimAt(z, target) {
    if (z.attackKind !== 'spit') return angleTo(z, target);
    const t = dist(z, target) / A.resinSpeed;
    // Vorhalt nur zum Teil, damit ein Richtungswechsel noch rettet.
    return Math.atan2(target.y + target.vy * t * 0.7 - z.y, target.x + target.vx * t * 0.7 - z.x);
  }

  parts.attacks = { startWindup, chooseAttack, launchAttack, continueAttack, trackTarget };
})();
