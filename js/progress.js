// Fortschritt und Spielstand als reine Logik: was offen ist, welche Punkte Nela hat, was sie gelernt hat.
(() => {
  const BG = (globalThis.BG ??= {});

  const VERSION = 2;
  const CHAPTERS = ['prologue', 'clearing', 'interlude', 'worlds', 'homecoming', 'finished'];
  const HOME_WORLD = 'clearing';
  // Beauftragte ohne Eintrag in config.gifts schenken Punkte statt einer Verbesserung.
  const GIFT_POINTS = 3;
  const STAT_KEYS = ['stings', 'transformed', 'damageTaken', 'helperTransformed', 'time'];
  const UPGRADE_KEYS = ['longSting', 'bigPollen', 'extraHeart', 'swiftWings'];
  const TEACHERS = {
    drone: 'eine Drohne', spitter: 'eine Spuckerin', splitter: 'eine Sporenbiene', stag: 'einen Hirschkäfer',
    dragonfly: 'eine Libelle', wasp: 'eine Wespe', firefly: 'ein Glühwürmchen',
  };
  // In Version 1 zählte unlocked: 0 = Prolog, 1..10 = wählbare Level, 11 = Lichtung befreit.
  const V1_CLEARING_FREED = 11;

  /* ---------- Nachschlagen ---------- */

  function find(list, id, what) {
    const hit = list.find((entry) => entry.id === id);
    if (!hit) throw new Error('progress.js: ' + what + ' "' + id + '" gibt es nicht');
    return hit;
  }
  const worldOf = (id) => find(BG.worlds, id, 'Welt');
  const levelOf = (id) => find(BG.levels, id, 'Level');
  const skillOf = (id) => find(BG.skills.tree, id, 'Skill');
  function hasReached(save, chapter) {
    if (!CHAPTERS.includes(chapter)) throw new Error('progress.js: Kapitel "' + chapter + '" gibt es nicht');
    return CHAPTERS.indexOf(save.chapter) >= CHAPTERS.indexOf(chapter);
  }
  const rankOf = (save, id) => save.skills[id] ?? 0;
  const priceOf = (skill, rank) => skill.costs.slice(0, rank).reduce((sum, cost) => sum + cost, 0);

  const typesIn = (level, tier) => level.groups
    .filter(([, , , minTier = 0]) => minTier <= tier)
    .flatMap(([, , letters]) => [...letters].map((letter) => BG.zombieTypes[letter]));

  // Punkte, wenn im Level alle gerettet werden.
  function fullScore(levelId, tier) {
    const level = levelOf(levelId);
    const { boss } = worldOf(level.world);
    return typesIn(level, tier).reduce((sum, type) => sum + (type === boss ? BG.config.bossScore : 1), 0);
  }

  /* ---------- Neuer und gespeicherter Stand ---------- */

  const zeros = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));
  const newSettings = () => ({ volume: 0.7, muted: false, gentle: false });

  const create = (settings = newSettings()) => ({
    version: VERSION, chapter: 'prologue',
    cleared: {}, rescued: {}, freedWorlds: [],
    skills: {}, equipped: [null, null], healedTypes: [], bonusPoints: 0, giftsTaken: [],
    upgrades: Object.fromEntries(UPGRADE_KEYS.map((key) => [key, false])), helperRecruited: false,
    stats: { ...zeros(STAT_KEYS), defeats: {} },
    settings: { ...settings },
  });

  function parseJson(text) {
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new Error('Die gespeicherten Daten sind beschädigt', { cause });
    }
  }

  function check(ok, field) {
    if (!ok) throw new Error('Feld "' + field + '" ist ungültig');
  }
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const isCount = (value) => Number.isInteger(value) && value >= 0;
  const isListOf = (value, known) => Array.isArray(value) && new Set(value).size === value.length && value.every((entry) => known.includes(entry));
  const isMapOf = (value, known, valid) => isObject(value)
    && Object.entries(value).every(([key, entry]) => known.includes(key) && valid(entry, key));

  function checkCommon(data) {
    check(UPGRADE_KEYS.every((key) => typeof data.upgrades?.[key] === 'boolean'), 'upgrades');
    check(typeof data.helperRecruited === 'boolean', 'helperRecruited');
    check(STAT_KEYS.every((key) => Number.isFinite(data.stats?.[key])), 'stats');
    check(Number.isFinite(data.settings?.volume) && data.settings.volume >= 0 && data.settings.volume <= 1, 'settings.volume');
    check(typeof data.settings.muted === 'boolean' && typeof data.settings.gentle === 'boolean', 'settings');
  }

  const envoyNames = () => BG.levels.filter((level) => level.npc).map((level) => level.npc.name);
  const isTechnique = (id) => skillOf(id).branch === 'technique';

  function checkCurrent(data) {
    const levelIds = BG.levels.map((level) => level.id);
    const skillIds = BG.skills.tree.map((skill) => skill.id);
    check(CHAPTERS.includes(data.chapter), 'chapter');
    check(isMapOf(data.cleared, levelIds, (value) => value === true), 'cleared');
    check(isMapOf(data.rescued, levelIds, isCount), 'rescued');
    check(isListOf(data.freedWorlds, BG.worlds.map((world) => world.id)), 'freedWorlds');
    check(isMapOf(data.skills, skillIds, (rank, id) => Number.isInteger(rank) && rank > 0 && rank <= skillOf(id).costs.length), 'skills');
    check(Array.isArray(data.equipped) && data.equipped.length === 2
      && data.equipped.every((id) => id === null || (data.skills[id] > 0 && isTechnique(id))), 'equipped');
    check(isListOf(data.healedTypes, Object.values(BG.zombieTypes)), 'healedTypes');
    check(isCount(data.bonusPoints), 'bonusPoints');
    check(isListOf(data.giftsTaken, envoyNames()), 'giftsTaken');
    check(isMapOf(data.stats.defeats, levelIds, isCount), 'stats.defeats');
    check(points(data).free >= 0, 'skills');
  }

  function checkVersion1(data) {
    check(isCount(data.unlocked) && data.unlocked <= V1_CLEARING_FREED, 'unlocked');
    check(Array.isArray(data.stats.defeats) && data.stats.defeats.length === 10 && data.stats.defeats.every(isCount), 'stats.defeats');
    check(typeof data.finished === 'boolean', 'finished');
  }

  function chapterFromVersion1({ unlocked }) {
    if (unlocked === 0) return 'prologue';
    return unlocked === V1_CLEARING_FREED ? 'interlude' : 'clearing';
  }

  // Geschaffte Level der alten Fassung zählen, als wären dort alle Zombies von heute gerettet.
  function fromVersion1(data) {
    const levels = worldOf(HOME_WORLD).levels.map((index) => BG.levels[index]);
    const done = levels.slice(0, Math.max(0, data.unlocked - 1));
    const { defeats, ...totals } = data.stats;
    return {
      ...create(data.settings),
      chapter: chapterFromVersion1(data),
      cleared: Object.fromEntries(done.map(({ id }) => [id, true])),
      rescued: Object.fromEntries(done.map(({ id }) => [id, fullScore(id, 0)])),
      freedWorlds: data.unlocked === V1_CLEARING_FREED ? [HOME_WORLD] : [],
      healedTypes: [...new Set(done.flatMap((level) => typesIn(level, 0)))],
      giftsTaken: Object.entries(BG.config.gifts).filter(([, upgrade]) => data.upgrades[upgrade]).map(([name]) => name),
      upgrades: { ...data.upgrades },
      helperRecruited: data.helperRecruited,
      stats: { ...totals, defeats: Object.fromEntries(levels.map(({ id }, i) => [id, defeats[i]]).filter(([, count]) => count > 0)) },
    };
  }

  function parse(text) {
    const data = parseJson(text);
    check(isObject(data), 'Wurzel');
    check(data.version === 1 || data.version === VERSION, 'version');
    checkCommon(data);
    if (data.version === 1) {
      checkVersion1(data);
      return fromVersion1(data);
    }
    checkCurrent(data);
    return data;
  }

  /* ---------- Abfragen ---------- */

  function openWorlds(save) {
    if (hasReached(save, 'worlds')) return BG.worlds.map((world) => world.id);
    return hasReached(save, 'clearing') ? [HOME_WORLD] : [];
  }

  // Das nächste Level öffnet sich mit dem Sieg im vorigen.
  function openLevels(save, worldId) {
    const { levels } = worldOf(worldId);
    if (!openWorlds(save).includes(worldId)) return [];
    return levels.filter((index, step) => step === 0 || save.cleared[BG.levels[levels[step - 1]].id]);
  }

  function tierOf(save, worldId) {
    worldOf(worldId);
    if (worldId === HOME_WORLD) return 0;
    const freedAway = save.freedWorlds.filter((id) => id !== HOME_WORLD);
    const place = freedAway.indexOf(worldId);
    return place >= 0 ? place : freedAway.length;
  }

  function points(save) {
    const earned = save.bonusPoints + Object.values(save.rescued).reduce((sum, score) => sum + score, 0);
    const spent = Object.entries(save.skills).reduce((sum, [id, rank]) => sum + priceOf(skillOf(id), rank), 0);
    return { earned, spent, free: earned - spent };
  }

  function teacherText(type) {
    if (!TEACHERS[type]) throw new Error('progress.js: Für die Lehrerin "' + type + '" fehlt ein Name in TEACHERS');
    return 'Das zeigt dir, wer es kann. Heile zuerst ' + TEACHERS[type] + '.';
  }

  function obstacleTo(save, skill, cost) {
    if (cost === null) return 'Mehr gibt es hier nicht zu lernen.';
    if (skill.branch === 'friend' && !save.helperRecruited) return 'Dafür muss erst eine Freundin mitfliegen.';
    if (skill.teacher && !save.healedTypes.includes(skill.teacher)) return teacherText(skill.teacher);
    const missing = skill.requires.map(skillOf).filter((needed) => rankOf(save, needed.id) === 0);
    if (missing.length) return 'Lerne zuerst ' + missing.map(({ name }) => '„' + name + '“').join(' und ') + '.';
    const lacking = cost - points(save).free;
    if (lacking > 0) return lacking === 1 ? 'Dir fehlt noch ein Punkt.' : 'Dir fehlen noch ' + lacking + ' Punkte.';
    return null;
  }

  function skillState(save, id) {
    const skill = skillOf(id);
    const rank = rankOf(save, id);
    const maxRank = skill.costs.length;
    const cost = rank < maxRank ? skill.costs[rank] : null;
    const reason = obstacleTo(save, skill, cost);
    return { rank, maxRank, cost, buyable: reason === null, reason };
  }

  /* ---------- Befehle ---------- */

  // Die Geschichte läuft nur vorwärts: Wer ein altes Kapitel wiederholt, verliert nichts.
  function advance(save, chapter) {
    if (!hasReached(save, chapter)) save.chapter = chapter;
  }

  const finishPrologue = (save) => advance(save, 'clearing');
  const finishInterlude = (save) => advance(save, 'worlds');
  const finishGame = (save) => advance(save, 'finished');

  function creditRescued(save, levelId, score) {
    const best = save.rescued[levelId] ?? 0;
    save.rescued[levelId] = Math.max(best, score);
    return save.rescued[levelId] - best;
  }

  function addStats(save, stats) {
    for (const key of STAT_KEYS) {
      if (!Number.isFinite(stats[key])) throw new Error('progress.js: Der Versuch nennt keinen Wert für stats.' + key);
      save.stats[key] += stats[key];
    }
  }

  // Meldet, ob dieser Sieg die Welt befreit hat.
  function freeWorldIfCleared(save, worldId) {
    const isDone = worldOf(worldId).levels.every((index) => save.cleared[BG.levels[index].id]);
    if (!isDone || save.freedWorlds.includes(worldId)) return false;
    save.freedWorlds.push(worldId);
    return true;
  }

  // Schreibt gut, was auch ein abgebrochener Versuch bringt, und liefert die neuen Punkte.
  function recordAbandoned(save, { levelId, score, healedTypes, stats }) {
    levelOf(levelId);
    if (!isCount(score)) throw new Error('progress.js: Ungültige Punktzahl ' + score + ' für "' + levelId + '"');
    addStats(save, stats);
    save.healedTypes = [...new Set([...save.healedTypes, ...healedTypes])];
    return creditRescued(save, levelId, score);
  }

  function recordAttempt(save, { levelId, won, score, healedTypes, stats }) {
    const { world } = levelOf(levelId);
    const pointsGained = recordAbandoned(save, { levelId, score, healedTypes, stats });
    if (!won) {
      save.stats.defeats[levelId] = (save.stats.defeats[levelId] ?? 0) + 1;
      return { pointsGained, worldFreed: false, allFreed: false };
    }
    save.cleared[levelId] = true;
    const worldFreed = freeWorldIfCleared(save, world);
    const allFreed = worldFreed && save.freedWorlds.length === BG.worlds.length;
    if (worldFreed && world === HOME_WORLD) {
      // Vor der Königin stößt Juna in jedem Fall dazu.
      save.helperRecruited = true;
      advance(save, 'interlude');
    }
    if (allFreed) advance(save, 'homecoming');
    return { pointsGained, worldFreed, allFreed };
  }

  // Liefert, was es gab; ein zweiter Besuch bringt nichts mehr.
  function takeGift(save, name) {
    if (!envoyNames().includes(name)) throw new Error('progress.js: "' + name + '" hat kein Geschenk');
    if (save.giftsTaken.includes(name)) return { upgrade: null, points: 0 };
    save.giftsTaken.push(name);
    const upgrade = BG.config.gifts[name];
    if (upgrade) {
      save.upgrades[upgrade] = true;
      return { upgrade, points: 0 };
    }
    save.bonusPoints += GIFT_POINTS;
    return { upgrade: null, points: GIFT_POINTS };
  }

  function buySkill(save, id) {
    const { rank, buyable, reason } = skillState(save, id);
    if (!buyable) throw new Error('progress.js: "' + id + '" ist nicht lernbar. ' + reason);
    save.skills[id] = rank + 1;
    const freeSlot = save.equipped.indexOf(null);
    if (rank === 0 && isTechnique(id) && freeSlot >= 0) save.equipped[freeSlot] = id;
  }

  function respec(save) {
    save.skills = {};
    save.equipped = [null, null];
  }

  // Steckt die Technik schon im anderen Platz, tauschen die beiden.
  function equip(save, slot, id) {
    if (slot !== 0 && slot !== 1) throw new Error('progress.js: Den Platz ' + slot + ' gibt es nicht, nur 0 und 1');
    if (id !== null && !(isTechnique(id) && rankOf(save, id) > 0)) {
      throw new Error('progress.js: "' + id + '" ist keine gelernte Technik');
    }
    const other = 1 - slot;
    if (id !== null && save.equipped[other] === id) save.equipped[other] = save.equipped[slot];
    save.equipped[slot] = id;
  }

  BG.progress = {
    create, parse, hasReached, openLevels, openWorlds, tierOf, points, skillState, fullScore,
    finishPrologue, finishInterlude, finishGame, recordAttempt, recordAbandoned, takeGift, buySkill, respec, equip,
  };
})();
