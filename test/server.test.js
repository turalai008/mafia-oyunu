import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 3990 + Math.floor(Math.random() * 500);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let srv; const open = [];
before(async () => {
  srv = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT, HOST: '127.0.0.1' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { if (await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false)) return; await pause(100); }
  throw new Error('server açılmadı');
});
after(() => { open.forEach((w) => w.terminate()); srv.kill(); });

async function client(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), c = { ws, got: [], async send(m) { ws.send(JSON.stringify(m)); await pause(60); }, last: (t) => c.got.findLast((m) => m.t === t) };
  open.push(ws);
  ws.on('message', (d) => { const m = JSON.parse(d); c.got.push(m); if (m.t === 'state') c.s = m.s; });
  await new Promise((r) => ws.on('open', r));
  if (first) await c.send(first);
  return c;
}
const join = (name) => client({ t: 'join', name, sex: 'm' });

test('kənar otağın aparıcısı başqasının oyunçusunu çıxara bilmir', async () => {
  const host = await client({ t: 'create', name: 'A' }), p = await join('Rauf'), x = await client({ t: 'create', name: 'X' });
  await x.send({ t: 'kick', id: p.last('joined').id }); await x.send({ t: 'kick', id: host.last('joined').id });
  assert.ok(!p.last('kicked') && !host.last('kicked'));
  await host.send({ t: 'kick', id: p.last('joined').id }); assert.ok(p.last('kicked'));
  await x.send({ t: 'leave' }); await host.send({ t: 'leave' });
});

test('yeri itən oyunçu aparıcının icazəsi ilə qayıdır, köhnə açar işləmir', async () => {
  const old = await client({ t: 'create', name: 'Köhnə' }); old.ws.terminate(); await pause(60); // atılmış lobbi
  const host = await client({ t: 'create', name: 'A' }), ps = [];
  for (const n of ['Rauf', 'Aysel', 'Orxan', 'Nigar', 'Elvin']) ps.push(await join(n));
  await host.send({ t: 'set', v: { roles: { mafia: 1, kamikaze: 0, detective: 1 } } }); await host.send({ t: 'start' });
  const was = ps[0].last('joined'), role = ps[0].s.me.role;
  ps[0].ws.terminate(); await pause(60);

  const back = await join('Başqa ad'), e = back.last('error');
  assert.equal(e.code, 'started'); assert.deepEqual(e.seats, [{ id: was.id, name: 'Rauf' }]);
  await back.send({ t: 'claim', code: e.room, id: ps[1].last('joined').id }); assert.equal(back.last('error').code, 'bad'); // yeri tutulub
  await back.send({ t: 'claim', code: e.room, id: was.id });
  assert.equal(host.last('claim').name, 'Rauf'); assert.ok(!back.last('joined'));
  await ps[1].send({ t: 'admit', id: was.id, ok: true }); assert.ok(!back.last('joined')); // icazəni yalnız aparıcı verir
  await host.send({ t: 'admit', id: was.id, ok: false }); assert.equal(back.last('error').code, 'denied');
  await back.send({ t: 'claim', code: e.room, id: was.id }); await host.send({ t: 'admit', id: was.id, ok: true });
  assert.equal(back.last('joined').id, was.id); assert.equal(back.s.me.role, role); assert.notEqual(back.last('joined').token, was.token);
  const thief = await client({ t: 'resume', code: was.code, token: was.token }); assert.equal(thief.last('error').code, 'gone');
  await host.send({ t: 'leave' });
});
