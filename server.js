import http from 'node:http';
import { readFile, writeFile, stat, mkdir, rm } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room, GameError, MUSIC } from './game/room.js';
import { ROLES } from './game/roles.js';
import { keyOf, seal, unseal } from './game/save.js';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
// İnternetdə (Render) bir serverdə çoxlu aparıcı olur: otağa yalnız öz linki ilə girilir, heç nə diskə yazılmır.
const ONLINE = process.env.RENDER === 'true' || process.env.ONLINE === '1';
const MAX_ROOMS = ONLINE ? 60 : 500, CODE_LEN = ONLINE ? 6 : 4;
const SAVE_KEY = ONLINE ? keyOf(process.env.SAVE_KEY) : null, BORN = Date.now(), MAX_SAVE = 400_000; // açar yoxdursa, oyun yadda saxlanmır
const ALPHABET = 'ABCDEFGHJKMNPRSTUVXYZ23456789';

const MAX_IMAGE = 700_000;
// Telefonların aça biləcəyi ünvan: aparıcı oyunu localhost-dan açsa belə, dəvət linki Wi-Fi ünvanı ilə getsin.
const lan = () => ONLINE || HOST !== '0.0.0.0' ? [] : Object.entries(networkInterfaces())
  .flatMap(([name, list]) => list.filter((i) => i.family === 'IPv4' && !i.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(i.address)).map((i) => ({ name, ip: i.address })))
  .sort((a, b) => /^(en|eth|wl)/.test(b.name) - /^(en|eth|wl)/.test(a.name)).map((x) => `http://${x.ip}:${PORT}`);

// Aparıcının öz səsi ilə elanlar. Mikrofon yalnız oyunun açıldığı kompüterdə işləyir, ona görə yazmaq da yalnız oradan olur.
const VOICES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'voice'), LINES = ['night', 'police', 'dawn', 'ballot', 'duel'], MAX_VOICE = 1_500_000;
const voices = async () => ONLINE ? {} : Object.fromEntries((await Promise.all(LINES.map((k) => stat(path.join(VOICES, `${k}.wav`)).then((x) => [k, Math.round(x.mtimeMs)], () => null)))).filter(Boolean));
async function voice(req, res) {
  const deny = (n) => { res.writeHead(n, { connection: 'close' }).end(); };
  const room = rooms.get(String(req.headers['x-code'] ?? '')), who = room?.members.find((m) => m.token === req.headers['x-token']), kind = String(req.headers['x-kind'] ?? '');
  if (ONLINE || !/^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress ?? '') || !who || !room.isMod(who.id) || !LINES.includes(kind)) return deny(403);
  const file = path.join(VOICES, `${kind}.wav`);
  if (req.method === 'DELETE') { await rm(file, { force: true }); res.writeHead(204).end(); return; }
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_VOICE) return deny(413); parts.push(c); }
  const buf = Buffer.concat(parts);
  if (buf.length < 1000 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') return deny(415);
  await mkdir(VOICES, { recursive: true }); await writeFile(file, buf);
  res.writeHead(204).end();
}

async function upload(req, res) {
  const room = rooms.get(String(req.headers['x-code'] ?? ''));
  const who = room?.members.find((m) => m.token === req.headers['x-token']);
  const kind = String(req.headers['x-kind'] ?? '');
  const mod = who && room.isMod(who.id);
  const deny = (n) => { res.writeHead(n, { connection: 'close' }).end(); };
  if (!who || (mod ? !Object.hasOwn(ROLES, kind) : kind !== 'me')) return deny(403);
  const slot = mod ? `r-${kind}` : `p-${who.id}`, open = () => room.phase === 'lobby' || (room.restored && !room.images.has(slot)); // bərpadan sonra itən şəkil oyunun ortasında da qayıdır
  if (!open()) return deny(409);
  if ((who.uploads = (who.uploads ?? 0) + 1) > 60) return deny(429);
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_IMAGE) return deny(413); parts.push(c); }
  const buf = Buffer.concat(parts);
  if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return deny(415);
  if (!open() || !room.members.includes(who)) return deny(409);
  room.setImage(slot, buf);
  flush(room);
  res.writeHead(204).end();
}

// Aparıcının brauzeri saxladığı surəti qaytarır. Surəti yalnız bu serverin açarı aça bilər.
async function restore(req, res) {
  const reply = (n) => { res.writeHead(n, { connection: 'close' }).end(); };
  if (!SAVE_KEY) return reply(403);
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_SAVE) return reply(413); parts.push(c); }
  const room = unseal(Buffer.concat(parts).toString('latin1'), SAVE_KEY);
  if (!room || closed.has(room.code)) return reply(410);
  if (rooms.has(room.code)) return reply(409); // oyun onsuz da gedir
  if (rooms.size >= MAX_ROOMS) return reply(503);
  register(room);
  reply(204);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url === '/upload') return await upload(req, res);
    if (req.method === 'POST' && req.url === '/restore') return await restore(req, res);
    if (['POST', 'DELETE'].includes(req.method) && req.url === '/voice') return await voice(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const { pathname } = new URL(req.url, 'http://x');
    const img = /^\/img\/([A-Z0-9]{4,6})\/([pr]-[a-z0-9]+)-\d+\.jpg$/.exec(pathname);
    if (img) {
      const hit = rooms.get(img[1])?.images.get(img[2]);
      if (!hit) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' }).end(hit.buf);
      return;
    }
    if (pathname === '/music') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end(music); return; }
    if (pathname === '/voices') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(await voices())); return; }
    const line = /^\/voice\/([a-z]+)\.wav$/.exec(pathname);
    if (line && LINES.includes(line[1])) { const b = await readFile(path.join(VOICES, `${line[1]}.wav`)); res.writeHead(200, { 'content-type': 'audio/wav', 'cache-control': 'no-store' }).end(b); return; }
    if (pathname === '/health') { res.writeHead(200).end('ok'); return; }
    const file = path.join(PUBLIC, path.normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    const ext = path.extname(file);
    res.writeHead(200, {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      'cache-control': ['.woff2', '.jpg'].includes(ext) ? 'public, max-age=86400' : 'no-cache',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'self'",
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { if (res.headersSent) { res.end(); return; } res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Tapılmadı'); }
});

const rooms = new Map();   // kod → Room
const sockets = new Map(); // oyunçu id → ws
const closed = new Set();  // aparıcının özü bağladığı otaqlar bərpa olunmur

// Dəvət linkində otağın kodu var. Mac-da köhnə linklə gələn aparıcısı yerində olan ən yeni açıq otağa düşür.
function roomFor(code) {
  const named = rooms.get(code);
  if (named || ONLINE) return named;
  const real = [...rooms.values()].filter((r) => !r.demo).reverse();
  const open = real.filter((r) => r.phase === 'lobby');
  return open.find((r) => r.mod?.online) ?? real.find((r) => r.playing && r.mod?.online) ?? open[0];
}
// Aparıcının seçdiyi musiqi girişdə də çalınsın və növbəti oyunda qalsın.
const MUSIC_FILE = new URL('./.music', import.meta.url);
let music = ONLINE ? 'theme' : await readFile(MUSIC_FILE, 'utf8').then((s) => (MUSIC.includes(s) ? s : 'theme'), () => 'theme');
function saveMusic(name) { if (ONLINE) return; music = name; writeFile(MUSIC_FILE, name).catch(() => {}); }
function newRoom() {
  if (rooms.size >= MAX_ROOMS) throw new GameError('busy');
  let code;
  do code = Array.from({ length: CODE_LEN }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); while (rooms.has(code));
  const room = new Room(code);
  room.settings.music = music;
  return register(room);
}
function register(room) {
  Object.assign(room, { sentVersion: -1, sentChat: room.seq, emptyAt: null, claims: new Map(), savedVersion: -1, savedSeq: -1, savedAt: 0 });
  rooms.set(room.code, room);
  return room;
}
// Dəyişiklik olubsa, surət saniyədə ən çoxu bir dəfə aparıcıya gedir.
function save(room, now = Date.now(), force = false) {
  if (!SAVE_KEY || room.demo || !room.mod || (room.version === room.savedVersion && room.seq === room.savedSeq) || (!force && now - room.savedAt < 1000)) return;
  const ws = sockets.get(room.mod.id);
  if (ws?.readyState !== 1) return;
  send(ws, { t: 'save', code: room.code, d: seal(room, SAVE_KEY, now) });
  Object.assign(room, { savedVersion: room.version, savedSeq: room.seq, savedAt: now });
}

// Səhifənin versiyası: açıq qalmış köhnə səhifə yenidən qoşulanda fərqi görüb özünü yeniləyir.
const pageVersion = async () => (await Promise.all(['index.html', 'app.js', 'audio.js', 'text.js', 'rain.js', 'bomb.js', 'awake.js', 'style.css'].map((f) => stat(path.join(PUBLIC, f)).then((x) => Math.round(x.mtimeMs), () => 0)))).join('-');
const send = (ws, msg) => { if (ws?.readyState === 1) ws.send(JSON.stringify(msg)); };

function flush(room) {
  const fresh = room.chat.filter((m) => m.n > room.sentChat);
  const changed = room.version !== room.sentVersion;
  if (!changed && !fresh.length) return;
  for (const p of room.members) {
    const ws = sockets.get(p.id);
    if (!ws) continue;
    if (changed) send(ws, { t: 'state', now: Date.now(), s: room.view(p.id) });
    const mine = fresh.filter((m) => room.canRead(p, m.ch));
    if (mine.length) send(ws, { t: 'chat', m: mine });
  }
  room.sentVersion = room.version;
  room.sentChat = room.seq;
}

function attach(ws, room, p) {
  const old = sockets.get(p.id);
  if (old && old !== ws) { old.seat = null; send(old, { t: 'replaced' }); old.close(); }
  ws.seat = { room, id: p.id };
  sockets.set(p.id, ws);
  room.setOnline(p.id, true);
  send(ws, { t: 'joined', code: room.code, id: p.id, token: p.token, demo: !!room.demo, mod: room.isMod(p.id) });
  send(ws, { t: 'state', now: Date.now(), s: room.view(p.id) });
  send(ws, { t: 'chat', reset: true, m: room.chat.filter((m) => room.canRead(p, m.ch)) });
  if (!room.isMod(p.id)) return dropClaim(room, p.id);
  send(ws, { t: 'lan', urls: lan() });
  room.savedVersion = -1; // yeni qoşulan brauzerdə surət olmaya bilər
  for (const [id] of room.claims) send(ws, { t: 'claim', id, name: room.get(id)?.name });
}

// Telefonunu və ya brauzerini dəyişən oyunçu yerini istəyir, aparıcı təsdiqləyir. room.claims: yer → gözləyən ws
const seatsFor = (room, name) => { const low = String(name ?? '').trim().toLocaleLowerCase('az'); return room.humans.filter((p) => !p.online || p.name.toLocaleLowerCase('az') === low).map((p) => ({ id: p.id, name: p.name })); };
function dropClaim(room, id) {
  const ws = room.claims.get(id);
  if (!ws) return;
  room.claims.delete(id); ws.claim = null;
  send(sockets.get(room.mod?.id), { t: 'unclaim', id });
  return ws;
}

function close(room) {
  rooms.delete(room.code);
  closed.add(room.code); if (closed.size > 500) closed.delete(closed.values().next().value);
  for (const ws of room.claims.values()) { ws.claim = null; send(ws, { t: 'closed' }); }
  for (const p of room.members) {
    const ws = sockets.get(p.id);
    if (!ws) continue;
    ws.seat = null; sockets.delete(p.id); send(ws, { t: 'closed' });
  }
}

function detach(ws, leave) {
  if (!ws.seat) return;
  const { room, id } = ws.seat;
  ws.seat = null;
  sockets.delete(id);
  if (leave && (room.isMod(id) || room.demo === 'player')) return close(room);
  if (leave) room.remove(id); else room.setOnline(id, false);
  flush(room);
}

const seatless = {
  create(ws, m) {
    const room = newRoom();
    attach(ws, room, room.openMod(m.name));
  },
  demo(ws, m) {
    const as = m.as === 'player' ? 'player' : 'mod';
    if (as === 'player' && m.sex !== 'm' && m.sex !== 'f') throw new GameError('sex');
    const room = newRoom();
    attach(ws, room, room.openDemo(as, m.name, m.sex));
  },
  join(ws, m) {
    const room = roomFor(String(m.code ?? '').toUpperCase());
    if (!room) throw new GameError('room');
    if (m.sex !== 'm' && m.sex !== 'f') throw new GameError('sex');
    if (room.phase !== 'lobby') { send(ws, { t: 'error', code: 'started', room: room.code, watch: !room.demo, seats: room.playing ? seatsFor(room, m.name) : [] }); return; }
    attach(ws, room, room.add(m.name, undefined, false, m.sex));
  },
  // Gec gələn: oyunu izləyir, növbəti oyunda masaya oturur.
  watch(ws, m) {
    const room = rooms.get(String(m.code ?? ''));
    if (!room || room.phase === 'lobby' || room.demo) throw new GameError('room');
    if (m.sex !== 'm' && m.sex !== 'f') throw new GameError('sex');
    if (ws.claim) dropClaim(ws.claim.room, ws.claim.id);
    attach(ws, room, room.watch(m.name, m.sex));
  },
  claim(ws, m) {
    const room = rooms.get(String(m.code ?? ''));
    if (!room?.playing || !seatsFor(room, m.name).some((x) => x.id === m.id)) throw new GameError('bad');
    if (!room.mod?.online) throw new GameError('nohost');
    if (room.claims.has(m.id) && room.claims.get(m.id) !== ws) throw new GameError('claimed');
    if (ws.claim) dropClaim(ws.claim.room, ws.claim.id);
    room.claims.set(m.id, ws); ws.claim = { room, id: m.id };
    send(sockets.get(room.mod.id), { t: 'claim', id: m.id, name: room.get(m.id).name });
  },
  resume(ws, m) {
    const code = String(m.code ?? '').toUpperCase(), room = rooms.get(code);
    // Otaq burada yoxdur, amma bağlanmayıb: server yenidən başlayıb, aparıcı surəti qaytarana qədər gözləmək olar.
    if (!room && SAVE_KEY && !closed.has(code)) { send(ws, { t: 'error', code: 'lost', wait: Date.now() - BORN < 1_800_000 }); return; }
    const p = room?.members.find((x) => x.token === m.token);
    if (!p) throw new GameError('gone');
    attach(ws, room, p);
  },
};
const seated = {
  away: (r, id, m) => r.setAway(id, m.v === true),
  start: (r, id) => r.start(id),
  shuffle: (r, id) => r.shuffle(id),
  bot: (r, id) => r.addBot(id),
  admit(r, id, m) {
    r.requireHost(id);
    const ws = dropClaim(r, m.id);
    if (!ws) return;
    if (!m.ok || !r.get(m.id)) return send(ws, { t: 'error', code: 'denied' });
    attach(ws, r, r.reseat(m.id));
    flush(r);
  },
  kick(r, id, m) {
    r.kick(id, m.id);
    const ws = sockets.get(m.id);
    if (ws) { ws.seat = null; sockets.delete(m.id); send(ws, { t: 'kicked' }); }
  },
  set(r, id, m) { r.configure(id, m.v); if (MUSIC.includes(m.v?.music)) saveMusic(m.v.music); },
  avatar: (r, id, m) => r.setAvatar(id, m.v),
  suspect: (r, id, m) => r.suspect(id, m.id, m.d),
  ballot: (r, id) => r.openVote(id),
  expel: (r, id, m) => r.expel(id, m.id),
  duel: (r, id, m) => r.startDuel(id, m.ids),
  blast: (r, id) => r.blast(id),
  act: (r, id, m) => r.act(id, m.id),
  vote: (r, id, m) => r.vote(id, m.id ?? null),
  say: (r, id, m) => r.say(id, m.text, m.ch),
  next: (r, id, m) => r.next(id, m.phase),
  night: (r, id, m) => r.toNight(id, m.phase),
  pause: (r, id) => r.pause(id),
  again: (r, id) => r.again(id),
};

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', (ws) => {
  pageVersion().then((v) => send(ws, { t: 'hello', v }));
  ws.alive = true; ws.budget = 20; ws.seat = null;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { if (ws.claim) dropClaim(ws.claim.room, ws.claim.id); detach(ws, false); });
  ws.on('message', (raw) => {
    if (ws.budget-- <= 0) return send(ws, { t: 'error', code: 'slow' });
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    try {
      if (m.t === 'leave') { if (ws.claim) dropClaim(ws.claim.room, ws.claim.id); return detach(ws, true); }
      if (Object.hasOwn(seatless, m.t)) {
        if (!ws.seat) seatless[m.t](ws, m);
      } else if (Object.hasOwn(seated, m.t) && ws.seat) {
        seated[m.t](ws.seat.room, ws.seat.id, m);
      }
      if (ws.seat) flush(ws.seat.room);
    } catch (e) {
      if (!(e instanceof GameError)) console.error(e);
      send(ws, { t: 'error', code: e instanceof GameError ? e.code : 'server', on: m.t });
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    try { room.tick(now); } catch (e) { console.error(`Otaq ${code}:`, e); }
    // Lobbidə 5 dəqiqə oflayn qalan oyunçunun yeri boşalır.
    if (!room.playing) for (const p of [...room.humans, ...room.watchers]) if (p.offlineAt && now - p.offlineAt > 300_000) room.remove(p.id);
    flush(room);
    save(room, now);
    if (room.members.some((p) => p.online)) room.emptyAt = null;
    else if ((room.emptyAt ??= now) < now - 3_600_000) rooms.delete(code);
  }
}, 250);
setInterval(() => { for (const ws of wss.clients) ws.budget = Math.min(20, ws.budget + 5); }, 1000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false; ws.ping();
  }
}, 5_000); // zəng gələndə telefon səhifəni dondurur: 5–10 saniyəyə bilinsin

// Yeni versiya qoyulanda Render köhnə serverə SIGTERM göndərir: son surəti veririk, telefonlar yeni serverə keçir.
if (ONLINE) process.once('SIGTERM', () => {
  for (const room of rooms.values()) { try { save(room, Date.now(), true); } catch (e) { console.error(e); } }
  for (const ws of wss.clients) ws.close(1012);
  server.close(); setTimeout(() => process.exit(0), 1500);
});

server.listen(PORT, HOST, () => {
  console.log(`\n  MAFIA: Gecənin Sirləri\n  Bu kompüterdə:  http://localhost:${PORT}`);
  for (const u of lan()) console.log(`  Eyni Wi-Fi-da:  ${u}`);
  console.log('');
});
