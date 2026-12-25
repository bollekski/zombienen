// Nela: fliegen, stechen, stäuben, ausweichen, sammeln.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { dist, angleTo, angleDiff, emit, puff } = parts.core;
  const { slowFactor, move } = parts.terrain;
  const { stingZombie } = parts.zombies;
  const { equipAbilities, useAbility, tickAbilities, ramThrough } = parts.abilities;

  const HURT_SECONDS = 0.25;

  function createPlayer(world, x, y, equipped) {
    const { maxHp, maxPollen, dashCd } = world.effects.player;
    return {
      id: world.nextId++, x, y, vx: 0, vy: 0, angle: 0, r: C.player.r, hp: maxHp, maxHp,
      pollen: C.player.startPollen, maxPollen, invuln: 0, state: 'fly', stateT: 0, stingCd: 0,
      pollenCd: 0, dashCd: 0, dashCdMax: dashCd, gathering: false, gatherTimer: 0, stingDone: false,
      // Techniken: shield ist die Zahl der Treffer, die der Panzer noch abfängt, glide die restliche Flugzeit.
      abilities: equipAbilities(world, equipped), shield: 0, shieldT: 0, glide: 0, glideSpeed: 1, ram: null, flurry: null,
    };
  }

  function updatePlayer(world, input, dt, pressed) {
    const p = world.player;
    tickPlayer(p, dt);
    const heading = headingOf(input);
    turnPlayer(p, input, heading);
    if (pressed.ability1) useAbility(world, 0);
    if (pressed.ability2) useAbility(world, 1);
    if (pressed.dash && p.dashCd <= 0) startDash(world, heading);
    else if ((p.flurry || (input.sting && p.stingCd <= 0)) && p.state === 'fly') startSting(world);
    if (pressed.pollen && p.pollenCd <= 0) sprayPollen(world);
    movePlayer(world, heading, dt);
    advancePlayerState(world, dt);
    gather(world, dt);
  }

  function tickPlayer(p, dt) {
    for (const timer of ['invuln', 'stingCd', 'pollenCd', 'dashCd']) p[timer] = Math.max(0, p[timer] - dt);
    tickAbilities(p, dt);
  }

  // Flugwunsch mit höchstens Länge 1, damit es diagonal nicht schneller geht.
  function headingOf({ moveX, moveY }) {
    const len = Math.hypot(moveX, moveY);
    const k = len > 1 ? 1 / len : 1;
    return { x: moveX * k, y: moveY * k, active: len > 0.1 };
  }

  function turnPlayer(p, input, heading) {
    if (input.aimX != null && input.aimY != null) p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
    else if (heading.active) p.angle = Math.atan2(heading.y, heading.x);
  }

  function startDash(world, heading) {
    const p = world.player;
    const a = heading.active ? Math.atan2(heading.y, heading.x) : p.angle;
    p.state = 'dash';
    p.stateT = 0;
    p.ram = null;
    p.dashCd = p.dashCdMax;
    p.invuln = Math.max(p.invuln, world.effects.player.dashInvuln);
    p.vx = Math.cos(a) * C.player.dashSpeed;
    p.vy = Math.sin(a) * C.player.dashSpeed;
    emit(world, 'dash', p);
  }

  function startSting(world) {
    const p = world.player;
    p.state = 'sting';
    p.stateT = 0;
    p.stingDone = false;
    p.stingCd = world.effects.player.stingCd;
    p.vx += Math.cos(p.angle) * C.player.stingLunge;
    p.vy += Math.sin(p.angle) * C.player.stingLunge;
    world.stats.stings++;
    emit(world, 'sting', p);
  }

  function sprayPollen(world) {
    const p = world.player;
    if (p.pollen < C.pollen.cost) {
      emit(world, 'pollenEmpty', p);
      return;
    }
    p.pollen -= C.pollen.cost;
    p.pollenCd = C.pollen.cd;
    puff(world, p.x + Math.cos(p.angle) * C.pollen.reach, p.y + Math.sin(p.angle) * C.pollen.reach,
      world.effects.player.pollenRadius);
  }

  // Im Libellenflug berührt Nela weder Wasser noch Schlamm, nur der Wind trägt sie.
  function groundOf(world) {
    const { drag } = world.effects.player;
    const gliding = world.player.glide > 0;
    return { drag: gliding ? 0 : drag, water: C.waterSlow, flow: gliding ? 0 : drag, wind: drag };
  }

  function movePlayer(world, heading, dt) {
    const p = world.player;
    const ground = groundOf(world);
    if (p.state === 'dash') {
      move(world, p, p.vx, p.vy, dt, 0, ground);
      return;
    }
    const speed = world.effects.player.speed * (p.glide > 0 ? p.glideSpeed : 1) * slowFactor(world, p, ground);
    const accel = p.state === 'hurt' ? C.player.accel * 0.5 : C.player.accel;
    move(world, p, heading.x * speed, heading.y * speed, dt, accel, ground);
  }

  function stateSeconds(p) {
    if (p.state === 'dash') return p.ram ? p.ram.seconds : C.player.dashDur;
    if (p.state === 'sting') return p.flurry ? p.flurry.seconds : C.player.stingDur;
    return HURT_SECONDS;
  }

  function advancePlayerState(world, dt) {
    const p = world.player;
    if (p.state === 'fly') return;
    p.stateT += dt / stateSeconds(p);
    if (p.ram) ramThrough(world);
    if (p.state === 'sting' && !p.stingDone && p.stateT >= 0.35) {
      p.stingDone = true;
      landSting(world);
    }
    if (p.stateT < 1) return;
    if (p.state === 'sting') countFlurry(p);
    p.state = 'fly';
    p.stateT = 0;
    p.ram = null;
  }

  function countFlurry(p) {
    if (p.flurry && --p.flurry.left === 0) p.flurry = null;
  }

  function landSting(world) {
    const p = world.player;
    const { stingReach, stingPower } = world.effects.player;
    const power = stingPower * (p.flurry ? p.flurry.power : 1);
    for (const z of world.zombies) {
      const d = dist(p, z);
      if (z.dormant || d > stingReach + z.r) continue;
      if (d > p.r + z.r && angleDiff(angleTo(p, z), p.angle) > C.player.stingArc) continue;
      stingZombie(world, z, power, p);
    }
  }

  function gather(world, dt) {
    const p = world.player;
    p.gathering = false;
    p.gatherTimer = Math.max(0, p.gatherTimer - dt);
    if (p.pollen >= p.maxPollen) return;
    let source = null;
    for (const list of [world.flowers, world.plants]) {
      for (const f of list) {
        if (f.pollen > 0.02 && dist(f, p) < f.r + C.flower.gatherRange && (!source || dist(f, p) < dist(source, p))) {
          source = f;
        }
      }
    }
    if (!source) return;
    const amount = Math.min(C.flower.rate * dt, source.pollen * C.flower.capacity, p.maxPollen - p.pollen);
    p.pollen += amount;
    source.pollen -= amount / C.flower.capacity;
    p.gathering = true;
    if (p.gatherTimer === 0) {
      p.gatherTimer = 0.18;
      emit(world, 'gather', source);
    }
  }

  parts.player = { createPlayer, updatePlayer };
})();
