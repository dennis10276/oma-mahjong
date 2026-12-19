// uses: board, win
/* All sounds are synthesized with WebAudio: no files, instant, works offline. */
const Sound = (() => {
  let ctx = null, master, sfx, verb, noiseBuf, pinkBuf = null, brownBuf = null;
  let sfxOn = true, musicOn = true, musicTimer = null, shuffleTimer = null, beat = 0, mood = 'calm';
  let trackId = 'mus_piano', explicitTrack = false, previewId = null, activeLoopId = null;
  let loopGen = 0, activeSession = null, sfxPack = 'sfx_ivory', sfxPrev = null;
  // C-major pentatonic, warm "music box" register
  const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5, 1568.0];

  // Self-contained Pass A approved offline music tracks (mirrors SHOP_CATALOG.music 1-to-1; null-prototype blocks inherited keys)
  const MUSIC_TRACKS = Object.assign(Object.create(null), {
    mus_piano: { synth: 'piano' },
    mus_sunflower: { synth: 'sunflower' },
    mus_moonlight: { song: 'moonlight' },
    mus_clair: { song: 'clair' },
    mus_waltz: { song: 'waltz' },
    mus_guzheng: { song: 'guzheng' },
    mus_lotus: { song: 'lotus' },
    mus_teahouse: { song: 'teahouse' },
    mus_waterfall: { synth: 'waterfall' },
    mus_guitar: { song: 'guitar' },
    mus_rain: { synth: 'rain' },
    mus_box: { song: 'box' },
    mus_cafe: { song: 'cafe' },
    mus_harp: { song: 'harp' },
  });

  const isValidTrackId = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(MUSIC_TRACKS, id);
  const normalizeTrackId = id => (isValidTrackId(id) ? id : 'mus_piano');

  function _init(skipAutoMusic = false) {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.connect(master);
    // Dedicated SFX echo-reverb so stopping/switching music never cuts SFX tails
    const d1 = ctx.createDelay(1); d1.delayTime.value = 0.23;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    verb = ctx.createGain(); verb.gain.value = 0.28;
    verb.connect(d1); d1.connect(lp); lp.connect(fb); fb.connect(d1); lp.connect(master);
    sfx.connect(verb);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    if (!skipAutoMusic && musicOn) startMusic();
  }
  const init = () => _init(false);

  function ensureAmbientBuffers() {
    if (!ctx || (pinkBuf && brownBuf)) return;
    const len = ctx.sampleRate * 4;
    pinkBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const p = pinkBuf.getChannelData(0), b = brownBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, lastBrown = 0;
    for (let i = 0; i < len; i++) {
      const wh = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + wh * 0.0555179;
      b1 = 0.99332 * b1 + wh * 0.0750759;
      b2 = 0.96900 * b2 + wh * 0.1538520;
      b3 = 0.86650 * b3 + wh * 0.3104856;
      b4 = 0.55000 * b4 + wh * 0.5329522;
      b5 = -0.7616 * b5 - wh * 0.0168980;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wh * 0.5362) * 0.045;
      b6 = wh * 0.115926;
      lastBrown = (lastBrown + 0.02 * wh) / 1.02;
      b[i] = lastBrown * 1.1;
    }
    const xf = Math.min(2000, Math.floor(len / 4));
    for (let i = 0; i < xf; i++) {
      const k = i / xf;
      p[len - xf + i] = p[len - xf + i] * (1 - k) + p[i] * k;
      b[len - xf + i] = b[len - xf + i] * (1 - k) + b[i] * k;
    }
  }

  function trackVoice(v, voices) {
    if (!voices) return;
    voices.add(v);
    v.onended = () => voices.delete(v);
  }

  function tone(f, t, dur, vol, type = 'sine', dest = sfx, attack = 0.004, voices = null) {
    if (!ctx) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    trackVoice(o, voices);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function bell(f, t, vol = 0.18, dur = 1.1, dest = sfx, voices = null) {
    tone(f, t, dur, vol, 'sine', dest, 0.004, voices);
    tone(f * 2, t, dur * 0.55, vol * 0.32, 'sine', dest, 0.004, voices);
    tone(f * 3.01, t, dur * 0.28, vol * 0.13, 'sine', dest, 0.004, voices);
  }
  function noise(t, dur, vol, f0, f1, q = 1.2, dest = sfx, voices = null) {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(Math.max(80, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(dest);
    trackVoice(s, voices);
    s.start(t); s.stop(t + dur + 0.02);
  }
  const now = () => ctx ? ctx.currentTime + 0.005 : 0;
  // wooden marimba: sine + a quick bright partial
  function marimba(f, t, vol = 0.15, dest = sfx) {
    tone(f, t, 0.5, vol, 'sine', dest);
    tone(f * 4, t, 0.06, vol * 0.25, 'sine', dest);
    tone(f * 2, t, 0.18, vol * 0.2, 'triangle', dest);
  }
  // a little bird: two fast upward whistles
  function chirp(t, vol = 0.05, dest = sfx, voices = null) {
    if (!ctx) return;
    for (let k = 0; k < 2; k++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), s0 = t + k * 0.09;
      o.type = 'sine';
      o.frequency.setValueAtTime(2300 + Math.random() * 300, s0);
      o.frequency.exponentialRampToValueAtTime(3600 + Math.random() * 500, s0 + 0.06);
      g.gain.setValueAtTime(0.0001, s0); g.gain.exponentialRampToValueAtTime(vol, s0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.08);
      o.connect(g); g.connect(dest);
      trackVoice(o, voices);
      o.start(s0); o.stop(s0 + 0.1);
    }
  }
  function playCoins(t0, count) {
    for (let i = 0; i < count; i++) {
      const ti = t0 + i * 0.085;
      tone(1318.5 + i * 110, ti, 0.14, 0.11, 'sine', sfx, 0.002);
      tone(2637 + i * 220, ti, 0.08, 0.055, 'triangle', sfx, 0.002);
    }
  }
  // ---- tile sound packs (SHOP_CATALOG.sfx), redesigned in 1.90 ----
  // sfx_ivory (the free starter) keeps its own sounds below, unchanged (owner: only the buyable ones).
  // Until 1.89 the nineteen buyable packs shared one recipe (a short beep for a tap, the same 2-3 note chime for a match;
  // only pitch and wave differed), so they sounded alike. Now every pack has its own tap (hit) and its own match
  // moment. hit(f, t, v, d): f the pack's pitch, stepping up 6% per tray slot; v 1 for a tap, 0.7 for a landing.
  // match(f, t, d): f climbs two semitones per combo step (up to 6 steps). d is where the sound goes.
  const packOf = id => {
    const list = typeof SHOP_CATALOG !== 'undefined' && SHOP_CATALOG.sfx;
    return list && typeof id === 'string' ? list.find(p => p.id === id) || null : null;
  };
  const sn = (f, t, vol, o, d) => synthNote(f, t, o.hold || 0, vol, o, { dest: d, voices: null });
  function sweep(f0, f1, t, dur, vol, d, type = 'sine') {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(d); o.start(t); o.stop(t + dur + 0.03);
  }
  const PENT = [1, 1.125, 1.25, 1.5, 1.6875, 2, 2.25, 2.5, 3, 3.375, 4];
  const PACK_SOUNDS = {
    // heavy mahjong tiles: a click with a wooden body; a match slams two tiles and rings a small gong
    sfx_mahjong_clack: {
      hit(f, t, v, d) { noise(t, 0.035, 0.34 * v, 2700, 1900, 4, d); tone(f * 0.42, t, 0.07, 0.11 * v, 'sine', d, 0.002); },
      match(f, t, d) {
        noise(t, 0.04, 0.42, 2900, 2000, 4, d); tone(f * 0.42, t, 0.08, 0.12, 'sine', d, 0.002);
        noise(t + 0.08, 0.04, 0.36, 2600, 1800, 4, d); tone(f * 0.45, t + 0.08, 0.08, 0.1, 'sine', d, 0.002);
        sn(f * 0.75, t + 0.17, 0.14, { attack: 0.004, decay: 1.1, bend: 1.05, bendTime: 0.7 }, d);
        sn(f * 0.75 * 2.32, t + 0.17, 0.05, { attack: 0.004, decay: 0.55, bend: 1.05, bendTime: 0.5 }, d);
        sn(f * 0.75 * 3.41, t + 0.17, 0.025, { attack: 0.003, decay: 0.25 }, d);
      },
    },
    // jade: a cool stone ping; a match is a handful of pebbles clinking, then one clear ring
    sfx_jade: {
      hit(f, t, v, d) { tone(f, t, 0.12, 0.12 * v, 'sine', d, 0.002); tone(f * 2.58, t, 0.07, 0.05 * v, 'sine', d, 0.002); tone(f * 4.1, t, 0.03, 0.03 * v, 'sine', d, 0.001); },
      match(f, t, d) {
        [1.33, 1.12, 1.5, 1.25, 1.78].forEach((k, i) => {
          const tm = t + i * 0.045 + Math.random() * 0.012;
          tone(f * k * 1.2, tm, 0.14, 0.09, 'sine', d, 0.002); tone(f * k * 1.2 * 2.58, tm, 0.07, 0.04, 'sine', d, 0.002);
        });
        tone(f * 2, t + 0.27, 0.7, 0.1, 'sine', d, 0.003); tone(f * 2 * 2.58, t + 0.27, 0.35, 0.035, 'sine', d, 0.003);
      },
    },
    // marimba: a round wooden note; a match is three notes up and a rolled top note
    sfx_marimba: {
      hit(f, t, v, d) { marimba(f, t, 0.15 * v, d); },
      match(f, t, d) {
        [1, 1.25, 1.5].forEach((k, i) => marimba(f * k, t + i * 0.07, 0.14, d));
        for (let i = 0; i < 4; i++) marimba(f * 2, t + 0.24 + i * 0.055, i === 3 ? 0.15 : 0.08, d);
      },
    },
    // felt: a soft muffled tap; a match is a muted "pom ... pom" and a warm low chord
    sfx_felt: {
      hit(f, t, v, d) { noise(t, 0.05, 0.22 * v, 700, 400, 1.5, d); tone(f * 0.55, t, 0.1, 0.12 * v, 'sine', d, 0.004); },
      match(f, t, d) {
        sn(f * 0.75, t, 0.15, { wave: 'triangle', lp: 900, attack: 0.008, decay: 0.45 }, d);
        sn(f, t + 0.16, 0.15, { wave: 'triangle', lp: 900, attack: 0.008, decay: 0.45 }, d);
        [1, 1.25, 1.5].forEach(k => sn(f * k, t + 0.34, 0.08, { wave: 'triangle', lp: 1000, attack: 0.012, decay: 0.9 }, d));
      },
    },
    // woodblock: a dry "tok"; a match is a little temple-block rhythm, tok-tok-tok ... TOK
    sfx_wood: {
      hit(f, t, v, d) { tone(f, t, 0.07, 0.14 * v, 'sine', d, 0.001); noise(t, 0.02, 0.25 * v, f * 3.3, f * 3, 8, d); },
      match(f, t, d) {
        [[1, 0], [1.5, 0.09], [1.25, 0.18], [2, 0.33]].forEach(([k, o], i) => {
          tone(f * k, t + o, i === 3 ? 0.14 : 0.08, i === 3 ? 0.17 : 0.13, 'sine', d, 0.001);
          noise(t + o, 0.02, 0.25, f * k * 3.3, f * k * 3, 8, d);
        });
      },
    },
    // bamboo: a hollow knock; a match is a bamboo wind chime, hollow tubes clattering together
    sfx_bamboo: {
      hit(f, t, v, d) { noise(t, 0.06, 0.5 * v, f * 2.2, f * 2, 14, d); tone(f, t, 0.05, 0.07 * v, 'triangle', d, 0.002); },
      match(f, t, d) {
        [2, 0, 4, 1, 3, 5].forEach((k, i) => {
          const tm = t + i * 0.055 + Math.random() * 0.03, g = f * 1.6 * PENT[k];
          noise(tm, 0.14, 0.42, g * 1.4, g * 1.38, 18, d); tone(g, tm, 0.1, 0.06, 'triangle', d, 0.002);
        });
      },
    },
    // kalimba: a thumb-piano pluck; a match is a little run of four tines, the last one ringing
    sfx_kalimba: {
      hit(f, t, v, d) { tone(f, t, 0.45, 0.12 * v, 'sine', d, 0.002); tone(f * 5.9, t, 0.05, 0.03 * v, 'sine', d, 0.001); noise(t, 0.012, 0.12 * v, 1500, 1200, 4, d); },
      match(f, t, d) {
        [1, 1.125, 1.5, 2].forEach((k, i) => {
          const tm = t + i * 0.075;
          tone(f * k, tm, i === 3 ? 1.0 : 0.4, 0.12, 'sine', d, 0.002); tone(f * k * 5.9, tm, 0.05, 0.03, 'sine', d, 0.001);
        });
      },
    },
    // piano: one key; a match is a full chord struck together with its top note added after
    sfx_piano: {
      hit(f, t, v, d) { tone(f, t, 0.3, 0.12 * v, 'triangle', d, 0.004); tone(f * 2, t, 0.12, 0.03 * v, 'sine', d, 0.004); },
      match(f, t, d) {
        [0.5, 1, 1.25, 1.5].forEach(k => VOICES.piano(f * k, t, 0, 0.065, { dest: d, voices: null }));
        VOICES.piano(f * 2, t + 0.16, 0, 0.08, { dest: d, voices: null });
      },
    },
    // pizzicato: one plucked string; a match is a cheeky "plink-plink-PLONK"
    sfx_pizzicato: {
      hit(f, t, v, d) { VOICES.pizz(f, t, 0, 0.14 * v, { dest: d, voices: null }); },
      match(f, t, d) {
        const s = { dest: d, voices: null };
        VOICES.pizz(f * 1.5, t, 0, 0.13, s); VOICES.pizz(f * 2, t + 0.1, 0, 0.13, s);
        VOICES.pizz(f * 0.5, t + 0.24, 0, 0.16, s); VOICES.pizz(f, t + 0.24, 0, 0.14, s);
      },
    },
    // celesta: a tiny fairy bell; a match is a sprinkle of bells falling down
    sfx_celesta: {
      hit(f, t, v, d) { tone(f, t, 0.25, 0.1 * v, 'sine', d, 0.002); tone(f * 4, t, 0.06, 0.03 * v, 'sine', d, 0.001); },
      match(f, t, d) {
        [10, 8, 7, 5, 4, 3, 2].forEach((k, i) => { tone(f * PENT[k] * 0.75, t + i * 0.04, 0.35, 0.075, 'sine', d, 0.002); tone(f * PENT[k] * 3, t + i * 0.04, 0.05, 0.02, 'sine', d, 0.001); });
        bell(f, t + 0.3, 0.12, 0.8, d);
      },
    },
    // harpsichord: a bright baroque pluck; a match is a quick trill that settles on a chord
    sfx_harpsichord: {
      hit(f, t, v, d) { sn(f, t, 0.11 * v, { wave: 'sawtooth', lp: 4200, lpEnd: 1500, lpTime: 0.2, attack: 0.002, decay: 0.35 }, d); },
      match(f, t, d) {
        [2, 2.245, 2, 2.245, 2].forEach((k, i) => sn(f * k * 0.5, t + i * 0.05, 0.08, { wave: 'sawtooth', lp: 4200, lpEnd: 1800, lpTime: 0.1, attack: 0.002, decay: 0.2 }, d));
        [0.5, 0.75, 1].forEach(k => sn(f * k, t + 0.27, 0.07, { wave: 'sawtooth', lp: 3800, lpEnd: 1200, lpTime: 0.3, attack: 0.002, decay: 0.7 }, d));
      },
    },
    // flute: a short breathy note; a match is a whistled slide up, "wheee"
    sfx_flute: {
      hit(f, t, v, d) { sn(f, t, 0.1 * v, { attack: 0.025, sustain: true, hold: 0.06, release: 0.08 }, d); noise(t, 0.06, 0.1 * v, 2400, 1800, 1.4, d); },
      match(f, t, d) {
        sn(f * 2, t, 0.13, { attack: 0.04, sustain: true, hold: 0.42, release: 0.2, bend: 0.5, bendTime: 0.28, vib: 0.008, vibRate: 6 }, d);
        sn(f * 1.5, t + 0.22, 0.06, { attack: 0.06, sustain: true, hold: 0.22, release: 0.2 }, d);
        noise(t, 0.2, 0.12, 2600, 2000, 1.4, d);
      },
    },
    // cello: a deep pluck; a match is a warm bowed swell, low fifth first, the octave joining in
    sfx_cello: {
      hit(f, t, v, d) { tone(f, t, 0.4, 0.13 * v, 'triangle', d, 0.004); tone(f * 2, t, 0.12, 0.04 * v, 'sine', d, 0.003); },
      match(f, t, d) {
        const bow = { wave: 'sawtooth', detune: [-6, 6], lp: 1100, q: 0.6, attack: 0.12, sustain: true, release: 0.3, vib: 0.005, vibRate: 5.5 };
        sn(f * 0.5, t, 0.05, Object.assign({ hold: 0.6 }, bow), d); sn(f * 0.75, t, 0.04, Object.assign({ hold: 0.6 }, bow), d);
        sn(f, t + 0.22, 0.05, Object.assign({ hold: 0.38 }, bow), d);
      },
    },
    // harp: one string; a match is a fast glissando up the strings
    sfx_harp: {
      hit(f, t, v, d) { VOICES.harp(f, t, 0, 0.11 * v, { dest: d, voices: null }); },
      match(f, t, d) {
        const s = { dest: d, voices: null };
        [1, 1.125, 1.25, 1.333, 1.5, 1.6875, 1.875, 2].forEach((k, i) => VOICES.harp(f * k * 0.75, t + i * 0.028, 0, i === 7 ? 0.1 : 0.06, s));
      },
    },
    // porcelain: a cup tap; a match is a teaspoon stirring, tink-tink-tink, and the cup set on its saucer
    sfx_porcelain: {
      hit(f, t, v, d) { tone(f, t, 0.09, 0.1 * v, 'sine', d, 0.001); tone(f * 2.76, t, 0.05, 0.04 * v, 'sine', d, 0.001); noise(t, 0.012, 0.15 * v, 5000, 4500, 3, d); },
      match(f, t, d) {
        [0, 0.08, 0.16].forEach((o, i) => { tone(f * 1.6, t + o, 0.08, 0.09 - i * 0.02, 'sine', d, 0.001); tone(f * 1.6 * 2.76, t + o, 0.04, 0.03, 'sine', d, 0.001); });
        noise(t + 0.3, 0.02, 0.2, 4200, 3500, 3, d);
        tone(f * 1.25, t + 0.3, 0.55, 0.12, 'sine', d, 0.002); tone(f * 1.25 * 2.76, t + 0.3, 0.3, 0.045, 'sine', d, 0.002);
      },
    },
    // glass: a light tap; a match is a toast, two glasses ringing "ting!" for a long time
    sfx_glass: {
      hit(f, t, v, d) { tone(f, t, 0.15, 0.09 * v, 'sine', d, 0.001); tone(f * 2.42, t, 0.08, 0.035 * v, 'sine', d, 0.001); },
      match(f, t, d) {
        const g = f * 1.5;
        noise(t, 0.015, 0.18, 6000, 5000, 3, d);
        tone(g, t, 1.6, 0.11, 'sine', d, 0.002); tone(g * 1.006, t, 1.6, 0.07, 'sine', d, 0.002);
        tone(g * 1.06, t + 0.03, 1.3, 0.06, 'sine', d, 0.002);
        tone(g * 2.42, t, 0.8, 0.03, 'sine', d, 0.002); tone(g * 4.5, t, 0.3, 0.012, 'sine', d, 0.001);
      },
    },
    // water: a little blip; a match is three drops falling and then one big "bloop"
    sfx_drops: {
      hit(f, t, v, d) { sweep(f * 0.75, f * 1.48, t, 0.11, 0.14 * v, d); },
      match(f, t, d) {
        [[1.3, 0], [1.6, 0.1], [1.45, 0.17]].forEach(([k, o]) => sweep(f * k * 0.8, f * k * 1.3, t + o, 0.08, 0.09, d));
        sweep(f * 0.45, f * 1.1, t + 0.3, 0.22, 0.17, d);
        noise(t + 0.3, 0.06, 0.08, 1800, 900, 1.5, d);
      },
    },
    // soap bubble: a soft pop; a match is a burst of bubbles rising and popping
    sfx_bubble: {
      hit(f, t, v, d) { noise(t, 0.015, 0.2 * v, 2200, 1500, 2, d); sweep(f * 1.6, f * 0.9, t, 0.06, 0.08 * v, d); sweep(f * 0.9, f * 1.4, t + 0.03, 0.06, 0.1 * v, d); },
      match(f, t, d) {
        for (let i = 0; i < 7; i++) {
          const tm = t + i * 0.045 + Math.random() * 0.02, g = f * (1 + i * 0.18);
          sweep(g * 0.7, g * 1.5, tm, 0.07, 0.085, d); noise(tm + 0.05, 0.012, 0.12, 2600, 2000, 2, d);
        }
      },
    },
    // morning dew: a sparkly drip; a match is a soft shimmer, a rising chime and a bird
    sfx_dew: {
      hit(f, t, v, d) { sweep(f * 0.85, f, t, 0.1, 0.09 * v, d); tone(f * 2.15, t, 0.05, 0.03 * v, 'sine', d, 0.001); },
      match(f, t, d) {
        noise(t, 0.4, 0.06, 7000, 9000, 0.7, d);
        tone(f, t + 0.02, 0.5, 0.09, 'sine', d, 0.003); tone(f * 2.15, t + 0.02, 0.2, 0.03, 'sine', d, 0.002);
        tone(f * 1.5, t + 0.14, 0.6, 0.1, 'sine', d, 0.003); tone(f * 1.5 * 2.15, t + 0.14, 0.25, 0.03, 'sine', d, 0.002);
        chirp(t + 0.3, 0.05, d);
      },
    },
  };
  // loudness per pack [tap, match], measured so every pack is about as loud as the 1.89 sounds
  const PACK_LEVEL = {
    sfx_bamboo: [2.23, 2.74],
    sfx_bubble: [0.93, 3.12],
    sfx_celesta: [0.89, 1.04],
    sfx_cello: [0.69, 1.55],
    sfx_dew: [1.44, 1.64],
    sfx_drops: [1.25, 3.29],
    sfx_felt: [2.0, 1.19],
    sfx_flute: [0.57, 0.74],
    sfx_glass: [0.85, 0.8],
    sfx_harp: [0.22, 0.82],
    sfx_harpsichord: [0.49, 1.99],
    sfx_jade: [0.81, 1.89],
    sfx_kalimba: [0.53, 1.19],
    sfx_mahjong_clack: [3.05, 1.58],
    sfx_marimba: [0.3, 1.08],
    sfx_piano: [0.71, 1.16],
    sfx_pizzicato: [0.62, 1.43],
    sfx_porcelain: [2.51, 1.33],
    sfx_wood: [1.0, 1.4],
  };
  function packHit(id, t, slot, vol, dest) {
    const p = packOf(id), lv = PACK_LEVEL[id] || [1, 1];
    PACK_SOUNDS[id].hit(p.freq * (1 + slot * 0.06), t, vol * lv[0], dest);
  }
  function packMatch(id, t, combo, dest) {
    const p = packOf(id), lv = PACK_LEVEL[id] || [1, 1];
    const up = Math.pow(2, Math.min(Math.max(combo, 1) - 1, 6) * 2 / 12);
    let d = dest;
    if (lv[1] !== 1) { d = ctx.createGain(); d.gain.value = lv[1]; d.connect(dest); }
    PACK_SOUNDS[id].match(p.freq * up, t, d);
  }
  const isStarterPack = id => id === 'sfx_ivory' || !packOf(id) || !PACK_SOUNDS[id];
  // sfx_ivory: today's sounds, unchanged
  const ivoryTap = (t, dest) => { noise(t, 0.06, 0.5, 2400, 1400, 3, dest); tone(880, t, 0.09, 0.08, 'triangle', dest); };
  const ivoryLand = (t, s, dest) => {
    const scale = 1 + s * 0.06;
    tone(520 * scale, t, 0.07, 0.07, 'sine', dest);
    noise(t, 0.03, 0.25, 1200 * scale, 800 * scale, 4, dest);
  };
  function ivoryMatch(t, combo, dest) {
    if (mood === 'sunny') {
      const b = Math.min(combo - 1, 6);
      noise(t, 0.04, 0.4, 2800, 2000, 3, dest);
      [0, 2, 4].forEach((k, i) => marimba(PENTA[b + k + 2], t + 0.02 + i * 0.06, 0.16, dest));
      if (combo >= 2) marimba(PENTA[Math.min(b + 7, 13)], t + 0.2, 0.13, dest);
      chirp(t + 0.12, 0.05, dest);
      if (combo >= 3) chirp(t + 0.3, 0.05, dest);
      return;
    }
    const base = Math.min(combo - 1, 7);
    noise(t, 0.05, 0.45, 2600, 1800, 3, dest);
    bell(PENTA[base + 2], t + 0.02, 0.17, 1.1, dest);
    bell(PENTA[base + 4], t + 0.09, 0.15, 1.1, dest);
    if (combo >= 2) bell(PENTA[base + 6], t + 0.16, 0.13, 1.1, dest);
    if (combo >= 3) for (let i = 0; i < 4; i++) tone(PENTA[9 + (i % 5)], t + 0.22 + i * 0.045, 0.25, 0.05, 'sine', dest);
  }
  const slotOf = slot => Math.max(0, Math.min(3, Math.floor(Number(slot) || 0)));
  function stopSfxPreview() {
    if (!sfxPrev) return;
    const pv = sfxPrev; sfxPrev = null;
    clearTimeout(pv.timer);
    try { pv.bus.gain.setValueAtTime(0.0001, ctx.currentTime); } catch (e) { }
    setTimeout(() => { try { pv.bus.disconnect(); } catch (e) { } }, 60);
  }
  const ok = () => ctx && sfxOn;
  const resolvedTrackId = () => explicitTrack ? normalizeTrackId(trackId) : (mood === 'sunny' ? 'mus_sunflower' : 'mus_piano');

  const api = {
    init,
    setSfx(v) { sfxOn = Boolean(v); },
    setMusic(v) {
      musicOn = Boolean(v);
      previewId = null;
      if (musicOn) startTrack(resolvedTrackId());
      else stopMusicLoop();
    },
    // 'calm' = music box, 'sunny' = the Zonnebloem theme's cheerful waltz with birds (until explicit track chosen)
    setMood(m) {
      if (m === mood) return;
      mood = m;
      beat = 0;
      if (!explicitTrack && !previewId && activeLoopId) startTrack(resolvedTrackId());
    },
    setMusicTrack(id) {
      explicitTrack = true;
      trackId = normalizeTrackId(id);
      if (ctx && musicOn && !previewId && activeLoopId !== trackId) startTrack(trackId);
      return trackId;
    },
    previewMusic(id) {
      if (!isValidTrackId(id)) return false;
      _init(true);
      if (!ctx) return false;
      previewId = id;
      startTrack(id);
      return true;
    },
    // the ▶ of a Steengeluid row: a short tap, land and match phrase; onEnd runs when it ends by itself
    previewSfx(id, onEnd) {
      const p = packOf(id);
      if (!p || !sfxOn) return false;
      _init(true);
      if (!ctx) return false;
      stopSfxPreview();
      const bus = ctx.createGain(); bus.connect(sfx);
      const t = now(), ivory = isStarterPack(id);
      if (ivory) { ivoryTap(t, bus); ivoryLand(t + 0.4, 0, bus); ivoryLand(t + 0.6, 1, bus); ivoryMatch(t + 1.0, 2, bus); }
      else { packHit(id, t, 0, 1, bus); packHit(id, t + 0.4, 0, 0.7, bus); packHit(id, t + 0.6, 1, 0.7, bus); packMatch(id, t + 1.0, 2, bus); }
      const timer = setTimeout(() => { if (sfxPrev && sfxPrev.bus === bus) { stopSfxPreview(); if (onEnd) onEnd(); } }, 2300);
      sfxPrev = { bus, timer };
      return true;
    },
    stopSfxPreview,
    stopPreview(resumeEquipped = true) {
      previewId = null;
      stopMusicLoop();
      if (resumeEquipped && musicOn && ctx) startTrack(resolvedTrackId());
    },
    stopMusic() {
      previewId = null;
      stopMusicLoop();
    },
    hasMusicTrack(id) { return isValidTrackId(id); },
    listMusicTracks() { return Object.keys(MUSIC_TRACKS); },
    pickShuffleTrack(ownedIds, currentId) {
      const valid = [];
      const seen = new Set();
      if (Array.isArray(ownedIds)) {
        for (const id of ownedIds) {
          if (isValidTrackId(id) && !seen.has(id)) { seen.add(id); valid.push(id); }
        }
      }
      if (!valid.length) return 'mus_piano';
      const cur = isValidTrackId(currentId) ? currentId : resolvedTrackId();
      const pool = valid.length >= 2 ? valid.filter(id => id !== cur) : valid;
      return pool[Math.floor(Math.random() * pool.length)] || valid[0];
    },
    // the next shuffled track: another owned one (never the same twice in a row); returns its id
    shuffleNext() {
      const owned = (typeof S !== 'undefined' && S && S.owned && S.owned.music) || [];
      const id = this.pickShuffleTrack(owned, activeLoopId || resolvedTrackId());
      if (ctx && musicOn && !previewId) startTrack(id);
      return id;
    },
    // after the shuffle switch changed: start or stop the rotation, back to the equipped track when it went off
    refreshShuffle() {
      if (!ctx || !musicOn || previewId) return;
      if (!shuffleOn() && activeLoopId !== resolvedTrackId()) startTrack(resolvedTrackId());
      else armShuffle();
    },
    applyAudio(opts = {}) {
      if (opts && typeof opts.musicTrack === 'string') this.setMusicTrack(opts.musicTrack);
      // the equipped tile sound pack (a missing or unknown id falls back to the starter)
      const want = opts && typeof opts.sfxPack === 'string' ? opts.sfxPack : (typeof S !== 'undefined' && S ? S.sfxPack : '');
      sfxPack = packOf(want) ? want : 'sfx_ivory';
      return { musicTrack: resolvedTrackId(), sfxPack };
    },
    getMusicState() {
      return {
        trackId: resolvedTrackId(),
        previewId,
        activeLoopId,
        playing: Boolean(activeLoopId),
        musicOn,
        sfxOn,
        mood,
        explicitTrack,
        sfxPack,
        activeNodeCount: activeSession ? activeSession.nodes.length : 0,
        tracks: Object.keys(MUSIC_TRACKS),
      };
    },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },

    // wooden "clack" when picking up a tile
    select() {
      if (!ok()) return; const t = now();
      if (isStarterPack(sfxPack)) ivoryTap(t, sfx); else packHit(sfxPack, t, 0, 1, sfx);
    },
    flip() { if (!ok()) return; const t = now(); noise(t, 0.08, 0.35, 900, 2600, 2); tone(660, t + 0.04, 0.1, 0.05, 'triangle'); },
    blocked() {
      if (!ok()) return; const t = now();
      tone(180, t, 0.18, 0.18, 'sine'); tone(140, t + 0.07, 0.2, 0.14, 'sine');
    },
    // the reward: a bright bell chord that climbs with every combo step
    match(combo = 1) {
      if (!ok()) return; const t = now();
      if (isStarterPack(sfxPack)) ivoryMatch(t, combo, sfx); else packMatch(sfxPack, t, combo, sfx);
    },
    // a tile settling into its tray slot (slot 0..3 steps pitch gently upward)
    land(slot = 0) {
      if (!ok()) return;
      const t = now();
      const s = slotOf(slot);
      if (isStarterPack(sfxPack)) ivoryLand(t, s, sfx); else packHit(sfxPack, t, s, 0.7, sfx);
    },
    // tray has only one slot left: two gentle warning notes
    warn() { if (!ok()) return; const t = now(); tone(587, t, 0.18, 0.07, 'triangle'); tone(740, t + 0.14, 0.22, 0.07, 'triangle'); },
    // big moment: 5x combo or the last pair
    supercombo() {
      if (!ok()) return; const t = now();
      for (let i = 0; i < 10; i++) tone(PENTA[3 + i], t + i * 0.035, 0.35, 0.06, 'sine');
      bell(PENTA[12], t + 0.38, 0.14, 1.6); bell(PENTA[9], t + 0.38, 0.1, 1.6);
    },
    perfect() {
      if (!ok()) return; const t = now();
      [7, 9, 10, 12].forEach((n, i) => bell(PENTA[n], t + i * 0.1, 0.13, 1.4));
      if (mood === 'sunny') chirp(t + 0.5, 0.06);
    },
    trophy() {
      if (!ok()) return; const t = now();
      [[0, 0], [2, 0.12], [4, 0.24], [7, 0.36]].forEach(([n, d]) => { tone(PENTA[n + 2], t + d, 0.35, 0.09, 'triangle'); bell(PENTA[n + 5], t + d, 0.08, 0.6); });
      [PENTA[2], PENTA[4], PENTA[7]].forEach(f => tone(f, t + 0.5, 1.6, 0.06, 'triangle'));
      bell(PENTA[12], t + 0.5, 0.12, 1.8);
    },
    sunflower() {
      if (!ok()) return; const t = now();
      const mel = [5, 7, 9, 7, 9, 10, 12, 13];
      mel.forEach((n, i) => marimba(PENTA[n], t + i * 0.13, 0.15));
      [PENTA[0], PENTA[2], PENTA[4], PENTA[7]].forEach(f => tone(f, t + 1.0, 2.2, 0.06, 'triangle'));
      chirp(t + 0.4, 0.06); chirp(t + 1.1, 0.06); chirp(t + 1.5, 0.05);
    },
    // overtaking someone in the ranking: a rising "whoosh-ding", higher with every pass
    pass(k = 0) {
      if (!ok()) return; const t = now();
      const idx = Math.max(0, Math.min(8, Math.floor(Number(k) || 0)));
      noise(t, 0.18, 0.3, 600, 2600, 1);
      bell(PENTA[5 + idx], t + 0.1, 0.14, 0.9);
    },
    // gentle welcoming chime for actionable "X passed you" notice (replaces Sound.blocked())
    passedNotice() {
      if (!ok()) return; const t = now();
      bell(PENTA[5], t, 0.11, 0.65);
      bell(PENTA[7], t + 0.11, 0.12, 0.85);
    },
    rankUp() {
      if (!ok()) return; const t = now();
      [4, 7, 9, 12].forEach((n, i) => bell(PENTA[n], t + i * 0.09, 0.14, 1.2));
      [PENTA[0], PENTA[4], PENTA[7]].forEach(f => tone(f, t + 0.4, 1.4, 0.06, 'triangle'));
    },
    hint() {
      if (!ok()) return; const t = now();
      [0, 1, 2, 3, 4].forEach(i => tone(PENTA[7 + i], t + i * 0.06, 0.4, 0.07, 'sine'));
    },
    shuffle() {
      if (!ok()) return; const t = now();
      noise(t, 0.5, 0.5, 400, 3000, 0.8);
      for (let i = 0; i < 6; i++) noise(t + 0.08 + i * 0.06, 0.05, 0.25, 2000, 1500, 4);
    },
    button() { if (!ok()) return; const t = now(); tone(740, t, 0.08, 0.06, 'triangle'); },
    star(i) { if (!ok()) return; const t = now(); bell(PENTA[5 + i * 2], t, 0.2, 1.4); tone(PENTA[10 + i], t + 0.05, 0.5, 0.06); },
    // step: one whole tone higher per first-try win in a row (2.02, features/loss/loss.js winStep; 0 = as before)
    win(step = 0) {
      if (!ok()) return; const t = now(), k = Math.pow(2, Math.max(0, Math.min(4, step | 0)) / 6);
      const seq = [0, 2, 4, 5, 7, 9];
      seq.forEach((n, i) => bell(PENTA[n + 2] * k, t + i * 0.09, 0.15, 0.9));
      [PENTA[0], PENTA[2], PENTA[3], PENTA[5]].forEach(f => tone(f * k, t + 0.6, 1.8, 0.07, 'triangle'));
    },
    stuck() {
      if (!ok()) return; const t = now();
      [7, 5, 4, 2].forEach((n, i) => tone(PENTA[n], t + i * 0.16, 0.5, 0.09, 'triangle'));
    },
    unlock() {
      if (!ok()) return; const t = now();
      [5, 7, 9, 12, 13].forEach((n, i) => bell(PENTA[n], t + i * 0.08, 0.12, 1.2));
    },
    coin(count = 1) {
      if (!ok()) return;
      const n = Math.max(1, Math.min(4, Math.floor(Number(count) || 1)));
      playCoins(now(), n);
    },
    autoFinish(coins = 2) {
      if (!ok()) return;
      const t = now();
      [7, 9, 10].forEach((n, i) => bell(PENTA[n], t + i * 0.06, 0.09, 0.55));
      const c = Math.max(0, Math.min(4, Math.floor(Number(coins) || 0)));
      if (c > 0) playCoins(t + 0.14, c);
    },
  };

  function createSession(ambientMode) {
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(master);
    const session = { out, fb: null, busses: [], nodes: [], voices: new Set(), dest: null, cleaned: false };
    if (ambientMode) {
      // Dry ambient bus bypasses echo-reverb so continuous rain/waterfall noise stays phase-clean
      const amb = ctx.createGain();
      amb.gain.value = 0.52;
      amb.connect(out);
      session.dest = amb;
      session.busses.push(amb);
    } else {
      const dry = ctx.createGain();
      dry.gain.value = 0.55;
      dry.connect(out);
      const mv = ctx.createGain();
      mv.gain.value = 0.28;
      const d1 = ctx.createDelay(1);
      d1.delayTime.value = 0.23;
      const fb = ctx.createGain();
      fb.gain.value = 0.32;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      dry.connect(mv); mv.connect(d1); d1.connect(lp); lp.connect(fb); fb.connect(d1); lp.connect(out);
      session.fb = fb;
      session.dest = dry;
      session.busses.push(dry, mv, d1, fb, lp);
    }
    return session;
  }

  function teardownSession(session) {
    if (!session) return;
    const cleanup = () => {
      if (session.cleaned) return;
      session.cleaned = true;
      try { session.out.disconnect(); } catch (e) { }
      if (session.fb) { try { session.fb.disconnect(); } catch (e) { } }
      for (const n of session.busses) { try { n.disconnect(); } catch (e) { } }
      for (const n of session.nodes) {
        try { if (n.stop) n.stop(); } catch (e) { }
        try { if (n.disconnect) n.disconnect(); } catch (e) { }
      }
      for (const v of session.voices) {
        try { if (v.stop) v.stop(); } catch (e) { }
        try { if (v.disconnect) v.disconnect(); } catch (e) { }
      }
      session.busses.length = 0;
      session.nodes.length = 0;
      session.voices.clear();
    };
    if (ctx && ctx.state === 'running') {
      try {
        const t0 = ctx.currentTime;
        const cur = Math.max(0.0001, session.out.gain.value);
        session.out.gain.cancelScheduledValues(t0);
        session.out.gain.setValueAtTime(cur, t0);
        session.out.gain.linearRampToValueAtTime(0.0001, t0 + 0.025);
      } catch (e) { }
      setTimeout(cleanup, 40);
    } else {
      cleanup();
    }
  }

  function startMusic() {
    if (!ctx || activeLoopId) return;
    startTrack(previewId || resolvedTrackId());
  }

  function startTrack(id) {
    if (!ctx) return;
    const validId = normalizeTrackId(id);
    const tr = MUSIC_TRACKS[validId];
    stopMusicLoop();
    armShuffle();
    const gen = loopGen;
    const ambientMode = tr.synth === 'rain' || tr.synth === 'waterfall';
    const session = createSession(ambientMode);
    activeSession = session;
    activeLoopId = validId;
    beat = 0;
    if (tr.synth === 'sunflower') return startSunny(gen, session);
    if (tr.synth === 'rain') return startZachteRegen(gen, session);
    if (tr.synth === 'waterfall') return startWaterval(gen, session);
    if (tr.synth === 'piano') return startPiano(gen, session);
    return startSong(SONGS[tr.song], gen, session);
  }

  // gentle generative music-box background (mus_piano)
  function startPiano(gen, session) {
    const chords = [[0, 2, 4, 7], [4, 5, 7, 9], [3, 5, 7, 10], [1, 3, 6, 8]];
    musicTimer = setInterval(() => {
      if (gen !== loopGen || session !== activeSession || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + 0.05;
      const ch = chords[Math.floor(beat / 8) % chords.length];
      if (beat % 8 === 0) {
        tone(PENTA[ch[0]] / 2, t, 3.6, 0.045, 'sine', session.dest, 0.4, session.voices);
        tone(PENTA[ch[1]] / 2, t, 3.6, 0.03, 'sine', session.dest, 0.5, session.voices);
      }
      if (Math.random() < (beat % 2 === 0 ? 0.7 : 0.35)) {
        const n = ch[Math.floor(Math.random() * ch.length)] + (Math.random() < 0.5 ? 0 : 3);
        bell(PENTA[Math.min(n + 2, PENTA.length - 1)], t, 0.035, 1.4, session.dest, session.voices);
      }
      beat++;
    }, 420);
  }

  // cheerful summer waltz (3/4) with a marimba tune and birds now and then (mus_sunflower)
  function startSunny(gen, session) {
    const bars = [[0, 2, 4], [3, 5, 7], [4, 6, 8], [0, 2, 4], [1, 3, 5], [3, 5, 7], [4, 6, 9], [0, 4, 7]];
    const tune = [7, 9, 10, 9, 7, 5, 7, 9, 12, 10, 9, 7, 5, 4, 5, 7, 9, 7, 5, 4, 2, 4, 5, 4];
    musicTimer = setInterval(() => {
      if (gen !== loopGen || session !== activeSession || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + 0.05;
      const bar = bars[Math.floor(beat / 3) % bars.length], pos = beat % 3;
      if (pos === 0) tone(PENTA[bar[0]] / 2, t, 0.9, 0.05, 'triangle', session.dest, 0.01, session.voices);
      else {
        tone(PENTA[bar[1]], t, 0.25, 0.022, 'triangle', session.dest, 0.004, session.voices);
        tone(PENTA[bar[2]], t, 0.25, 0.018, 'triangle', session.dest, 0.004, session.voices);
      }
      const n = tune[beat % tune.length];
      if (Math.random() < 0.8) tone(PENTA[Math.min(n, 13)], t, 0.45, 0.045, 'sine', session.dest, 0.004, session.voices);
      if (beat % 24 === 17 && Math.random() < 0.7) chirp(t + 0.1, 0.018, session.dest, session.voices);
      beat++;
    }, 330);
  }

  // soft rain on the window (mus_rain, 1.89): a thin high hiss, many tiny drops on the glass, a slow drip from
  // the gutter and a warm felt-piano tune. Until 1.88 it was a dull 220-1150 Hz wash with taps, too close to
  // the waterfall (170-1550 Hz wash with puffs); the waterfall stays the deep, rushing one without a tune.
  const RAIN_LEVEL = 0.53;   // the whole track at the loudness of the 1.88 rain (about -41 LUFS)
  const RAIN_SONG = {
    gain: RAIN_LEVEL, grid: 0.55, parts: [
      { v: 'softpiano', vol: 0.05, seq: 'A4:2 C5 A4 | G4:3 E4 | F4:2 D4 F4 | E4:3 . | A4:2 C5 D5 | C5:2 A4:2 | Bb4 A4 G4 F4 | G4:2 F4:2 | .:32' },
      { v: 'softpiano', vol: 0.018, seq: 'F2+C3+A3:4 A2+E3+C4:4 Bb2+F3+D4:4 C3+G3+E4:4 F2+C3+A3:4 D3+A3+F4:4 Bb2+F3+D4:4 C3+G3+E4:2 F2+C3+A3:2' },
    ],
  };
  function startZachteRegen(gen, session) {
    ensureAmbientBuffers();
    const src = ctx.createBufferSource(); src.buffer = pinkBuf; src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2600;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.32 * RAIN_LEVEL, ctx.currentTime + 0.8);
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(session.dest);
    src.start();
    session.nodes.push(src, g);
    let nextDrip = ctx.currentTime + 1.2;
    const drops = (nowT, sess) => {
      // tiny drops on the glass: 2-5 short, bright ticks per tenth of a second at random moments
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const f = 2800 + Math.random() * 3200;
        noise(nowT + 0.1 + Math.random() * 0.1, 0.012 + Math.random() * 0.01, (0.012 + Math.random() * 0.02) * RAIN_LEVEL, f, f * 0.9, 9, sess.dest, sess.voices);
      }
      // now and then a fat drop on a leaf
      if (Math.random() < 0.12) VOICES.drop(1300 + Math.random() * 900, nowT + 0.1 + Math.random() * 0.1, 0, 0.014 * RAIN_LEVEL, sess);
      // the slow drip from the gutter into a puddle, about every 2.6 s
      if (nextDrip < nowT) nextDrip = nowT + 0.2;   // back from a pause: no burst of missed drips
      if (nowT + 0.3 > nextDrip) {
        VOICES.drop(820 + Math.random() * 60, nextDrip, 0, 0.03 * RAIN_LEVEL, sess);
        nextDrip += 2.4 + Math.random() * 0.5;
      }
    };
    startSong(Object.assign({ tick: drops }, RAIN_SONG), gen, session);
  }

  // approved 4-layer waterfall (170-1550 Hz) calibrated for phone speakers & tap headroom (mus_waterfall)
  function startWaterval(gen, session) {
    ensureAmbientBuffers();
    const WATERVAL_GAIN = 0.84;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.001, ctx.currentTime);
    out.gain.linearRampToValueAtTime(WATERVAL_GAIN, ctx.currentTime + 0.55);
    out.connect(session.dest);

    // Layer 1: Warm cascade body above phone-speaker roll-off (170-560 Hz)
    const bodySrc = ctx.createBufferSource(); bodySrc.buffer = brownBuf; bodySrc.loop = true;
    const bodyHp = ctx.createBiquadFilter(); bodyHp.type = 'highpass'; bodyHp.frequency.value = 170;
    const bodyLp = ctx.createBiquadFilter(); bodyLp.type = 'lowpass'; bodyLp.frequency.value = 560; bodyLp.Q.value = 0.6;
    const bodyGain = ctx.createGain(); bodyGain.gain.value = 0.26;
    bodySrc.connect(bodyHp); bodyHp.connect(bodyLp); bodyLp.connect(bodyGain); bodyGain.connect(out);
    bodySrc.start();

    // Layer 2: Main falling water curtain (380-1480 Hz) with two slow incommensurate LFOs
    const foamSrc = ctx.createBufferSource(); foamSrc.buffer = pinkBuf; foamSrc.loop = true;
    foamSrc.loopStart = 0.55; foamSrc.loopEnd = 3.85;
    const foamBp = ctx.createBiquadFilter(); foamBp.type = 'bandpass'; foamBp.frequency.value = 780; foamBp.Q.value = 0.72;
    const foamLp = ctx.createBiquadFilter(); foamLp.type = 'lowpass'; foamLp.frequency.value = 1480; foamLp.Q.value = 0.7;
    const foamGain = ctx.createGain(); foamGain.gain.value = 0.22;

    const lfoFreq = ctx.createOscillator(), lfoFreqGain = ctx.createGain();
    lfoFreq.frequency.value = 0.13; lfoFreqGain.gain.value = 95;
    lfoFreq.connect(lfoFreqGain); lfoFreqGain.connect(foamBp.frequency);

    const lfoAmp = ctx.createOscillator(), lfoAmpGain = ctx.createGain();
    lfoAmp.frequency.value = 0.23; lfoAmpGain.gain.value = 0.028;
    lfoAmp.connect(lfoAmpGain); lfoAmpGain.connect(foamGain.gain);

    foamSrc.connect(foamBp); foamBp.connect(foamLp); foamLp.connect(foamGain); foamGain.connect(out);
    foamSrc.start(); lfoFreq.start(); lfoAmp.start();

    // Layer 3: Secondary aerated mist veil (650-1550 Hz)
    const veilSrc = ctx.createBufferSource(); veilSrc.buffer = pinkBuf; veilSrc.loop = true;
    veilSrc.loopStart = 1.9; veilSrc.loopEnd = 3.95; veilSrc.playbackRate.value = 0.93;
    const veilBp = ctx.createBiquadFilter(); veilBp.type = 'bandpass'; veilBp.frequency.value = 1120; veilBp.Q.value = 1.1;
    const veilLp = ctx.createBiquadFilter(); veilLp.type = 'lowpass'; veilLp.frequency.value = 1550;
    const veilGain = ctx.createGain(); veilGain.gain.value = 0.085;

    const lfoVeil = ctx.createOscillator(), lfoVeilGain = ctx.createGain();
    lfoVeil.frequency.value = 0.19; lfoVeilGain.gain.value = 0.020;
    lfoVeil.connect(lfoVeilGain); lfoVeilGain.connect(veilGain.gain);

    veilSrc.connect(veilBp); veilBp.connect(veilLp); veilLp.connect(veilGain); veilGain.connect(out);
    veilSrc.start(); lfoVeil.start();

    session.nodes.push(bodySrc, foamSrc, veilSrc, lfoFreq, lfoAmp, lfoVeil, out);

    // Layer 4: Soft aerated splash puffs & subtle plunge-pool bubble glugs
    musicTimer = setInterval(() => {
      if (gen !== loopGen || session !== activeSession || !ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime + 0.02;
      if (Math.random() < 0.72) {
        const s0 = t + Math.random() * 0.09;
        const dur = 0.085 + Math.random() * 0.06;
        const f0 = 700 + Math.random() * 520;
        const vol = 0.032 + Math.random() * 0.016;
        const s = ctx.createBufferSource(); s.buffer = pinkBuf;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.8;
        bp.frequency.setValueAtTime(f0, s0);
        bp.frequency.exponentialRampToValueAtTime(Math.max(120, f0 * 0.76), s0 + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, s0);
        g.gain.exponentialRampToValueAtTime(vol, s0 + 0.022);
        g.gain.exponentialRampToValueAtTime(0.0001, s0 + dur);
        s.connect(bp); bp.connect(g); g.connect(out);
        trackVoice(s, session.voices);
        s.start(s0, Math.random() * 2.5); s.stop(s0 + dur + 0.03);
      }
      if (Math.random() < 0.42) {
        const b0 = t + Math.random() * 0.12;
        const bDur = 0.055 + Math.random() * 0.02;
        const bf = 420 + Math.random() * 340;
        const bVol = 0.012 + Math.random() * 0.008;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(bf, b0);
        o.frequency.exponentialRampToValueAtTime(bf * (1.42 + Math.random() * 0.26), b0 + bDur);
        g.gain.setValueAtTime(0.0001, b0);
        g.gain.exponentialRampToValueAtTime(bVol, b0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, b0 + bDur);
        o.connect(g); g.connect(out);
        trackVoice(o, session.voices);
        o.start(b0); o.stop(b0 + bDur + 0.02);
      }
    }, 185);
  }

  // ---- composed shop tracks (1.89): every track has its own instrument, rhythm, key and accompaniment ----
  // Until 1.88 these ten shared one loop (8 equal notes up and down, one every ~0.35 s), so they sounded alike.
  // gain brings each song to the loudness of the 1.88 tracks (about -38 LUFS), so tile sounds stay on top.
  // A song is parts that loop on one shared clock. A part's seq is tokens 'NOTE:len' in grid steps (len 1 when
  // left out): 'G#3', 'C4+E4+G4' (a chord), '.' (a rest), 'X' (a hit for the brush/wood voices); '|' is ignored.
  const rep = (s, n) => Array(n).fill(s).join(' ');
  const SONGS = {
    // slow minor triplets over deep octaves, the melody joins the second time round (Beethoven, public domain)
    moonlight: {
      gain: 0.45, grid: 0.36, parts: [
        { v: 'piano', vol: 0.026, seq: [rep('G#3 C#4 E4', 8), rep('A3 C#4 E4', 2), rep('A3 D4 F#4', 2), rep('G#3 C4 F#4', 2), 'G#3 C#4 E4 F#3 C4 D#4', rep('G#3 C#4 E4', 4), rep('A3 C#4 E4', 2), rep('A3 D4 F#4', 2), rep('G#3 C4 F#4', 2), 'G#3 C#4 E4 G#3 C4 D#4', rep('G#3 C#4 E4', 4)].join(' ') },
        { v: 'bass', vol: 0.042, seq: 'C#2+C#3:12 B1+B2:12 A1+A2:6 F#1+F#2:6 G#1+G#2:12 C#2+C#3:12 A1+A2:6 F#1+F#2:6 G#1+G#2:12 C#2+C#3:12' },
        { v: 'piano', vol: 0.05, seq: '.:48 G#4:2.25 G#4:0.75 G#4:9 A4:6 F#4:6 G#4:2.25 G#4:0.75 G#4:3 F#4:3 D#4:3 C#4:12' },
      ],
    },
    // dreamy: soft parallel thirds in 9/8 over a slow string pad and rolled chords (Debussy style)
    clair: {
      gain: 0.6, grid: 0.42, parts: [
        { v: 'softpiano', vol: 0.04, seq: '.:2 F5+Ab5:3 Eb5+F5 Db5+F5 Eb5+F5:2 | Db5+F5:3 C5+Eb5 Bb4+Db5 C5+Eb5:4 | .:2 Bb4+Db5:3 Ab4+C5 Gb4+Bb4 Ab4+C5:2 | Ab4+C5:3 Gb4+Bb4 F4+Ab4 F4+Ab4:4 | .:3 Ab5:2 F5 Eb5:3 | Db5:6 F5:3 | Eb5:3 Db5:2 C5 Bb4:3 | Db5:9' },
        { v: 'pad', vol: 0.016, seq: 'Db3+Ab3+F4:9 Gb2+Db3+Bb3:9 Eb3+Bb3+Gb4:9 Ab2+Eb3+C4:9' },
        { v: 'bass', vol: 0.03, seq: 'Db2:9 Gb1:9 Eb2:9 Ab1:9' },
        { v: 'harp', vol: 0.016, seq: 'Db4:0.33 F4:0.33 Ab4:0.34 .:8 Gb3:0.33 Bb3:0.33 Db4:0.34 .:8 Eb4:0.33 Gb4:0.33 Bb4:0.34 .:8 Ab3:0.33 C4:0.33 Eb4:0.34 .:8' },
      ],
    },
    // a real Viennese waltz: oom-pah-pah under a string melody (The Blue Danube, Strauss, public domain)
    waltz: {
      gain: 0.9, grid: 0.34, parts: [
        { v: 'strings', vol: 0.034, gate: 0.85, seq: 'D4 D4 F#4 | A4:3 | . A5 A5 | . F#5 F#5 | D4 D4 F#4 | A4:3 | . A5 A5 | . G5 G5 | C#4 C#4 E4 | B4:3 | . B5 B5 | . G5 G5 | C#4 C#4 E4 | B4:3 | . B5 B5 | . F#5 F#5' },
        { v: 'pizz', vol: 0.03, seq: [rep('D3 F#3+A3+D4 F#3+A3+D4', 8), rep('A2 G3+C#4+E4 G3+C#4+E4', 7), 'D3 F#3+A3+D4 F#3+A3+D4'].join(' ') },
      ],
    },
    // Chinese zither: bending plucks in D pentatonic, a quick run into each phrase, open fifths below
    guzheng: {
      gain: 0.93, grid: 0.21, parts: [
        { v: 'zheng', vol: 0.05, seq: 'A4:2 B4 A4 F#4:2 E4:2 D4:4 .:2 E4 F#4 A4:4 B4:2 A4:2 F#4:4 .:4 | D5:2 B4 A4 B4:2 D5:2 E5:4 D5:2 B4:2 A4:2 F#4:2 E4:2 F#4:2 D4:6 .:2' },
        { v: 'zheng', vol: 0.022, seq: '.:30.5 D4:0.25 E4:0.25 F#4:0.25 A4:0.25 B4:0.25 D5:0.25 .:30.5 A3:0.25 B3:0.25 D4:0.25 E4:0.25 F#4:0.25 .:0.25' },
        { v: 'zheng', vol: 0.034, seq: 'D2+A2:8 .:8 A1+E2:8 .:8 D2+A2:8 .:8 G1+D2:8 A1+E2:8' },
      ],
    },
    // very slow: a breathy bamboo flute, a singing bowl, a low drone and a drop of water now and then
    lotus: {
      gain: 0.7, grid: 0.5, parts: [
        { v: 'flute', vol: 0.036, gate: 0.95, seq: '.:4 G4:6 F4:2 Eb4:4 .:4 C4:8 .:4 Bb3:2 C4:2 Eb4:6 F4:2 G4:8 .:12 | Bb4:6 G4:2 F4:4 .:2 Eb4:2 F4:8 .:4 G4:4 F4:2 Eb4:2 C4:12 .:16' },
        { v: 'bowl', vol: 0.05, seq: 'C4:16 .:16 G3:16 .:16' },
        { v: 'pad', vol: 0.012, seq: 'C3+G3:32 Ab2+Eb3:32' },
        { v: 'drop', vol: 0.02, seq: '.:13 G6 .:22 C7 .:27' },
      ],
    },
    // Japanese koto in the in-scale, a steady plucked bass and a soft wood clap
    teahouse: {
      gain: 1.2, grid: 0.24, parts: [
        { v: 'koto', vol: 0.045, seq: 'A4:2 B4 C5 E5:2 C5 B4 A4:4 F4:2 E4:2 | F4 A4 B4:2 C5:2 B4 A4 F4:2 E4:2 .:4 | E5:2 F5 E5 C5:2 B4:2 A4:2 B4 C5 B4:4 | A4 B4 C5:2 B4 A4 F4:2 E4:2 A3:2 A4:4' },
        { v: 'koto', vol: 0.024, seq: 'A2+E3:4 E3:2 A3:2 A2+E3:4 E3:2 A3:2 F2+C3:4 C3:2 F3:2 E2+B2:4 B2:2 E3:2 A2+E3:4 E3:2 A3:2 A2+E3:4 E3:2 A3:2 F2+C3:4 C3:2 F3:2 A2+E3:4 E3:2 A3:2' },
        { v: 'wood', vol: 0.03, seq: 'X:8 X:4 X:4' },
      ],
    },
    // fingerpicked guitar in G with a swing: thumb bass, rolling fingers, the tune every other time round
    guitar: {
      gain: 0.8, grid: 0.19, swing: 0.12, parts: [
        { v: 'guitar', vol: 0.04, seq: 'G2:2 D3:2 G2:2 D3:2 E2:2 B2:2 E2:2 B2:2 C3:2 G2:2 C3:2 G2:2 D3:2 A2:2 D3:2 F#3:2' },
        { v: 'guitar', vol: 0.02, seq: '. B3 D4 B3 G4 B3 D4 B3 . G3 B3 G3 E4 G3 B3 G3 . G3 C4 G3 E4 G3 C4 G3 . A3 D4 A3 F#4 A3 D4 A3' },
        { v: 'guitar', vol: 0.048, seq: 'D5:3 B4 G4:2 B4:2 | B4:3 G4 E4:4 | E4:2 G4:2 C5:2 E5:2 | D5:6 .:2 | D5:3 E5 D5:2 B4:2 | G4:3 A4 B4:4 | C5:2 B4:2 A4:2 G4:2 | A4:6 .:2 | .:64' },
      ],
    },
    // a wind-up music box: high little tines, a lullaby and a twinkling broken chord
    box: {
      gain: 0.9, grid: 0.21, parts: [
        { v: 'musicbox', vol: 0.042, seq: 'C6:2 A5:2 F5:2 A5:2 | Bb5:2 G5:2 E5:2 G5:2 | A5:2 C6:2 F6:2 E6 D6 | C6:6 .:2 | D6:2 Bb5:2 G5:2 Bb5:2 | C6:2 A5:2 F5:2 A5:2 | G5:2 Bb5 A5 G5:2 E5:2 | F5:6 .:2' },
        { v: 'musicbox', vol: 0.017, seq: [rep('F4 C5 A4 C5', 2), rep('C4 G4 Bb4 G4', 2), rep('F4 C5 A4 C5', 2), rep('C4 G4 E4 G4', 2), rep('G4 D5 Bb4 D5', 2), rep('F4 C5 A4 C5', 2), rep('C4 G4 Bb4 G4', 2), rep('F4 C5 A4 C5', 2)].join(' ') },
        { v: 'musicbox', vol: 0.02, seq: 'F3:8 C3:8 F3:8 C3:8 G3:8 F3:8 C3:8 F3:8' },
      ],
    },
    // Paris musette: an accordion waltz in A minor with a soft brush on the off-beats
    cafe: {
      gain: 0.43, grid: 0.3, parts: [
        { v: 'accordion', vol: 0.03, gate: 0.9, seq: 'E5 D#5:0.5 E5:0.5 F5 | E5:2 C5 | B4 A#4:0.5 B4:0.5 C5 | B4:2 G#4 | A4 B4:0.5 C5:0.5 D5 | E5 A5 G5 | F5 E5 D5 | E5:3 | E5 D#5:0.5 E5:0.5 F5 | E5:2 C5 | D5 C#5:0.5 D5:0.5 E5 | D5:2 B4 | C5 B4:0.5 A4:0.5 G#4 | A4 C5 E5 | D5 B4 G#4 | A4:3' },
        { v: 'accordion', vol: 0.015, gate: 0.45, seq: ['Am', 'Am', 'E', 'E', 'Am', 'Am', 'Dm', 'E', 'Am', 'Am', 'Dm', 'G', 'E', 'Am', 'E', 'Am'].map(c => { const n = { Am: 'A3+C4+E4', E: 'G#3+B3+D4', Dm: 'A3+D4+F4', G: 'G3+B3+D4' }[c]; return `. ${n} ${n}`; }).join(' ') },
        { v: 'bass', vol: 0.045, gate: 0.3, seq: 'A2:3 E2:3 E2:3 B1:3 A2:3 E2:3 D2:3 E2:3 A2:3 E2:3 D2:3 G2:3 E2:3 A2:3 E2:3 A2:3' },
        { v: 'brush', vol: 0.02, seq: '. X X' },
      ],
    },
    // a concert harp: wide rolling arpeggios in E flat with a slow singing tune on top
    harp: {
      gain: 1.04, grid: 0.16, parts: [
        { v: 'harp', vol: 0.02, seq: ['Eb3 G3 Bb3 Eb4 G4 Bb4 Eb5 G5 Bb5 G5 Eb5 Bb4 G4 Eb4 Bb3 G3', 'C3 Eb3 G3 C4 Eb4 G4 C5 Eb5 G5 Eb5 C5 G4 Eb4 C4 G3 Eb3', 'Ab2 C3 Eb3 Ab3 C4 Eb4 Ab4 C5 Eb5 C5 Ab4 Eb4 C4 Ab3 Eb3 C3', 'Bb2 D3 F3 Bb3 D4 F4 Bb4 D5 F5 D5 Bb4 F4 D4 Bb3 F3 D3', 'Eb3 G3 Bb3 Eb4 G4 Bb4 Eb5 G5 Bb5 G5 Eb5 Bb4 G4 Eb4 Bb3 G3', 'C3 Eb3 G3 C4 Eb4 G4 C5 Eb5 G5 Eb5 C5 G4 Eb4 C4 G3 Eb3', 'Ab2 C3 Eb3 Ab3 C4 Eb4 Ab4 C5 Bb2 D3 F3 Bb3 D4 F4 Bb4 D5', 'Eb3 G3 Bb3 Eb4 G4 Bb4 Eb5 G5 Bb5 G5 Eb5 Bb4 G4 Eb4 Bb3 G3'].join(' ') },
        { v: 'harp', vol: 0.046, seq: 'G5:12 Bb5:4 | G5:8 Eb5:8 | C5:12 Eb5:4 | D5:16 | G5:8 Bb5:8 | C6:8 G5:8 | Ab5:8 F5:4 D5:4 | Eb5:16' },
      ],
    },
  };
  const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function noteFreq(name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) throw new Error('bad note ' + name);
    const midi = 12 * (Number(m[3]) + 1) + NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  // 'C4+E4:2' -> { len: 2, notes: [261.6, 329.6] }; '.' -> no notes; 'X' -> a hit (frequency 0)
  function parseSeq(seq) {
    return seq.split(/\s+/).filter(tok => tok && tok !== '|').map(tok => {
      const [n, l] = tok.split(':');
      const len = l === undefined ? 1 : Number(l);
      if (!(len > 0)) throw new Error('bad length ' + tok);
      const notes = n === '.' ? [] : n.split('+').map(x => (x === 'X' ? 0 : noteFreq(x)));
      return { len, notes };
    });
  }
  const seqLength = seq => parseSeq(seq).reduce((a, e) => a + e.len, 0);

  // one synthesized note: oscillators (optionally detuned, bent, with vibrato) -> optional lowpass -> envelope
  function synthNote(f, t, d, vol, o, session) {
    const g = ctx.createGain();
    let input = g;
    if (o.lp) {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = o.q || 0.7;
      lp.frequency.setValueAtTime(o.lp, t);
      if (o.lpEnd) lp.frequency.exponentialRampToValueAtTime(o.lpEnd, t + (o.lpTime || 0.3));
      lp.connect(g); input = lp;
    }
    const atk = o.attack || 0.005;
    const end = o.sustain ? t + Math.max(atk, d) + (o.release || 0.2) : t + (o.decay || 1);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + atk);
    if (o.sustain) g.gain.setValueAtTime(Math.max(0.0002, vol), t + Math.max(atk, d));
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    g.connect(session.dest);
    const extras = [];
    let vibGain = null;
    if (o.vib) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = o.vibRate || 5;
      vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0, t); vibGain.gain.linearRampToValueAtTime(f * o.vib, t + 0.4);
      lfo.connect(vibGain); extras.push(lfo);
    }
    if (o.trem) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = o.tremRate || 5.5;
      const tg = ctx.createGain(); tg.gain.value = vol * o.trem;
      lfo.connect(tg); tg.connect(g.gain); extras.push(lfo);
    }
    for (const c of o.detune || [0]) {
      const osc = ctx.createOscillator();
      osc.type = o.wave || 'sine';
      osc.detune.value = c;
      if (o.bend) {
        osc.frequency.setValueAtTime(f * o.bend, t);
        osc.frequency.exponentialRampToValueAtTime(f, t + (o.bendTime || 0.07));
      } else osc.frequency.setValueAtTime(f, t);
      if (vibGain) vibGain.connect(osc.frequency);
      osc.connect(input);
      trackVoice(osc, session.voices);
      osc.start(t); osc.stop(end + 0.05);
    }
    for (const x of extras) { trackVoice(x, session.voices); x.start(t); x.stop(end + 0.05); }
  }

  // the instruments of the composed tracks (f in Hz, t start, d held length in seconds, v volume)
  const VOICES = {
    piano(f, t, d, v, s) {
      synthNote(f, t, d, v, { wave: 'triangle', attack: 0.006, decay: f < 200 ? 3.2 : 1.8 }, s);
      synthNote(f * 2, t, d, v * 0.22, { attack: 0.004, decay: 0.5 }, s);
      synthNote(f * 3, t, d, v * 0.07, { attack: 0.003, decay: 0.15 }, s);
    },
    softpiano(f, t, d, v, s) {
      synthNote(f, t, d, v, { wave: 'triangle', attack: 0.03, decay: 2.6, lp: 1800 }, s);
      synthNote(f * 2, t, d, v * 0.15, { attack: 0.03, decay: 0.8 }, s);
    },
    bass(f, t, d, v, s) {
      synthNote(f, t, d, v, { attack: 0.02, sustain: true, release: Math.min(0.8, 0.2 + d * 0.2) }, s);
      synthNote(f * 2, t, d, v * 0.25, { wave: 'triangle', attack: 0.01, decay: 0.6 }, s);
    },
    strings(f, t, d, v, s) { synthNote(f, t, d, v, { wave: 'sawtooth', detune: [-7, 7], lp: 1400, q: 0.5, attack: 0.09, sustain: true, release: 0.35, vib: 0.004, vibRate: 5.2 }, s); },
    pad(f, t, d, v, s) { synthNote(f, t, d, v, { wave: 'sawtooth', detune: [-6, 5], lp: 700, q: 0.4, attack: 0.9, sustain: true, release: 1.4 }, s); },
    pizz(f, t, d, v, s) {
      synthNote(f, t, d, v, { wave: 'triangle', attack: 0.003, decay: 0.3 }, s);
      synthNote(f * 2, t, d, v * 0.3, { attack: 0.002, decay: 0.1 }, s);
    },
    zheng(f, t, d, v, s) {
      synthNote(f, t, d, v, { wave: 'triangle', attack: 0.003, decay: f < 150 ? 2.6 : 1.7, bend: 0.982, bendTime: 0.08 }, s);
      synthNote(f * 2, t, d, v * 0.3, { attack: 0.002, decay: 0.4, bend: 0.982, bendTime: 0.08 }, s);
      noise(t, 0.02, v * 0.5, 3200, 2200, 2, s.dest, s.voices);
    },
    koto(f, t, d, v, s) {
      synthNote(f, t, d, v * 0.7, { wave: 'sawtooth', lp: 2600, lpEnd: 650, lpTime: 0.25, attack: 0.003, decay: 1.0 }, s);
      synthNote(f, t, d, v * 0.5, { wave: 'triangle', attack: 0.003, decay: 1.2 }, s);
    },
    flute(f, t, d, v, s) {
      synthNote(f, t, d, v, { attack: 0.14, sustain: true, release: 0.35, vib: 0.006, vibRate: 4.8 }, s);
      synthNote(f * 2, t, d, v * 0.08, { wave: 'triangle', attack: 0.14, sustain: true, release: 0.3 }, s);
      noise(t, 0.16, v * 0.45, 2400, 1700, 1.4, s.dest, s.voices);
    },
    bowl(f, t, d, v, s) {
      synthNote(f, t, d, v, { attack: 0.02, decay: 7 }, s);
      synthNote(f * 1.004, t, d, v * 0.6, { attack: 0.02, decay: 7 }, s);
      synthNote(f * 2.76, t, d, v * 0.35, { attack: 0.01, decay: 3.5 }, s);
      synthNote(f * 5.4, t, d, v * 0.1, { attack: 0.005, decay: 1.2 }, s);
    },
    drop(f, t, d, v, s) { synthNote(f, t, d, v, { attack: 0.004, decay: 0.14, bend: 0.5, bendTime: 0.05 }, s); },
    guitar(f, t, d, v, s) {
      synthNote(f, t, d, v * 0.7, { wave: 'sawtooth', lp: 3200, lpEnd: 900, lpTime: 0.35, attack: 0.003, decay: 1.5 }, s);
      synthNote(f, t, d, v * 0.6, { wave: 'triangle', attack: 0.003, decay: 1.8 }, s);
    },
    musicbox(f, t, d, v, s) {
      const w = f * (1 + (Math.random() - 0.5) * 0.006);
      synthNote(w, t, d, v, { attack: 0.002, decay: 1.4 }, s);
      synthNote(w * 2, t, d, v * 0.25, { attack: 0.002, decay: 0.5 }, s);
      synthNote(w * 4.2, t, d, v * 0.18, { attack: 0.001, decay: 0.22 }, s);
    },
    accordion(f, t, d, v, s) { synthNote(f, t, d, v, { wave: 'square', detune: [-9, 9], lp: 1700, q: 0.5, attack: 0.025, sustain: true, release: 0.08, trem: 0.12 }, s); },
    harp(f, t, d, v, s) {
      synthNote(f, t, d, v, { wave: 'triangle', attack: 0.002, decay: 2.2 }, s);
      synthNote(f * 2, t, d, v * 0.25, { attack: 0.002, decay: 0.6 }, s);
      synthNote(f * 3, t, d, v * 0.07, { attack: 0.001, decay: 0.2 }, s);
    },
    wood(f, t, d, v, s) {
      noise(t, 0.03, v, 1800, 1500, 6, s.dest, s.voices);
      synthNote(900, t, d, v * 0.5, { attack: 0.002, decay: 0.05 }, s);
    },
    brush(f, t, d, v, s) { noise(t, 0.09, v, 5000, 3500, 0.8, s.dest, s.voices); },
  };

  // plays a song: every part keeps its own place in the loop, all on one clock, scheduled a little ahead
  function startSong(song, gen, session) {
    const LOOK = 0.4;
    const t0 = ctx.currentTime + 0.08;
    const parts = song.parts.map(p => ({ p, ev: parseSeq(p.seq), i: 0, at: t0, pos: 0 }));
    const tick = () => {
      if (gen !== loopGen || session !== activeSession || !ctx || ctx.state !== 'running') return;
      const nowT = ctx.currentTime;
      // after a pause (app in the background) the clock moved on: shift every part by the same amount
      const behind = nowT + 0.05 - Math.min(...parts.map(s => s.at));
      if (behind > 0.3) for (const s of parts) s.at += behind;
      if (song.tick) song.tick(nowT, session);
      for (const s of parts) {
        let guard = 0;
        while (s.at < nowT + LOOK && guard++ < 64) {
          const e = s.ev[s.i];
          if (e.notes.length) {
            const odd = song.swing && Math.abs(s.pos % 2 - 1) < 1e-6;
            const t = Math.max(nowT, s.at + (odd ? song.swing * song.grid : 0) + (Math.random() - 0.5) * 0.012);
            const d = e.len * song.grid * (s.p.gate || 1);
            const v = s.p.vol * (song.gain || 1) * (0.9 + Math.random() * 0.15);
            e.notes.forEach((f, k) => VOICES[s.p.v](f, t + k * (s.p.v === 'guitar' ? 0.012 : 0), d, v, session));
          }
          s.at += e.len * song.grid;
          s.pos += e.len;
          s.i = (s.i + 1) % s.ev.length;
        }
      }
    };
    tick();
    musicTimer = setInterval(tick, 100);
  }

  // music shuffle (Instellingen): every few minutes another owned track takes over; the equipped one stays saved
  const SHUFFLE_MS = 150000;
  const shuffleOn = () => typeof S !== 'undefined' && !!S && !!S.musicShuffle;
  function armShuffle() {
    if (shuffleTimer) { clearTimeout(shuffleTimer); shuffleTimer = null; }
    if (!shuffleOn() || previewId || !musicOn) return;
    shuffleTimer = setTimeout(() => { shuffleTimer = null; api.shuffleNext(); }, SHUFFLE_MS);
  }
  function stopMusicLoop() {
    if (shuffleTimer) { clearTimeout(shuffleTimer); shuffleTimer = null; }
    loopGen++;
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    activeLoopId = null;
    const session = activeSession;
    activeSession = null;
    if (session) teardownSession(session);
  }
  // return last: the consts above (SHUFFLE_MS, shuffleOn) must be set before any track starts (1.80-1.82 returned
  // halfway, so every startTrack threw and no music played)
  return api;
})();
