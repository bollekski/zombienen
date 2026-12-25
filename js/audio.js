// Klang und Musik entstehen vollständig per WebAudio, damit das Spiel ohne Dateien auskommt.
(() => {
  const BG = (globalThis.BG ??= {});

  const note = (midi) => 440 * 2 ** ((midi - 69) / 12);

  // Je Stimmung: Grundton, Tonleiter, Akkordfolge (Stufen), Schlagdauer, Klangfarbe und Dichte der Melodie.
  // Freiwillig: arp    gebrochene Akkorde in dieser Klangfarbe    bass   Schläge im Takt, auf denen der Bass spielt
  //             shaker leises Rascheln auf jedem zweiten Schlag   drone  liegender Grundton, tiefe Stufe
  //             air    Dauergeräusch des Orts { freq, q, gain }   calls  Rufe aus der Umgebung, siehe CALLS
  const MOODS = {
    // Die Kennungen der fünf Welten
    clearing: { root: 60, scale: [0, 2, 4, 7, 9], chords: [0, 3, 1, 2], beat: 0.42, wave: 'triangle', density: 0.6, calls: 'songbird' },
    broadleaf: { root: 55, scale: [0, 2, 4, 5, 7, 9, 10], chords: [0, 3, 6, 4], beat: 0.38, wave: 'triangle', density: 0.55, bass: [0, 3, 4, 7], shaker: 0.05, calls: 'woodpecker', air: { freq: 900, q: 0.4, gain: 0.012 } },
    river: { root: 62, scale: [0, 2, 4, 7, 9], chords: [0, 2, 3, 4], beat: 0.3, wave: 'sine', density: 0.4, arp: 'triangle', bass: [0, 4], calls: 'drops', air: { freq: 1400, q: 0.5, gain: 0.03 } },
    conifer: { root: 50, scale: [0, 2, 3, 5, 7, 8, 10], chords: [0, 5, 3, 4], beat: 0.44, wave: 'triangle', density: 0.42, bass: [0, 2, 4, 6], drone: true, shaker: 0.035, calls: 'cuckoo', air: { freq: 420, q: 0.8, gain: 0.03 } },
    moor: { root: 49, scale: [0, 1, 5, 7, 8], chords: [0, 1, 0, 3], beat: 0.62, wave: 'sine', density: 0.38, drone: true, calls: 'frogs', air: { freq: 260, q: 1.2, gain: 0.03 } },
    // Dunklere Abschnitte der Lichtung
    forest: { root: 55, scale: [0, 2, 3, 7, 9], chords: [0, 2, 1, 3], beat: 0.5, wave: 'triangle', density: 0.5, calls: 'songbird' },
    grove: { root: 52, scale: [0, 1, 3, 7, 8], chords: [0, 1, 0, 3], beat: 0.56, wave: 'sine', density: 0.4, drone: true },
    // Szenen
    boss: { root: 50, scale: [0, 2, 3, 7, 8], chords: [0, 0, 4, 1], beat: 0.28, wave: 'square', density: 0.7, bass: [0, 2, 3, 4, 6], shaker: 0.09 },
    nest: { root: 57, scale: [0, 3, 5, 7, 10], chords: [0, 2, 3, 1], beat: 0.66, wave: 'sine', density: 0.35 },
    festival: { root: 60, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 3, 4, 0, 5, 3, 4, 0], beat: 0.26, wave: 'triangle', density: 0.7, arp: 'sine', bass: [0, 3, 4, 6], shaker: 0.08 },
    ending: { root: 62, scale: [0, 2, 4, 7, 9], chords: [0, 2, 3, 0], beat: 0.48, wave: 'triangle', density: 0.75 },
  };

  // Rufe: Töne als [Zeitpunkt, Tonhöhe, Zieltonhöhe, Dauer, Lautstärke, Klangfarbe], Wahrscheinlichkeit je Takt.
  const CALLS = {
    songbird: { chance: 0.3, notes: [[0, 98, 101, 0.09, 0.025], [0.13, 101, 96, 0.08, 0.025], [0.25, 99, 103, 0.12, 0.02]] },
    woodpecker: { chance: 0.22, notes: Array.from({ length: 9 }, (_, i) => [i * 0.052, 74, 62, 0.035, 0.05 - i * 0.003, 'square']) },
    drops: { chance: 0.55, notes: [[0, 84, 96, 0.07, 0.05], [0.21, 88, 99, 0.06, 0.035], [0.5, 81, 93, 0.08, 0.03]] },
    cuckoo: { chance: 0.2, notes: [[0, 79, 78.6, 0.24, 0.04], [0.42, 75, 74.6, 0.36, 0.04]] },
    frogs: { chance: 0.4, notes: [[0, 45, 43, 0.12, 0.09, 'sawtooth'], [0.17, 45, 42, 0.16, 0.08, 'sawtooth'], [0.62, 50, 48, 0.1, 0.05, 'sawtooth'], [0.76, 50, 47, 0.14, 0.045, 'sawtooth']] },
  };

  function create() {
    let ctx = null;
    let master, music, effects, buzzGain, buzzOsc, noise, air;
    let volume = 1, muted = false, mood = 'clearing', step = 0, nextTime = 0;
    let lastGather = 0;
    let melodyDegree = 0;
    // Zeitpunkt des letzten Klangs je Name
    const lastPlayed = new Map();

    function applyVolume() {
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.03);
    }

    function gainNode(value, target) {
      const g = ctx.createGain();
      g.gain.value = value;
      g.connect(target);
      return g;
    }

    function setupBuzz() {
      buzzGain = gainNode(0, effects);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      filter.connect(buzzGain);
      buzzOsc = [0, 9].map((detune) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 180;
        osc.detune.value = detune * 3;
        osc.connect(filter);
        osc.start();
        return osc;
      });
    }

    // Dauergeräusch des Orts: Rauschen durch einen Filter, den die Stimmung einstellt.
    function setupAir() {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const gain = gainNode(0, music);
      source.connect(filter);
      filter.connect(gain);
      source.start();
      air = { filter, gain };
      tuneAir();
    }

    function tuneAir() {
      if (!ctx) return;
      const place = MOODS[mood].air;
      const now = ctx.currentTime;
      air.gain.gain.setTargetAtTime(place ? place.gain : 0, now, 0.8);
      if (!place) return;
      air.filter.frequency.setTargetAtTime(place.freq, now, 0.8);
      air.filter.Q.setTargetAtTime(place.q, now, 0.8);
    }

    // Browser erlauben Ton erst nach einer Eingabe.
    function unlock() {
      if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        return;
      }
      ctx = new AudioContext();
      // Fängt Lautstärkespitzen ab, wenn im Gefecht viele Klänge zusammenfallen.
      const limiter = ctx.createDynamicsCompressor();
      limiter.connect(ctx.destination);
      master = gainNode(muted ? 0 : volume, limiter);
      music = gainNode(0.8, master);
      effects = gainNode(0.8, master);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      setupBuzz();
      setupAir();
      nextTime = ctx.currentTime + 0.1;
      setInterval(schedule, 120);
    }

    function envelope(target, at, peak, attack, duration) {
      const g = gainNode(0, target);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      return g;
    }

    function tone({ freq, to = freq, wave = 'sine', duration = 0.15, peak = 0.2, attack = 0.008, delay = 0, at, target = effects }) {
      const start = (at === undefined ? ctx.currentTime : at) + delay;
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(to, start + duration);
      osc.connect(envelope(target, start, peak, attack, duration));
      osc.start(start);
      osc.stop(start + duration + 0.05);
    }

    function hiss({ freq, to = freq, duration = 0.2, peak = 0.2, q = 1, delay = 0, at, target = effects }) {
      const start = (at === undefined ? ctx.currentTime : at) + delay;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = q;
      filter.frequency.setValueAtTime(freq, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + duration);
      source.connect(filter);
      filter.connect(envelope(target, start, peak, 0.01, duration));
      source.start(start);
      source.stop(start + duration + 0.05);
    }

    const melody = (midis, gap, options) => midis.forEach((m, i) => tone({ freq: note(m), delay: i * gap, ...options }));

    // Klang je Angriffsart. Die Ankündigung sieht man, der Angriff selbst ist zu hören.
    const growl = () => tone({ freq: 210, to: 80, wave: 'sawtooth', duration: 0.18, peak: 0.1 });
    const attackSounds = {
      bite: growl,
      charge: () => { tone({ freq: 120, to: 55, wave: 'sawtooth', duration: 0.5, peak: 0.16 }); hiss({ freq: 260, to: 900, duration: 0.5, peak: 0.16 }); },
      spit: () => { tone({ freq: 300, to: 120, wave: 'triangle', duration: 0.14, peak: 0.16 }); hiss({ freq: 900, to: 300, duration: 0.14, peak: 0.14, q: 2 }); },
      burst: () => tone({ freq: 90, to: 40, wave: 'sawtooth', duration: 0.5, peak: 0.16 }),
      dart: () => { hiss({ freq: 700, to: 5200, duration: 0.34, peak: 0.24, q: 2 }); tone({ freq: 320, to: 760, wave: 'sawtooth', duration: 0.3, peak: 0.05 }); },
      leap: () => tone({ freq: 180, to: 620, wave: 'triangle', duration: 0.24, peak: 0.18 }),
      combo: () => { hiss({ freq: 1800, to: 3600, duration: 0.08, peak: 0.16, q: 3 }); tone({ freq: 260, to: 150, wave: 'sawtooth', duration: 0.09, peak: 0.1 }); },
      drain: () => tone({ freq: 880, to: 1250, wave: 'sawtooth', duration: 0.22, peak: 0.035 }),
      summon: () => [0, 0.14, 0.28].forEach((delay, i) => tone({ freq: 130 + i * 45, to: 200 + i * 60, wave: 'sawtooth', duration: 0.26, peak: 0.1, delay })),
      tend: () => melody([70, 73, 77], 0.09, { wave: 'sine', duration: 0.24, peak: 0.12 }),
      // Ausbruch und Blitz haben ihr eigenes Ereignis im selben Augenblick.
      erupt: () => {}, flash: () => {},
    };
    const abilitySounds = {
      ramSting: () => { hiss({ freq: 300, to: 2400, duration: 0.26, peak: 0.26 }); tone({ freq: 110, to: 330, wave: 'square', duration: 0.24, peak: 0.1 }); },
      honeyShot: () => { tone({ freq: 520, to: 190, wave: 'triangle', duration: 0.18, peak: 0.22 }); hiss({ freq: 1200, to: 500, duration: 0.12, peak: 0.12 }); },
      bloomBurst: () => { melody([67, 72, 76, 79, 84], 0.04, { wave: 'triangle', duration: 0.5, peak: 0.13 }); hiss({ freq: 2600, to: 700, duration: 0.6, peak: 0.24, q: 0.6 }); },
      beetleShell: () => { [196, 294, 440].forEach((freq) => tone({ freq, to: freq * 0.98, wave: 'triangle', duration: 0.34, peak: 0.12 })); hiss({ freq: 3000, to: 1200, duration: 0.07, peak: 0.16, q: 4 }); },
      dragonGlide: () => { hiss({ freq: 600, to: 3800, duration: 0.55, peak: 0.18, q: 1.4 }); melody([79, 84, 91], 0.06, { duration: 0.4, peak: 0.09 }); },
      tripleSting: () => [0, 0.07, 0.14].forEach((delay, i) => hiss({ freq: 1800 + i * 700, to: 4800, duration: 0.07, peak: 0.16, q: 3, delay })),
      glowFlash: () => { melody([84, 91, 96], 0.03, { duration: 0.7, peak: 0.13 }); hiss({ freq: 6000, to: 2400, duration: 0.4, peak: 0.14, q: 0.8 }); },
    };
    const choose = (table, key, field) => {
      if (!table[key]) throw new Error('audio.js: kein Klang für ' + field + ' "' + key + '"');
      table[key]();
    };

    const sounds = {
      sting: () => hiss({ freq: 1400, to: 4200, duration: 0.09, peak: 0.18, q: 3 }),
      stingHit: () => { tone({ freq: 340, to: 90, wave: 'square', duration: 0.1, peak: 0.18 }); hiss({ freq: 2500, duration: 0.06, peak: 0.2 }); },
      paralyzed: () => melody([84, 79, 74], 0.07, { wave: 'triangle', duration: 0.2, peak: 0.16 }),
      woke: () => tone({ freq: 90, to: 200, wave: 'sawtooth', duration: 0.35, peak: 0.12 }),
      pollenPuff: () => hiss({ freq: 3200, to: 900, duration: 0.45, peak: 0.25, q: 0.7 }),
      pollenEmpty: () => tone({ freq: 190, to: 120, wave: 'triangle', duration: 0.14, peak: 0.2 }),
      transformed: () => melody([72, 76, 79, 84, 88], 0.07, { wave: 'triangle', duration: 0.5, peak: 0.15 }),
      playerHurt: () => tone({ freq: 420, to: 110, wave: 'sawtooth', duration: 0.28, peak: 0.22 }),
      playerDied: () => melody([64, 60, 55, 48], 0.16, { wave: 'triangle', duration: 0.4, peak: 0.2 }),
      dash: () => hiss({ freq: 500, to: 2600, duration: 0.18, peak: 0.2 }),
      gather: () => {
        if (ctx.currentTime - lastGather < 0.15) return;
        lastGather = ctx.currentTime;
        tone({ freq: note(88 + Math.floor(Math.random() * 5) * 2), duration: 0.09, peak: 0.05 });
      },
      pickup: () => melody([76, 83], 0.08, { duration: 0.25, peak: 0.2 }),
      zombieAlert: () => tone({ freq: 150, to: 230, wave: 'square', duration: 0.18, peak: 0.07 }),
      zombieAttack: (event) => (event ? choose(attackSounds, event.attackKind, 'attackKind') : growl()),
      ability: (event) => {
        if (!event) throw new Error('audio.js: der Klang "ability" braucht das Ereignis, play(event.type, event)');
        choose(abilitySounds, event.id, 'die Technik');
      },
      abilityBlocked: () => tone({ freq: 200, to: 150, wave: 'triangle', duration: 0.1, peak: 0.14 }),
      shieldHit: () => { tone({ freq: 330, to: 160, wave: 'triangle', duration: 0.22, peak: 0.26 }); hiss({ freq: 1600, to: 700, duration: 0.12, peak: 0.2, q: 2 }); },
      // Heller, harter Klang: Hier kommt der Stachel nicht durch.
      armorHit: () => { [1180, 1730, 2490].forEach((freq, i) => tone({ freq, to: freq * 0.97, wave: 'square', duration: 0.16 - i * 0.03, peak: 0.045 })); hiss({ freq: 5200, duration: 0.04, peak: 0.14, q: 3 }); },
      shellUp: () => { tone({ freq: 240, to: 520, wave: 'square', duration: 0.07, peak: 0.09 }); tone({ freq: 700, to: 660, wave: 'triangle', duration: 0.12, peak: 0.14, delay: 0.06 }); },
      burrow: () => { hiss({ freq: 500, to: 160, duration: 0.5, peak: 0.26, q: 0.8 }); tone({ freq: 110, to: 60, wave: 'sawtooth', duration: 0.35, peak: 0.07 }); },
      erupt: () => { tone({ freq: 70, to: 38, wave: 'sine', duration: 0.4, peak: 0.36 }); hiss({ freq: 240, to: 1300, duration: 0.32, peak: 0.32, q: 0.7 }); },
      leapLand: () => { tone({ freq: 130, to: 52, wave: 'sine', duration: 0.26, peak: 0.34 }); hiss({ freq: 1100, to: 360, duration: 0.24, peak: 0.2 }); },
      flash: () => { tone({ freq: 1500, to: 2900, wave: 'sine', duration: 0.16, peak: 0.11 }); hiss({ freq: 5600, to: 2200, duration: 0.3, peak: 0.2, q: 0.9 }); },
      tended: () => melody([65, 72, 77], 0.07, { wave: 'triangle', duration: 0.26, peak: 0.14 }),
      pollenDrained: () => { tone({ freq: 1200, to: 480, wave: 'sine', duration: 0.24, peak: 0.13 }); hiss({ freq: 2400, to: 900, duration: 0.2, peak: 0.1 }); },
      summoned: () => { hiss({ freq: 400, to: 2000, duration: 0.5, peak: 0.18 }); melody([50, 53, 56], 0.08, { wave: 'sawtooth', duration: 0.24, peak: 0.08 }); },
      junaRescue: () => { melody([67, 72, 76, 79, 84, 88], 0.06, { wave: 'triangle', duration: 0.6, peak: 0.18 }); hiss({ freq: 900, to: 4200, duration: 0.3, peak: 0.16 }); },
      resinSplash: () => hiss({ freq: 600, to: 200, duration: 0.18, peak: 0.2, q: 2 }),
      sporePulse: () => tone({ freq: 70, to: 45, wave: 'sine', duration: 0.6, peak: 0.3 }),
      interact: () => melody([79, 86], 0.06, { duration: 0.14, peak: 0.12 }),
      helperHurt: () => tone({ freq: 620, to: 260, wave: 'triangle', duration: 0.2, peak: 0.14 }),
      helperDazed: () => melody([74, 70, 74, 68], 0.1, { duration: 0.15, peak: 0.12 }),
      helperRecovered: () => melody([67, 72, 79], 0.08, { duration: 0.2, peak: 0.14 }),
      helperSting: () => hiss({ freq: 2200, to: 5000, duration: 0.07, peak: 0.08, q: 4 }),
      helperBark: () => melody([86, 91], 0.05, { duration: 0.07, peak: 0.07 }),
      helperJoined: () => melody([67, 71, 74, 79, 83], 0.09, { wave: 'triangle', duration: 0.4, peak: 0.16 }),
      bossAwakes: () => { tone({ freq: 45, to: 160, wave: 'sawtooth', duration: 1.4, peak: 0.25 }); hiss({ freq: 1800, to: 300, duration: 0.7, peak: 0.25, q: 2 }); },
      bossPhase: () => { tone({ freq: 55, to: 110, wave: 'sawtooth', duration: 1.1, peak: 0.25 }); hiss({ freq: 300, to: 1500, duration: 0.9, peak: 0.2 }); },
      exitOpened: () => melody([72, 79, 84, 91], 0.11, { duration: 0.6, peak: 0.16 }),
      exitEntered: () => melody([79, 84, 88], 0.09, { duration: 0.4, peak: 0.16 }),
      won: () => melody([72, 76, 79, 76, 79, 84], 0.13, { wave: 'triangle', duration: 0.45, peak: 0.2 }),
      lost: () => melody([60, 58, 53], 0.25, { wave: 'sine', duration: 0.7, peak: 0.2 }),
      menuMove: () => tone({ freq: note(81), duration: 0.05, peak: 0.07 }),
      menuSelect: () => melody([76, 81], 0.05, { wave: 'triangle', duration: 0.12, peak: 0.13 }),
    };

    // event trägt die Einzelheiten, etwa welche Technik oder welcher Angriff erklingt.
    function play(name, event) {
      const sound = sounds[name];
      if (!sound) throw new Error('audio.js: unbekannter Klang "' + name + '", in sounds ergänzen');
      if (!ctx) return;
      // Zwei gleiche Klänge im selben Augenblick wären nur lauter.
      if (ctx.currentTime - (lastPlayed.get(name) ?? -1) < 0.03) return;
      lastPlayed.set(name, ctx.currentTime);
      sound(event);
    }

    // Klangteppich: schwillt an und blendet über den nächsten Akkord hinweg gleichmäßig aus.
    function pad(freq, at, length, peak = 0.045) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = gainNode(0, music);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + length * 0.35);
      g.gain.linearRampToValueAtTime(0, at + length * 1.3);
      osc.connect(g);
      osc.start(at);
      osc.stop(at + length * 1.35);
    }

    function call({ chance, notes }, at) {
      if (Math.random() > chance) return;
      for (const [delay, from, to, duration, peak, wave = 'sine'] of notes) tone({ freq: note(from), to: note(to), duration, peak, wave, delay, at, target: music });
    }

    // Die Melodie wandert in kleinen Schritten und ruht sich auf den Betonungen im Akkord aus.
    function nextMelodyDegree(chord) {
      if (step % 4 === 0) {
        const rests = [chord, chord + 2, chord + 4];
        const distance = (i) => Math.abs(i - melodyDegree);
        melodyDegree = rests.reduce((best, i) => (distance(i) < distance(best) ? i : best));
      } else {
        melodyDegree += [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)];
      }
      melodyDegree = Math.max(0, Math.min(9, melodyDegree));
      return melodyDegree;
    }

    function scheduleBeat(at) {
      const m = MOODS[mood];
      const degree = (i) => m.root + m.scale[i % m.scale.length] + 12 * Math.floor(i / m.scale.length);
      const chord = m.chords[Math.floor(step / 8) % m.chords.length];
      if (step % 8 === 0) {
        for (const i of [chord, chord + 2, chord + 4]) pad(note(degree(i) - 12), at, m.beat * 8);
      }
      const beat = step % 8;
      if (m.drone && beat === 0) pad(note(m.root - 24), at, m.beat * 8, 0.09);
      if (m.bass?.includes(beat)) tone({ freq: note(degree(chord) - 24), wave: 'triangle', duration: m.beat * 1.6, peak: 0.17, at, target: music });
      else if (!m.bass && step % 4 === 0) tone({ freq: note(degree(chord) - 24), wave: 'triangle', duration: m.beat * 3.5, peak: 0.2, at, target: music });
      if (m.arp) tone({ freq: note(degree(chord + [0, 2, 4, 2][step % 4])), wave: m.arp, duration: m.beat * 1.8, peak: 0.055, at, target: music });
      if (m.shaker && step % 2 === 1) hiss({ freq: 6500, duration: 0.05, peak: m.shaker, q: 1.5, at, target: music });
      if (m.calls && beat === 4) call(CALLS[m.calls], at);
      if (step % 8 === 0 || Math.random() < m.density) {
        const freq = note(degree(nextMelodyDegree(chord)));
        tone({ freq, wave: m.wave, duration: m.beat * 2.6, peak: m.wave === 'square' ? 0.03 : 0.13, at, target: music });
      }
    }

    function schedule() {
      // Nach einem Stillstand (Tab im Hintergrund) nicht alle verpassten Schläge nachholen.
      nextTime = Math.max(nextTime, ctx.currentTime);
      while (nextTime < ctx.currentTime + 0.3) {
        scheduleBeat(nextTime);
        nextTime += MOODS[mood].beat;
        step++;
      }
    }

    return {
      unlock,
      play,
      /** Im verdeckten Tab drosselt der Browser den Taktgeber, die Musik würde stottern. */
      setSuspended(suspended) {
        if (!ctx) return;
        if (suspended) ctx.suspend();
        else ctx.resume();
      },
      setMood(name) {
        if (!MOODS[name]) throw new Error('audio.js: unbekannte Stimmung "' + name + '"');
        if (MOODS[name] !== MOODS[mood]) step = 0;
        mood = name;
        tuneAir();
      },
      /** speed 0..1 als Anteil des Höchsttempos; null schaltet das Summen ab. */
      setBuzz(speed) {
        if (!ctx) return;
        const now = ctx.currentTime;
        buzzGain.gain.setTargetAtTime(speed === null ? 0 : 0.015 + speed * 0.03, now, 0.08);
        if (speed !== null) for (const osc of buzzOsc) osc.frequency.setTargetAtTime(165 + speed * 75, now, 0.1);
      },
      setVolume(value) { volume = value; applyVolume(); },
      setMuted(value) { muted = value; applyVolume(); },
    };
  }

  BG.audio = { create };
})();
