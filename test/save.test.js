// Server yenidən başlayanda gedən oyun aparıcının brauzerindəki şifrəli surətdən davam edir.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';
import { Room } from '../game/room.js';
import { keyOf, seal, unseal } from '../game/save.js';

const PORT = 5200 + Math.floor(Math.random() * 500), URL_ = `http://127.0.0.1:${PORT}`, pause = (ms) => new Promise((r) => setTimeout(r, ms));
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(300)]);
let srv; const open = [];
async function boot(key = 'gizli') {
  srv = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT, ONLINE: '1', SAVE_KEY: key }, stdio: 'ignore' });
  for (let i = 0; i < 80; i++) { if (await fetch(`${URL_}/health`).then((r) => r.ok, () => false)) return; await pause(50); }
  throw new Error('server açılmadı');
}
const down = async () => { const gone = new Promise((r) => srv.once('exit', r)); srv.kill('SIGTERM'); await gone; };
after(() => { open.forEach((w) => w.terminate()); srv?.kill('SIGKILL'); });
async function client(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), c = { ws, got: [], async send(m) { ws.send(JSON.stringify(m)); await pause(50); }, last: (t) => c.got.findLast((m) => m.t === t) };
  open.push(ws); ws.on('error', () => {}); ws.on('message', (d) => c.got.push(JSON.parse(d)));
  await new Promise((r) => ws.on('open', r)); await c.send(first); return c;
}
const give = (body) => fetch(`${URL_}/restore`, { method: 'POST', body }).then((r) => r.status);

test('surət oxunmur, dəyişdirilmir, köhnələndə və yad açarla açılmır', () => {
  const r = new Room('ABCDEF', { now: 1000 }), key = keyOf('a'); r.openMod('A'); r.add('Rauf', undefined, false, 'm');
  const s = seal(r, key, 5000); assert.ok(!Buffer.from(s, 'base64').includes('Rauf'));
  assert.equal(unseal(s, key, 6000).players[0].name, 'Rauf');
  assert.equal(unseal(s, keyOf('b'), 6000), null); assert.equal(unseal('zibil', key, 6000), null); assert.equal(unseal(s, key, 5000 + 7 * 3_600_000), null);
  const bad = Buffer.from(s, 'base64'); bad[40] ^= 1; assert.equal(unseal(bad.toString('base64'), key, 6000), null);
});

test('bərpadan sonra vaxt hamı qayıdana qədər dayanır, qalan saniyələr itmir', () => {
  const r = new Room('ABCDEF', { now: 0 }), m = r.openMod('A'), key = keyOf('a');
  for (let i = 0; i < 6; i++) r.add(`O${i}`, undefined, false, 'm');
  r.start(m.id); r.advance(); r.next(m.id); r.tick(10_000); assert.equal(r.phase, 'ballot'); r.vote(r.players[0].id, r.players[1].id);
  const b = unseal(seal(r, key, 10_000), key, 900_000); b.tick(900_250);
  assert.equal(b.phase, 'ballot'); assert.ok(b.paused.auto); assert.deepEqual(b.votes, r.votes); assert.deepEqual(b.players.map((p) => p.role), r.players.map((p) => p.role));
  b.setOnline(m.id, true); for (const p of b.players) b.setOnline(p.id, true);
  assert.equal(b.paused, null); assert.equal(b.endsAt - b.now, 50_000);
});

test('server oyunun ortasında yenidən başlayır, oyun davam edir', async () => {
  await boot();
  const host = await client({ t: 'create', name: 'A' }), H = host.last('joined'), ps = [];
  for (let i = 0; i < 6; i++) ps.push(await client({ t: 'join', code: H.code, name: `O${i}`, sex: 'm' }));
  const seats = ps.map((p) => p.last('joined')), up = (s) => fetch(`${URL_}/upload`, { method: 'POST', headers: { 'x-code': s.code, 'x-token': s.token, 'x-kind': 'me' }, body: JPG }).then((r) => r.status);
  assert.equal(await up(seats[0]), 204);
  await host.send({ t: 'start' }); await host.send({ t: 'next', phase: 'reveal' }); await host.send({ t: 'night', phase: 'wait' });
  const roles = ps.map((p) => p.last('state').s.me.role), wolf = roles.indexOf('mafia'), prey = roles.indexOf('citizen'); assert.equal(host.last('state').s.phase, 'night');
  assert.equal(await up(seats[0]), 409);
  await ps[wolf].send({ t: 'act', id: seats[prey].id });
  await down(); const saved = host.last('save'); assert.equal(saved.code, H.code); assert.ok(!ps.some((p) => p.last('save'))); // surət yalnız aparıcıdadır

  await boot();
  const early = await client({ t: 'resume', code: H.code, token: seats[wolf].token }); assert.deepEqual([early.last('error').code, early.last('error').wait], ['lost', true]); // aparıcıdan əvvəl qayıdan gözləyir
  assert.equal(await give('zibil'), 410); assert.equal(await give(saved.d), 204); assert.equal(await give(saved.d), 409);
  const h2 = await client({ t: 'resume', code: H.code, token: H.token }); await early.send({ t: 'resume', code: H.code, token: seats[wolf].token });
  const v = h2.last('state').s; assert.equal(v.phase, 'night'); assert.equal(v.me.pack[seats[wolf].id], seats[prey].id); assert.equal(early.last('state').s.me.role, 'mafia');
  assert.equal(await up(seats[0]), 204); assert.equal(await up(seats[0]), 409); // itən şəkil bir dəfə qayıdır
  await h2.send({ t: 'next', phase: 'night' }); await h2.send({ t: 'next', phase: 'police' });
  assert.equal(h2.last('state').s.phase, 'dawn'); assert.deepEqual(h2.last('state').s.event.deaths, [seats[prey].id]);

  await pause(1300); const later = h2.last('save').d; await h2.send({ t: 'leave' }); assert.equal(await give(later), 410); // bağlanan otaq dirilmir
  const late = await client({ t: 'resume', code: H.code, token: H.token }); assert.equal(late.last('error').code, 'gone');
  await down();
});
