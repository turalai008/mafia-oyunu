// İnternet rejimi: bir serverdə çoxlu aparıcı var, otaqlar bir-birinə qarışmamalıdır.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const PORT = 4600 + Math.floor(Math.random() * 500), URL_ = `http://127.0.0.1:${PORT}`;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let srv; const open = [];
before(async () => {
  srv = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT, ONLINE: '1' }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { if (await fetch(`${URL_}/health`).then((r) => r.ok, () => false)) return; await pause(100); }
  throw new Error('server açılmadı');
});
after(() => { open.forEach((w) => w.terminate()); srv.kill(); });
async function client(first) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`), c = { got: [], async send(m) { ws.send(JSON.stringify(m)); await pause(60); }, last: (t) => c.got.findLast((m) => m.t === t) };
  open.push(ws); ws.on('message', (d) => c.got.push(JSON.parse(d)));
  await new Promise((r) => ws.on('open', r)); await c.send(first); return c;
}

test('hər link yalnız öz otağına aparır, kodsuz heç kim yad otağa düşmür', async () => {
  const a = await client({ t: 'create', name: 'A' }), b = await client({ t: 'create', name: 'B' });
  const A = a.last('joined').code, B = b.last('joined').code;
  assert.equal(A.length, 6); assert.notEqual(A, B); assert.deepEqual(a.last('lan').urls, []);
  const p = await client({ t: 'join', code: A.toLowerCase(), name: 'Rauf', sex: 'm' }); assert.equal(p.last('joined').code, A);
  const lost = await client({ t: 'join', name: 'Yad', sex: 'm' }); assert.equal(lost.last('error').code, 'room');
  const wrong = await client({ t: 'join', code: 'ZZZZZZ', name: 'Yad', sex: 'm' }); assert.equal(wrong.last('error').code, 'room');
  assert.equal(b.last('state').s.players.length, 0);
});

test('bir aparıcının musiqisi başqasına keçmir, səs yazısı serverdə saxlanmır', async () => {
  const a = await client({ t: 'create', name: 'A' }), s = a.last('joined');
  await a.send({ t: 'set', v: { music: 'oud' } });
  assert.equal(await (await fetch(`${URL_}/music`)).text(), 'theme');
  assert.deepEqual(await (await fetch(`${URL_}/voices`)).json(), {});
  const r = await fetch(`${URL_}/voice`, { method: 'POST', headers: { 'x-code': s.code, 'x-token': s.token, 'x-kind': 'night' }, body: new Uint8Array(2000) }); assert.equal(r.status, 403);
});
