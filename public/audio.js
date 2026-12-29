// Effektlər brauzerdə sintez olunur; fon musiqisi public/audio/ qovluğundadır (studio/music.mjs yazır).
let ctx, master, musicBus, duck, noiseBuf;
export let muted = localStorage.getItem('mafia-muted') === '1';

export function wake() {
  if (ctx) { if (ctx.state !== 'running') ctx.resume().then(() => { if (track) startTrack(track.name); }); return; }
  const AC = window.AudioContext ?? window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(ctx.destination);
  musicBus = ctx.createGain(); musicBus.gain.value = 0;
  duck = ctx.createGain(); musicBus.connect(duck).connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0); let b = 0;
  for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 3 + (Math.random() * 2 - 1) * 0.12; }
  applyMood();
}

// ── Fon musiqisi ───────────────────────────────────────────────
// Müzakirə canlıdır: gündüz musiqi danışığa mane olmayacaq qədər alçalır.
const LOOP = { theme: 57.6, noir: 48, waltz: 48, clock: 48, oud: 56, duel: 38.4 };
let theme = 'theme';
const MOOD = { home: 0.6, intro: 0.8, lobby: 0.4, reveal: 0, wait: 0.4, night: 0.65, police: 0.65, dawn: 0.35, day: 0.14, ballot: 0.4, duel: 0.7, verdict: 0.35, revenge: 0.6, end: 0.45 };
const files = {}, bufs = {};
const grab = (n) => (files[n] ??= fetch(`audio/${n}.m4a`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
grab('intro');
fetch('music').then((r) => (r.ok ? r.text() : 'theme')).catch(() => 'theme').then((n) => { if (!chosen) setTheme(n); grab(theme); });
const load = async (n) => { if (bufs[n]) return bufs[n]; const raw = await grab(n); if (!raw) return null; return (bufs[n] ??= await ctx.decodeAudioData(raw.slice(0))); };
let mood = 'home', track = null, wanted = null, skew = 0;
// Telefonlar yan-yanadır: hamı musiqinin eyni yerini çalsın deyə server saatına uyğunlaşırıq.
export function clock(serverNow) { const d = serverNow - Date.now(); skew = skew === 0 ? d : Math.max(skew, d); }
// Aparıcının seçdiyi əsas musiqi. Duelin öz musiqisi var.
let chosen = false;
export function setTheme(n, byRoom = false) { chosen ||= byRoom; if (!LOOP[n] || n === theme) return; theme = n; applyMood(); }
export function setMood(m) { if (m === mood) return; mood = m; applyMood(); }
function applyMood() {
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(MOOD[mood] ?? 0.4, ctx.currentTime, mood === 'reveal' ? 0.1 : 0.7);
  startTrack(mood === 'duel' || mood === 'revenge' ? 'duel' : theme, true);
}
// İştirakçı telefonun ekranını bağlayıb açanda musiqi qayıtmır, yalnız effektlər qalır. Səs düyməsini söndürüb yandıranda qayıdır.
let stilled = false;
try { stilled = sessionStorage.getItem('mafia-still') === '1'; } catch { /* yaddaş bağlıdır */ }
export function still(yes = true) {
  stilled = yes; try { sessionStorage.setItem('mafia-still', yes ? '1' : '0'); } catch { /* yaddaş bağlıdır */ }
  if (!yes) { applyMood(); return; }
  wanted = null; if (track) { try { track.g.gain.cancelScheduledValues(0); track.g.gain.value = 0; track.src.stop(); } catch { /* onsuz da dayanıb */ } track = null; }
}
async function startTrack(name, keep = false) {
  if (stilled) return;
  if (keep && wanted === name) return;
  wanted = name;
  const buf = await load(name).catch(() => null);
  if (!buf) { if (wanted === name) wanted = null; return; }
  if (wanted !== name) return;
  const t = ctx.currentTime + 0.05;
  if (track) { track.g.gain.setTargetAtTime(0, t, 0.3); track.src.stop(t + 2); }
  const src = ctx.createBufferSource(), g = ctx.createGain(), L = LOOP[name];
  src.buffer = buf; src.loop = true; src.loopStart = 0.3; src.loopEnd = 0.3 + L;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.8);
  src.connect(g).connect(musicBus);
  src.start(t, 0.3 + ((Date.now() + skew) / 1000 + 0.05) % L);
  track = { name, src, g };
  for (const k of Object.keys(bufs)) if (![name, theme, 'duel', 'intro'].includes(k)) delete bufs[k]; // telefonun yaddaşı dolmasın
  grab('duel');
}

// ── Giriş səsi: aparıcının öz yazısı, kino treyleri kimi işlənir ──
let voice = null;
const UNDER_VOICE = 0.5; // səs gələndə musiqinin səviyyəsi; səsdən sonra MOOD.intro-ya qayıdır
export async function playVoice(delay = 0) {
  if (!ctx) return 0;
  const asked = performance.now();
  const buf = await load('intro').catch(() => null);
  if (!buf) return 0;
  stopVoice();
  // Əvvəldəki sükutu kəs, zəif yazını gücləndir
  const d = buf.getChannelData(0), hop = 441; let peak = 0, sum = 0, n = 0, first = 0, end = d.length;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak < 0.001) return 0;
  const loud = (i) => { for (let k = i; k < Math.min(d.length, i + hop); k++) if (Math.abs(d[k]) > peak * 0.12) return true; return false; };
  while (first < d.length && !loud(first)) first += hop;
  while (end > first && !loud(end - hop)) end -= hop;
  for (let i = first; i < end; i++) if (Math.abs(d[i]) > peak * 0.1) { sum += d[i] * d[i]; n++; }
  const from = Math.max(0, first / buf.sampleRate - 0.12), len = Math.min(45, end / buf.sampleRate - from + 0.25);
  const src = ctx.createBufferSource(), out = ctx.createGain(), t = ctx.currentTime + Math.max(0, delay - (performance.now() - asked) / 1000); // fayl gec yüklənsə də, vaxt toxunuşdan sayılır
  const f = (type, freq, gain) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.gain.value = gain; return b; };
  const pre = ctx.createGain(), comp = ctx.createDynamicsCompressor(), post = ctx.createGain(), room = ctx.createConvolver(), wet = ctx.createGain();
  pre.gain.value = Math.min(14, 0.2 / Math.sqrt(sum / Math.max(1, n))); comp.threshold.value = -24; comp.ratio.value = 5; post.gain.value = 1.2;
  const sr = ctx.sampleRate, ir = ctx.createBuffer(2, sr * 2.6, sr);
  for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let y = 0; for (let i = 0; i < x.length; i++) { const u = i / sr; y += (Math.random() * 2 - 1 - y) * (0.5 * Math.exp(-u) + 0.08); x[i] = u < 0.028 ? 0 : y * Math.exp(-u * 2.7); } }
  room.buffer = ir; wet.gain.value = 0.42;
  src.buffer = buf;
  src.connect(f('highpass', 75, 0)).connect(f('lowshelf', 190, 5)).connect(f('peaking', 3100, 3)).connect(pre).connect(comp).connect(post).connect(out).connect(master);
  post.connect(room).connect(wet).connect(out);
  src.start(t, from, len);
  const low = UNDER_VOICE / MOOD.intro, g = duck.gain;
  g.cancelScheduledValues(0); g.setValueAtTime(1, t); g.linearRampToValueAtTime(low, t + 0.3); g.setValueAtTime(low, t + len); g.linearRampToValueAtTime(1, t + len + 0.7);
  voice = { src, out };
  src.onended = () => { if (voice?.src === src) voice = null; };
  return len;
}
export function stopVoice() { if (!voice) return; const v = voice; voice = null; v.out.gain.setTargetAtTime(0, ctx.currentTime, 0.12); v.src.stop(ctx.currentTime + 0.8); const g = duck.gain, x = g.value; g.cancelScheduledValues(0); g.setValueAtTime(x, ctx.currentTime); g.linearRampToValueAtTime(1, ctx.currentTime + 0.7); }
// ── Mərhələ elanları: aparıcının yazdığı cümlələr (voice/ qovluğu) ──
export let voices = {};
const said = {};
// İnternetdə hər aparıcının səsi öz brauzerində (IndexedDB) saxlanır.
export const own = isSecureContext && !/^(localhost|127\.)/.test(location.hostname);
const box = (mode, run) => new Promise((ok, no) => {
  const o = indexedDB.open('mafia-voice', 1);
  o.onupgradeneeded = () => o.result.createObjectStore('v'); o.onerror = () => no(o.error);
  o.onsuccess = () => { const t = o.result.transaction('v', mode), q = run(t.objectStore('v')); t.oncomplete = () => { o.result.close(); ok(q.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
});
export const keep = (k, wav) => box('readwrite', (s) => (wav ? s.put({ wav, at: Date.now() }, k) : s.delete(k))).then(() => true, () => false);
export async function lines() {
  if (own) { try { const keys = await box('readonly', (s) => s.getAllKeys()), all = await box('readonly', (s) => s.getAll()); voices = Object.fromEntries(keys.map((k, i) => [k, all[i].at])); } catch { voices = {}; } return voices; }
  voices = await fetch('/voices').then((r) => r.json()).catch(() => ({})); return voices; }
export async function say(kind) {
  if (!ctx || !voices[kind]) return 0;
  const key = `${kind}-${voices[kind]}`;
  const buf = said[key] ??= await (own ? box('readonly', (s) => s.get(kind)).then((x) => x.wav) : fetch(`/voice/${kind}.wav?${voices[kind]}`).then((r) => r.arrayBuffer())).then((b) => ctx.decodeAudioData(b)).catch(() => null);
  if (!buf) { delete said[key]; return 0; }
  stopVoice();
  const src = ctx.createBufferSource(), out = ctx.createGain(), comp = ctx.createDynamicsCompressor(), t = ctx.currentTime + 0.5, g = duck.gain;
  comp.threshold.value = -20; comp.ratio.value = 4; out.gain.value = 1.4;
  src.buffer = buf; src.connect(comp).connect(out).connect(master); src.start(t);
  g.cancelScheduledValues(0); g.setValueAtTime(1, t - 0.4); g.linearRampToValueAtTime(0.35, t); g.setValueAtTime(0.35, t + buf.duration); g.linearRampToValueAtTime(1, t + buf.duration + 0.7);
  voice = { src, out }; src.onended = () => { if (voice?.src === src) voice = null; };
  return buf.duration;
}
export function hush(yes) { musicBus?.gain.setTargetAtTime(yes ? 0 : MOOD[mood] ?? 0.4, ctx.currentTime, 0.1); } // səs yazılanda musiqi susur
// Yazı kəsilir, səviyyəsi düzəldilir və hər telefonun açdığı sadə WAV-a çevrilir.
export async function toWav(raw) {
  wake();
  const src = await ctx.decodeAudioData(raw), RATE = 24000, off = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(src.duration, 20) * RATE)), RATE), n = off.createBufferSource();
  n.buffer = src; n.connect(off.destination); n.start();
  const d = (await off.startRendering()).getChannelData(0); let peak = 0;
  for (const x of d) peak = Math.max(peak, Math.abs(x));
  if (peak < 0.01) throw new Error('quiet');
  let a = 0, b = d.length; while (Math.abs(d[a]) < peak * 0.08) a++; while (Math.abs(d[b - 1]) < peak * 0.08) b--;
  a = Math.max(0, a - RATE * 0.1 | 0); b = Math.min(d.length, b + RATE * 0.25 | 0);
  const v = new DataView(new ArrayBuffer(44 + (b - a) * 2)), txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); v.setUint32(4, 36 + (b - a) * 2, true); txt(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, (b - a) * 2, true);
  for (let i = a; i < b; i++) v.setInt16(44 + (i - a) * 2, Math.max(-1, Math.min(1, d[i] / peak * 0.9)) * 32767, true);
  return v.buffer;
}
lines();
export function sleep(yes) { if (!ctx) return; if (yes) ctx.suspend(); else wake(); }

export function toggle() {
  muted = !muted; localStorage.setItem('mafia-muted', muted ? '1' : '0');
  if (!muted && stilled) still(false);
  wake(); master?.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
  return muted;
}
function tone(freq, at, len, vol, type = 'sine', to = freq) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(master); o.start(t); o.stop(t + len + 0.05);
}
function hiss(at, len, vol, freq, q = 1, to = freq) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + len);
}
const bell = (at, v = 0.16) => [[110, 1], [220.6, 0.6], [277, 0.4], [331, 0.25], [554, 0.15]].forEach(([f, k]) => tone(f, at, 4 * k + 0.8, v * k));
const chord = (notes, at = 0) => notes.forEach((f, i) => tone(f, at + i * 0.05, 3.2, 0.07, 'triangle'));
// 10 saniyəlik kart səhnəsi: gərilim → 5-ci saniyədə zərbə → soyuq sükut.
// Hamıya eyni musiqi çalınır ki, yandakı adam səsdən rolu bilməsin.
let cue = null;
export function dealCue(late = 0) {
  if (!ctx || muted || stilled || late > 1.5) return;
  stopCue();
  const bus = ctx.createGain(), t = ctx.currentTime + 0.03, hit = t + 5 - late; cue = bus;
  const comp = ctx.createDynamicsCompressor(); bus.connect(comp).connect(master);
  const osc = (type, f, from, to, vol, shape) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, from); shape(g.gain, vol); o.connect(g); o.start(from); o.stop(to); return [o, g];
  };
  // Alçaq dissonans uğultu
  const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.Q.value = 5; low.connect(bus);
  low.frequency.setValueAtTime(140, t); low.frequency.exponentialRampToValueAtTime(1100, hit - 0.05); low.frequency.setValueAtTime(260, hit + 0.1); low.frequency.linearRampToValueAtTime(120, hit + 5);
  for (const f of [55, 58.3, 82.4, 110.6]) osc('sawtooth', f, t, hit + 5, 0.15, (g, v) => { g.exponentialRampToValueAtTime(v, t + 1.5); g.setValueAtTime(v, hit); g.exponentialRampToValueAtTime(0.0001, hit + 4.9); })[1].connect(low);
  // Titrəyən simlər: yarım tonla toqquşub yuxarı sürüşür
  for (const [f, k] of [[622, 1], [659, 1], [932, 0.7], [988, 0.7], [1318, 0.4]]) {
    const [o, g] = osc('sawtooth', f, t + 1, hit, 0.028 * k, (p, v) => p.exponentialRampToValueAtTime(v, hit - 0.05));
    o.frequency.setValueAtTime(f, t + 2.5); o.frequency.exponentialRampToValueAtTime(f * 1.5, hit);
    const trem = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); trem.gain.value = 0.6; lg.gain.value = 0.4; l.frequency.value = 11 + k; l.connect(lg).connect(trem.gain); l.start(t); l.stop(hit);
    g.connect(trem).connect(bus);
  }
  // Tezləşən ürək döyüntüsü
  for (let at = 0.2, gap = 0.95; at < 4.75 - late; at += gap, gap = Math.max(0.3, gap * 0.86)) for (const [d, v] of [[0, 0.8], [0.13, 0.5]])
    osc('sine', 95, t + at + d, t + at + d + 0.2, v, (g, x) => { g.exponentialRampToValueAtTime(x, t + at + d + 0.012); g.exponentialRampToValueAtTime(0.0001, t + at + d + 0.17); })[1].connect(bus);
  const air = (from, to, f0, f1, v0, v1) => {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noiseBuf; n.loop = true; f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(f0, from); f.frequency.exponentialRampToValueAtTime(f1, to); g.gain.setValueAtTime(v0, from); g.gain.exponentialRampToValueAtTime(v1, to);
    n.connect(f).connect(g).connect(bus); n.start(from); n.stop(to);
  };
  air(t + 2, hit, 250, 5200, 0.002, 0.8);
  // Zərbə və metal zəng
  air(hit, hit + 0.9, 900, 70, 2.6, 0.001);
  osc('sine', 110, hit, hit + 2.2, 1, (g, v) => { g.exponentialRampToValueAtTime(v, hit + 0.01); g.exponentialRampToValueAtTime(0.0001, hit + 2.1); }).forEach((n, i) => { if (i) n.connect(bus); else n.frequency.exponentialRampToValueAtTime(30, hit + 0.8); });
  for (const f of [207.6, 219.8, 311.7, 466.3, 741]) osc('triangle', f, hit, hit + 3.2, 0.09, (g, v) => { g.exponentialRampToValueAtTime(v, hit + 0.01); g.exponentialRampToValueAtTime(0.0001, hit + 3.1); })[1].connect(bus);
  // Pozuq musiqi qutusu
  [659.3, 622.3, 659.3, 466.2, 493.9, 440].forEach((f, i) => { const a = hit + 1.1 + i * 0.52; for (const k of [1, 2.01]) osc('sine', f * k, a, a + 1.2, 0.11 / k, (g, v) => { g.exponentialRampToValueAtTime(v, a + 0.01); g.exponentialRampToValueAtTime(0.0001, a + 1.1); })[1].connect(bus); });
}
export function stopCue() { if (cue) { cue.gain.setTargetAtTime(0, ctx.currentTime, 0.12); const c = cue; setTimeout(() => c.disconnect(), 900); cue = null; } }
// Kamikadze partlayışı: şaqqıltı, zərbə, uzanan gurultu və tökülən qırıntılar. Telefon dinamiki basları vermir, ona görə orta tezliklər də güclüdür.
function boom() {
  const t = ctx.currentTime + 0.02, comp = ctx.createDynamicsCompressor(), out = ctx.createGain();
  comp.threshold.value = -14; comp.ratio.value = 8; comp.attack.value = 0.002; out.gain.value = 0.85; comp.connect(out).connect(master);
  const blast = (at, len, vol, type, from, to) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type;
    f.frequency.setValueAtTime(from, t + at); f.frequency.exponentialRampToValueAtTime(to, t + at + len);
    g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
    s.connect(f).connect(g).connect(comp); s.start(t + at, Math.random()); s.stop(t + at + len + 0.05);
  };
  const drop = (from, to, len, vol, type) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len * 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(comp); o.start(t); o.stop(t + len + 0.05);
  };
  blast(0, 0.16, 3, 'highpass', 1800, 500);
  blast(0, 1.1, 4, 'lowpass', 5200, 160);
  blast(0.05, 5.5, 4, 'lowpass', 900, 110);
  drop(170, 28, 1.6, 1.4, 'sine'); drop(260, 55, 0.5, 0.6, 'triangle');
  for (let i = 0; i < 9; i++) blast(0.5 + i * 0.16 + Math.random() * 0.12, 0.07, 0.35 * (1 - i / 11), 'bandpass', 1500 + Math.random() * 2600, 900);
  const g = duck.gain; g.cancelScheduledValues(0); g.setValueAtTime(0.1, t); g.setValueAtTime(0.1, t + 1.8); g.linearRampToValueAtTime(1, t + 3.4);
}
// Bombanın fitili: xışıltı və 3-2-1 zərbələri. stopCue() onu yarımçıq kəsir.
function fuse() {
  stopCue(); const bus = ctx.createGain(), t = ctx.currentTime + 0.02; bus.connect(master); cue = bus;
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noiseBuf; n.loop = true; f.type = 'highpass'; f.frequency.value = 3500;
  g.gain.setValueAtTime(0.12, t); g.gain.linearRampToValueAtTime(0.5, t + 2.7); n.connect(f).connect(g).connect(bus); n.start(t); n.stop(t + 2.7);
  for (let i = 0; i < 3; i++) {
    const o = ctx.createOscillator(), v = ctx.createGain(), a = t + i * 0.9; o.type = 'square'; o.frequency.value = 880;
    v.gain.setValueAtTime(0.0001, a); v.gain.exponentialRampToValueAtTime(0.3, a + 0.006); v.gain.exponentialRampToValueAtTime(0.0001, a + 0.16); o.connect(v).connect(bus); o.start(a); o.stop(a + 0.2);
  }
  const d = duck.gain; d.cancelScheduledValues(0); d.setValueAtTime(0.35, t); d.setValueAtTime(0.35, t + 2.8); d.linearRampToValueAtTime(1, t + 4);
}
// Avtomat: hər güllə quru şaqqıltı, zərbə və kiçik əks-səda; axırda gilizlər tökülür. wide: tək güllə yan keçir, vıyıltı ilə.
const UNDER_GUNS = 0.7; // atəş gedəndə fon musiqisi 70%-ə enir, sonra qayıdır
export function guns(times, wide = false) {
  if (!ctx || muted || document.hidden) return;
  stopCue(); const bus = ctx.createGain(), comp = ctx.createDynamicsCompressor(), t = ctx.currentTime + 0.02; cue = bus;
  comp.threshold.value = -16; comp.ratio.value = 7; comp.attack.value = 0.001; bus.gain.value = 0.8; bus.connect(comp).connect(master);
  const crack = (at, len, vol, type, from, to) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; f.type = type;
    f.frequency.setValueAtTime(from, t + at); f.frequency.exponentialRampToValueAtTime(to, t + at + len);
    g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
    s.connect(f).connect(g).connect(bus); s.start(t + at, Math.random() * 2); s.stop(t + at + len + 0.03);
  };
  const note = (at, len, vol, type, from, to) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, t + at); o.frequency.exponentialRampToValueAtTime(to, t + at + len);
    g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + at + len);
    o.connect(g).connect(bus); o.start(t + at); o.stop(t + at + len + 0.03);
  };
  for (const at of times) {
    crack(at, 0.05, 2.6, 'highpass', 2400, 900); crack(at, 0.14, 3.2, 'lowpass', 3800, 260); crack(at + 0.05, 0.4, 0.5, 'bandpass', 900, 300);
    note(at, 0.12, 0.9, 'triangle', 210, 48);
    if (!wide) note(at + 0.3 + Math.random() * 0.25, 0.09, 0.05, 'sine', 3200 + Math.random() * 1600, 2600);
  }
  if (wide) note(times[0] + 0.06, 0.75, 0.16, 'sine', 2600, 620);
  const end = Math.max(...times) + 0.6, g = duck.gain; g.cancelScheduledValues(0); g.setValueAtTime(UNDER_GUNS, t); g.setValueAtTime(UNDER_GUNS, t + end); g.linearRampToValueAtTime(1, t + end + 1.4);
}
// “Vuh, vuhhh”: havanı yaran iki ağır nəfəs, ikincisi uzun.
function whoosh(at, len, vol) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), top = t + len * 0.35;
  s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = 1.6;
  f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(950, top); f.frequency.exponentialRampToValueAtTime(220, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, top); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + len + 0.05);
  tone(170, at + len * 0.12, len * 0.85, 0.22, 'triangle', 62);
}
const FX = {
  vuh() { whoosh(0.05, 0.36, 2.6); whoosh(0.46, 0.95, 3.2); },
  boom, fuse,
  tap: () => tone(520, 0, 0.06, 0.05, 'triangle'),
  flip: () => { hiss(0, 0.28, 0.9, 900, 0.8, 3200); tone(90, 0.24, 0.16, 0.25); },
  night: () => { bell(0); bell(2.1, 0.12); },
  dawn: () => { hiss(0, 0.7, 0.8, 500, 0.7, 2600); chord([220, 277.2, 329.6], 0.6); },
  death: () => { hiss(0, 0.22, 2.4, 260, 0.6, 90); tone(120, 0, 0.5, 0.6, 'sine', 34); chord([110, 130.8, 155.6], 0.5); },
  duel: () => { hiss(0, 0.5, 2, 420, 0.7, 80); tone(98, 0, 1.4, 0.7, 'sine', 31); [146.8, 155.6, 220].forEach((f) => tone(f, 0, 2.2, 0.08, 'sawtooth')); },
  key: () => hiss(0, 0.035, 0.5, 2600, 2),
  vote: () => { tone(196, 0, 0.5, 0.12, 'triangle'); tone(185, 0.28, 0.9, 0.12, 'triangle'); },
  stamp: () => { tone(105, 0, 0.13, 0.45, 'sine', 50); hiss(0, 0.07, 1, 700); },
  beat: () => { tone(58, 0, 0.13, 0.4, 'sine', 40); tone(52, 0.19, 0.15, 0.28, 'sine', 36); },
  chat: () => tone(740, 0, 0.05, 0.025, 'triangle'),
  town: () => chord([261.6, 329.6, 392, 523.3]),
  mafia: () => chord([110, 130.8, 164.8, 207.7]),
};
export function play(name) { if (ctx && !muted && !document.hidden) FX[name]?.(); }
