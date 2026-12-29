// Fon musiqisini notdan səsə çevirir: node studio/music.mjs [ad…]  →  public/audio/{theme,noir,waltz,clock,oud,duel}.m4a
// Orijinal bəstədir. Fayl L saniyəlik dövrü bir az artıqlaması ilə saxlayır, ona görə təkrar eşidilmir.
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const SR = 44100, TAU = Math.PI * 2, hz = (m) => 440 * 2 ** ((m - 69) / 12);
const rng = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32) * 2 - 1;

const only = process.argv.slice(2), want = (n) => !only.length || only.includes(n);
function song(beat, beats) {
  const L = Math.round(beat * beats * SR), N = L * 2 + SR * 2;
  const dry = [new Float32Array(N), new Float32Array(N)], wet = [new Float32Array(N), new Float32Array(N)];
  let seed = 1;
  // Hər not iki dövrdə eyni toxumla səslənir ki, dövrün əvvəli və sonu üst-üstə düşsün.
  const note = (at, len, { pan = 0, send = 0.3, vol = 1 }, make) => {
    const id = seed++, l = Math.cos((pan + 1) * Math.PI / 4), r = Math.sin((pan + 1) * Math.PI / 4), n = Math.round(len * SR), buf = new Float32Array(n);
    const f = make(rng(id * 7919)); for (let i = 0; i < n; i++) buf[i] = f(i / SR, i) * vol;
    for (const base of [-L, 0, L, 2 * L]) {
      const s = base + Math.round(at * beat * SR);
      for (let i = Math.max(0, -s); i < n && s + i < N; i++) { const x = buf[i]; dry[0][s + i] += x * l; dry[1][s + i] += x * r; wet[0][s + i] += x * l * send; wet[1][s + i] += x * r * send; }
    }
  };
  const blep = (p, d) => p < d ? (p /= d, p + p - p * p - 1) : p > 1 - d ? (p = (p - 1) / d, p * p + p + p + 1) : 0;
  const saws = (f, k, det, R) => { const v = Array.from({ length: k }, (_, i) => ({ p: (R() + 1) / 2, d: f * (1 + det * (i / Math.max(1, k - 1) - 0.5) * 2) / SR })); return () => { let o = 0; for (const x of v) { x.p += x.d; if (x.p >= 1) x.p--; o += 2 * x.p - 1 - blep(x.p, x.d); } return o / Math.sqrt(k); }; };
  const lp = (q = 0.8) => { let a = 0, b = 0; return (x, f) => { const g = Math.tan(Math.PI * Math.min(f, 16000) / SR), h = 1 / (1 + g * (g + 1 / q)), v1 = h * (a + g * (x - b)), v2 = b + g * v1; a = 2 * v1 - a; b = 2 * v2 - b; return v2; }; };
  const env = (t, len, a, r) => Math.min(1, t / a) * Math.min(1, Math.max(0, len - t) / r);
  const I = {
    // Yaylı bas: qısa, dişli vuruş
    spic: (at, m, vol, len = 0.34, pan = -0.25) => note(at, len, { vol: vol * 0.3, pan, send: 0.28 }, (R) => { const s = saws(hz(m), 4, 0.006, R), f = lp(1), n = lp(1); return (t) => f(s() + n(R(), 2600) * 1.3 * Math.exp(-t * 60), 380 + 2300 * Math.exp(-t * 13)) * Math.min(1, t / 0.006) * Math.exp(-t * 7.5) * Math.min(1, (len - t) / 0.03); }),
    pad: (at, beats, m, vol, pan = 0, cut = 900) => { const len = beats * beat + 1.4; note(at, len, { vol: vol * 0.11, pan, send: 0.7 }, (R) => { const s = saws(hz(m), 5, 0.007, R), f = lp(0.7); return (t) => f(s(), cut * (0.55 + 0.45 * Math.sin(Math.PI * t / len))) * env(t, len, 1.3, 1.4); }); },
    trem: (at, beats, m, vol, pan) => { const len = beats * beat; note(at, len, { vol: vol * 0.07, pan, send: 0.8 }, (R) => { const s = saws(hz(m), 4, 0.008, R), f = lp(0.7); return (t) => f(s(), 3800) * (0.55 + 0.45 * Math.sin(TAU * 12.5 * t + Math.sin(t * 3))) * (t / len) ** 1.6 * Math.min(1, (len - t) / 0.12); }); },
    // Davul: gövdə, dəri və zərbə
    drum: (at, vol, f0 = 58) => note(at, 1.5, { vol: vol * 0.95, send: 0.35 }, (R) => { let p = 0; const n = lp(0.7); return (t) => { p += (f0 + 95 * Math.exp(-t * 32)) / SR; return Math.tanh(1.9 * Math.sin(TAU * p) * Math.exp(-t * 4.2)) * 0.8 + n(R(), 900) * 2.2 * Math.exp(-t * 38); }; }),
    rim: (at, vol, pan = 0.35) => note(at, 0.25, { vol: vol * 0.3, pan, send: 0.45 }, (R) => { const n = lp(2.5); return (t) => (n(R(), 2300) * 2 + Math.sin(TAU * 410 * t) * 0.5) * Math.exp(-t * 34); }),
    tick: (at, vol, pan) => note(at, 0.12, { vol: vol * 0.13, pan, send: 0.5 }, () => (t) => (Math.sin(TAU * 1870 * t) + 0.6 * Math.sin(TAU * 3110 * t)) * Math.exp(-t * 75)),
    // Bağlama/ud: Karplus–Strong teli
    pluck: (at, m, vol, pan = 0.3) => note(at, 2.4, { vol: vol * 0.5, pan, send: 0.42 }, (R) => { const mk = (f) => { const P = SR / f, n = Math.floor(P), d = Float32Array.from({ length: n + 1 }, () => R()); let i = 0, y = 0; return () => { const a = d[i], b = d[(i + 1) % (n + 1)], fr = P - n, x = a * (1 - fr) + b * fr; y = 0.52 * x + 0.48 * y; d[i] = y * 0.996; i = (i + 1) % (n + 1); return a; }; }; const a = mk(hz(m)), b = mk(hz(m) * 1.003), f = lp(0.8); return (t) => f(a() + b() * 0.7, 3400) * Math.min(1, t / 0.002) * Math.min(1, (2.4 - t) / 0.3); }),
    // Balaban/ney xarakterli tək səs: nəfəs, gecikən vibrato, əvvəlki notdan sürüşmə
    reed: (at, beats, m, from, vol) => { const len = beats * beat + 0.12; note(at, len, { vol: vol * 0.15, pan: 0.08, send: 0.75 }, (R) => { let p = 0; const br = lp(1.6), f = lp(0.7), H = [1, 0.62, 0.8, 0.42, 0.36, 0.2, 0.13, 0.07]; return (t) => { const g = Math.exp(-t * 16), vib = 0.23 * Math.min(1, Math.max(0, t - 0.35) / 0.7) * Math.sin(TAU * 5.1 * t); p += hz(m + (from - m) * g + vib) / SR; let o = 0; for (let k = 0; k < 8; k++) o += H[k] * Math.sin(TAU * p * (k + 1) + k * 0.7); return (f(o, 1500 + 700 * env(t, len, 0.5, 0.5)) + br(R(), 1700) * 0.5) * env(t, len, 0.09, 0.16) * (0.86 + 0.14 * vib / 0.23); }; }); },
    brass: (at, beats, m, vol, pan = 0) => { const len = beats * beat; note(at, len, { vol: vol * 0.2, pan, send: 0.5 }, (R) => { const s = saws(hz(m), 3, 0.005, R), f = lp(0.9); return (t) => Math.tanh(f(s(), 220 + 1500 * Math.min(1, t / 0.18) * Math.exp(-t * 1.1)) * 1.6) * env(t, len, 0.04, 0.3); }); },
    air: (at, beats, vol) => { const len = beats * beat; note(at, len, { vol: vol * 0.5, send: 0.5 }, (R) => { const a = lp(2.2), b = lp(0.7); return (t) => { const x = R(), c = 240 * 18 ** (t / len); return (a(x, c) - b(x, c * 0.4)) * (t / len) ** 2.4 * Math.min(1, (len - t) / 0.04); }; }); },
  };
  Object.assign(I, {
    // Kontrabas: barmaqla çəkilən qalın tel
    bass: (at, m, vol, len = 0.95) => note(at, len, { vol: vol * 0.62, pan: -0.1, send: 0.12 }, (R) => { let p = 0; const n = lp(1.4); return (t) => { p += hz(m) / SR; let o = 0; for (let k = 1; k < 6; k++) o += Math.sin(TAU * p * k) * Math.exp(-t * (1.4 + k * 1.7)) / k ** 0.9; return Math.tanh((o + n(R(), 1100) * 1.6 * Math.exp(-t * 55)) * 0.9) * Math.min(1, t / 0.005) * Math.min(1, (len - t) / 0.08); }; }),
    // Fırça ilə çalınan nağara
    brush: (at, vol, len = 0.3, pan = 0.25) => note(at, len, { vol: vol * 0.32, pan, send: 0.3 }, (R) => { const a = lp(0.7), b = lp(0.7); return (t) => { const x = R(); return (a(x, 7200) - b(x, 1700)) * Math.min(1, t / 0.02) * Math.exp(-t * 11) * Math.min(1, (len - t) / 0.03); }; }),
    vibes: (at, m, vol, pan = 0.35) => note(at, 3, { vol: vol * 0.17, pan, send: 0.6 }, () => { const f = hz(m); return (t) => (Math.sin(TAU * f * t) * Math.exp(-t * 1.5) + 0.32 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 5)) * (0.78 + 0.22 * Math.sin(TAU * 5.2 * t)) * Math.min(1, t / 0.003) * Math.min(1, (3 - t) / 0.3); }),
    piano: (at, m, vol, pan = -0.15, len = 4) => note(at, len, { vol: vol * 0.26, pan, send: 0.65 }, (R) => { const f = hz(m), n = lp(0.8), P = Array.from({ length: 9 }, (_, i) => { const k = i + 1; return [f * k * Math.sqrt(1 + 0.0004 * k * k), 1 / k ** 1.25, 0.7 + k * 0.42 + f / 900]; }).filter(([q]) => q < 9000); return (t) => { let o = 0; for (const [q, v, d] of P) o += v * (Math.sin(TAU * q * t) + 0.5 * Math.sin(TAU * q * 1.0011 * t)) * Math.exp(-t * d); return (o + n(R(), 1500) * 0.8 * Math.exp(-t * 70)) * Math.min(1, t / 0.003) * Math.min(1, (len - t) / 0.4); }; }),
    // Mandolina: eyni notu sürətlə təkrarlayır
    mando: (at, beats, m, vol) => { const n = Math.max(1, Math.round(beats * beat / 0.085)); for (let i = 0; i < n; i++) I.pluck(at + i * beats / n, m, vol * (i ? 0.38 + 0.12 * Math.sin(Math.PI * i / n) : 0.85) * (i % 2 ? 0.85 : 1), 0.25); },
    accord: (at, beats, m, vol, pan = -0.3) => { const len = beats * beat + 0.15; note(at, len, { vol: vol * 0.075, pan, send: 0.45 }, (R) => { const s = saws(hz(m), 3, 0.005, R), f = lp(0.8); return (t) => f(s(), 2300) * env(t, len, 0.07, 0.15) * (0.9 + 0.1 * Math.sin(TAU * 5.6 * t)); }); },
    tock: (at, vol, hi) => note(at, 0.16, { vol: vol * 0.55, pan: hi ? -0.35 : 0.35, send: 0.55 }, (R) => { const n = lp(3), f = hi ? 1950 : 1480; return (t) => (Math.sin(TAU * f * t) * 0.5 + Math.sin(TAU * f * 1.51 * t) * 0.3 + n(R(), f) * 1.2) * Math.exp(-t * 62); }),
  });
  return { I, done(name, gain) {
    // Davamlı uğultu: tezliklər dövrə tam sayda sığır
    const out = [new Float32Array(L + SR), new Float32Array(L + SR)], D = 32, T = L / SR, per = (f) => Math.round(f * T) / T;
    for (let c = 0; c < 2; c++) { const f = lp(0.8), parts = [36.708, 73.416, 73.7, 110.1].map((x) => per(x * (1 + (c ? 0.0009 : 0)))); for (let i = 0; i < N; i++) { const t = i / SR; let o = 0; for (const q of parts) { const ph = (t * q) % 1; o += 2 * ph - 1; } dry[c][i] += f(o, 170 + 90 * Math.sin(TAU * per(0.05) * t + c)) * 0.085; } }
    // Əks-səda: 8 xətli geribildirim şəbəkəsi
    const Ls = [1557, 1907, 2293, 2741, 3163, 3539, 4001, 4561], lines = Ls.map((n) => new Float32Array(n)), low = new Float32Array(8), idx = new Int32Array(8);
    for (let i = 0; i < N; i++) {
      let sum = 0; const r = new Array(8);
      for (let k = 0; k < 8; k++) { const x = lines[k][idx[k]]; low[k] += 0.42 * (x - low[k]); r[k] = low[k] * 10 ** (-3 * Ls[k] / SR / 3.1); sum += r[k]; }
      for (let k = 0; k < 8; k++) { lines[k][idx[k]] = r[k] - sum / 4 + wet[k & 1][i] * 0.5; idx[k] = (idx[k] + 1) % Ls[k]; }
      dry[0][i] += (r[0] + r[2] + r[4] + r[6]) * 0.62; dry[1][i] += (r[1] + r[3] + r[5] + r[7]) * 0.62;
    }
    // Telefon dinamikinə uyğun: lap aşağıları kəs, yumşaq doyma
    let peak = 0;
    for (let c = 0; c < 2; c++) { let hp = 0; for (let i = 0; i < N; i++) { hp += (dry[c][i] - hp) * TAU * 32 / SR; const y = Math.tanh((dry[c][i] - hp) * gain); if (i >= L && i < 2 * L + SR) { out[c][i - L] = y; peak = Math.max(peak, Math.abs(y)); } } }
    const pcm = Buffer.alloc(44 + (L + SR) * 4); pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write('data', 36); pcm.writeUInt32LE((L + SR) * 4, 40);
    let seam = 0; const lev = [];
    for (let i = 0; i < L + SR; i++) for (let c = 0; c < 2; c++) pcm.writeInt16LE(Math.round(out[c][i] / peak * 0.9 * 32767), 44 + i * 4 + c * 2);
    for (let i = 0; i < SR; i++) seam = Math.max(seam, Math.abs(out[0][i] - out[0][L + i]));
    for (let s = 0; s + SR * 3 < L; s += SR * 3) { let e = 0; for (let i = 0; i < SR * 3; i++) e += out[0][s + i] ** 2; lev.push(Math.round(20 * Math.log10(Math.sqrt(e / SR / 3) / peak * 0.9))); }
    const dir = new URL('../public/audio/', import.meta.url).pathname.replaceAll('%20', ' '); mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}${name}.wav`, pcm); execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '112000', `${dir}${name}.wav`, `${dir}${name}.m4a`]); rmSync(`${dir}${name}.wav`);
    console.log(name, 'dövr', T.toFixed(3), 's | tikiş fərqi', seam.toFixed(4), '| pik', peak.toFixed(2), '| dB', lev.join(' '));
  } };
}

// ── Noir caz: gəzən kontrabas, fırça, vibrafon, tüstülü tək səs ──
if (want('noir')) {
  const s = song(0.75, 64), { I } = s, sw = 2 / 3;
  const C = { d: [38, [53, 57, 60, 64]], g: [43, [53, 58, 62, 65]], b: [46, [53, 57, 62, 65]], a: [45, [55, 58, 61, 65]], e: [39, [55, 58, 61, 65]] };
  const bars = [...'ddgdbadaddggbead'];
  bars.forEach((c, i) => {
    const b = i * 4, [r, ch] = C[c], next = C[bars[(i + 1) % 16]][0], third = 'ae'.includes(c) || c === 'b' ? 4 : 3;
    [r, r + third, r + 7, next + (i % 2 ? 1 : -1)].forEach((m, k) => I.bass(b + k, m, k ? 0.85 : 1));
    if (i % 4 === 3) I.bass(b + 3 + sw, next + 12, 0.45, 0.4);
    for (let k = 0; k < 4; k++) { I.tick(b + k, 0.9, 0.5); if (k % 2) { I.tick(b + k + sw, 0.6, 0.5); I.brush(b + k, 1); } else I.brush(b + k, 0.45, 0.5, -0.3); }
    const at = i % 2 ? b + 1 + sw : b + sw; ch.forEach((m, k) => I.vibes(at + k * 0.03, m, 0.8, 0.1 + k * 0.15)); if (i % 4 === 2) ch.forEach((m) => I.vibes(b + 3, m + 12, 0.35));
    I.pad(b, 4, ch[0], 0.5, -0.4, 700); I.pad(b, 4, ch[2], 0.5, 0.4, 700);
  });
  let prev = 69;
  for (const [at, n, m] of [[4 + sw, 1.3, 69], [6, 0.67, 68], [6 + sw, 2.3, 67], [9, 1.6, 65], [10 + sw, 0.33, 63], [11, 3, 62], [16 + sw, 1.3, 65], [18, 0.67, 69], [18 + sw, 1.3, 72], [20, 2.6, 70], [23, 0.67, 69], [23 + sw, 3, 69], [36 + sw, 1.3, 74], [38, 0.67, 72], [38 + sw, 2, 70], [41, 1.6, 69], [42 + sw, 0.33, 67], [43, 3.6, 65], [48 + sw, 1.3, 69], [50, 2, 65], [52 + sw, 1.3, 67], [54, 2, 63], [56 + sw, 1.6, 64], [58 + sw, 0.33, 61], [59, 4, 62]]) { I.reed(at, n, m, prev, 0.85); prev = m; }
  s.done('noir', 0.8);
}
// ── Siciliya valsı: üç vuruş, mandolina, qarmon ──
if (want('waltz')) {
  const s = song(0.5, 96), { I } = s;
  const C = { d: [38, [57, 62, 65]], g: [43, [55, 58, 62]], a: [45, [55, 57, 61]], b: [46, [58, 62, 65]], f: [41, [57, 60, 65]], e: [40, [55, 58, 64]], c: [36, [55, 60, 64]] };
  [...'ddgaaadabfggeaadggdddaddggcfeadd'].forEach((c, i) => { const b = i * 3, [r, ch] = C[c]; I.bass(b, r + (i % 2 ? 7 : 0) - (r + 7 > 50 && i % 2 ? 12 : 0), 1, 0.9); for (const k of [1, 2]) ch.forEach((m, j) => I.pluck(b + k + j * 0.02, m, k === 1 ? 0.34 : 0.26, -0.4 + j * 0.15)); if (i >= 16) ch.forEach((m, j) => I.accord(b, 3, m, 0.75, -0.5 + j * 0.3)); if (i % 4 === 0) I.drum(b, 0.4, 50); if (i >= 16) I.brush(b + 2, 0.4); });
  for (const [at, n, m] of [[0, 2, 69], [2, 1, 70], [3, 3, 69], [6, 1, 67], [7, 1, 70], [8, 1, 74], [9, 3, 73], [12, 2, 76], [14, 1, 74], [15, 3, 73], [18, 1, 69], [19, 1, 74], [20, 1, 77], [21, 3, 76], [24, 2, 74], [26, 1, 72], [27, 3, 72], [30, 2, 70], [32, 1, 69], [33, 3, 70], [36, 2, 67], [38, 1, 70], [39, 3, 69], [42, 2, 73], [44, 1, 76], [45, 3, 74]]) I.mando(at, n * 0.96, m, 0.62);
  let prev = 74;
  for (const [at, n, m] of [[48, 4, 70], [52, 2, 74], [54, 3, 69], [57, 2, 65], [59, 1, 67], [60, 4, 69], [64, 2, 73], [66, 5, 74], [72, 4, 70], [76, 2, 67], [78, 3, 72], [81, 3, 69], [84, 2, 67], [86, 1, 64], [87, 3, 61], [90, 5, 62]]) { I.reed(at, n, m, prev, 0.8); prev = m; }
  for (const [at, n, m] of [[72, 3, 82], [78, 3, 84], [84, 3, 79], [90, 4, 77]]) I.mando(at, n, m, 0.3);
  s.done('waltz', 0.85);
}
// ── Saat əqrəbi: saat, ürək döyüntüsü, seyrək piano ──
if (want('clock')) {
  const s = song(1, 48), { I } = s;
  for (let b = 0; b < 48; b++) { I.tock(b, b % 2 ? 0.75 : 1, b % 2 === 0); if (b >= 32) I.tock(b + 0.5, 0.35, b % 2); if (b % 2 === 0) { I.drum(b, 0.62, 48); I.drum(b + 0.28, 0.4, 46); } }
  for (const [at, m, v] of [[0, 38, 1], [2, 62, 0.8], [3, 63, 0.7], [6, 57, 0.7], [8, 37, 1], [10, 61, 0.8], [11, 62, 0.7], [14, 56, 0.7], [16, 36, 1], [18, 63, 0.8], [18.5, 62, 0.6], [19, 60, 0.7], [22, 68, 0.6], [24, 33, 1], [26, 61, 0.8], [27, 64, 0.8], [28, 67, 0.8], [30, 70, 0.7], [32, 38, 1], [33, 74, 0.6], [34, 75, 0.7], [35, 74, 0.6], [37, 69, 0.7], [40, 34, 1], [41, 74, 0.6], [42, 77, 0.7], [43, 75, 0.6], [44, 33, 1], [45, 73, 0.7], [46, 76, 0.5]]) I.piano(at, m, v);
  [[0, [50, 57, 62]], [8, [49, 56, 61]], [16, [48, 55, 63]], [24, [45, 55, 61]], [32, [50, 58, 62]], [40, [46, 53, 62]]].forEach(([at, c]) => c.forEach((m, i) => I.pad(at, 8, m, 0.9, (i - 1) * 0.5, 620)));
  I.trem(24, 8, 81, 0.6, -0.5); I.trem(24, 8, 82, 0.6, 0.5); I.trem(38, 10, 86, 0.6, -0.4); I.trem(38, 10, 87, 0.55, 0.4); I.air(29, 3, 0.35); I.air(44, 4, 0.5);
  s.done('clock', 0.9);
}
// ── Tənha ud: davulsuz, sakit və kədərli ──
if (want('oud')) {
  const s = song(1, 56), { I } = s;
  for (const [at, m, v] of [[0, 50, 1], [0.5, 57, 0.7], [1, 62, 0.9], [1.5, 63, 0.7], [1.75, 62, 0.6], [2, 60, 0.8], [2.5, 58, 0.7], [3, 57, 1], [5, 55, 0.7], [5.25, 57, 0.6], [5.5, 58, 0.8], [6, 57, 0.9], [6.5, 54, 0.7], [7, 55, 0.9], [8, 50, 1], [8.5, 57, 0.7], [9, 62, 0.9], [9.5, 65, 0.8], [10, 67, 1], [10.5, 65, 0.6], [10.75, 63, 0.6], [11, 62, 1], [13, 63, 0.7], [13.25, 62, 0.6], [13.5, 60, 0.7], [14, 58, 0.8], [14.5, 57, 0.8], [15, 50, 0.9],
    [16, 43, 1], [17, 55, 0.6], [18, 58, 0.6], [20, 38, 1], [21, 57, 0.6], [22, 62, 0.6], [24, 39, 1], [25, 58, 0.6], [26, 63, 0.6], [28, 38, 1], [29, 57, 0.6], [30, 54, 0.6], [32, 43, 1], [33, 62, 0.7], [33.5, 63, 0.6], [34, 65, 0.8], [34.5, 67, 0.7], [35, 69, 1], [36.5, 70, 0.6], [36.75, 69, 0.6], [37, 67, 0.9], [38, 65, 0.8], [38.5, 63, 0.7], [39, 62, 1],
    [40, 45, 1], [41, 57, 0.6], [42, 61, 0.6], [44, 38, 1], [45, 57, 0.6], [46, 62, 0.6], [48, 39, 1], [49, 63, 0.7], [49.5, 62, 0.6], [50, 60, 0.7], [50.5, 58, 0.7], [51, 57, 0.9], [52, 55, 0.7], [52.5, 54, 0.7], [53, 51, 0.8], [54, 50, 1]]) I.pluck(at, m, v * 1.15, at % 1 ? 0.2 : 0.05);
  let prev = 62;
  for (const [at, n, m] of [[17, 2.5, 67], [19.5, 0.5, 65], [20, 3, 66], [23, 1, 67], [24, 2, 70], [26, 1, 69], [27, 1, 67], [28, 3.6, 66], [41, 2.5, 69], [43.5, 0.5, 70], [44, 3, 74], [47, 0.5, 72], [47.5, 0.5, 70], [48, 2.5, 67], [50.5, 0.5, 66], [51, 1, 63], [52, 3.4, 62]]) { I.reed(at, n, m, prev, 0.95); prev = m; }
  [[0, [50, 57]], [8, [50, 57]], [16, [55, 58]], [20, [50, 57]], [24, [51, 58]], [28, [50, 57]], [32, [55, 62]], [40, [49, 57]], [44, [50, 57]], [48, [51, 58]], [52, [50, 57]]].forEach(([at, c], i, a) => c.forEach((m, j) => I.pad(at, (a[i + 1]?.[0] ?? 56) - at, m, 0.75, j ? 0.4 : -0.4, 560)));
  for (const b of [0, 8, 16, 24, 32, 40, 48]) I.drum(b, 0.35, 44);
  s.done('oud', 0.9);
}
// ── Əsas mövzu: re minor, ikinci pərdə alçaq; ağır addım, davul, tək balaban ──
if (want('theme')) {
  const s = song(0.9, 64), { I } = s;
  const D = [50, 57, 62, 65], Eb = [51, 58, 63, 67], G = [50, 55, 62, 67], A = [49, 57, 61, 67];
  [[0, 8, D], [8, 8, D], [16, 4, Eb], [20, 4, D], [24, 8, D], [32, 4, G], [36, 4, D], [40, 4, D], [44, 4, Eb], [48, 8, A], [56, 8, D]].forEach(([at, n, c]) => c.forEach((m, i) => I.pad(at, n, m, i ? 0.8 : 1.1, (i - 1.5) * 0.4, 800 + i * 150)));
  const root = (b) => (b >= 16 && b < 20) || (b >= 44 && b < 48) ? 51 : b >= 32 && b < 36 ? 55 : b >= 48 && b < 56 ? 45 : 50;
  const step = [0, 0, 1, 0, 0, 7, 1, 0];
  for (let e = 0; e < 128; e++) { const b = e / 2, k = e % 8, m = root(b) + step[k]; I.spic(b, m, k % 4 ? 0.62 : 1); if (k % 4 === 0) I.spic(b, m - 12, 0.9, 0.4, 0.2); if (b >= 48 && k % 2) I.spic(b + 0.25, m, 0.4); }
  for (let bar = 0; bar < 16; bar++) { const b = bar * 4; I.drum(b, 1); I.drum(b + 1.5, 0.42, 66); I.drum(b + 2.5, 0.68); if (bar % 4 === 3) { I.drum(b + 3.25, 0.5, 70); I.drum(b + 3.5, 0.65, 66); I.drum(b + 3.75, 0.8, 62); } if (bar % 2) I.rim(b + 3, 0.7); for (let i = 0; i < 4; i++) I.tick(b + i, i % 2 ? 0.6 : 1, i % 2 ? 0.5 : -0.5); }
  let prev = 67;
  for (const [at, n, m] of [[8, 3, 69], [11, 1, 70], [12, 1.5, 69], [13.5, 0.5, 67], [14, 2, 65], [16, 1.5, 67], [17.5, 0.5, 65], [18, 2, 63], [20, 4, 62], [36, 3, 74], [39, 0.5, 72], [39.5, 0.5, 70], [40, 3, 69], [43, 1, 70], [44, 2, 67], [46, 1, 65], [47, 1, 63], [48, 3, 61], [51, 0.5, 62], [51.5, 0.5, 63], [52, 4, 61], [56, 5.5, 62]]) { I.reed(at, n, m, prev, 1); prev = m; }
  for (const [at, m] of [[0, 62], [1.5, 63], [2, 62], [4, 57], [5.5, 58], [6, 57], [24, 62], [24.5, 63], [25, 65], [25.5, 63], [26, 62], [27, 57], [28, 58], [28.5, 57], [29, 55], [30, 57], [32, 67], [32.5, 65], [33, 63], [33.5, 65], [34, 62], [61.5, 63], [62, 62], [62.5, 61], [63, 62]]) I.pluck(at, m, 0.9);
  I.trem(28, 8, 74, 0.8, -0.5); I.trem(28, 8, 75, 0.6, 0.5); I.trem(44, 12, 81, 0.9, -0.5); I.trem(44, 12, 82, 0.8, 0.5); I.trem(48, 8, 73, 0.9, 0); I.air(52, 4, 0.5);
  [[0, 38], [16, 39], [32, 43], [48, 45], [56, 38]].forEach(([at, m]) => { I.brass(at, 3, m, 1, -0.2); I.brass(at, 3, m + 7, 0.6, 0.2); });
  s.done('theme', 0.75);
}
// ── Duel: iki dəfə tez, balaban yoxdur, təzyiq dayanmadan artır ──
if (want('duel')) {
  const s = song(0.6, 64), { I } = s;
  const root = (b) => [50, 50, 51, 50, 50, 53, 51, 49][Math.floor(b / 8)], step = [0, 0, 12, 0, 1, 0, 7, 6];
  for (let e = 0; e < 256; e++) { const b = e / 4, k = e % 8, m = root(b) + step[k]; I.spic(b, m, k % 4 ? 0.55 : 1, 0.24, k % 2 ? 0.3 : -0.3); if (k % 4 === 0) I.spic(b, m - 12, 0.85, 0.3); }
  for (let bar = 0; bar < 16; bar++) { const b = bar * 4; [[0, 1], [0.75, 0.5], [1.5, 0.75], [2, 0.95], [2.75, 0.5], [3.5, 0.6]].forEach(([o, v]) => I.drum(b + o, v, v > 0.9 ? 56 : 68)); for (let i = 0; i < 8; i++) I.tick(b + i / 2, i % 2 ? 0.5 : 1, i % 2 ? 0.5 : -0.5); I.rim(b + 1, 0.8); I.rim(b + 3, 1); if (bar % 4 === 3) for (let i = 0; i < 6; i++) I.drum(b + 2.5 + i / 4, 0.4 + i * 0.1, 74 - i * 3); }
  for (let i = 0; i < 8; i++) { const m = root(i * 8); I.brass(i * 8, 2.5, m - 12, 1.1, -0.2); I.brass(i * 8, 2.5, m - 5, 0.8, 0.2); I.brass(i * 8 + 6, 1.4, m - 11, 0.8); [0, 7, 12, 13].forEach((k, j) => I.pad(i * 8, 8, m + k, 0.8, (j - 1.5) * 0.4, 1100)); }
  [[8, 8], [24, 8], [40, 8], [48, 16]].forEach(([at, n]) => { I.trem(at, n, 74, 1, -0.6); I.trem(at, n, 75, 0.9, 0.6); I.trem(at, n, 86, 0.5, 0); });
  I.air(28, 4, 0.7); I.air(58, 6, 0.9);
  s.done('duel', 0.7);
}
