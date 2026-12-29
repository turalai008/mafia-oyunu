import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../game/room.js';
import { buildDeck, minPlayers, DEFAULT_ROLES, teamOf } from '../game/roles.js';

const seeded = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);

function table(roles) {
  const r = new Room('TEST', { now: 0, random: seeded(7) });
  const mod = r.openMod('Aparıcı');
  const ps = roles.map((role, i) => r.add(`P${i}`, i));
  r.start(mod.id);
  ps.forEach((p, i) => { p.role = roles[i]; });
  assert.equal(r.duration, 10_000);
  r.advance(); assert.equal(r.phase, 'wait');
  r.next(mod.id); assert.equal(r.phase, 'ballot'); // birinci gecə yalnız səsvermədir
  r.toNight(mod.id); assert.equal(r.phase, 'night'); assert.equal(r.day, 2);
  return { r, ps, mod };
}
// Aparıcı olanda gecənin saniyəsi yoxdur; vaxt mexanizmini yoxlayan testlər saatı özü qurur.
const clock = (r) => { r.duration = 35_000; r.endsAt = r.startedAt + 35_000; };
// Komissarın seçimi mafiyanın növbəsindən sonra gəlir.
const act = (r, ps, map) => {
  const list = Object.entries(map).sort(([a], [b]) => (ps[a].role === 'detective') - (ps[b].role === 'detective'));
  for (const [a, b] of list) { if (['citizen', 'kamikaze'].includes(ps[a].role) && ['night', 'police'].includes(r.phase)) continue; // gecə seçim etmirlər
    if (ps[a].role === 'detective' && r.phase === 'night') r.advance(); r.act(ps[a].id, ps[b].id); }
};
const dawn = (r) => { while (r.phase === 'night' || r.phase === 'police') r.advance(); assert.equal(r.phase, 'dawn'); };

test('dəst hər say üçün düzgündür', () => {
  for (const mafia of [2, 3]) {
    const roles = { ...DEFAULT_ROLES, mafia }, n = minPlayers(roles);
    assert.equal(n, mafia * 2 + 1);
    const d = buildDeck(n + 3, roles);
    assert.equal(d.length, n + 3);
    for (const [r, c] of [['mafia', mafia], ['detective', 1], ['kamikaze', 1]]) assert.equal(d.filter((x) => x === r).length, c);
  }
});

test('həkim xilas edir', () => {
  const { r, ps } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  act(r, ps, { 0: 3, 1: 3 });
  dawn(r);
  assert.deepEqual(r.event, { kind: 'dawn', deaths: [], saved: true, shot: null, mob: null, miss: false });
});

test('həkim eyni adamı ardıcıl iki gecə sağalda bilməz, özünü bir dəfə', () => {
  const { r, ps } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  act(r, ps, { 1: 1 });
  dawn(r); r.enter('night');
  assert.throws(() => r.act(ps[1].id, ps[1].id));
  act(r, ps, { 1: 3 });
  dawn(r); r.enter('night');
  assert.throws(() => r.act(ps[1].id, ps[3].id));
  assert.throws(() => r.act(ps[1].id, ps[1].id));
});

test('müğənni qatili dayandırır', () => {
  const { r, ps } = table(['mafia', 'singer', 'detective', 'citizen', 'citizen']);
  act(r, ps, { 0: 3, 1: 0 });
  dawn(r);
  assert.deepEqual(r.event.deaths, []);
  assert.equal(ps[0].notes[0].kind, 'blocked');
});

test('cangüdən özünü qurban verir', () => {
  const { r, ps } = table(['mafia', 'bodyguard', 'detective', 'citizen', 'citizen']);
  act(r, ps, { 0: 3, 1: 3 });
  dawn(r);
  assert.deepEqual(r.event.deaths, [ps[1].id]);
});

test('komissar cinayətkarı vurur, şəhər tərəfindən olan oyunda qalır', () => {
  for (const [role, guilty] of [['mafia', true], ['maniac', true], ['don', true], ['citizen', false], ['doctor', false]]) {
    const { r, ps } = table([role, 'detective', 'mafia', 'citizen', 'citizen', 'citizen']);
    act(r, ps, { 1: 0 });
    dawn(r);
    assert.equal(ps[1].notes[0].guilty, guilty, role); assert.equal(ps[0].alive, !guilty, role);
    assert.deepEqual(r.event.deaths, guilty ? [ps[0].id] : []); assert.equal(r.event.shot, guilty ? ps[0].id : null); assert.equal(r.event.miss, !guilty);
  }
});

test('duel: yalnız aparıcı çıxarır, yalnız digərləri, yalnız ikisindən birinə səs verir', () => {
  const { r, ps, mod } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  r.enter('day');
  r.tick(3e6); assert.equal(r.phase, 'day'); // canlı müzakirə vaxtla məhdudlaşmır
  assert.throws(() => r.suspect(ps[1].id, ps[0].id, 1));
  r.suspect(mod.id, ps[0].id, 1); r.suspect(mod.id, ps[0].id, 1); r.suspect(mod.id, ps[1].id, 1); r.suspect(mod.id, ps[1].id, -1); r.suspect(mod.id, ps[1].id, -1);
  assert.deepEqual(r.view(ps[3].id).marks, { [ps[0].id]: 2, [ps[1].id]: 0 });
  const two = [ps[0].id, ps[1].id];
  assert.throws(() => r.startDuel(ps[0].id, two));
  for (const bad of [[ps[0].id], [ps[0].id, ps[0].id], [...two, ps[2].id], null, ['x', ps[0].id]]) assert.throws(() => r.startDuel(mod.id, bad));
  r.startDuel(mod.id, two);
  assert.throws(() => r.vote(ps[0].id, ps[1].id)); // dueldəki səs vermir
  assert.throws(() => r.vote(ps[2].id, ps[3].id)); assert.throws(() => r.vote(ps[2].id, 'skip'));
  r.vote(ps[2].id, ps[0].id); r.vote(ps[3].id, ps[1].id); r.vote(ps[3].id, ps[0].id); r.vote(ps[4].id, ps[1].id);
  const seen = r.view(ps[4].id).players;
  assert.deepEqual(seen.map((p) => p.voted), [null, null, ps[0].id, ps[0].id, ps[1].id]); assert.equal(seen[2].cast, true);
  assert.equal(r.view(mod.id).players[2].voted, ps[0].id);
  r.advance();
  assert.equal(r.event.out, ps[0].id); assert.deepEqual(r.event.tally, { [ps[0].id]: 2, [ps[1].id]: 1 });
  assert.equal(ps[0].alive, false);
});

test('bərabər dueldə heç kim getmir, aparıcı təkrarlaya bilir', () => {
  const { r, ps, mod } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  r.enter('day'); r.startDuel(mod.id, [ps[0].id, ps[1].id]);
  r.vote(ps[2].id, ps[1].id); r.vote(ps[3].id, ps[0].id);
  r.advance();
  assert.equal(r.event.out, null); assert.equal(r.event.tie, true); assert.equal(r.endsAt, null);
  r.startDuel(mod.id); assert.equal(r.phase, 'duel'); assert.deepEqual(r.votes, {});
  r.vote(ps[2].id, ps[0].id); r.advance(); assert.equal(r.event.out, ps[0].id);
  assert.throws(() => r.startDuel(mod.id));
});

test('kamikadze qovulanda birini özü ilə aparır', () => {
  const { r, ps, mod } = table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen', 'mafia']);
  r.enter('day'); r.startDuel(mod.id, [ps[1].id, ps[4].id]);
  for (const i of [0, 2, 3]) r.vote(ps[i].id, ps[1].id);
  r.advance(); assert.equal(r.phase, 'verdict');
  r.advance(); assert.equal(r.phase, 'revenge');
  assert.throws(() => r.act(ps[3].id, ps[0].id));
  assert.deepEqual(r.view(ps[3].id).me.targets, []);
  r.act(ps[1].id, ps[0].id);
  r.advance();
  assert.deepEqual(r.event, { kind: 'revenge', by: ps[1].id, took: ps[0].id, self: false });
  assert.equal(ps[0].alive, false);
  r.advance(); assert.equal(r.phase, 'night');
});

test('aparıcı hər şeyi görür, oyunçular pultu işlədə bilmir', () => {
  const { r, ps, mod } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  clock(r);
  act(r, ps, { 0: 2 });
  const v = r.view(mod.id);
  assert.ok(v.players.every((p) => p.role));
  assert.equal(v.players.length, 5);
  assert.equal(v.me.pack[ps[0].id], ps[2].id);
  assert.throws(() => r.next(ps[0].id)); assert.throws(() => r.pause(ps[0].id));
  r.pause(mod.id); r.tick(1e9); assert.equal(r.phase, 'night');
  r.pause(mod.id); r.tick(1e9 + 100); assert.equal(r.phase, 'night');
  r.next(mod.id); assert.equal(r.phase, 'police'); r.next(mod.id, 'night'); assert.equal(r.phase, 'police'); // köhnə basış növbəni atlatmır
  r.next(mod.id); assert.equal(r.phase, 'dawn');
});

test('gizli rollar başqa oyunçunun görünüşünə sızmır', () => {
  const { r, ps } = table(['mafia', 'don', 'detective', 'doctor', 'citizen', 'citizen', 'citizen']);
  act(r, ps, { 0: 4, 1: 4, 2: 0 });
  const v = r.view(ps[4].id);
  assert.deepEqual(v.players.filter((p) => p.role).map((p) => p.id), [ps[4].id]);
  assert.deepEqual(v.me.pack, {});
  assert.ok(!JSON.stringify(v).includes(ps[0].token));
  const m = r.view(ps[0].id);
  assert.equal(m.players.filter((p) => p.role).length, 2);
  assert.equal(Object.keys(m.me.pack).length, 2);
});

test('söhbət kanalları', () => {
  const { r, ps } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  assert.throws(() => r.say(ps[3].id, 'salam'));
  assert.equal(r.say(ps[0].id, 'gedək').ch, 'mafia');
  assert.equal(r.canRead(ps[3], 'mafia'), false);
  ps[3].alive = false;
  assert.equal(r.say(ps[3].id, 'uuu').ch, 'ghost');
  assert.equal(r.canRead(ps[0], 'ghost'), false);
});

test('botlarla 400 tam oyun sona çatır və heç bir tərəf həmişə udmur', () => {
  const wins = {};
  for (let g = 0; g < 400; g++) {
    const n = 6 + (g % 8);
    let now = 0;
    const r = new Room('SIM', { now, random: seeded(g + 1) });
    const host = r.openMod('Aparıcı');
    r.configure(host.id, { roles: { mafia: n >= 10 ? 3 : 2, doctor: g % 2, maniac: n > 11 ? g % 2 : 0 } });
    while (r.players.length < n) r.addBot(host.id);
    r.start(host.id);
    r.setOnline(host.id, false); // aparıcısız da davam etməlidir
    let steps = 0;
    while (r.phase !== 'end') { r.tick((now += 500)); assert.ok(++steps < 20000, 'oyun ilişib'); }
    (wins[n] ??= {})[r.winner] = (wins[n][r.winner] ?? 0) + 1;
  }
  console.log(JSON.stringify(wins));
  const total = Object.values(wins).reduce((a, w) => { for (const k in w) a[k] = (a[k] ?? 0) + w[k]; return a; }, {});
  assert.ok(total.town > 80 && total.mafia > 80);
});

test('kartın şəkli oyunçunun seçdiyi cinsiyyətə uyğundur', () => {
  const r = new Room('LOOK', { now: 0, random: seeded(3) }), mod = r.openMod('Aparıcı');
  const sexes = ['f', 'm', 'f', 'm', 'f', 'm', 'f'];
  sexes.forEach((s, i) => r.add(`P${i}`, undefined, false, s));
  r.addBot(mod.id);
  r.start(mod.id);
  const v = r.view(mod.id).players;
  assert.deepEqual(v.slice(0, 7).map((p) => p.look), sexes.map((s) => (s === 'f' ? 1 : 0)));
  assert.equal(new Set(v.map((p) => p.avatar)).size, 8);
});

test('demo: oyunçu heç nə etməsə də, kompüter aparıcı oyunu sona çatdırır', () => {
  for (let k = 1; k <= 15; k++) {
    const r = new Room('DEMO', { now: 0, random: seeded(k) }), me = r.openDemo('player', '', 'f');
    assert.equal(r.players.length, 7);
    assert.equal(r.view(me.id).me.mod, false);
    const seen = new Set();
    for (let t = 0; t < 3_600_000 && r.phase !== 'end'; t += 250) { r.tick(t); seen.add(r.phase); }
    assert.equal(r.phase, 'end');
    for (const p of ['reveal', 'wait', 'night', 'dawn']) assert.ok(seen.has(p), p);
  }
});

test('demo: aparıcı rejimində 7 bot gözləyir, kartları istifadəçi paylayır', () => {
  const r = new Room('DEMO', { now: 0, random: seeded(2) }), me = r.openDemo('mod', 'Tural');
  r.tick(60_000);
  assert.equal(r.phase, 'lobby'); assert.ok(r.view(me.id).me.mod);
  r.start(me.id); assert.equal(r.phase, 'reveal');
});

test('aparıcı bölgünü əvvəlcədən görür, qarışdırır, sonra məhz o bölgü paylanır', () => {
  const r = new Room('MIX', { now: 0, random: seeded(5) }), mod = r.openMod('Aparıcı');
  const ps = Array.from({ length: 8 }, (_, i) => r.add(`P${i}`, i));
  assert.throws(() => r.shuffle(ps[0].id));
  r.shuffle(mod.id);
  const seen = new Set();
  for (let i = 0; i < 10; i++) { r.shuffle(mod.id); seen.add(JSON.stringify(Object.values(r.draft))); }
  assert.ok(seen.size > 5);
  assert.equal(r.view(ps[0].id).draft, null);
  assert.equal(r.view(ps[0].id).me.role, null);
  const late = r.add('Gec gələn', 9);
  assert.ok(r.view(mod.id).draft[late.id]);
  const draft = { ...r.draft };
  r.start(mod.id);
  for (const p of r.players) assert.equal(p.role, draft[p.id]);
  assert.throws(() => r.shuffle(mod.id));
  r.advance(); assert.equal(r.phase, 'wait');
  r.shuffle(mod.id);
  assert.equal(r.phase, 'lobby');
  assert.equal(r.view(late.id).me.role, null);
  r.start(mod.id); r.advance(); r.next(mod.id);
  assert.throws(() => r.shuffle(mod.id));
});

test('vətəndaş sayı əllə seçiləndə kart sayı oyunçu sayına bərabər olmalıdır', () => {
  const r = new Room('CIT', { now: 0, random: seeded(4) }), mod = r.openMod('Aparıcı');
  for (let i = 0; i < 7; i++) r.add(`P${i}`, i);
  assert.ok(r.ready);
  r.configure(mod.id, { citizens: 4 });
  assert.equal(r.cards, 8); assert.ok(!r.ready); assert.throws(() => r.start(mod.id));
  r.addBot(mod.id); assert.ok(r.ready);
  r.configure(mod.id, { citizens: 0 }); assert.equal(r.settings.citizens, 1); // 2 mafiyaya qarşı ən azı 5 kart
  r.configure(mod.id, { roles: { mafia: 3 } }); assert.equal(r.cards, 7);
  r.configure(mod.id, { citizens: null }); assert.equal(r.cards, null);
  r.configure(mod.id, { music: 'noir' }); assert.equal(r.settings.music, 'noir');
  r.configure(mod.id, { music: 'x' }); assert.equal(r.settings.music, 'noir');
  r.start(mod.id); assert.equal(r.players.filter((p) => p.role === 'citizen').length, 3);
});

test('mafiya özündən başqa hər kəsi vura bilir, komissarla atışmada ikisi də gedir', () => {
  const { r, ps } = table(['mafia', 'mafia', 'detective', 'citizen', 'citizen', 'citizen', 'citizen']);
  assert.throws(() => r.act(ps[0].id, ps[0].id));
  assert.equal(r.view(ps[0].id).me.targets.length, 6);
  act(r, ps, { 0: 1 }); act(r, ps, { 0: 2, 1: 2, 2: 0 });
  dawn(r);
  assert.deepEqual(new Set(r.event.deaths), new Set([ps[0].id, ps[2].id]));
});

test('həkim komissarın vurduğunu da xilas edir, gizli rolda güllə açıqlanmır', () => {
  const a = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen', 'mafia']);
  act(a.r, a.ps, { 1: 0, 2: 0 }); dawn(a.r);
  assert.deepEqual(a.r.event.deaths, []); assert.equal(a.r.event.saved, true); assert.equal(a.ps[2].notes[0].hit, false);
  const b = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen', 'mafia']);
  b.r.settings.reveal = false;
  act(b.r, b.ps, { 2: 0 }); dawn(b.r);
  assert.deepEqual(b.r.event.deaths, [b.ps[0].id]); assert.equal(b.r.event.shot, null);
});

test('gecə vurulan kamikadze istədiyini aparır, sonra müzakirə başlayır', () => {
  const { r, ps } = table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen', 'mafia']);
  act(r, ps, { 0: 1, 5: 1 });
  dawn(r); assert.equal(r.phase, 'dawn');
  r.advance(); assert.equal(r.phase, 'revenge'); assert.equal(r.avenger, ps[1].id);
  assert.equal(r.view(ps[1].id).me.targets.length, 5);
  r.act(ps[1].id, ps[5].id);
  r.advance(); assert.equal(r.phase, 'verdict'); assert.equal(ps[5].alive, false);
  r.advance(); assert.equal(r.phase, 'day');
});

test('iki kamikadze eyni gecədə vurulsa, hər ikisi növbə ilə seçir; son mafiyanı aparan şəhəri qalib edir', () => {
  const { r, ps } = table(['mafia', 'kamikaze', 'kamikaze', 'citizen', 'maniac', 'citizen', 'citizen']);
  act(r, ps, { 0: 1, 4: 2 });
  dawn(r); r.advance(); assert.equal(r.phase, 'revenge');
  r.act(r.avenger, ps[0].id); r.advance(); r.advance(); assert.equal(r.phase, 'revenge');
  r.act(r.avenger, ps[4].id); r.advance(); r.advance();
  assert.equal(r.phase, 'end'); assert.equal(r.winner, 'town');
});

test('səsvermə: birinci və ondan bir səs az alan duelə çıxır', () => {
  const { r, ps, mod } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen', 'citizen']);
  r.enter('day');
  assert.throws(() => r.openVote(ps[0].id));
  r.openVote(mod.id); assert.equal(r.phase, 'ballot'); assert.equal(r.duration, 60_000);
  assert.throws(() => r.vote(ps[0].id, ps[0].id));
  ps[5].alive = false;
  assert.throws(() => r.vote(ps[0].id, ps[5].id)); assert.throws(() => r.vote(ps[5].id, ps[0].id));
  for (const [a, b] of [[0, 3], [1, 0], [2, 0], [3, 0], [4, 3]]) r.vote(ps[a].id, ps[b].id);
  for (const v of [ps[1].id, mod.id]) assert.equal(r.view(v).players[0].voted, ps[3].id); // hamı görür
  r.advance();
  assert.equal(r.phase, 'duel'); assert.deepEqual(r.duel, [ps[0].id, ps[3].id]); assert.deepEqual(r.votes, {});
  assert.deepEqual(r.view(ps[1].id).called, { [ps[0].id]: 3, [ps[3].id]: 2 });
});

test('səsvermə: bərabər səs alanların hamısı duelə çıxır, heç kim səs verməsə müzakirəyə qayıdır', () => {
  const { r, ps, mod } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  r.enter('day'); r.suspect(mod.id, ps[4].id, 1); r.openVote(mod.id);
  r.advance(); assert.equal(r.phase, 'day'); assert.equal(r.marks[ps[4].id], 1);
  r.openVote(mod.id);
  for (const [a, b] of [[0, 1], [1, 2], [2, 1], [3, 4]]) r.vote(ps[a].id, ps[b].id);
  r.advance(); assert.equal(r.duel[0], ps[1].id); assert.deepEqual(new Set(r.duel), new Set([ps[1].id, ps[2].id, ps[4].id]));
  for (const a of [1, 2, 4]) for (const b of [1, 2, 4]) assert.throws(() => r.vote(ps[a].id, ps[b].id)); // dueldəkilər səs vermir
  assert.deepEqual(r.view(mod.id).players.map((p) => p.voter), [true, false, false, true, false]);
  r.vote(ps[3].id, ps[2].id); r.vote(ps[0].id, ps[4].id); r.advance();
  assert.ok(r.event.tie); r.startDuel(mod.id); assert.deepEqual(new Set(r.duel), new Set([ps[2].id, ps[4].id])); // təkrar duel yalnız bərabərlər arasındadır
  assert.throws(() => r.vote(ps[2].id, ps[4].id));
  r.advance(); assert.ok(r.event.tie); r.next(mod.id, 'verdict'); assert.equal(r.phase, 'night'); assert.ok(ps.every((p) => p.alive)); // bərabərlikdən gecəyə
});

test('aparıcı müzakirədən, səsvermədən və dueldən birbaşa gecəyə keçə bilir', () => {
  const { r, ps, mod } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  assert.throws(() => r.toNight(mod.id)); // onsuz da gecədir
  for (const go of [() => {}, () => r.openVote(mod.id), () => { r.openVote(mod.id); r.vote(ps[0].id, ps[1].id); r.advance(); r.vote(ps.find((p) => !r.duel.includes(p.id)).id, r.duel[0]); }]) {
    r.enter('day'); go();
    const { day, phase } = r;
    assert.throws(() => r.toNight(ps[0].id));
    r.toNight(mod.id, 'dawn'); assert.equal(r.phase, phase); // köhnə düymə basışı
    r.toNight(mod.id); assert.equal(r.phase, 'night'); assert.equal(r.day, day + 1);
    assert.ok(ps.every((p) => p.alive)); assert.deepEqual(r.actions, {});
  }
});

test('müzakirədə şəklə toxunuş səsdir: hamı görür, səsvermədə də sayılır', () => {
  const { r, ps, mod } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  assert.throws(() => r.vote(ps[1].id, ps[0].id)); // gecə olmaz
  r.enter('day');
  r.vote(ps[1].id, ps[0].id); r.vote(ps[2].id, ps[0].id); r.vote(ps[3].id, ps[4].id); r.vote(ps[4].id, ps[2].id); r.vote(ps[4].id, null);
  assert.throws(() => r.vote(ps[1].id, ps[1].id)); assert.throws(() => r.vote(mod.id, ps[0].id));
  assert.equal(r.view(mod.id).players[1].voted, ps[0].id);
  assert.equal(r.view(ps[4].id).players[1].voted, ps[0].id); assert.equal(r.view(ps[1].id).players[1].voted, ps[0].id);
  r.openVote(mod.id); assert.equal(r.phase, 'ballot'); // iki nəfər hələ səs verməyib
  r.advance(); assert.deepEqual(r.duel, [ps[0].id, ps[4].id]); assert.deepEqual(r.votes, {});
  assert.throws(() => r.vote(ps[1].id, null));
  r.enter('day'); assert.deepEqual(r.votes, {});
  ps.forEach((p, i) => r.vote(p.id, ps[(i + 1) % 5].id)); r.openVote(mod.id);
  assert.equal(r.phase, 'duel'); // hamı səs veribsə, gözləmə yoxdur
});

test('kamikadzenin dediyi adamı aparıcı işarələyir, vaxt məhdudiyyəti yoxdur', () => {
  const { r, ps, mod } = table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen', 'mafia', 'citizen']);
  act(r, ps, { 0: 1, 5: 1 });
  dawn(r); r.advance(); assert.equal(r.phase, 'revenge'); assert.equal(r.endsAt, null);
  r.tick(3e6); assert.equal(r.phase, 'revenge');
  assert.equal(r.view(mod.id).me.targets.length, 6);
  assert.throws(() => r.act(mod.id, ps[1].id)); assert.throws(() => r.act(ps[3].id, ps[0].id));
  r.act(ps[1].id, ps[0].id); r.act(mod.id, ps[4].id);
  assert.equal(r.view(mod.id).me.target, ps[4].id); assert.equal(r.view(ps[1].id).me.target, ps[4].id); assert.equal(r.view(ps[3].id).me.target, null);
  r.next(mod.id); assert.equal(ps[4].alive, false); assert.equal(ps[0].alive, true); assert.equal(r.event.took, ps[4].id);
  r.enter('night'); assert.throws(() => r.act(mod.id, ps[0].id)); // gecə aparıcı heç kimi seçmir
});

test('masanın qərarı ilə aparıcı özü oyundan çıxara bilir', () => {
  const start = () => table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen', 'mafia', 'citizen']);
  for (const go of [() => {}, (r, m) => r.openVote(m.id), (r, m, ps) => r.startDuel(m.id, [ps[0].id, ps[2].id]), (r, m, ps) => { r.startDuel(m.id, [ps[0].id, ps[2].id]); r.advance(); }]) {
    const { r, ps, mod } = start();
    assert.throws(() => r.expel(mod.id, ps[3].id)); // gecə olmaz
    r.enter('day'); go(r, mod, ps);
    assert.throws(() => r.expel(ps[0].id, ps[3].id));
    r.expel(mod.id, ps[3].id);
    assert.equal(ps[3].alive, false); assert.equal(r.phase, 'verdict'); assert.equal(r.event.out, ps[3].id); assert.ok(r.endsAt);
    assert.throws(() => r.expel(mod.id, ps[4].id)); // bir gündə bir nəfər
    r.advance(); assert.equal(r.phase, 'night');
  }
  const { r, ps, mod } = start();
  r.enter('day'); r.expel(mod.id, ps[1].id); r.advance(); assert.equal(r.phase, 'revenge'); // kamikadze yenə birini aparır
  r.act(mod.id, ps[0].id); r.advance(); r.advance();
  r.enter('day'); r.expel(mod.id, ps[5].id); r.advance(); assert.equal(r.winner, 'town');
});

test('gecə növbəlidir: əvvəl mafiya, sonra komissar; mafiyanın yazışmasını başqası oxumur', () => {
  const { r, ps } = table(['mafia', 'mafia', 'detective', 'citizen', 'citizen', 'citizen', 'citizen']);
  assert.throws(() => r.act(ps[2].id, ps[0].id)); assert.deepEqual(r.view(ps[2].id).me.targets, []);
  assert.equal(r.say(ps[0].id, 'P3-ü vuraq').ch, 'mafia');
  for (const i of [2, 3]) { assert.equal(r.canRead(ps[i], 'mafia'), false); assert.throws(() => r.say(ps[i].id, 'nə?')); }
  assert.ok(r.canRead(ps[1], 'mafia'));
  act(r, ps, { 0: 3, 1: 3 }); r.advance(); assert.equal(r.phase, 'police');
  assert.throws(() => r.act(ps[0].id, ps[4].id)); assert.equal(r.view(ps[2].id).me.targets.length, 6);
  r.act(ps[2].id, ps[0].id); r.advance();
  assert.deepEqual(new Set(r.event.deaths), new Set([ps[3].id, ps[0].id])); assert.equal(r.event.shot, ps[0].id);
  ps[2].alive = false; r.enter('night'); r.advance(); assert.equal(r.phase, 'dawn'); // komissar yoxdursa, növbəsi də yoxdur
  r.settings.reveal = false; r.enter('night'); r.advance(); assert.equal(r.phase, 'police'); // rollar gizlidirsə, öldüyü bilinmir
});

test('birinci gecə: heç kim vurulmur, hamı səs verir, duel, sonra mafiyanın gecəsi', () => {
  const r = new Room('ONE', { now: 0, random: seeded(9) }), mod = r.openMod('A'), ps = Array.from({ length: 7 }, (_, i) => r.add(`P${i}`, i));
  r.start(mod.id); r.advance(); r.next(mod.id);
  assert.equal(r.phase, 'ballot'); assert.equal(r.day, 1); assert.equal(r.duration, 60_000);
  assert.throws(() => r.act(ps[0].id, ps[1].id));
  for (const [a, b] of [[0, 1], [2, 1], [3, 1], [1, 5], [4, 6], [5, 6]]) r.vote(ps[a].id, ps[b].id);
  r.next(mod.id); assert.deepEqual(r.duel, [ps[1].id, ps[6].id]); // 3, 2 və 1 səs: sonuncu çıxmır
  r.next(mod.id); r.next(mod.id); assert.equal(r.phase, 'night'); assert.equal(r.day, 2);
});

test('kamikadze istədiyi an özünü partladır, oyun qaldığı yerdən davam edir', () => {
  const start = () => table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen', 'mafia', 'citizen', 'citizen']);
  const boom = (r, ps, t) => { r.blast(ps[1].id); assert.equal(r.phase, 'revenge'); assert.equal(ps[1].alive, false); r.act(ps[1].id, ps[t].id); r.advance(); assert.equal(r.event.self, true); r.advance(); };
  { const { r, ps, mod } = start(); // müzakirə: səslər qalır, ölənlərinki silinir
    r.enter('day'); r.vote(ps[0].id, ps[3].id); r.vote(ps[2].id, ps[4].id);
    assert.throws(() => r.blast(ps[0].id)); assert.throws(() => r.blast(mod.id));
    assert.equal(r.view(ps[1].id).me.blast, true); assert.equal(r.view(ps[0].id).me.blast, false);
    boom(r, ps, 3); assert.equal(r.phase, 'day'); assert.deepEqual(r.votes, { [ps[2].id]: ps[4].id }); assert.equal(ps[3].alive, false);
    assert.throws(() => r.blast(ps[1].id)); }
  { const { r, ps } = start(); // gecə: həmin gecə davam edir
    act(r, ps, { 0: 4, 5: 3 }); boom(r, ps, 5); assert.equal(r.phase, 'night'); assert.equal(r.day, 2); assert.deepEqual(r.actions, { [ps[0].id]: ps[4].id });
    dawn(r); assert.deepEqual(r.event.deaths, [ps[4].id]); }
  { const { r, ps } = start(); // komissarı aparsa, onun növbəsi bitir
    r.advance(); boom(r, ps, 2); assert.equal(r.phase, 'dawn'); }
  { const { r, ps, mod } = start(); r.enter('day'); r.startDuel(mod.id, [ps[1].id, ps[3].id]); boom(r, ps, 0); assert.equal(r.phase, 'night'); assert.equal(ps[3].alive, true); }
  { const { r, ps, mod } = start(); r.enter('day'); r.startDuel(mod.id, [ps[4].id, ps[3].id]); r.tick(20_000); boom(r, ps, 0); assert.equal(r.phase, 'duel'); assert.equal(r.endsAt - r.now, 15_000); }
  { const { r, ps, mod } = start(); r.enter('day'); r.openVote(mod.id); r.pause(mod.id); r.blast(ps[1].id); r.act(mod.id, ps[0].id); r.next(mod.id); r.next(mod.id); assert.equal(r.phase, 'ballot'); r.expel(mod.id, ps[5].id); r.advance(); assert.equal(r.winner, 'town'); }
});

test('komissar kamikadzeni vursa, o partlayır və birini aparır; “vətəndaşdır” yazılmır', () => {
  const { r, ps } = table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen', 'mafia', 'citizen']);
  act(r, ps, { 2: 1 }); dawn(r);
  assert.deepEqual(r.event, { kind: 'dawn', deaths: [ps[1].id], saved: false, shot: ps[1].id, mob: null, miss: false });
  assert.equal(ps[2].notes[0].boom, true); assert.equal(ps[2].notes[0].hit, true);
  r.advance(); assert.equal(r.phase, 'revenge'); assert.equal(r.avenger, ps[1].id);
  r.act(ps[1].id, ps[0].id); r.advance(); assert.equal(ps[0].alive, false); r.advance(); assert.equal(r.phase, 'day');
});

test('hamı duelə çıxıbsa, duel vaxtından əvvəl bitmir və qərar aparıcıya qalır', () => {
  const { r, ps, mod } = table(['mafia', 'doctor', 'detective', 'citizen', 'citizen']);
  r.enter('day'); ps.forEach((p, i) => r.vote(p.id, ps[(i + 1) % 5].id)); r.openVote(mod.id);
  assert.equal(r.duel.length, 5); r.tick(30_000); assert.equal(r.phase, 'duel'); r.tick(35_000); assert.equal(r.phase, 'verdict');
  assert.ok(r.event.tie); r.expel(mod.id, ps[0].id); assert.equal(ps[0].alive, false);
});

test('aparıcı fasilədə itsə, oyun bir dəqiqədən sonra özü davam edir', () => {
  const { r, mod } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  clock(r);
  r.tick(5000); r.pause(mod.id); r.setOnline(mod.id, false);
  r.tick(60_000); assert.ok(r.paused);
  r.tick(66_000); assert.equal(r.paused, null); assert.equal(r.phase, 'night'); assert.equal(r.endsAt - r.now, 30_000);
});

test('bərabərlikdən təkrarlanan duel fasilədə donub qalmır', () => {
  const { r, ps, mod } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  r.enter('day'); r.startDuel(mod.id, [ps[0].id, ps[1].id]); r.setOnline(mod.id, false); r.advance();
  r.setOnline(mod.id, true); r.pause(mod.id); r.startDuel(mod.id); assert.equal(r.paused, null); assert.ok(r.endsAt);
});

test('telefonu bir anlıq sönən mafiya növbəsini itirmir', () => {
  const { r, ps } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  clock(r);
  act(r, ps, { 2: 0, 3: 0, 4: 0 });
  r.tick(9000); r.setOnline(ps[0].id, false); r.tick(9250); assert.equal(r.endsAt, 35_000); // bir anlıqdır, heç nə dəyişmir
  r.setOnline(ps[0].id, true); r.tick(10_000); assert.equal(r.endsAt, 35_000);
  r.setOnline(ps[0].id, false); r.tick(14_000); assert.ok(r.paused.auto); r.pause(r.mod.id); r.tick(14_250); assert.ok(r.endsAt < 35_000); // aparıcı onsuz davam etdi
  r.setOnline(ps[0].id, true); assert.equal(r.endsAt, 35_000); // qayıtdı, vaxtı da qayıtdı
  r.act(ps[0].id, ps[2].id); r.tick(16_000); assert.ok(r.endsAt <= 18_500);
});

test('“Yenidən oyna” telefonu sönük olanı masadan silmir', () => {
  const { r, ps, mod } = table(['mafia', 'citizen', 'citizen', 'detective', 'citizen']);
  r.enter('day'); r.expel(mod.id, ps[0].id); r.setOnline(ps[3].id, false); r.advance(); assert.equal(r.phase, 'end');
  r.tick(900_000); r.again(mod.id);
  assert.equal(r.players.length, 5); assert.equal(r.get(ps[3].id).offlineAt, 900_000); // 5 dəqiqəlik lobbi vaxtı indi başlayır
});

test('gizli yazılan mesaj mərhələ dəyişsə hamıya getmir', () => {
  const { r, ps } = table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen']);
  assert.equal(r.say(ps[0].id, 'salam', 'mafia').ch, 'mafia');
  r.blast(ps[1].id);
  assert.throws(() => r.say(ps[0].id, 'bunu vuraq', 'mafia'), { code: 'moved' });
  assert.equal(r.say(ps[0].id, 'salam', 'all').ch, 'all');
});

test('zəng gələndə oyunçu çıxarılmır: hamı adını görür, vaxt dayanır, qayıdanda davam edir', () => {
  const { r, ps, mod } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  clock(r);
  r.tick(5000); r.setAway(ps[2].id, true); r.tick(7000); assert.equal(r.paused, null); assert.deepEqual(r.view(ps[0].id).away, []);
  r.tick(8000); assert.ok(r.view(ps[0].id).waiting); assert.deepEqual(r.view(ps[0].id).away, [ps[2].id]);
  r.tick(300_000); assert.equal(r.phase, 'night'); assert.ok(ps[2].alive && !ps[2].bot);
  r.setAway(ps[2].id, false); assert.equal(r.paused, null); assert.equal(r.endsAt - r.now, 27_000); assert.deepEqual(r.view(ps[0].id).away, []);
  // Aparıcı gözləmək istəmir
  r.setOnline(ps[3].id, false); r.tick(304_000); assert.ok(r.paused); r.pause(mod.id); r.tick(306_000); assert.equal(r.paused, null);
  // Ölən və bot heç kimi gözlətmir
  r.enter('day'); r.expel(mod.id, ps[2].id); r.setAway(ps[2].id, true); r.advance(); r.tick(320_000); assert.equal(r.paused, null);
});

test('aparıcı öz fasiləsini verəndə qayıdan oyunçu onu pozmur', () => {
  const { r, ps, mod } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  clock(r);
  r.pause(mod.id); r.setAway(ps[2].id, true); r.tick(9000); r.setAway(ps[2].id, false); assert.ok(r.paused);
});

test('izləyici yalnız hamının gördüyünü görür, yeni oyunda masaya oturur', () => {
  const { r, ps, mod } = table(['mafia', 'citizen', 'detective', 'citizen', 'citizen']);
  const w = r.watch('Gec gələn', 'f'), v = r.view(w.id);
  assert.ok(v.me.watch); assert.ok(v.players.every((p) => p.role === null)); assert.deepEqual(v.me.targets, []); assert.deepEqual(v.me.pack, {});
  assert.throws(() => r.vote(w.id, ps[0].id)); assert.throws(() => r.act(w.id, ps[0].id)); assert.throws(() => r.say(w.id, 'salam')); assert.throws(() => r.blast(w.id));
  assert.equal(r.canRead(w, 'ghost'), false); assert.equal(r.canRead(w, 'mafia'), false);
  r.enter('day'); r.expel(mod.id, ps[0].id); r.advance(); assert.equal(r.phase, 'end');
  r.again(mod.id); assert.equal(r.players.length, 6); assert.equal(r.watchers.length, 0);
  assert.equal(r.get(w.id).token, w.token); assert.equal(r.view(w.id).me.watch, false);
});

test('gedişat oyun bitənə qədər gizlidir, sonda gecə seçimlərini də göstərir', () => {
  const { r, ps } = table(['mafia', 'citizen', 'detective', 'citizen', 'citizen']);
  act(r, ps, { 0: 1, 1: 3, 2: 0 }); dawn(r); assert.equal(r.view(ps[1].id).history, null);
  r.advance(); assert.equal(r.phase, 'end');
  const [n] = r.view(ps[1].id).history; assert.deepEqual(n.moves, [[ps[0].id, ps[1].id], [ps[2].id, ps[0].id]]); assert.equal(n.shot, ps[0].id);
});

test('4, 3 və 3 səs: üçü də duelə çıxır', () => {
  const { r, ps, mod } = table(['mafia', 'mafia', 'detective', ...Array(7).fill('citizen')]);
  r.enter('day'); [1, 0, 0, 0, 0, 1, 1, 2, 2, 2].forEach((t, i) => r.vote(ps[i].id, ps[t].id)); r.openVote(mod.id);
  assert.equal(r.phase, 'duel'); assert.deepEqual(new Set(r.duel), new Set([0, 1, 2].map((i) => ps[i].id)));
});

test('mafiya gecəsində vətəndaş və kamikadze heç kimi seçə bilmir, gecə onları gözləmir', () => {
  const { r, ps } = table(['mafia', 'citizen', 'kamikaze', 'detective', 'citizen']);
  clock(r);
  for (const i of [1, 2]) { assert.throws(() => r.act(ps[i].id, ps[0].id), { code: 'phase' }); assert.deepEqual(r.view(ps[i].id).me.targets, []); }
  r.act(ps[0].id, ps[1].id); r.tick(20_000); assert.ok(r.endsAt - r.now <= 2500);
});

test('komissar vətəndaşı vuranda vətəndaş qalır, qəzet səhvi yazır, ad çəkmir', () => {
  const { r, ps } = table(['mafia', 'citizen', 'detective', 'citizen', 'citizen']);
  act(r, ps, { 2: 1 }); dawn(r);
  assert.ok(ps[1].alive); const e = r.view(ps[3].id).event; assert.equal(e.miss, true); assert.deepEqual(e.deaths, []); assert.ok(!JSON.stringify(e).includes(ps[1].id));
});

test('aparıcı istənilən vaxt müzakirəsiz mafiya gecəsinə keçir', () => {
  const { r, ps, mod } = table(['mafia', 'kamikaze', 'detective', 'citizen', 'citizen', 'citizen', 'citizen']);
  dawn(r); const d = r.day; r.toNight(mod.id); assert.equal(r.phase, 'night'); assert.equal(r.day, d + 1); // səhər qəzetindən birbaşa
  r.act(ps[0].id, ps[1].id); dawn(r); r.toNight(mod.id); assert.equal(r.phase, 'revenge'); // kamikadze əvvəl partlayır
  assert.throws(() => r.toNight(mod.id), { code: 'phase' });
  r.advance(); assert.equal(r.phase, 'verdict'); r.toNight(mod.id); assert.equal(r.phase, 'night');
  r.advance(); r.act(ps[2].id, ps[0].id); dawn(r); r.toNight(mod.id); assert.equal(r.phase, 'end'); // qələbə itmir
});

test('kartlardan sonra birbaşa mafiya gecəsi olar, sonrakı səsvermə “birinci gecə” sayılmır', () => {
  const r = new Room('TEST', { random: seeded(3) }), mod = r.openMod('A');
  for (let i = 0; i < 7; i++) r.add(`O${i}`, undefined, false, 'm');
  r.start(mod.id); r.advance(); assert.equal(r.phase, 'wait');
  r.toNight(mod.id); assert.equal(r.phase, 'night'); assert.equal(r.day, 1);
  dawn(r); r.advance(); assert.equal(r.phase, 'day'); r.openVote(mod.id); if (r.phase === 'ballot') assert.equal(r.view(mod.id).first, false);
});

test('gecə saniyə getmir: aparıcı mafiyanın, sonra komissarın seçimini özü təsdiqləyir', () => {
  const { r, ps, mod } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen', 'citizen']);
  assert.equal(r.endsAt, null); r.act(ps[0].id, ps[2].id); r.tick(600_000); assert.equal(r.phase, 'night');
  r.setAway(ps[3].id, true); r.tick(610_000); assert.equal(r.paused, null); assert.deepEqual(r.view(mod.id).away, [ps[3].id]); // zəng gələn görünür
  r.act(ps[0].id, ps[4].id); r.next(mod.id); assert.equal(r.phase, 'police'); assert.equal(r.endsAt, null); // təsdiqə qədər fikrini dəyişə bilər
  r.act(ps[1].id, ps[0].id); r.tick(1_200_000); assert.equal(r.phase, 'police');
  r.next(mod.id); assert.equal(r.phase, 'dawn'); assert.ok(!ps[4].alive && !ps[0].alive && ps[2].alive);
});

test('gecədə aparıcının bağlantısı itsə, oyun bir dəqiqədən sonra davam edir', () => {
  const { r, mod } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  r.tick(5000); r.setOnline(mod.id, false); r.tick(60_000); assert.equal(r.phase, 'night');
  r.tick(66_000); assert.equal(r.phase, 'police'); assert.ok(r.endsAt);
});

test('qəzet mafiyanın kimi vurduğunu bilir, rollar gizlidirsə demir', () => {
  const { r, ps } = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']);
  act(r, ps, { 0: 1 }); dawn(r); assert.equal(r.view(ps[2].id).event.mob, ps[1].id);
  const b = table(['mafia', 'detective', 'citizen', 'citizen', 'citizen']); b.r.settings.reveal = false;
  act(b.r, b.ps, { 0: 1 }); dawn(b.r); assert.equal(b.r.view(b.ps[2].id).event.mob, null);
});
