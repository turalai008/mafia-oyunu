// Otağın bütün oyun məntiqi. Şəbəkədən xəbərsizdir: vaxt `tick(now)` ilə verilir,
// ona görə testlərdə saniyələri gözləmək lazım gəlmir.
import { randomBytes, randomInt } from 'node:crypto';
import { ROLES, teamOf, buildDeck, minPlayers, LIMITS, DEFAULT_ROLES, MAX_PLAYERS } from './roles.js';
import * as bots from './bots.js';

export const AVATARS = 12;
export const MUSIC = ['theme', 'noir', 'waltz', 'clock', 'oud'];
const TEMPO = { fast: 0.6, classic: 1, long: 1.7 };
const BASE = { reveal: 10, wait: 0, revenge: 20, night: 35, police: 25, dawn: 10, day: 0, ballot: 60, duel: 35, verdict: 12 }; // 0: aparıcını gözləyir
const SCALED = new Set(['night', 'police', 'duel']); // səsvermə həmişə 60 saniyədir
const BLAST = ['wait', 'night', 'police', 'day', 'ballot', 'duel']; // kamikadze özünü nə vaxt partlada bilər
const WAITS = ['night', 'police', 'ballot', 'duel', 'revenge']; // itən oyunçunu gözləyən mərhələlər
const NIGHT_MIN = 10_000; // gecə çox tez bitib rolları ələ verməsin
const ALONE = { day: 300_000 }, ALONE_MIN = 60_000, AWAY = 3000, DEMO = { lobby: 5_000, wait: 5_000, marks: 20_000, day: 35_000 }; // aparıcı oflayndırsa, oyun nə qədər gözləyir; AWAY: ekrandan nə qədər sonra “oyunda yoxdur” sayılır

export class GameError extends Error {
  constructor(code) { super(code); this.code = code; }
}
const fail = (code) => { throw new GameError(code); };

export class Room {
  constructor(code, { now = Date.now(), random = () => randomInt(2 ** 32) / 2 ** 32 } = {}) {
    this.code = code;
    this.random = random;
    this.now = now;
    this.players = [];
    this.watchers = []; // gec gələnlər: baxır, növbəti oyunda masaya oturur
    this.mod = null; // aparıcı: oynamır, hər şeyi görür
    this.images = new Map(); // 'p-<id>' və ya 'r-<rol>' → { buf, rev }
    this.settings = { tempo: 'classic', reveal: true, roles: { ...DEFAULT_ROLES }, citizens: null, music: 'theme' }; // citizens: null → qalan yerlərin hamısı
    this.chat = [];
    this.seq = 0;
    this.version = 0;
    this.reset();
  }

  reset() {
    this.phase = 'lobby';
    this.day = 0;
    this.endsAt = null;
    this.duration = 0;
    this.actions = {};
    this.votes = {};
    this.marks = {}; // canlı müzakirədə aparıcının yazdığı şübhə xalları
    this.duel = null;
    this.called = null; // səsvermədə duelə çıxanların neçə səs aldığı
    this.event = null;
    this.winner = null;
    this.avengers = []; // növbə ilə hədəf seçəcək kamikadzelər
    this.after = null; // elandan sonra gələn mərhələ
    this.held = null; // partlayışla yarımçıq qalan mərhələ
    this.blasted = null; // özü özünü partladan kamikadze
    this.paused = null;
    this.history = [];
    this.draft = null; // aparıcının hələ paylamadığı bölgü
    for (const p of this.players) this.clean(p);
  }

  // Server yenidən başlayıb: oyun saxlanmış surətdən davam edir. Hamı qayıdana qədər vaxt dayanır.
  restore(data, now) {
    const gap = now - data.now;
    Object.assign(this, data, { now, restored: true });
    for (const k of ['endsAt', 'startedAt', 'full']) if (this[k]) this[k] += gap;
    if (this.paused) this.paused.at += gap;
    for (const p of this.players) if (p.wake) p.wake += gap;
    for (const p of this.members) Object.assign(p, { online: false, hidden: false, offlineAt: now, uploads: 0 }, p.watch ? null : { goneAt: now - AWAY });
    if (this.endsAt !== null && !this.paused && this.missing.length) { this.pauseAt(); this.paused.auto = true; }
    this.touch();
  }

  clean(p) {
    Object.assign(p, { role: null, alive: true, notes: [], lastTarget: null, selfHealed: false, hunches: [], mind: null });
  }

  touch() { this.version++; }
  pick(list) { return list[Math.floor(this.random() * list.length)]; }
  get members() { return [this.mod, ...this.humans, ...this.watchers].filter(Boolean); }
  isMod(id) { return !!this.mod && this.mod.id === id; }
  get(id) { return this.players.find((p) => p.id === id); }
  get alive() { return this.players.filter((p) => p.alive); }
  get humans() { return this.players.filter((p) => !p.bot); }
  // Gecə iki növbədir: əvvəl mafiya (və qalanlar), sonra komissar.
  // Vətəndaş və kamikadze gecə heç kimi seçmir, səhəri gözləyir.
  acts(p) { return p.alive && (this.phase === 'night' ? p.role !== 'detective' && !!ROLES[p.role].action : this.phase === 'police' && p.role === 'detective'); }
  // Ölmüş komissarın növbəsi yalnız rollar gizlidirsə saxlanır ki, öldüyü bilinməsin.
  get policed() { return this.players.some((p) => p.role === 'detective' && (p.alive || !this.settings.reveal)); }
  // Duelə çıxanlar səs vermir.
  mayVote(p) { return p.alive && (this.phase !== 'duel' || !this.duel.includes(p.id)); }
  get avenger() { return this.avengers[0] ?? null; }
  get playing() { return !['lobby', 'end'].includes(this.phase); }

  // ── Demo ─────────────────────────────────────────────────────
  // 'mod': istifadəçi aparıcıdır, masada botlar oturur. 'player': istifadəçi oynayır, aparıcını kompüter əvəz edir.
  openDemo(as, name, sex) {
    this.demo = as;
    this.settings.tempo = 'fast';
    const mod = this.openMod(as === 'mod' ? name : 'Aparıcı');
    const me = as === 'mod' ? mod : this.add(cleanText(name, 16) || 'Siz', undefined, false, sex);
    if (as === 'player') mod.online = false;
    for (let i = as === 'mod' ? 7 : 6; i > 0; i--) this.addBot(mod.id);
    this.startedAt = this.now;
    return me;
  }
  autoHost(now) {
    const t = now - this.startedAt;
    if (this.phase === 'lobby' && t > DEMO.lobby) this.start(this.mod.id);
    else if (this.phase === 'wait' && t > DEMO.wait) this.advance();
    else if (this.phase === 'day') {
      if (t > DEMO.marks && !Object.keys(this.marks).length) { const [a, b] = bots.duelists(this); this.marks = { [a]: 3, [b]: 2 }; this.touch(); }
      if (t > DEMO.day) this.openVote(this.mod.id);
    }
  }

  // ── İzləyicilər ──────────────────────────────────────────────
  watch(name, sex) {
    if (this.phase === 'lobby') fail('phase');
    if (this.watchers.length >= MAX_PLAYERS) fail('full');
    name = cleanText(name, 16);
    if (!name) fail('name');
    const w = { id: randomBytes(4).toString('hex'), token: randomBytes(18).toString('base64url'), name, sex, watch: true, role: null, alive: false, notes: [], online: true, offlineAt: null };
    this.watchers.push(w);
    this.touch();
    return w;
  }
  // Yeni oyunda izləyicilər öz yeri və açarı ilə oyunçu olur.
  seatWatchers() {
    const list = this.watchers.filter((w) => w.online);
    this.watchers = [];
    for (const w of list) {
      if (this.players.length >= MAX_PLAYERS) { this.watchers.push(w); continue; }
      const p = this.add(w.name, undefined, false, w.sex);
      p.id = w.id; p.token = w.token;
    }
    this.redraft();
  }

  // ── Ekrandan uzaqlaşanlar (zəng gəldi, telefon söndü) ────────
  // Oyunçu çıxarılmır: hamı adını görür və vaxtlı mərhələ onu gözləyir. Aparıcı onsuz da davam edə bilər.
  setAway(id, away) {
    const p = this.isMod(id) ? this.mod : this.get(id);
    if (!p) return;
    p.hidden = !!away;
    this.track(p);
  }
  track(p) {
    if (p.bot || (p.online && !p.hidden)) {
      const was = p.goneAt != null;
      p.goneAt = null; p.excused = false;
      if (was && this.paused?.auto && !this.missing.length) this.resume();
      // Onsuz tələsdik, amma qayıtdı və hələ seçim etməyib: mərhələnin öz vaxtı geri qayıdır.
      if (was && this.full && this.endsAt && this.pending(p)) { this.endsAt = this.full; this.full = null; }
      if (was) this.touch();
    } else p.goneAt ??= this.now;
  }
  gone(p) { return !!p && !p.bot && p.goneAt != null && this.now - p.goneAt >= AWAY; }
  get missing() { return this.playing ? this.alive.filter((p) => this.gone(p) && !p.excused) : []; }
  excuse() { for (const p of this.missing) p.excused = true; }

  // ── Oyunçular ────────────────────────────────────────────────
  freeAvatar(wanted) {
    const used = new Set(this.players.map((p) => p.avatar));
    if (Number.isInteger(wanted) && wanted >= 0 && wanted < AVATARS && !used.has(wanted)) return wanted;
    const all = [...Array(AVATARS).keys()], free = all.filter((i) => !used.has(i));
    return this.pick(free.length ? free : all);
  }

  openMod(name) {
    this.mod = { id: randomBytes(4).toString('hex'), token: randomBytes(18).toString('base64url'), name: cleanText(name, 16) || 'Aparıcı', online: true, offlineAt: null };
    this.touch();
    return this.mod;
  }

  setImage(key, buf) {
    this.images.set(key, { buf, rev: (this.images.get(key)?.rev ?? 0) + 1 });
    this.touch();
  }
  image(key) {
    const i = this.images.get(key);
    return i ? `/img/${this.code}/${key}-${i.rev}.jpg` : null;
  }

  add(name, avatar, bot = false, sex = null) {
    if (this.phase !== 'lobby') fail('started');
    if (this.players.length >= MAX_PLAYERS) fail('full');
    name = cleanText(name, 16);
    if (!name) fail('name');
    const taken = new Set(this.players.map((p) => p.name.toLocaleLowerCase('az')));
    let unique = name;
    for (let i = 2; taken.has(unique.toLocaleLowerCase('az')); i++) unique = `${name.slice(0, 13)} ${i}`;
    if (sex !== 'f' && sex !== 'm') sex = null;
    // Şəkil çəkməyənə də cinsiyyətinə uyğun hazır sifət düşür.
    if (sex && avatar === undefined) {
      const used = new Set(this.players.map((p) => p.avatar));
      avatar = this.pick([...Array(AVATARS).keys()].filter((a) => !used.has(a) && bots.sexOf(a) === sex));
    }
    const p = {
      id: randomBytes(4).toString('hex'), token: randomBytes(18).toString('base64url'),
      name: unique, avatar: this.freeAvatar(avatar), bot, sex: sex ?? bots.sexOf(avatar), online: true, offlineAt: null,
    };
    this.clean(p);
    this.players.push(p);
    this.redraft();
    this.touch();
    return p;
  }

  setOnline(id, online) {
    const p = this.isMod(id) ? this.mod : this.get(id) ?? this.watchers.find((w) => w.id === id);
    if (!p) return;
    p.online = online; p.hidden = false;
    p.offlineAt = online ? null : this.now;
    if (!p.watch) this.track(p);
    this.touch();
  }
  // Brauzerini dəyişən oyunçu üçün yeni açar: köhnə səhifə yeri geri ala bilməsin.
  reseat(id) {
    const p = this.get(id);
    if (!p || p.bot) fail('bad');
    p.token = randomBytes(18).toString('base64url');
    return p;
  }

  remove(id) {
    if (this.watchers.some((w) => w.id === id)) { this.watchers = this.watchers.filter((w) => w.id !== id); return this.touch(); }
    const p = this.get(id);
    if (!p) return;
    if (this.playing) {
      // Oyun gedərkən çıxan oyunçunun yerinə bot keçir ki, balans pozulmasın.
      p.bot = true; p.online = true; p.offlineAt = null; this.track(p);
      p.token = randomBytes(18).toString('base64url');
      bots.schedule(this, p);
    } else {
      this.players = this.players.filter((x) => x !== p);
      this.images.delete(`p-${id}`);
      this.redraft();
    }
    this.touch();
  }

  requireHost(id) { if (!this.isMod(id)) fail('host'); }

  addBot(by) {
    this.requireHost(by);
    const used = new Set(this.players.map((p) => p.name));
    if (this.players.length >= MAX_PLAYERS) fail('full');
    const avatar = this.freeAvatar();
    const names = bots.namesFor(avatar);
    return this.add(this.pick(names.filter((n) => !used.has(n))) ?? names[0], avatar, true);
  }

  kick(by, id) {
    this.requireHost(by);
    if (this.phase !== 'lobby') fail('phase');
    if (!this.get(id)) fail('target');
    this.remove(id);
  }

  configure(by, patch) {
    this.requireHost(by);
    if (this.phase !== 'lobby') fail('phase');
    if (Object.hasOwn(TEMPO, patch?.tempo)) this.settings.tempo = patch.tempo;
    if (typeof patch?.reveal === 'boolean') this.settings.reveal = patch.reveal;
    for (const [r, max] of Object.entries(LIMITS)) {
      const n = patch?.roles?.[r];
      if (Number.isInteger(n) && n >= 0 && n <= max) this.settings.roles[r] = n;
    }
    const { mafia, don } = this.settings.roles;
    if (mafia + don < 1) this.settings.roles.mafia = 1; // mafiyasız oyun olmur
    if (MUSIC.includes(patch?.music)) this.settings.music = patch.music;
    if (patch?.citizens === null || Number.isInteger(patch?.citizens)) this.settings.citizens = patch.citizens;
    // Sayı əllə seçilibsə, dəst oynana bilən ölçüdə qalır: mafiya artanda vətəndaş da lazım olan qədər artır.
    if (this.settings.citizens !== null) {
      const special = this.special;
      this.settings.citizens = Math.max(minPlayers(this.settings.roles) - special, Math.min(MAX_PLAYERS - special, this.settings.citizens));
    }
    if (patch?.roles || patch?.citizens !== undefined) this.redraft();
    this.touch();
  }

  setAvatar(id, avatar) {
    if (this.phase !== 'lobby') fail('phase');
    if (!Number.isInteger(avatar) || avatar < 0 || avatar >= AVATARS) fail('bad');
    if (this.players.some((p) => p.avatar === avatar && p.id !== id)) fail('avatar');
    this.get(id).avatar = avatar;
    this.touch();
  }

  // ── Mərhələlər ───────────────────────────────────────────────
  enter(phase) {
    this.phase = phase;
    const k = SCALED.has(phase) ? TEMPO[this.settings.tempo] : 1;
    this.duration = (BASE[phase] ?? 0) * k * 1000;
    this.startedAt = this.now;
    this.full = null; // tələsməzdən əvvəlki bitmə vaxtı
    // Bərabərlikdə aparıcı qərar verir: dueli təkrarlasın, ya davam etsin.
    if (phase === 'verdict' && this.event.tie && this.mod?.online) this.duration = 0;
    // Kamikadze hədəfini səslə də deyə bilər: aparıcı işarələyib təsdiqləyənə qədər vaxt getmir.
    if (phase === 'revenge' && this.mod?.online) this.duration = 0;
    if (phase === 'verdict' && this.event.kind === 'revenge' && (this.event.took || this.event.self)) this.duration += 4000; // bomba 3-2-1 sayır, qəzeti oxumağa da vaxt qalsın
    // Gecəni aparıcı aparır: “gözünü aç, seç, gözünü yum” deyib özü təsdiqləyir, saniyə getmir. O yoxdursa, vaxtla gedir.
    if (['night', 'police'].includes(phase) && this.mod?.online && this.demo !== 'player') this.duration = 0;
    if (phase === 'dawn') this.duration += this.event.deaths.length * 2500; // gülləbaran bitsin, qəzet də oxunsun
    this.endsAt = this.duration ? this.now + this.duration : null;
    if (phase === 'night') { this.actions = {}; this.day++; }
    if (phase === 'day') { this.marks = {}; this.duel = null; this.called = null; }
    if (phase === 'day' || phase === 'duel') this.votes = {}; // müzakirədə verilən səs səsvermədə də sayılır
    for (const p of this.players) if (p.bot) bots.schedule(this, p);
    this.touch();
  }

  hurry(ms) {
    const at = this.now + ms;
    if (this.endsAt && at < this.endsAt) { this.full ??= this.endsAt; this.endsAt = at; this.touch(); }
  }

  get special() { return Object.values(this.settings.roles).reduce((a, b) => a + b, 0); }
  get cards() { return this.settings.citizens === null ? null : this.special + this.settings.citizens; }
  // Vətəndaş sayı əllə seçilibsə, kart sayı oyunçu sayına bərabər olmalıdır.
  get ready() { return this.cards === null ? this.players.length >= minPlayers(this.settings.roles) : this.players.length === this.cards; }
  // Kartların təsadüfi bölgüsü: { oyunçu: rol }.
  draw() {
    const deck = buildDeck(this.players.length, this.settings.roles);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return Object.fromEntries(this.players.map((p, i) => [p.id, deck[i]]));
  }
  // Aparıcı bölgünü əvvəlcədən görür və istədiyi qədər qarışdırır. Oyunçular heç nə görmür.
  // Kartlar artıq paylanıbsa, gecə başlayana qədər geri yığıb yenidən qarışdırmaq olur.
  shuffle(by) {
    this.requireHost(by);
    if (this.phase !== 'lobby' && this.phase !== 'wait') fail('phase');
    if (!this.ready) fail('few');
    if (this.phase === 'wait') this.reset();
    this.draft = this.draw();
    this.touch();
  }
  // Masa və ya kart sayları dəyişəndə köhnə bölgü yaramır.
  redraft() {
    if (this.draft) this.draft = this.ready ? this.draw() : null;
  }

  start(by) {
    this.requireHost(by);
    if (this.phase !== 'lobby') fail('phase');
    if (!this.ready) fail('few');
    const roles = this.draft ?? this.draw();
    this.reset();
    for (const p of this.players) p.role = roles[p.id];
    this.chat = [];
    this.enter('reveal');
  }

  again(by) {
    this.requireHost(by);
    if (this.phase !== 'end') fail('phase');
    // Tez ölüb telefonunu söndürənlər də masada qalır: qayıtmasalar, 5 dəqiqədən sonra yer boşalır.
    for (const p of this.players) if (!p.bot && !p.online) p.offlineAt = this.now;
    this.reset();
    this.seatWatchers();
    this.touch();
  }

  // ── Aparıcının pultu ─────────────────────────────────────────
  next(by, from = this.phase) {
    this.requireHost(by);
    if (!this.playing) fail('phase');
    if (from !== this.phase) return; // düymə taymerlə eyni anda basılıbsa, mərhələ atlanmasın
    this.paused = null;
    this.advance();
  }

  // Aparıcı istənilən vaxt müzakirəsiz mafiya gecəsinə keçir. Müzakirəni, səsverməni və ya dueli yarımçıq saxlayıb gecəyə keçə bilər: həmin gün heç kim getmir.
  toNight(by, from = this.phase) {
    this.requireHost(by);
    if (from !== this.phase) return;
    if (!['wait', 'dawn', 'day', 'ballot', 'duel', 'verdict'].includes(this.phase)) fail('phase');
    this.paused = null;
    // Qəzetdən sonra əvvəlcə kamikadze və qələbə yoxlanılır, sonra gecə gəlir.
    if (['dawn', 'verdict'].includes(this.phase)) this.proceed('night'); else this.enter('night');
  }

  pause(by) {
    this.requireHost(by);
    if (!this.playing || (!this.endsAt && !this.paused)) fail('phase');
    if (this.paused) { if (this.paused.auto) this.excuse(); return this.resume(); } // “Onsuz davam et”
    this.pauseAt();
  }
  pauseAt() {
    this.paused = { at: this.now, left: Math.max(0, this.endsAt - this.now) };
    this.endsAt = null;
    this.touch();
  }
  resume() {
    const gap = this.now - this.paused.at;
    this.endsAt = this.now + this.paused.left;
    this.startedAt += gap;
    if (this.full) this.full += gap;
    for (const p of this.players) if (p.wake) p.wake += gap;
    this.paused = null;
    this.touch();
  }

  tick(now) {
    this.now = now;
    if (this.demo === 'player') this.autoHost(now);
    // Fasilə verən aparıcı itibsə, oyun onu bir dəqiqə gözləyib davam edir.
    if (this.paused && !this.mod?.online && now - Math.max(this.paused.at, this.mod?.offlineAt ?? 0) > ALONE_MIN) { if (this.paused.auto) this.excuse(); this.resume(); }
    // Kimsə ekrandan uzaqlaşıbsa, xəbər hamıya gedir və vaxt dayanır.
    const lost = [...this.missing, this.gone(this.mod) && this.mod].filter(Boolean).map((p) => p.id).join();
    if (lost !== (this.lost ?? '')) { this.lost = lost; this.touch(); }
    if (!this.paused && this.endsAt !== null && WAITS.includes(this.phase) && this.missing.length) { this.pauseAt(); this.paused.auto = true; }
    if (!this.playing || this.paused) return;
    // Aparıcının bağlantısı itibsə, oyun onu sonsuz gözləmir.
    if (this.endsAt === null && !this.mod?.online && now - Math.max(this.startedAt, this.mod?.offlineAt ?? 0) > (ALONE[this.phase] ?? ALONE_MIN)) {
      if (this.phase === 'day') return this.enter('ballot');
      return this.advance();
    }
    for (const p of this.players) if (p.bot) bots.run(this, p);
    this.checkEarly();
    if (this.endsAt !== null && now >= this.endsAt) this.advance();
  }

  here(p) { return !(p.goneAt != null && p.excused); } // yalnız aparıcının onsuz davam etdiyi adam sayılmır
  // Bu mərhələdə hələ sözünü deməyib
  pending(p) {
    if (['night', 'police'].includes(this.phase)) return this.acts(p) && !this.actions[p.id];
    return ['ballot', 'duel'].includes(this.phase) && this.mayVote(p) && !this.votes[p.id];
  }
  checkEarly() {
    const present = this.alive.filter((p) => this.here(p));
    if (this.phase === 'night') {
      if (present.filter((p) => this.acts(p)).every((p) => this.actions[p.id])) this.hurry(Math.max(2500, this.startedAt + NIGHT_MIN - this.now));
    } else if (this.phase === 'police') {
      const p = this.alive.find((x) => x.role === 'detective');
      if (p && this.actions[p.id]) this.hurry(2500);
    } else if (this.phase === 'ballot' || this.phase === 'duel') {
      const voters = present.filter((p) => this.mayVote(p));
      if (voters.length && voters.every((p) => this.votes[p.id])) this.hurry(3000);
    } else if (this.phase === 'revenge') {
      if (this.actions[this.avenger]) this.hurry(2000);
    }
  }

  advance() {
    switch (this.phase) {
      case 'reveal': return this.enter('wait');
      case 'wait': this.day = 1; this.votes = {}; return this.enter('ballot'); // birinci gecə hamı şübhələndiyini seçir, heç kim vurulmur
      case 'night': if (this.policed) return this.enter('police'); // falls through
      case 'police': this.resolveNight(); return this.enter('dawn');
      case 'dawn': return this.proceed('day');
      case 'day': return this.enter('night'); // duelsiz gün
      case 'ballot': return this.resolveBallot();
      case 'duel': this.resolveVote(); return this.enter('verdict');
      case 'verdict': return this.proceed(this.event.kind === 'revenge' ? this.after : 'night');
      case 'revenge': this.resolveRevenge(); return this.enter('verdict');
    }
  }

  // Ölən kamikadze varsa, əvvəl o hədəfini seçir, oyunun bitib-bitmədiyi sonra yoxlanır.
  proceed(phase) {
    this.after = phase;
    if (this.avenger && this.alive.length) { this.actions = {}; return this.enter('revenge'); }
    this.avengers = [];
    return this.finish() || (phase === 'held' ? this.goBack() : this.enter(phase));
  }

  // Kamikadze istədiyi an özünü partladır: hədəfini seçir, elandan sonra oyun qaldığı yerdən davam edir.
  blast(id) {
    const p = this.get(id);
    if (!BLAST.includes(this.phase) || !p?.alive) fail('phase');
    if (p.role !== 'kamikaze') fail('target');
    const { phase, actions, votes, marks, duel, called } = this;
    this.held = { phase, actions, votes, marks, duel, called, left: this.paused?.left ?? (this.endsAt === null ? null : this.endsAt - this.now) };
    this.paused = null;
    p.alive = false;
    this.blasted = id;
    this.avengers = [id];
    this.proceed('held');
  }
  goBack() {
    const { phase, left, ...rest } = this.held;
    this.held = null;
    const live = (map) => Object.fromEntries(Object.entries(map).filter(([a, b]) => this.get(a)?.alive && (typeof b !== 'string' || this.get(b)?.alive)));
    if (phase === 'duel' && rest.duel.some((id) => !this.get(id).alive)) return this.enter('night'); // duelistlərdən biri getdi, duel bitdi
    if (phase === 'night') this.day--; // eyni gecə davam edir
    this.enter(phase);
    Object.assign(this, rest, { actions: live(rest.actions), votes: live(rest.votes), marks: live(rest.marks) });
    if (left !== null && this.duration) this.endsAt = this.now + Math.min(this.duration, Math.max(10_000, left));
    if (phase === 'police' && !this.policed) this.advance(); // komissarı özü ilə apardı
  }

  // ── Gecə ─────────────────────────────────────────────────────
  canTarget(p, t) {
    if (!t?.alive) return false;
    switch (ROLES[p.role].action) {
      case 'heal': return t.id !== p.lastTarget && !(t === p && p.selfHealed);
      case 'block': case 'guard': return t !== p && t.id !== p.lastTarget;
      default: return t !== p;
    }
  }

  act(id, targetId) {
    const p = this.get(id);
    if (this.phase === 'revenge' && (id === this.avenger || this.isMod(id))) {
      if (!this.get(targetId)?.alive) fail('target');
      this.actions[this.avenger] = targetId;
      return this.touch();
    }
    if (!p || !this.acts(p)) fail('phase');
    if (!this.canTarget(p, this.get(targetId))) fail('target');
    this.actions[id] = targetId;
    this.touch();
  }

  resolveNight() {
    const acts = { ...this.actions };
    const by = (role) => this.players.find((p) => p.alive && p.role === role);
    const note = (p, n) => p.notes.push({ night: this.day, ...n });

    const singer = by('singer');
    if (singer && acts[singer.id]) {
      const t = this.get(acts[singer.id]);
      // Vətəndaşın işə yarayan gecə hərəkəti yoxdur; ona da eyni qeyd gedir.
      delete acts[t.id];
      note(t, { kind: 'blocked' });
    }

    const attacked = new Set();
    const tally = {};
    let don = null;
    for (const p of this.alive) {
      if (teamOf(p.role) !== 'mafia' || !acts[p.id]) continue;
      tally[acts[p.id]] = (tally[acts[p.id]] ?? 0) + 1;
      if (p.role === 'don') don = acts[p.id];
    }
    const top = leaders(tally);
    const prey = top.length ? (top.includes(don) ? don : this.pick(top)) : null;
    if (prey) attacked.add(prey);
    const maniac = by('maniac');
    if (maniac && acts[maniac.id]) attacked.add(acts[maniac.id]);

    const doctor = by('doctor');
    const healed = doctor && acts[doctor.id];
    const guard = by('bodyguard');
    const guarded = guard && acts[guard.id];

    const dead = new Set();
    let saved = false, mob = null; // mob: mafiyanın gülləsinə tuş gələn
    for (const id of attacked) {
      let victim = id;
      if (victim === healed) { saved = true; continue; }
      if (victim === guarded) victim = guard.id;
      if (victim === healed) { saved = true; continue; }
      dead.add(victim);
      if (id === prey) mob = victim;
    }
    // Komissarın gülləsi cinayətkarı aparır. Kamikadzeyə dəysə, o partlayır və birini özü ilə aparır. Qalanlar oyunda qalır.
    const detective = by('detective');
    let shot = null, miss = false;
    if (detective && acts[detective.id]) {
      const t = this.get(acts[detective.id]), guilty = teamOf(t.role) !== 'town', boom = t.role === 'kamikaze', falls = guilty || boom;
      if (falls && t.id === healed) saved = true;
      else if (falls) { shot = t.id; dead.add(t.id); }
      miss = !falls;
      note(detective, { kind: 'check', target: t.id, guilty, boom, hit: !!shot });
    }
    if (doctor && healed) note(doctor, { kind: 'heal', target: healed, saved });

    for (const p of this.alive) {
      const target = this.actions[p.id] ?? null;
      if (p.role === 'doctor' && target === p.id) p.selfHealed = true;
      p.lastTarget = target;
    }
    for (const id of dead) this.get(id).alive = false;
    this.avengers = [...dead].filter((id) => this.get(id).role === 'kamikaze');
    // Rollar gizli saxlanırsa, kimin gülləsi olduğu da deyilmir.
    this.event = { kind: 'dawn', deaths: [...dead], saved, shot: this.settings.reveal ? shot : null, mob: this.settings.reveal ? mob : null, miss };
    // Oyunun sonunda göstərilən gedişat: gecə kim kimi seçmişdi
    const moves = this.players.filter((p) => this.actions[p.id]).map((p) => [p.id, this.actions[p.id]]);
    this.history.push({ day: this.day, ...this.event, shot, moves });
    bots.observe(this);
  }

  // ── Şübhəlilər, səsvermə və duel ─────────────────────────────
  // Duelə kimin çıxacağını oyunçular seçir: hər kəs müzakirədə və ya səsvermədə bir şəklə toxunur,
  // ən çox səs alan, ondan bir səs az alan və onlarla bərabər olanlar çıxır.
  openVote(by) {
    this.requireHost(by);
    if (this.phase !== 'day') fail('phase');
    if (this.alive.every((p) => this.votes[p.id] || !this.here(p))) return this.resolveBallot(); // hamı səsini verib, gözləməyə dəyməz
    this.enter('ballot');
  }

  resolveBallot() {
    const tally = {};
    for (const p of this.alive) if (this.votes[p.id] && teamOf(p.role) === 'town') p.hunches.push(this.votes[p.id]); // sondakı “ən iti intuisiya” üçün
    for (const p of this.alive) if (this.votes[p.id]) tally[this.votes[p.id]] = (tally[this.votes[p.id]] ?? 0) + 1;
    if (!Object.keys(tally).length) {
      if (!this.mod?.online && this.demo !== 'player') this.duel = bots.duelists(this);
      else { const { marks } = this; this.enter('day'); this.marks = marks; return; } // heç kim səs verməyib, qərar aparıcınındır
    } else {
      const rank = this.alive.map((p) => ({ id: p.id, v: tally[p.id] ?? 0, m: this.marks[p.id] ?? 0, r: this.random() }));
      rank.sort((a, b) => b.v - a.v || b.m - a.m || b.r - a.r);
      let out = rank.filter((x) => x.v && x.v >= rank[0].v - 1);
      if (out.length < 2) out = rank.filter((x, i) => !i || (rank[1].v && x.v === rank[1].v)); // ikinci yer daha geridədir
      if (out.length < 2) out = rank.slice(0, 2); // bütün səslər bir nəfərdədir: ikincini aparıcının xalı, sonra püşk seçir
      this.duel = out.map((x) => x.id);
      this.called = Object.fromEntries(out.map((x) => [x.id, x.v]));
    }
    this.enter('duel');
  }

  suspect(by, id, delta) {
    this.requireHost(by);
    if (this.phase !== 'day') fail('phase');
    if (!this.get(id)?.alive || ![1, -1].includes(delta)) fail('target');
    this.marks[id] = Math.min(MAX_PLAYERS, Math.max(0, (this.marks[id] ?? 0) + delta));
    this.touch();
  }

  startDuel(by, ids) {
    this.requireHost(by);
    const again = this.phase === 'verdict' && this.event.tie;
    if (this.phase !== 'day' && !again) fail('phase');
    if (again) { const top = leaders(this.event.tally); ids = top.length > 1 ? top : this.duel; }
    if (!Array.isArray(ids) || (!again && ids.length !== 2) || ids[0] === ids[1] || !ids.every((id) => this.get(id)?.alive)) fail('duel');
    this.duel = [...ids];
    this.paused = null;
    this.enter('duel');
  }

  vote(id, targetId) {
    const p = this.get(id);
    if (!['day', 'ballot', 'duel'].includes(this.phase) || !p || !this.mayVote(p)) fail('phase');
    if (targetId === null && this.phase !== 'duel') { delete this.votes[id]; return this.touch(); } // səsini geri götürdü
    if (this.phase !== 'duel' ? targetId === id || !this.get(targetId)?.alive : !this.duel.includes(targetId)) fail('target');
    this.votes[id] = targetId;
    this.touch();
  }

  resolveVote() {
    const tally = Object.fromEntries(this.duel.map((id) => [id, 0]));
    for (const p of this.alive) if (this.votes[p.id]) tally[this.votes[p.id]]++;
    const top = leaders(tally);
    const out = top.length === 1 ? top[0] : null;
    if (out) this.get(out).alive = false;
    // Kamikadze qovulanda bir nəfəri özü ilə aparır.
    this.avengers = out && this.get(out).role === 'kamikaze' ? [out] : [];
    this.event = { kind: 'verdict', out, tie: !out, tally, duel: this.duel, votes: { ...this.votes } };
    this.history.push({ day: this.day, ...this.event });
    bots.observe(this);
  }

  // Masa səslə qərar veribsə, aparıcı həmin adamı özü çıxarır.
  expel(by, id) {
    this.requireHost(by);
    if (!['day', 'ballot', 'duel'].includes(this.phase) && !(this.phase === 'verdict' && this.event.tie)) fail('phase');
    const p = this.get(id);
    if (!p?.alive) fail('target');
    p.alive = false;
    this.paused = null;
    this.avengers = p.role === 'kamikaze' ? [id] : [];
    this.event = { kind: 'verdict', out: id, tie: false, tally: null, duel: null };
    this.history.push({ day: this.day, ...this.event });
    bots.observe(this);
    this.enter('verdict');
  }

  resolveRevenge() {
    const took = this.actions[this.avenger] ?? null;
    if (took) this.get(took).alive = false;
    this.event = { kind: 'revenge', by: this.avenger, took, self: this.avenger === this.blasted };
    this.avengers.shift();
    this.history.push({ day: this.day, ...this.event });
  }

  // ── Qələbə ───────────────────────────────────────────────────
  outcome() {
    const n = { mafia: 0, town: 0, maniac: 0 };
    for (const p of this.alive) n[teamOf(p.role)]++;
    const total = n.mafia + n.town + n.maniac;
    if (!total) return 'draw';
    if (!n.mafia && !n.maniac) return 'town';
    if (n.maniac) return total <= 2 ? 'maniac' : null;
    return n.mafia >= n.town ? 'mafia' : null;
  }

  finish() {
    const w = this.outcome();
    if (!w) return false;
    this.winner = w;
    this.enter('end');
    return true;
  }

  // ── Söhbət ───────────────────────────────────────────────────
  channelFor(p) {
    if (p === this.mod) return 'all';
    if (!this.playing) return 'all';
    if (p.watch) return null;
    if (!p.alive) return 'ghost';
    if (['day', 'ballot', 'duel', 'wait', 'revenge'].includes(this.phase)) return 'all';
    if (['night', 'police'].includes(this.phase) && teamOf(p.role) === 'mafia') return 'mafia';
    return null;
  }

  canRead(p, ch) {
    if (ch === 'all' || this.phase === 'end' || p === this.mod) return true;
    return ch === 'ghost' ? !p.alive && !p.watch : teamOf(p.role) === 'mafia';
  }

  // seen: göndərənin ekranında açıq olan söhbət. Mərhələ o an dəyişibsə, gizli söz başqa söhbətə düşməsin.
  say(id, text, seen) {
    const p = this.isMod(id) ? this.mod : this.get(id) ?? this.watchers.find((w) => w.id === id);
    const ch = p && this.channelFor(p);
    if (seen && seen !== ch) fail('moved');
    if (!ch) fail('silence');
    text = cleanText(text, 240);
    if (!text) return null;
    const m = { n: ++this.seq, from: id, name: p.name, ch, text };
    this.chat.push(m);
    if (this.chat.length > 200) this.chat.shift();
    if (this.playing && ch === 'all' && p !== this.mod) bots.hear(this, m);
    return m;
  }

  // ── Hər oyunçuya yalnız bilməli olduğu məlumat gedir ─────────
  view(id) {
    const mod = this.isMod(id);
    const me = mod ? { id, role: null, alive: false, notes: [] } : this.get(id) ?? this.watchers.find((w) => w.id === id);
    const over = this.phase === 'end';
    const mafioso = !!me.role && teamOf(me.role) === 'mafia';
    const knows = (p) => mod || over || p === me
      || (mafioso && teamOf(p.role) === 'mafia')
      || (!p.alive && (this.settings.reveal || (p.role === 'kamikaze' && ['revenge', 'verdict'].includes(this.phase) && [this.avenger, this.event?.by].includes(p.id))));
    const night = ['night', 'police'].includes(this.phase), revenge = this.phase === 'revenge';
    const pack = night && (mod || mafioso) ? this.alive.filter((p) => this.actions[p.id] && (mod || teamOf(p.role) === 'mafia'))
      : revenge && this.actions[this.avenger] ? [this.get(this.avenger)] : [];
    const targets = night && !mod && this.acts(me) ? this.players.filter((t) => this.canTarget(me, t)) : revenge && (mod || id === this.avenger) ? this.alive : [];
    return {
      code: this.code, phase: this.phase, day: this.day, restored: !!this.restored,
      demo: this.demo ?? null, draft: mod ? this.draft : null,
      mod: this.mod && { name: this.mod.name, online: this.mod.online || this.demo === 'player', away: this.demo !== 'player' && this.gone(this.mod) },
      away: this.missing.map((p) => p.id), waiting: !!this.paused?.auto, watchers: this.watchers.filter((w) => w.online).map((w) => w.name),
      settings: this.settings, min: this.cards ?? minPlayers(this.settings.roles), cards: this.cards, ready: this.ready,
      remaining: this.paused ? this.paused.left : this.endsAt === null ? null : Math.max(0, this.endsAt - this.now),
      duration: this.duration, paused: !!this.paused,
      deck: count(buildDeck(this.cards ?? this.players.length, this.settings.roles)),
      art: Object.fromEntries(Object.keys(ROLES).map((r) => [r, this.image(`r-${r}`)]).filter(([, u]) => u)),
      players: this.players.map((p) => ({
        id: p.id, name: p.name, avatar: p.avatar, photo: this.image(`p-${p.id}`), bot: p.bot, online: p.online, alive: p.alive,
        role: p.role && knows(p) ? p.role : null, look: p.sex === 'f' ? 1 : 0, // kart şəklinin kişi və ya qadın variantı
        // Səs açıqdır: kimin kimə səs verdiyini hamı görür.
        voted: ['day', 'ballot', 'duel'].includes(this.phase) ? this.votes[p.id] ?? null : null,
        voter: ['day', 'ballot', 'duel'].includes(this.phase) && this.mayVote(p),
        cast: ['day', 'ballot', 'duel'].includes(this.phase) && !!this.votes[p.id],
      })),
      me: {
        id, mod, watch: !!me.watch, role: me.role, alive: me.alive, notes: me.notes,
        channel: this.channelFor(mod ? this.mod : me), blast: me.role === 'kamikaze' && me.alive && BLAST.includes(this.phase),
        canVote: ['day', 'ballot', 'duel'].includes(this.phase) && !mod && this.mayVote(me),
        target: night || revenge ? this.actions[mod && revenge ? this.avenger : id] ?? null : null,
        targets: targets.map((t) => t.id),
        pack: Object.fromEntries(pack.map((p) => [p.id, this.actions[p.id]])),
      },
      marks: ['day', 'ballot', 'duel'].includes(this.phase) ? this.marks : {},
      duel: this.phase === 'duel' ? this.duel : null, called: this.phase === 'duel' ? this.called : null,
      event: ['dawn', 'verdict'].includes(this.phase) ? this.event : null,
      avenger: this.avenger && revenge ? this.avenger : null, self: revenge && this.avenger === this.blasted,
      winner: this.winner, first: this.phase === 'ballot' && this.day === 1 && !this.history.length, // qansız birinci gecə
      stats: over ? this.stats() : null, history: over ? this.history : null,
    };
  }

  stats() {
    let best = null;
    for (const p of this.players) {
      const hits = p.hunches.filter((t) => teamOf(this.get(t)?.role) !== 'town').length;
      if (hits && (!best || hits > best.hits)) best = { id: p.id, hits, of: p.hunches.length };
    }
    return { nights: this.day, hunch: best };
  }
}

export function leaders(tally) {
  const max = Math.max(0, ...Object.values(tally));
  return max ? Object.keys(tally).filter((k) => tally[k] === max) : [];
}
const count = (list) => list.reduce((o, r) => ((o[r] = (o[r] ?? 0) + 1), o), {});
export function cleanText(s, max) {
  return String(s ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max);
}
