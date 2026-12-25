/* Vali — ses: şehir sesleri ve döneme göre müzik. Dosya yok; her ses burada hesaplanır (WebAudio).
   createSound(ctx) bağımsızdır: testte OfflineAudioContext ile de çalışır. Sahne bilgisi scene(s) ile gelir:
   { on, year, tod 0..1, month, dist, home, shop, farm, tree, water, road, rail, works, jam, train } (yakındaki yoğunluklar 0..1) */
function createSound(ctx) {
  const SR = ctx.sampleRate, now = () => ctx.currentTime, rnd = (a = 0, b = 1) => a + Math.random() * (b - a), mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
  const sfx = gain(0, comp), mus = gain(0, comp);
  /* Yankı: sönümlenen gürültüden oda */
  const ir = ctx.createBuffer(2, SR * 2.2, SR);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let k = 0; k < d.length; k++) { const t = k / d.length; lp += (Math.random() * 2 - 1 - lp) * (0.6 - 0.5 * t); d[k] = lp * Math.pow(1 - t, 2.6); } }
  const room = ctx.createConvolver(); room.buffer = ir; const wetM = gain(0.5, mus), wetS = gain(0.35, sfx); const room2 = ctx.createConvolver(); room2.buffer = ir; room.connect(wetM); room2.connect(wetS);

  /* ---------- gürültü kaynakları ---------- */
  const noise = (sec, kind) => {
    const b = ctx.createBuffer(1, SR * sec, SR), d = b.getChannelData(0); let a = 0, c = 0, e = 0;
    for (let k = 0; k < d.length; k++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { a = (a + 0.02 * w) / 1.02; d[k] = a * 3.4; } else if (kind === 'pink') { a = 0.997 * a + w * 0.03; c = 0.96 * c + w * 0.08; e = 0.6 * e + w * 0.3; d[k] = (a + c + e) * 0.5; } else d[k] = w; }
    const f = Math.floor(SR * 0.05); for (let k = 0; k < f; k++) { const t = k / f; d[k] = d[k] * t + d[d.length - f + k] * (1 - t); }      // dikişsiz döngü
    return b;
  };
  const NZ = { white: noise(2, 'white'), pink: noise(6, 'pink'), brown: noise(7, 'brown') };
  const bed = (buf, nodes) => {      // sürekli zemin sesi: gürültü → süzgeçler → kazanç (başta kapalı)
    const g = gain(0, sfx), s = ctx.createBufferSource(); s.buffer = NZ[buf]; s.loop = true; s.loopEnd = NZ[buf].duration - 0.05; let n = s;
    for (const [t, f, q] of nodes) { const x = filt(t, f, q); n.connect(x); n = x; } n.connect(g); s.start(0, rnd(0, 2)); g.last = n; return g;
  };
  const wind = bed('pink', [['lowpass', 520, 0.4], ['highpass', 90, 0.3]]), water = bed('white', [['bandpass', 760, 0.5], ['lowpass', 1800, 0.3]]), motor = bed('brown', [['lowpass', 210, 0.5]]), hum = bed('pink', [['bandpass', 520, 1.4]]), hum2 = bed('pink', [['bandpass', 1150, 2.2]]);
  const crick = bed('white', [['bandpass', 4300, 26], ['bandpass', 4300, 18]]);
  const wob = (param, f, depth) => { const o = ctx.createOscillator(), g = gain(depth); o.frequency.value = f; o.connect(g); g.connect(param); o.start(); };
  wob(wind.last.frequency, 0.07, 40);
  const pulse = gain(0, sfx); crick.disconnect(); crick.connect(pulse); { const o = ctx.createOscillator(), g = gain(0.5); o.type = 'square'; o.frequency.value = 7; pulse.gain.value = 0.5; o.connect(g); g.connect(pulse.gain); o.start(); }

  /* ---------- tek sesler ---------- */
  const pan = (v, to) => { if (!ctx.createStereoPanner) return to; const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(to); return p; };
  const env = (t, a, d, v, to) => { const g = gain(0, to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; };
  const tone = (t, type, f0, f1, a, d, v, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + d); o.connect(env(t, a, d, v, to)); o.start(t); o.stop(t + a + d + 0.05); };
  const puff = (t, type, f, q, a, d, v, to) => { const s = ctx.createBufferSource(); s.buffer = NZ.white; const b = filt(type, f, q, env(t, a, d, v, to)); s.connect(b); s.start(t, rnd(0, 1.5)); s.stop(t + a + d + 0.05); };
  const both = (p = 0) => { const g = pan(p, sfx), m = gain(1, g); m.connect(room2); return m; };
  const S = {
    bird(t) {      // iki üç ötüşlük küçük cümle
      const o = pan(rnd(-0.8, 0.8), sfx), kind = Math.random(), f = rnd(2300, 4200), v = rnd(0.02, 0.05), n = kind < 0.5 ? 2 + (Math.random() * 4 | 0) : 5 + (Math.random() * 5 | 0);
      for (let k = 0; k < n; k++) kind < 0.5 ? tone(t + k * 0.17, 'sine', f * rnd(0.96, 1.05), f * (k % 2 ? 0.78 : 1.28), 0.012, 0.1, v, o) : tone(t + k * 0.075, 'sine', f * 1.15, f * 0.95, 0.006, 0.05, v * 0.8, o);
    },
    owl(t) { const o = both(rnd(-0.6, 0.6)); for (const [d, l] of [[0, 0.3], [0.55, 0.14], [0.8, 0.5]]) tone(t + d, 'sine', 392, 360, 0.05, l, 0.05, o); },
    hoof(t, v = 1) { const o = pan(rnd(-0.5, 0.5), sfx), n = 6 + (Math.random() * 6 | 0), sp = rnd(0.2, 0.26); for (let k = 0; k < n; k++) for (const [d, f] of [[0, 900], [0.075, 700]]) { const fade = Math.sin((k + 0.5) / n * Math.PI) * v; puff(t + k * sp + d, 'bandpass', f * rnd(0.92, 1.08), 5, 0.002, 0.05, 0.28 * fade, o); tone(t + k * sp + d, 'sine', 210, 120, 0.002, 0.05, 0.05 * fade, o); } },
    car(t, year) { const s = ctx.createBufferSource(); s.buffer = NZ.brown; const p = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1), g = gain(0, p), b = filt('bandpass', year > 2030 ? 620 : 240, 0.7, g), L = rnd(2.4, 3.8), dir = Math.random() < 0.5 ? 1 : -1; p.connect(sfx); if (p.pan) { p.pan.setValueAtTime(-0.8 * dir, t); p.pan.linearRampToValueAtTime(0.8 * dir, t + L); } s.connect(b); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(year > 2030 ? 0.12 : 0.34, t + L * 0.5); g.gain.linearRampToValueAtTime(0, t + L); b.frequency.setValueAtTime(b.frequency.value * 1.15, t); b.frequency.linearRampToValueAtTime(b.frequency.value * 0.8, t + L); s.loop = true; s.start(t); s.stop(t + L + 0.1); },
    horn(t, year) { const o = both(rnd(-0.6, 0.6)), f = year < 1950 ? 390 : 440; for (const d of year < 1950 ? [0, 0.28] : [0]) for (const m of [1, 1.26]) tone(t + d, 'triangle', f * m, f * m, 0.02, 0.2, 0.022, o); },
    hammer(t) { const o = both(rnd(-0.6, 0.6)), n = 3 + (Math.random() * 4 | 0), wood = Math.random() < 0.65, sp = rnd(0.3, 0.42); for (let k = 0; k < n; k++) { const v = rnd(0.7, 1); puff(t + k * sp, 'bandpass', wood ? 1100 : 2600, 3, 0.001, 0.045, 0.2 * v, o); wood ? tone(t + k * sp, 'triangle', 310, 190, 0.001, 0.07, 0.07 * v, o) : tone(t + k * sp, 'sine', 2130, 2100, 0.001, 0.22, 0.022 * v, o); } },
    saw(t) { const o = pan(rnd(-0.6, 0.6), sfx); for (let k = 0; k < 6; k++) puff(t + k * 0.36, 'bandpass', k % 2 ? 1900 : 2500, 2.5, 0.12, 0.17, 0.05, o); },
    steam(t) {      // düdük: üç perde, nefesli; ardından çuf çuf
      const p = rnd(-0.5, 0.5), o = both(p);
      for (const [d, l] of [[0, 0.35], [0.55, 1.1]]) { for (const [f, v] of [[466, 0.05], [554, 0.045], [698, 0.035], [933, 0.012]]) for (const dt of [0.997, 1.004]) tone(t + d, 'triangle', f * dt, f * dt * 0.985, 0.06, l, v * 0.55, o); puff(t + d, 'bandpass', 1500, 0.8, 0.05, l, 0.03, o); }
      for (let k = 0; k < 14; k++) puff(t + 2 + k * 0.27, 'bandpass', k % 4 ? 420 : 560, 0.9, 0.015, 0.16, 0.2 * Math.sin((k + 1) / 15 * Math.PI), o);
    },
    diesel(t, year) { const o = both(rnd(-0.5, 0.5)); for (const [d, l] of year < 1990 ? [[0, 0.5], [0.75, 0.9]] : [[0, 0.7]]) for (const f of [311, 370, 466]) tone(t + d, 'sawtooth', f, f * 0.995, 0.04, l, 0.012, o); for (let k = 0; k < 10; k++) for (const e of [0, 0.11]) puff(t + 1.8 + k * 0.62 + e, 'lowpass', 300, 0.7, 0.004, 0.09, 0.32 * Math.sin((k + 1) / 11 * Math.PI), o); },
    gull(t) { const o = pan(rnd(-0.7, 0.7), sfx); for (let k = 0; k < 3; k++) { tone(t + k * 0.34, 'triangle', 1500, 1050, 0.04, 0.22, 0.028, o); } },
    // arayüz
    build(t) { puff(t, 'bandpass', 700, 1.6, 0.001, 0.08, 0.5, sfx); tone(t, 'triangle', 220, 130, 0.001, 0.11, 0.22, sfx); puff(t + 0.09, 'bandpass', 1200, 2, 0.001, 0.05, 0.25, sfx); },
    raze(t) { for (let k = 0; k < 5; k++) puff(t + k * 0.05, 'lowpass', rnd(400, 900), 0.8, 0.002, 0.18, 0.3, sfx); },
    coin(t) { for (const [d, f] of [[0, 1568], [0.07, 2093]]) tone(t + d, 'sine', f, f, 0.002, 0.25, 0.07, both()); },
    tap(t) { puff(t, 'bandpass', 1900, 3, 0.001, 0.025, 0.16, sfx); },
    no(t) { for (const d of [0, 0.12]) tone(t + d, 'triangle', 185, 165, 0.004, 0.09, 0.14, sfx); },
    note(t) { for (const [d, f] of [[0, 784], [0.13, 1046]]) { tone(t + d, 'sine', f, f, 0.003, 0.7, 0.07, both()); tone(t + d, 'sine', f * 2.76, f * 2.76, 0.002, 0.2, 0.012, both()); } },
    alarm(t) { const o = both(); for (let k = 0; k < 7; k++) for (const [m, v, l] of [[1, 0.09, 0.8], [2.4, 0.05, 0.45], [3.9, 0.02, 0.2]]) tone(t + k * 0.24, 'sine', 620 * m, 618 * m, 0.002, l, v, o); },
    decree(t) { const o = both(); for (let k = 0; k < 9; k++) puff(t + k * 0.055, 'bandpass', 240, 1.4, 0.002, 0.07, 0.1 + k * 0.03, o); for (const f of [294, 370, 440]) tone(t + 0.55, 'triangle', f, f, 0.03, 1, 0.055, o); },
    done(t) { const o = both(); [[0, 523], [0.16, 659], [0.32, 784], [0.52, 1047]].forEach(([d, f], k) => { for (const m of [1, 2.002]) tone(t + d, 'triangle', f * m, f * m, 0.01, k === 3 ? 1.5 : 0.4, 0.09 / m, o); }); },
  };

  /* ---------- çalgılar: her nota bir kez hesaplanır, sonra örnek olarak çalınır ---------- */
  const NOTE = new Map(), NR = 24000;
  function sample(inst, m) {
    const SR = NR;
    const key = inst + m; let b = NOTE.get(key); if (b) return b;
    const f = mtof(m), L = { ud: 2.2, piano: 3.2, vib: 3, ep: 2.8, bass: 1.6, bell: 3.6 }[inst], n = Math.floor(SR * L); b = ctx.createBuffer(1, n, SR); const d = b.getChannelData(0), w = 2 * Math.PI * f / SR;
    if (inst === 'ud' || inst === 'bass') {      // çekilmiş tel (Karplus–Strong), kesirli gecikmeyle akortlu
      const P = SR / f, N = Math.floor(P - 0.5), fr = P - 0.5 - N, buf = new Float32Array(N + 1); let lp = 0; for (let k = 0; k <= N; k++) { lp += ((Math.random() * 2 - 1) - lp) * (inst === 'ud' ? 0.5 : 0.18); buf[k] = lp - (k > N * 0.18 ? 0 : lp * 0.5); }
      const dec = Math.pow(0.001, 1 / (f * (inst === 'ud' ? 1.9 : 1.5))); let p = 0, prev = 0; const M = N + 1;
      for (let k = 0; k < n; k++) { const a = buf[p], q = buf[(p + 1) % M], v = q * (1 - fr) + a * fr; buf[p] = 0; const y = (v + prev) * 0.5 * dec; prev = v; buf[p] = y; d[k] = v; p = (p + 1) % M; }
    } else {
      const part = { piano: [[1, 1, 1.5], [2.001, 0.42, 1.1], [3.004, 0.22, 0.8], [4.01, 0.1, 0.55], [5.02, 0.05, 0.4], [6.03, 0.03, 0.3]], vib: [[1, 1, 1.4], [3.98, 0.28, 0.4], [9.9, 0.05, 0.09]], bell: [[1, 1, 2], [2, 0.3, 1.4], [3.01, 0.12, 0.8]] }[inst];
      if (inst === 'ep') for (let k = 0; k < n; k++) { const t = k / SR; d[k] = Math.sin(w * k + 1.5 * Math.exp(-t * 5) * Math.sin(w * k) + (t < 0.4 ? 0.22 * Math.exp(-t * 16) * Math.sin(w * 14 * k) : 0)) * Math.exp(-t * 1.7); }
      else for (const [h, a, s] of part) { if (f * h > SR / 2.3) continue; const r = Math.exp(-1.9 / (s * SR)), c = 2 * r * Math.cos(w * h), q = r * r; let y1 = 0, y2 = -a * Math.sin(w * h) / r; for (let k = 0; k < n; k++) { d[k] += y1; const y = c * y1 - q * y2; y2 = y1; y1 = y; } }
      if (inst === 'vib') for (let k = 0; k < n; k++) d[k] *= 1 + 0.18 * Math.sin(2 * Math.PI * 4.6 * k / SR);
      const at = SR * (inst === 'bell' ? 0.02 : 0.004); for (let k = 0; k < at; k++) d[k] *= k / at;
    }
    let mx = 0; for (let k = 0; k < n; k++) mx = Math.max(mx, Math.abs(d[k])); const f0 = Math.floor(SR * 0.25); for (let k = 0; k < n; k++) d[k] *= 0.5 / mx * Math.min(1, (n - k) / f0);
    NOTE.set(key, b); return b;
  }
  function play(inst, m, t, v, len, p = 0) {
    const s = ctx.createBufferSource(); s.buffer = sample(inst, m); v *= inst === 'ud' ? 2.2 : 1; const g = gain(v, pan(p, mus)); g.connect(room); s.connect(g); s.start(t);
    if (len) { g.gain.setValueAtTime(v, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.35); s.stop(t + len + 0.4); }
  }
  function pad(notes, t, len, v) { const f = filt('lowpass', 900, 0.4), g = gain(0, mus); f.connect(g); g.connect(room); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + len * 0.35); g.gain.linearRampToValueAtTime(0, t + len * 1.15); for (const m of notes) for (const dt of [-5, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = dt; const q = gain(0.16, f); o.connect(q); o.start(t); o.stop(t + len * 1.2); } }

  /* ---------- parçalar ----------
     Her dönem: vuruş hızı, akor sırası [bas, akor sesleri…] ve cümleler [nota, vuruş]… (null = es). Cümleler akorlara oturacak biçimde yazıldı. */
  const T = [
    { until: 1890, bpm: 76, beats: 4, lead: 'ud', // nihavend havası: re minör
      ch: [[38, 57, 62, 65], [43, 55, 58, 62], [45, 57, 61, 64], [38, 57, 62, 65]],
      ph: [[[74, 1.5], [72, 0.5], [70, 1], [69, 1], [70, 1], [67, 1], [70, 1], [74, 1], [73, 1], [76, 0.5], [73, 0.5], [69, 2], [74, 3], [null, 1]], [[69, 1], [74, 1], [77, 1.5], [76, 0.5], [74, 1], [70, 1], [67, 2], [69, 0.5], [70, 0.5], [69, 0.5], [67, 0.5], [64, 1], [61, 1], [62, 3], [null, 1]], [[77, 1], [76, 0.5], [74, 0.5], [81, 2], [79, 1], [77, 0.5], [76, 0.5], [74, 2], [76, 1], [73, 1], [70, 0.5], [69, 1.5], [74, 4]]] },
    { until: 1930, bpm: 108, beats: 3, lead: 'piano', // salon valsi: re majör
      ch: [[38, 57, 62, 66], [47, 59, 62, 66], [43, 59, 62, 67], [45, 57, 61, 67]],
      ph: [[[78, 2], [76, 1], [74, 2], [71, 1], [74, 1], [71, 1], [67, 1], [69, 3], ], [[69, 1], [74, 1], [78, 1], [81, 2], [78, 1], [79, 1], [78, 1], [76, 1], [73, 2], [null, 1]], [[81, 3], [78, 2], [74, 1], [71, 1], [74, 1], [79, 1], [76, 3]]] },
    { until: 1970, bpm: 84, beats: 4, lead: 'vib', // yavaş caz: fa majör ii–V–I–vi
      ch: [[43, 58, 62, 65, 69], [36, 58, 62, 64, 69], [41, 57, 60, 64, 67], [38, 57, 60, 65, 66]],
      ph: [[[74, 1.5], [77, 0.5], [76, 1], [74, 1], [72, 1.5], [70, 0.5], [69, 2], [72, 1], [69, 0.67], [67, 0.33], [69, 2], [null, 4]], [[null, 1], [69, 0.67], [70, 0.33], [74, 1], [72, 1], [76, 2], [74, 1], [72, 1], [72, 0.67], [76, 0.33], [79, 1], [76, 2], [78, 1], [74, 1], [69, 2]], [[82, 1], [81, 0.67], [77, 0.33], [74, 2], [70, 1], [69, 0.67], [67, 0.33], [64, 2], [65, 4], [null, 4]]] },
    { until: 2010, bpm: 78, beats: 4, lead: 'ep', pad: 1, // elektrikli piyano: do majör
      ch: [[36, 60, 64, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 65, 72], [43, 59, 62, 65, 69]],
      ph: [[[79, 1], [76, 1.5], [74, 0.5], [71, 1], [72, 3], [null, 1], [72, 0.5], [74, 0.5], [76, 1], [69, 2], [74, 4]], [[null, 1], [67, 0.5], [71, 0.5], [74, 2], [72, 1], [71, 0.5], [67, 0.5], [64, 2], [65, 1], [69, 1], [72, 2], [71, 3], [null, 1]]] },
    { until: 9999, bpm: 66, beats: 4, lead: 'bell', pad: 2, // sakin, açık tınılar
      ch: [[41, 60, 64, 69], [43, 59, 62, 69], [40, 59, 64, 67], [45, 60, 64, 71]],
      ph: [[[84, 2], [79, 2], [81, 3], [null, 1], [83, 2], [79, 2], [76, 4]], [[null, 2], [76, 1], [79, 1], [83, 4], [81, 2], [76, 2], [72, 3], [null, 1]]] },
  ];
  let song = null, rest = 3, prep = null;
  function needs(e) {      // [çalgı, nota] listesi
    const L = new Set(), low = e.lead === 'ud' || e.lead === 'piano' ? e.lead : 'bass', ch = e.lead === 'vib' ? 'piano' : e.lead; for (const c of e.ch) { for (const d of e.lead === 'ud' ? [0, 12] : e.lead === 'vib' ? [0, 7, 9, 12] : [0]) L.add(low + ':' + (c[0] + d)); L.add('bass:' + e.ch[0][0]); for (const m of c.slice(1)) { L.add(ch + ':' + m); if (e.lead === 'bell') L.add('bell:' + (m + 12)); } } for (const h of e.ph) for (const [m] of h) if (m != null) L.add(e.lead + ':' + m);
    return [...L].map(x => x.split(':'));
  }
  function startSong(year, t) { const e = T.find(x => year < x.until); song = { e, t: t + 0.2, bar: 0, bars: 4 * (4 + (Math.random() * 2 | 0)), ord: [] }; }
  function writeBar() {      // bir ölçü ileri yaz
    const { e } = song, b = 60 / e.bpm, B = e.beats, k = song.bar, c = e.ch[k % 4], t = song.t, h = () => rnd(-0.012, 0.012), last = k >= song.bars;
    if (last) { play(e.lead === 'ud' ? 'ud' : 'bass', c[0] === e.ch[0][0] ? c[0] : e.ch[0][0], t, 0.5); e.ch[0].slice(1).forEach((m, q) => play(e.lead === 'vib' ? 'piano' : e.lead, m, t + q * 0.07, 0.22)); song = null; rest = rnd(45, 90); return; }
    const inst = e.lead, dyn = 0.8 + 0.2 * Math.sin(k / song.bars * Math.PI);
    if (e.pad) pad(c.slice(1), t, B * b, e.pad === 2 ? 0.16 : 0.09);
    if (inst === 'ud') { play('ud', c[0], t, 0.5 * dyn); play('ud', c[0] + 12, t + 2 * b + h(), 0.26 * dyn); for (let q = 0; q < 4; q++) play('ud', c[1 + (q * 2 + k) % 3], t + (q + 0.5) * b + h(), 0.13 * dyn, 0, -0.25); }
    else if (inst === 'piano') { play('piano', c[0], t, 0.42 * dyn, 2.6 * b); for (const q of [1, 2]) c.slice(1).forEach(m => play('piano', m, t + q * b + h(), 0.13 * dyn, 0.7 * b, -0.2)); }
    else if (inst === 'vib') { const w = [c[0], c[0] + 7, c[0] + 12, c[0] + (k % 2 ? 9 : 7)]; w.forEach((m, q) => play('bass', m, t + q * b + h(), 0.42 * dyn, 0.8 * b)); for (const q of [0.98, 2.67]) c.slice(1).forEach(m => play('piano', m, t + q * b + h(), 0.075 * dyn, 0.5 * b, -0.3)); for (const [q, v] of [[0, 0.02], [1, 0.045], [1.67, 0.02], [2, 0.02], [3, 0.045], [3.67, 0.02]]) puff(t + q * b, 'highpass', 5200, 0.5, 0.01, 0.1, v, mus); }
    else if (inst === 'ep') { play('bass', c[0], t, 0.42 * dyn, 1.6 * b); play('bass', c[0], t + 2.5 * b, 0.28 * dyn, b); [0, 1.5, 2.5, 3].forEach((q, n) => play('ep', c[1 + (n + k) % (c.length - 1)], t + q * b + h(), 0.17 * dyn, 0, -0.25)); }
    else { play('bass', c[0], t, 0.32 * dyn); for (let q = 0; q < 8; q++) if (Math.random() < 0.7) play('bell', c[1 + (q * 2 + k) % 3] + (q % 3 === 2 ? 12 : 0), t + q * b / 2 + h(), 0.07 * dyn, 0, rnd(-0.6, 0.6)); }
    if (k % 4 === 0 && (k > 0 || inst === 'piano')) {      // ilk dört ölçü giriş; sonra her dört ölçüde bir cümle, arada bir nefes
      let n; do n = Math.random() * e.ph.length | 0; while (e.ph.length > 1 && n === song.ord[song.ord.length - 1]); song.ord.push(n);
      if (song.ord.length % 4 !== 0) { let q = 0; for (const [m, l] of e.ph[n]) { if (m != null) { const v = (0.3 + 0.07 * (q % B === 0)) * dyn; play(inst, m, t + q * b + h(), v, inst === 'piano' ? l * b : 0, 0.15); if (inst === 'ud' && l >= 2) for (let r = 1; r < 4; r++) play('ud', m, t + (q + l / 2 + r * 0.16) * b, v * (0.25 + r * 0.08)); } q += l; } }
    }
    song.t += B * b; song.bar++;
  }

  /* ---------- sahne ---------- */
  let s = { on: false }, vol = { m: 0.6, s: 0.7 }, wait = {}, tNext = 0;
  const lvl = (g, v, tc = 0.8) => g.gain.setTargetAtTime(v, now(), tc);
  const every = (k, mean, cond, fn, dt) => { if (!cond) return; wait[k] = (wait[k] == null ? rnd(0.2, 1) * mean : wait[k]) - dt; if (wait[k] <= 0) { fn(now() + 0.03); wait[k] = mean * rnd(0.5, 1.6); } };
  return {
    ctx,
    volume(m, x) { vol = { m, s: x }; lvl(sfx, vol.s * 2.1, 0.1); lvl(mus, vol.m * 2.8, 0.1); },
    fx(k) { if (vol.s > 0 && S[k]) S[k](now() + 0.01); },
    scene(n) { s = n; },
    song: () => song && song.e.lead, play: (year) => startSong(year, now()), write: (until) => { while (song && song.t < until) writeBar(); },
    tick(dt) {
      const near = s.on ? Math.max(0, 1 - (s.dist - 8) / 34) : 0, day = s.tod > 0.03 && s.tod < 0.64, warm = s.month >= 3 && s.month <= 9, busy = day ? 1 : 0.35, old = s.year < 1915, k = s.on ? 1 : 0;
      lvl(wind, k * (0.05 + 0.12 * (1 - near) + (warm ? 0 : 0.04)), 2); lvl(water, k * 0.16 * (s.water || 0) * (0.3 + 0.7 * near));
      lvl(hum, k * 0.32 * (s.shop || 0) * near * busy); lvl(hum2, k * 0.15 * (s.shop || 0) * near * busy);
      lvl(motor, k * (old ? 0 : 0.2) * Math.min(1, (s.jam || 0)) * (0.25 + 0.75 * near) * busy * (s.year > 2035 ? 0.35 : 1)); lvl(crick, k * (warm && !day ? 0.9 : 0) * Math.min(1, (s.tree || 0) + (s.farm || 0) + 0.2) * (0.3 + near * 0.7));
      if (s.on && vol.s > 0 && near > 0.05) {
        every('bird', 3.5, day && warm && (s.tree || 0) + (s.farm || 0) > 0.05, S.bird, dt); every('bird2', 11, day && !warm && s.tree > 0.1, S.bird, dt); every('owl', 26, !day && s.tree > 0.15, S.owl, dt);
        every('hoof', 7, old && s.road > 0.05, (t) => S.hoof(t, near), dt); every('car', 6 / (0.5 + (s.jam || 0) * 2), !old && s.road > 0.05, (t) => S.car(t, s.year), dt); every('horn', 24, !old && s.year < 2035 && s.jam > 0.7 && day, (t) => S.horn(t, s.year), dt);
        every('hammer', 5, s.works > 0 && day, (t) => Math.random() < 0.75 ? S.hammer(t) : S.saw(t), dt); every('gull', 14, day && s.water > 0.35, S.gull, dt); every('train', 38, s.train && s.rail > 0, (t) => s.year < 1950 ? S.steam(t) : S.diesel(t, s.year), dt);
      }
      if (vol.m > 0 && s.music) { if (!song) { rest -= dt; if (rest <= 0) { if (!prep || prep.y !== s.year) { const e = T.find(x => s.year < x.until); prep = prep && prep.e === e ? prep : { e, L: needs(e) }; prep.y = s.year; } const x = prep.L.pop(); if (x) sample(x[0], +x[1]); else { prep = null; startSong(s.year, now()); } } } } else if (!s.music) { song = null; }
      while (song && song.t < now() + 1.2) { if (song.t < now()) song.t = now() + 0.1; writeBar(); }
    },
  };
}

/* Oyuna bağlanan kısım: ilk dokunuşta açılır, uygulama arkadayken susar */
const Ses = {
  s: null, c: null, t: 0, v: (() => { try { const v = JSON.parse(localStorage.getItem('vali.ses')); if (v && v.m >= 0 && v.s >= 0) return v; } catch (e) { /* ilk açılış */ } return { m: 0.5, s: 0.7 }; })(),
  unlock() {
    const AC = self.AudioContext || self.webkitAudioContext; if (!AC || (!this.v.m && !this.v.s)) return;
    try { if (!this.c) { const c = this.c = new AC({ latencyHint: 'playback' }); setTimeout(() => { try { this.s = createSound(c); this.s.volume(this.v.m, this.v.s); } catch (e) { this.s = null; } }, 900); } if (this.c.state !== 'running' && !document.hidden) this.c.resume(); } catch (e) { this.s = null; }
  },
  set(k, x) { this.v[k] = x; try { localStorage.setItem('vali.ses', JSON.stringify(this.v)); } catch (e) { /* depo kapalı */ } this.unlock(); if (this.s) { this.s.volume(this.v.m, this.v.s); if (!this.v.m && !this.v.s) this.c.suspend(); } },
  fx(k) { if (this.s && this.s.ctx.state === 'running') this.s.fx(k); },
  tick(dt, scene) { if (!this.s || this.s.ctx.state !== 'running') return; this.t += dt; if (this.t < 0.25) return; const d = this.t; this.t = 0; this.s.scene(scene()); this.s.tick(d); },
};
document.addEventListener('pointerdown', () => Ses.unlock(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!Ses.c) return; if (document.hidden) Ses.c.suspend(); else Ses.unlock(); });
