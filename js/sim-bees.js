// Schaden an Nela und Juna.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { dist, angleTo, emit } = parts.core;

  function hurtPlayer(world, amount, from) {
    const p = world.player;
    if (p.invuln > 0 || world.status !== 'playing') return;
    if (p.shield > 0) {
      p.shield--;
      p.invuln = C.shieldInvuln;
      emit(world, 'shieldHit', p, { left: p.shield });
      return;
    }
    const taken = Math.min(p.hp, amount * world.effects.player.damageTaken * (world.gentle ? 0.5 : 1));
    p.hp -= taken;
    world.stats.damageTaken += taken;
    p.invuln = C.player.invuln;
    p.state = 'hurt';
    p.stateT = 0;
    const a = angleTo(from, p);
    p.vx = Math.cos(a) * 260;
    p.vy = Math.sin(a) * 260;
    emit(world, 'playerHurt', p, { amount: taken });
    if (p.hp <= 0 && !rescuePlayer(world)) losePlayer(world);
  }

  // Einmal je Level fängt Juna Nela auf. Liefert, ob es gelang.
  function rescuePlayer(world) {
    const h = world.helper;
    if (!h || h.rescues === 0) return false;
    const p = world.player;
    h.rescues--;
    p.hp = C.helper.rescueHp;
    p.invuln = C.helper.rescueInvuln;
    emit(world, 'junaRescue', p);
    bark(world, 'rescue', true);
    return true;
  }

  function losePlayer(world) {
    const p = world.player;
    p.hp = 0;
    p.state = 'dead';
    world.status = 'lost';
    emit(world, 'playerDied', p);
    emit(world, 'lost', p);
  }

  function bark(world, key, urgent) {
    const h = world.helper;
    if (!h || (h.barkCd > 0 && !urgent)) return;
    h.barkCd = C.helper.barkGap;
    emit(world, 'helperBark', h, { key });
  }

  function hurtHelper(world, amount) {
    const h = world.helper;
    if (h.invuln > 0 || h.state === 'dazed') return;
    h.hp = Math.max(0, h.hp - amount);
    h.invuln = 1;
    emit(world, 'helperHurt', h, { amount });
    if (h.hp === 0) {
      h.state = 'dazed';
      h.stateT = 0;
      emit(world, 'helperDazed', h);
      bark(world, 'dazed', true);
    } else if (h.hp <= h.maxHp * 0.35) {
      bark(world, 'lowHp');
    }
  }

  // Trifft Nela oder Juna im Umkreis eines Angriffs.
  function hitBees(world, at, radius, amount) {
    let hit = false;
    const p = world.player;
    if (dist(at, p) < radius + p.r && p.invuln <= 0) {
      hurtPlayer(world, amount, at);
      hit = true;
    }
    const h = world.helper;
    if (h && h.state !== 'dazed' && dist(at, h) < radius + h.r && h.invuln <= 0) {
      hurtHelper(world, amount);
      hit = true;
    }
    return hit;
  }

  // Saugt Nela Pollen ab. Liefert, ob sie getroffen wurde.
  function drainPlayer(world, at, radius, amount) {
    const p = world.player;
    if (dist(at, p) >= radius + p.r || p.invuln > 0) return false;
    const drained = Math.min(p.pollen, amount);
    p.pollen -= drained;
    emit(world, 'pollenDrained', p, { amount: drained });
    return true;
  }

  parts.bees = { hurtPlayer, bark, hurtHelper, hitBees, drainPlayer };
})();
