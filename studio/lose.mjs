// Vətəndaş vurulanda çalınan uduzma trubası. İşlətmək: node studio/lose.mjs → public/audio/lose.m4a (macOS, afconvert)
import { writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const SR = 44100, TAU = 2 * Math.PI, out = new Float32Array(SR * 3.1 | 0);
const midi = (m) => 440 * 2 ** ((m - 69) / 12), cl = (x) => Math.min(1, Math.max(0, x));
// Mis alət: harmoniklər; surdinanın açılıb-bağlanması “v-uh” verir.
function brass(at, len, m, { fall = 0, vib = 0, wah = 1, vol = 1, bright = 1, cents = 0 } = {}) {
  let ph = 0; const f0 = midi(m) * 2 ** (cents / 1200);
  for (let i = 0; i < len * SR; i++) {
    const t = i / SR, u = t / len, scoop = -0.7 * Math.exp(-t * 28), wob = vib * cl((t - 0.18) / 0.25) * Math.sin(TAU * 5.6 * t);
    const f = f0 * 2 ** ((scoop + wob - fall * cl((u - 0.25) / 0.75) ** 1.5) / 12); ph += f / SR;
    const open = wah ? cl(t / 0.11) * (1 - 0.6 * cl((u - 0.55) / 0.45)) * (vib ? 0.8 + 0.2 * Math.cos(TAU * 5.6 * t) : 1) : 1;
    const cut = (420 + 2300 * open) * bright, form = 500 + 900 * open; let y = 0;
    for (let k = 1; k * f < 9000 && k <= 24; k++) { const F = k * f; y += Math.sin(TAU * k * ph) / k ** 0.55 / (1 + (F / cut) ** 4) * (1 + 1.6 * Math.exp(-(((F - form) / 320) ** 2))); }
    out[(at * SR | 0) + i] += y * vol * cl(t / 0.025) * cl((len - t) / Math.min(0.14, len * 0.35));
  }
}
brass(0.02, 0.36, 62); brass(0.46, 0.36, 61); brass(0.9, 0.36, 60); brass(1.34, 1.6, 59, { vib: 0.7, fall: 1.2, vol: 1.1 });
let p = 0; for (const v of out) p = Math.max(p, Math.abs(v));
const w = Buffer.alloc(44 + out.length * 2); w.write('RIFF'); w.writeUInt32LE(36 + out.length * 2, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(1, 22); w.writeUInt32LE(SR, 24); w.writeUInt32LE(SR * 2, 28); w.writeUInt16LE(2, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(out.length * 2, 40);
out.forEach((v, i) => w.writeInt16LE(Math.tanh(v / p * 1.8) / Math.tanh(1.8) * 0.93 * 32767 | 0, 44 + i * 2));
writeFileSync('lose.wav', w); execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '96000', 'lose.wav', 'public/audio/lose.m4a']); rmSync('lose.wav');
