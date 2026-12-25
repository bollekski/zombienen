// Klang und Musik entstehen vollständig per WebAudio, damit das Spiel ohne Dateien auskommt.
(() => {
  const BG = (globalThis.BG ??= {});

  const note = (midi) => 440 * 2 ** ((midi - 69) / 12);

  // Je Stimmung: Grundton, Tonleiter, Akkordfolge (Stufen), Schlagdauer, Klangfarbe und Dichte der Melodie.
  const MOODS = {
    meadow: { root: 60, scale: [0, 2, 4, 7, 9], chords: [0, 3, 1, 2], beat: 0.42, wave: 'triangle', density: 0.6 },
    forest: { root: 55, scale: [0, 2, 3, 7, 9], chords: [0, 2, 1, 3], beat: 0.5, wave: 'triangle', density: 0.5 },
    grove: { root: 52, scale: [0, 1, 3, 7, 8], chords: [0, 1, 0, 3], beat: 0.56, wave: 'sine', density: 0.4 },
    queen: { root: 50, scale: [0, 2, 3, 7, 8], chords: [0, 0, 4, 1], beat: 0.3, wave: 'square', density: 0.7 },
    nest: { root: 57, scale: [0, 3, 5, 7, 10], chords: [0, 2, 3, 1], beat: 0.66, wave: 'sine', density: 0.35 },
    ending: { root: 62, scale: [0, 2, 4, 7, 9], chords: [0, 2, 3, 0], beat: 0.48, wave: 'triangle', density: 0.75 },
  };

  function create() {
    let ctx = null;
    let master, music, effects, buzzGain, buzzOsc, noise;
    let volume = 1, muted = false, mood = 'meadow', step = 0, nextTime = 0;
    let lastGather = 0;
    let melodyDegree = 0;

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

    function hiss({ freq, to = freq, duration = 0.2, peak = 0.2, q = 1, delay = 0 }) {
      const start = ctx.currentTime + delay;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = q;
      filter.frequency.setValueAtTime(freq, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + duration);
      source.connect(filter);
      filter.connect(envelope(effects, start, peak, 0.01, duration));
      source.start(start);
      source.stop(start + duration + 0.05);
    }

    const melody = (midis, gap, options) => midis.forEach((m, i) => tone({ freq: note(m), delay: i * gap, ...options }));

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
      zombieAttack: () => tone({ freq: 210, to: 80, wave: 'sawtooth', duration: 0.18, peak: 0.1 }),
      resinSplash: () => hiss({ freq: 600, to: 200, duration: 0.18, peak: 0.2, q: 2 }),
      sporePulse: () => tone({ freq: 70, to: 45, wave: 'sine', duration: 0.6, peak: 0.3 }),
      interact: () => melody([79, 86], 0.06, { duration: 0.14, peak: 0.12 }),
      helperHurt: () => tone({ freq: 620, to: 260, wave: 'triangle', duration: 0.2, peak: 0.14 }),
      helperDazed: () => melody([74, 70, 74, 68], 0.1, { duration: 0.15, peak: 0.12 }),
      helperRecovered: () => melody([67, 72, 79], 0.08, { duration: 0.2, peak: 0.14 }),
      helperSting: () => hiss({ freq: 2200, to: 5000, duration: 0.07, peak: 0.08, q: 4 }),
      helperBark: () => melody([86, 91], 0.05, { duration: 0.07, peak: 0.07 }),
      helperJoined: () => melody([67, 71, 74, 79, 83], 0.09, { wave: 'triangle', duration: 0.4, peak: 0.16 }),
      queenAwakes: () => { tone({ freq: 45, to: 160, wave: 'sawtooth', duration: 1.4, peak: 0.25 }); hiss({ freq: 1800, to: 300, duration: 0.7, peak: 0.25, q: 2 }); },
      queenPhase: () => { tone({ freq: 55, to: 110, wave: 'sawtooth', duration: 1.1, peak: 0.25 }); hiss({ freq: 300, to: 1500, duration: 0.9, peak: 0.2 }); },
      exitOpened: () => melody([72, 79, 84, 91], 0.11, { duration: 0.6, peak: 0.16 }),
      exitEntered: () => melody([79, 84, 88], 0.09, { duration: 0.4, peak: 0.16 }),
      won: () => melody([72, 76, 79, 76, 79, 84], 0.13, { wave: 'triangle', duration: 0.45, peak: 0.2 }),
      lost: () => melody([60, 58, 53], 0.25, { wave: 'sine', duration: 0.7, peak: 0.2 }),
      menuMove: () => tone({ freq: note(81), duration: 0.05, peak: 0.07 }),
      menuSelect: () => melody([76, 81], 0.05, { wave: 'triangle', duration: 0.12, peak: 0.13 }),
    };

    function play(name) {
      const sound = sounds[name];
      if (!sound) throw new Error('audio.js: unbekannter Klang "' + name + '", in sounds ergänzen');
      if (ctx) sound();
    }

    // Klangteppich: schwillt an und blendet über den nächsten Akkord hinweg gleichmäßig aus.
    function pad(freq, at, length) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const g = gainNode(0, music);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.045, at + length * 0.35);
      g.gain.linearRampToValueAtTime(0, at + length * 1.3);
      osc.connect(g);
      osc.start(at);
      osc.stop(at + length * 1.35);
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
      if (step % 4 === 0) tone({ freq: note(degree(chord) - 24), wave: 'triangle', duration: m.beat * 3.5, peak: 0.2, at, target: music });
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
        if (name !== mood) step = 0;
        mood = name;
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
