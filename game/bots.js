// Botlar. Yalnız öz rollarının bildiyi məlumatla qərar verirlər.
import { ROLES, teamOf } from './roles.js';

const WOMEN = ['Leyla', 'Nərgiz', 'Sevda', 'Mədinə', 'Aybəniz', 'Zərifə', 'Xanım'];
const MEN = ['Rüstəm', 'Cavad', 'Tofiq', 'Kamran', 'Orxan', 'Fuad', 'Murad'];
const WOMEN_FACES = new Set([0, 2, 5, 7, 8, 10]); // public/art/face-N.jpg
export const sexOf = (avatar) => (WOMEN_FACES.has(avatar) ? 'f' : 'm');
export const namesFor = (avatar) => (WOMEN_FACES.has(avatar) ? WOMEN : MEN);

const LINES = {
  open: ['Dünən gecə küçədə addım səsləri eşitdim.', 'Mən yatmışdım, heç nə görməmişəm.', 'Kimsə burada yalan danışır.', 'Gəlin tələsməyək, bir-bir danışaq.', 'Bu şəhərdə heç kimə etibar etmək olmaz.', 'Hamınız çox sakitsiniz. Bu, xoşuma gəlmir.'],
  accuse: ['{x}, sən niyə belə narahatsan?', 'Mənə elə gəlir, {x} nəyisə gizlədir.', '{x} haqqında yaxşı hiss etmirəm.', 'Diqqətlə baxın: {x} hər dəfə mövzunu dəyişir.', '{x} duelə çıxmalıdır.'],
  proof: ['Mən komissaram. {x} şübhəlidir, yoxlamışam.', 'Sübutum var: {x} təmiz adam deyil.'],
  defend: ['Mən deyiləm! Səhv adamı seçirsiniz.', 'Məni günahlandırmaq asandır. Bəs sübut?', 'Mənə səs versəniz, sabah peşman olacaqsınız.'],
};

const mindOf = (p) => (p.mind ??= { sus: {}, sure: null, spoke: 0 });
const add = (m, id, v) => { m.sus[id] = (m.sus[id] ?? 0) + v; };

export function schedule(room, p) {
  const avenger = room.phase === 'revenge' && room.avenger === p.id;
  if ((!p.alive && !avenger) || !p.role) return;
  if ((room.phase === 'duel' && !room.mayVote(p)) || (['night', 'police'].includes(room.phase) && !room.acts(p))) { p.wake = null; return; }
  const span = avenger ? [3000, 8000] : { night: [2500, 9000], police: [2500, 8000], day: [2500, 16000], ballot: [3000, 13000], duel: [3000, 13000] }[room.phase];
  p.wake = span ? room.now + span[0] + room.random() * (span[1] - span[0]) : null;
  if (room.phase === 'day') mindOf(p).spoke = 0;
}

export function run(room, p) {
  if (!p.wake || room.now < p.wake) return;
  p.wake = null;
  if (room.phase === 'revenge' && room.avenger === p.id) { const [x] = suspects(room, p); if (x) room.act(p.id, x.t.id); return; }
  if (!p.alive) return;
  if (room.phase === 'night' || room.phase === 'police') night(room, p);
  else if (room.phase === 'day') talk(room, p);
  else if (room.phase === 'ballot' || room.phase === 'duel') room.vote(p.id, ballot(room, p));
}

function suspects(room, p) {
  const m = mindOf(p);
  return room.alive
    .filter((t) => t !== p && !(teamOf(p.role) === 'mafia' && teamOf(t.role) === 'mafia'))
    .map((t) => ({ t, s: (m.sus[t.id] ?? 0) + room.random() * 1.4 + (m.sure === t.id ? 100 : 0) }))
    .sort((a, b) => b.s - a.s);
}

function night(room, p) {
  const ok = room.alive.filter((t) => room.canTarget(p, t));
  if (!ok.length) return;
  let target = room.pick(ok);
  const action = ROLES[p.role].action;
  if (action === 'kill') {
    const strangers = ok.filter((t) => teamOf(t.role) !== 'mafia'); // bot öz yoldaşını vurmur
    target = room.pick(strangers) ?? target;
    const agreed = room.alive.find((q) => q !== p && teamOf(q.role) === 'mafia' && room.actions[q.id]);
    if (agreed && room.actions[agreed.id] !== p.id) target = room.get(room.actions[agreed.id]);
  } else if (action === 'check') {
    const seen = new Set(p.notes.filter((n) => n.kind === 'check').map((n) => n.target));
    target = room.pick(ok.filter((t) => !seen.has(t.id))) ?? target;
  } else if (['block', 'hunch', 'slay'].includes(action)) {
    target = suspects(room, p).map((x) => x.t).find((t) => ok.includes(t)) ?? target;
  }
  room.act(p.id, target.id);
}

function talk(room, p) {
  const m = mindOf(p);
  const [first] = suspects(room, p);
  const guilty = m.sure && room.get(m.sure)?.alive;
  const recent = new Set(room.chat.slice(-10).map((c) => c.text));
  const say = (kind, x) => {
    const all = LINES[kind].map((l) => l.replace('{x}', x?.name ?? '')), fresh = all.filter((l) => !recent.has(l));
    room.say(p.id, room.pick(fresh.length ? fresh : all));
  };
  if (guilty) say('proof', room.get(m.sure));
  else if (m.spoke === 0 && (room.day <= 2 || room.random() < 0.4)) say('open');
  else if (first) say('accuse', first.t);
  const x = guilty ? room.get(m.sure) : first?.t;
  if (x) room.vote(p.id, x.id);
  if (++m.spoke < 2) p.wake = room.now + 6000 + room.random() * 14000;
}

function ballot(room, p) {
  const pool = (room.duel ?? room.alive.map((t) => t.id)).filter((id) => id !== p.id);
  const list = suspects(room, p).filter((x) => pool.includes(x.t.id));
  if (!list.length) return room.pick(pool); // hər ikisi öz komandasındandır
  // Səslərə qoşulmaq: insan masasında olduğu kimi sürü effekti var, amma zəifdir.
  for (const x of list) x.s += 0.5 * Object.values(room.votes).filter((v) => v === x.t.id).length;
  list.sort((a, b) => b.s - a.s);
  return list[0].t.id;
}

// Aparıcı uzun müddət yoxdursa, duelə ən çox şübhələnilən iki nəfər çıxır.
export function duelists(room) {
  const score = Object.fromEntries(room.alive.map((p) => [p.id, (room.marks[p.id] ?? 0) + room.random() * 0.1]));
  for (const p of room.alive) if (p.bot) { const [x] = suspects(room, p); if (x) score[x.t.id]++; }
  return Object.keys(score).sort((a, b) => score[b] - score[a]).slice(0, 2);
}

// Söhbətdə adı çəkilən oyunçuya şübhə artır.
export function hear(room, msg) {
  const text = msg.text.toLocaleLowerCase('az');
  const strong = /komissar|sübut|yoxla/.test(text);
  for (const t of room.alive) {
    if (t.id === msg.from || !text.includes(t.name.toLocaleLowerCase('az'))) continue;
    for (const p of room.alive) {
      if (!p.bot || p.id === msg.from) continue;
      if (p === t) {
        add(mindOf(p), msg.from, 0.6);
        if (room.phase === 'day' && !p.wake && room.random() < 0.6 && mindOf(p).spoke < 4) {
          p.wake = null; mindOf(p).spoke = 4;
          room.say(p.id, room.pick(LINES.defend));
        }
      } else add(mindOf(p), t.id, strong ? 1.5 : 0.35);
    }
  }
}

// Gecədən və səsvermədən sonra nəticə çıxarmaq.
export function observe(room) {
  for (const p of room.alive) {
    if (!p.bot) continue;
    const m = mindOf(p);
    const last = p.notes.at(-1);
    if (last?.kind === 'check' && last.night === room.day) {
      if (last.guilty) m.sure = last.target; else m.sus[last.target] = -2;
    }
    const e = room.event;
    if (e.kind === 'verdict' && e.out && room.settings.reveal) {
      const town = teamOf(room.get(e.out).role) === 'town';
      for (const [voter, t] of Object.entries(room.votes)) if (t === e.out && voter !== p.id) add(m, voter, town ? 0.4 : -0.5);
    }
  }
}
