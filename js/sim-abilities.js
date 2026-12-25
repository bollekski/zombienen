// Techniken, die Nela von Geheilten gelernt hat. Zwei davon trägt sie bei sich.
(() => {
  const BG = (globalThis.BG ??= {});
  const parts = BG.simParts;
  const C = BG.config;
  const { dist, emit, puff } = parts.core;
  const { isGone, stagger, stingZombie } = parts.zombies;

  // Lässt alle Wachen ringsum taumeln und bricht ihre Angriffe ab.
  function dazzle(world, p, skill) {
    for (const z of world.zombies) {
      if (z.dormant || z.stuck || z.shelled || z.state === 'paralyzed' || dist(z, p) > skill.radius + z.r) continue;
      if (isGone(z) && !z.faded) continue;
      stagger(z, skill.seconds * (z.boss ? 0.5 : 1));
    }
  }

  // `skill` trägt Rang und Werte aus BG.skills.effects.
  const ABILITIES = {
    ramSting(world, p, skill) {
      p.state = 'dash';
      p.stateT = 0;
      p.ram = { power: skill.power * world.effects.player.stingPower, seconds: skill.seconds, hit: [] };
      p.invuln = Math.max(p.invuln, skill.seconds + 0.12);
      p.vx = Math.cos(p.angle) * skill.speed;
      p.vy = Math.sin(p.angle) * skill.speed;
    },

    honeyShot(world, p, skill) {
      const [dx, dy] = [Math.cos(p.angle), Math.sin(p.angle)];
      world.projectiles.push({
        id: world.nextId++, kind: 'honeyShot', x: p.x + dx * p.r, y: p.y + dy * p.r, vx: dx * skill.speed, vy: dy * skill.speed,
        r: C.honeyShotR, life: skill.life, power: skill.power * world.effects.player.stingPower, slow: skill.slow,
      });
    },

    bloomBurst(world, p, skill) {
      p.pollen -= pollenFor(skill);
      puff(world, p.x, p.y, skill.radius);
      dazzle(world, p, skill);
    },

    beetleShell(world, p, skill) {
      p.shield = skill.hits;
      p.shieldT = skill.seconds;
    },

    dragonGlide(world, p, skill) {
      p.glide = skill.seconds;
      p.glideSpeed = skill.speed;
    },

    tripleSting(world, p, skill) {
      p.flurry = { left: 3, power: skill.power, seconds: skill.seconds };
      p.stingCd = 0;
      // Ein laufender Stich zählte sonst als erster der drei.
      if (p.state === 'sting') Object.assign(p, { state: 'fly', stateT: 0 });
    },

    glowFlash: dazzle,
  };
  const pollenFor = ({ clouds = 0 }) => clouds * C.pollen.cost;

  // Die ausgerüsteten Techniken samt Abklingzeit; `equipped` sind zwei Kennungen oder null.
  function equipAbilities(world, equipped) {
    if (equipped.length !== 2) throw new Error(`Es gibt genau zwei Plätze für Techniken, nicht ${equipped.length}`);
    return equipped.map((id) => {
      if (id === null) return null;
      if (!ABILITIES[id]) throw new Error(`Unbekannte Technik: ${id}`);
      const skill = world.effects.abilities[id];
      if (!skill) throw new Error(`Technik ${id} ist ausgerüstet, aber nicht gelernt`);
      return { id, rank: skill.rank, cd: 0, cdMax: skill.cd };
    });
  }

  function useAbility(world, slot) {
    const p = world.player;
    const ability = p.abilities[slot];
    if (!ability) return;
    const skill = world.effects.abilities[ability.id];
    const short = p.pollen < pollenFor(skill);
    if (ability.cd > 0 || short) {
      emit(world, 'abilityBlocked', p, { id: ability.id, reason: ability.cd > 0 ? 'cooldown' : 'pollen' });
      return;
    }
    ability.cd = ability.cdMax;
    emit(world, 'ability', p, { id: ability.id, rank: ability.rank, radius: skill.radius ?? null });
    ABILITIES[ability.id](world, p, skill);
  }

  function tickAbilities(p, dt) {
    for (const ability of p.abilities) if (ability) ability.cd = Math.max(0, ability.cd - dt);
    p.glide = Math.max(0, p.glide - dt);
    p.shieldT = Math.max(0, p.shieldT - dt);
    if (p.shieldT === 0) p.shield = 0;
  }

  // Der Rammstich trifft jeden auf seiner Bahn einmal.
  function ramThrough(world) {
    const p = world.player;
    for (const z of world.zombies) {
      if (z.dormant || p.ram.hit.includes(z.id) || dist(p, z) > p.r + z.r + 14) continue;
      p.ram.hit.push(z.id);
      stingZombie(world, z, p.ram.power, p);
    }
  }

  parts.abilities = { equipAbilities, useAbility, tickAbilities, ramThrough };
})();
