import { ROLE, TEAM, WIN, ERR, TUNES, TEMPOS, ord } from './text.js';
import * as snd from './audio.js';
import { rain } from './rain.js';
import { bomb } from './bomb.js';
import { awake } from './awake.js';

const $ = (s, r = document) => r.querySelector(s);
const stage = $('#stage'), overlay = $('#overlay');
function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.');
  const e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}
const face = (p) => p.photo ?? `art/face-${p.avatar}.jpg`;
// Üstündə adı yazılmış kart şəkilləri: hər rolun kişi və qadın variantı.
const LOOKS = { mafia: 'mafya', detective: 'komissar', citizen: 'vetendas', kamikaze: 'kamikadze' };
const lettered = (r) => !!LOOKS[r] && !S?.art?.[r];
const roleArt = (r, look = 0) => S?.art?.[r] ?? (r === 'don' ? S?.art?.mafia : null) ?? (LOOKS[r] ? `art/${LOOKS[r]}-${look + 1}.jpg` : `art/role-${r}.jpg`);
const setText = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const vibrate = (p) => { try { navigator.vibrate?.(p); } catch { /* dəstəklənmir */ } };

// ── Yaddaş ─────────────────────────────────────────────────────
const store = {
  get: (k, s = localStorage) => { try { return JSON.parse(s.getItem('mafia-' + k)); } catch { return null; } },
  set: (k, v, s = localStorage) => { try { s.setItem('mafia-' + k, JSON.stringify(v)); } catch { /* məxfi rejim */ } },
  del: (k, s = localStorage) => { try { s.removeItem('mafia-' + k); } catch { /* məxfi rejim */ } },
};
let profile = { name: '', photo: null, ...store.get('me') };
let lan = [];
let S = null, chat = [], deadline = null, screen = null, ui = {}, cardOpen = false, lastBeat = 0;

// ── Bağlantı ───────────────────────────────────────────────────
let ws, tries = 0, queue = null, version = null;
const seat = () => store.get('seat', sessionStorage);
function connect() {
  if (ws && ws.readyState < 2) return;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => {
    tries = 0; $('#offline').hidden = true;
    const s = seat();
    if (s) { send({ t: 'resume', ...s }); if (document.hidden && !S?.me.mod) send({ t: 'away', v: true }); }
    if (queue) { send(queue); queue = null; }
  };
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.now) snd.clock(m.now); on[m.t]?.(m); };
  ws.onclose = () => { if (ws.stop) return; if (ws.quiet) { connect(); return; } $('#offline').hidden = false; setTimeout(connect, Math.min(5000, 400 * 2 ** tries++)); };
}
// Şəkil telefonun özündə kiçildilir və kəsilir (yer məlumatı da silinir), sonra göndərilir.
async function shrink(file, w, hgt) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.max(w / img.naturalWidth, hgt / img.naturalHeight), cw = w / k, ch = hgt / k;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = hgt;
    const g = cv.getContext('2d'); g.fillStyle = '#17100c'; g.fillRect(0, 0, w, hgt);
    g.drawImage(img, (img.naturalWidth - cw) / 2, (img.naturalHeight - ch) * 0.35, cw, ch, 0, 0, w, hgt);
    return cv.toDataURL('image/jpeg', 0.84);
  } finally { URL.revokeObjectURL(url); }
}
async function upload(kind, dataUrl) {
  const s = seat(); if (!s || !dataUrl) return;
  const bin = atob(dataUrl.split(',')[1]), body = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const r = await fetch('/upload', { method: 'POST', headers: { 'x-code': s.code, 'x-token': s.token, 'x-kind': kind }, body }).catch(() => null);
  if (!r?.ok) toast('Şəkil yüklənmədi, yenidən yoxlayın.');
}
// capture: telefonda birbaşa ön kameranı açır; http üzərindən də işləyir.
function picker(id, selfie, w, hgt, done) {
  return h('input.file', { id, type: 'file', accept: 'image/*', capture: selfie ? 'user' : null, onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { done(await shrink(f, w, hgt)); } catch { toast('Bu şəkli açmaq olmadı, başqasını seçin.'); }
  } });
}
function setPhoto(d) { profile.photo = d; store.set('me', profile); if (S && !S.me.mod) upload('me', d); }
function send(m) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else if (['create', 'join'].includes(m.t)) queue = m; }
// ── Server yenidən başlayanda oyunun bərpası ──────────────────
// Surət şifrəlidir və aparıcının brauzerində durur. Oyunçular aparıcının surəti qaytarmasını gözləyir.
let back = null, backTimer;
function waitBack() {
  if (!overlay.contains(back)) {
    back = h('.sheet', { role: 'alertdialog', 'aria-label': 'Oyun bərpa olunur' }, h('h2', { style: 'padding-right:52px' }, 'Oyun bərpa olunur'), h('p', {}, 'Sayt yenidən başladı. Heç nə itməyib: aparıcının telefonu qoşulan kimi oyun qaldığı yerdən davam edəcək. Səhifəni bağlamayın.'), h('button.link', { onclick: () => dropSeat() }, 'Gözləmirəm, çıxıram'));
    openOverlay('rules', back);
  }
  clearTimeout(backTimer); backTimer = setTimeout(() => { const s = seat(); if (back && s) send({ t: 'resume', ...s }); }, 2000);
}
async function giveBack(m) {
  const s = seat() ?? store.get('last'), d = s && store.get(`save-${s.code}`)?.d;
  if (!s) return;
  if (d) {
    const r = await fetch('/restore', { method: 'POST', body: d }).catch(() => null);
    if (r?.status === 204 || r?.status === 409) { send({ t: 'resume', code: s.code, token: s.token }); return; }
    if (r?.status === 410) store.del(`save-${s.code}`);
    else if (seat()) { waitBack(); return; }
  }
  if (m.wait && seat() && !s.mod) waitBack(); else { dropSeat(); toast(ERR.gone); }
}
function dropSeat() { back = null; const s = seat(); if (s) store.del(`save-${s.code}`); awake(false); store.del('seat', sessionStorage); if (!S?.demo) store.del('last'); S = null; chat = []; asks.replaceChildren(); document.body.classList.remove('is-mod'); closeOverlay(); home(); }

let justJoined = false;
const on = {
  // Server yenilənibsə, köhnə səhifə özü təzələnir; yer və şəkil yaddaşda qalır.
  hello(m) { if (version && version !== m.v) location.reload(); version = m.v; },
  save(m) {
    if (!store.get(`save-${m.code}`)) try { for (const k of Object.keys(localStorage)) if (k.startsWith('mafia-save-') && Date.now() - (JSON.parse(localStorage[k])?.at ?? 0) > 864e5) localStorage.removeItem(k); } catch { /* məxfi rejim */ }
    store.set(`save-${m.code}`, { d: m.d, at: Date.now() });
  },
  joined(m) { if (back) { back = null; S = null; closeOverlay(); /* S boşdur: açıq qəzet də yenidən göstərilsin */ toast('Oyun bərpa olundu, davam edirik.'); } const s = { code: m.code, token: m.token, mod: m.mod }; store.set('seat', s, sessionStorage); if (!m.demo) store.set('last', { ...s, at: Date.now() }); history.replaceState(null, '', m.mod || m.demo ? location.pathname : `?r=${m.code}`); justJoined = true; },
  lan(m) { lan = m.urls; if (screen === 'lobby') drawLobby(); },
  closed() { dropSeat(); toast('Aparıcı otağı bağladı.'); },
  state(m) { const old = S; S = m.s; deadline = S.remaining == null ? null : performance.now() + S.remaining; update(old);
    if (justJoined) {
      justJoined = false;
      if (S.phase === 'lobby' || S.restored) {
        if (S.me.mod) { for (const [r, d] of Object.entries(store.get('art') ?? {})) if (!S.art[r]) upload(r, d); }
        else if (profile.photo && S.players.some((p) => p.id === S.me.id && !p.photo)) upload('me', profile.photo);
      }
    }
  },
  chat(m) {
    if (m.reset) chat = [];
    chat.push(...m.m);
    // Gecə telefon səssizdir: mesaj səsi yanındakılara kimin mafiya olduğunu deyərdi.
    if (!m.reset && !dark() && m.m.some((x) => x.from !== S?.me.id)) snd.play('chat');
    drawChat();
  },
  error(m) {
    if (m.code === 'started' && (m.seats?.length || m.watch)) { reclaim(m); return; }
    if (m.code === 'denied') closeOverlay();
    if (m.code === 'lost') { giveBack(m); return; }
    if (m.code === 'gone') { dropSeat(); toast(ERR.gone); return; }
    toast(m.code === 'room' && net ? 'Bu otaq bağlanıb və ya link səhvdir. Aparıcıdan yeni link istəyin.' : ERR[m.code] ?? ERR.bad);
  },
  // Aparıcıya: yerini itirən oyunçu geri qayıtmaq istəyir.
  claim(m) {
    on.unclaim(m); snd.play('stamp');
    const say = (ok) => () => { snd.wake(); send({ t: 'admit', id: m.id, ok }); on.unclaim(m); };
    asks.append(h('.askbar', { 'data-ask': m.id, role: 'alert' }, h('p', {}, h('b', {}, m.name), ' yerinə qayıtmaq istəyir. Buraxsanız, bu yerin kartını görəcək, ona görə özü olduğuna əmin olun.'), h('button.btn', { onclick: say(false) }, 'Rədd et'), h('button.btn.main', { onclick: say(true) }, 'Burax')));
  },
  unclaim(m) { [...asks.children].filter((e) => e.dataset.ask === m.id).forEach((e) => e.remove()); },
  kicked() { dropSeat(); toast('Aparıcı sizi oyundan çıxardı.'); },
  replaced() { ws.stop = true; store.del('seat', sessionStorage); S = null; closeOverlay(); home(); toast('Oyun başqa pəncərədə açıldı.'); connect(); },
};
const asks = h('div', { id: 'asks' }); document.body.append(asks);
const dark = () => ['night', 'police'].includes(S?.phase);
// Oyun gedir, amma bu telefon yerini tanımır (başqa brauzer, silinmiş yaddaş): boş yerlərdən özününkünü göstərir.
function reclaim({ room, seats, watch }) {
  const box = h('.sheet.duelpick', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Yerinə qayıt' });
  const shut = () => { send({ t: 'leave' }); closeOverlay(); };
  const ask = (p) => () => {
    snd.wake(); send({ t: 'claim', code: room, id: p.id, name: profile.name });
    box.replaceChildren(h('h2', {}, 'Aparıcını gözləyin'), h('p', { 'aria-live': 'polite' }, `Aparıcı “${p.name}” yerinə icazə verən kimi oyuna qayıdacaqsınız.`), h('button.btn', { onclick: shut }, 'Ləğv et'));
  };
  const look = () => { snd.wake(); send({ t: 'watch', code: room, name: profile.name, sex: profile.sex }); };
  box.append(h('h2', {}, 'Oyun artıq gedir'),
    ...(watch ? [h('p', {}, 'Bu oyunu izləyin, növbəti oyunda masaya oturacaqsınız.'), h('button.btn.main', { onclick: look }, 'İzləyici kimi bax')] : []),
    ...(seats.length ? [h('p', {}, 'Oyundan düşmüsünüzsə, öz adınıza toxunun. Aparıcı icazə verəndə yerinizə qayıdacaqsınız.'), h('.actions', {}, seats.map((p) => h('button.btn', { onclick: ask(p) }, p.name)))] : []), h('button.link', { onclick: shut }, 'Bağla'));
  openOverlay('rules', box);
}
let toastTimer;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 3200); }

// ── Ana səhifə ─────────────────────────────────────────────────
function mount(name, ...kids) { screen = name; ui = {}; stage.className = name; stage.replaceChildren(...kids); stage.scrollTop = 0; }
const RIGHTS = 'Tural AI 2027. Bütün hüquqlar qorunur.';
const rights = () => h('p.rights', {}, RIGHTS);
// Müəllifin səhifələri. url boşdursa, nişan görünmür.
const SOCIAL = [
  ['Instagram', 'Turkoai008', 'https://www.instagram.com/turkoai008/', '<rect x="3" y="3" width="18" height="18" rx="5.2"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none"/>'],
  ['TikTok', 'turko.ai', 'https://www.tiktok.com/@turko.ai', '<path d="M13.5 3v12.2a3.9 3.9 0 1 1-3.9-3.9M13.5 3c.3 2.9 2.4 5 5.3 5.2"/>'],
  ['YouTube', 'Turko008AI', 'https://www.youtube.com/@Turko008AI', '<rect x="2" y="5" width="20" height="14" rx="4.2"/><path d="M10 9l5.2 3-5.2 3z" fill="currentColor"/>'],
];
const social = () => h('nav.social', { 'aria-label': 'Bizi izləyin' }, SOCIAL.filter((x) => x[2]).map(([site, name, href, art]) => {
  const a = h('a', { href, target: '_blank', rel: 'noopener', 'aria-label': `${site}: ${name}` });
  a.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${art}</svg>`; a.append(h('span', {}, name)); return a;
}));
// Dəvət linki oyunçunu birbaşa açıq otağa aparır, kod soruşulmur.
const guest = () => { const q = new URLSearchParams(location.search); return q.has('oyuncu') || q.has('r'); };
function home() {
  setPhase('home');
  const code = guest(), demoRoom = new URLSearchParams(location.search).get('r') ?? '';
  const last = store.get('last');
  const name = h('input', { id: 'name', maxlength: 16, placeholder: 'Məsələn, Aysel', autocomplete: 'nickname', value: profile.name, enterkeyhint: 'done', oninput: () => { profile.name = name.value.trim(); store.set('me', profile); } });
  const join = () => {
    profile.name = name.value.trim(); store.set('me', profile); snd.wake();
    if (!profile.name) { name.focus(); toast(ERR.name); return; }
    if (!profile.sex) { $('input', sex).focus(); toast(ERR.sex); return; }
    send({ t: 'join', code: demoRoom, name: profile.name, sex: profile.sex });
  };
  // Düşən kartın şəkli bu seçimə görə kişi və ya qadın olur.
  const sex = h('.sex', { role: 'radiogroup', 'aria-label': 'Cinsiyyətiniz' }, [['m', 'Kişi'], ['f', 'Qadın']].map(([v, t]) => h('label', {}, h('input', { type: 'radio', name: 'sex', value: v, checked: profile.sex === v, onchange: () => { profile.sex = v; store.set('me', profile); snd.play('tap'); } }), h('span', {}, t))));
  const me = h('.portrait');
  const show = () => me.replaceChildren(profile.photo ? h('img', { src: profile.photo, alt: 'Sizin şəkliniz' }) : h('span', {}, 'Şəkliniz burada olacaq'));
  const got = (d) => { setPhoto(d); show(); snd.play('flip'); };
  show();
  mount('home',
    h('header.title', {}, h('p.brand', {}, 'Tural AI-\u2060ın yaratdığı mafiya oyununa xoş gəlmisiniz'), h('h1', {}, h('b', {}, 'MAFIA'), h('span', {}, 'Gecənin Sirləri')), h('p', {}, code ? 'Aparıcı sizi otağa gözləyir.' : 'Bu masada kimsə yalan danışır.')),
    h('form.entry', { onsubmit: (e) => { e.preventDefault(); join(); } },
      h('.selfie', {}, me, h('.shots', {}, picker('cam', true, 480, 600, got), h('label.btn', { for: 'cam' }, 'Şəkil çək'), picker('gal', false, 480, 600, got), h('label.btn', { for: 'gal' }, 'Qalereya'))),
      h('label.field', {}, h('span', {}, 'Adınızı qeyd edin'), name), sex, h('button.btn.main', { type: 'submit' }, 'Oyuna gir'),
      h('.links', {},
        !code && h('button.link', { type: 'button', onclick: () => { snd.wake(); send({ t: 'create', name: name.value.trim() || 'Aparıcı' }); } }, 'Aparıcı kimi otaq aç'),
        !code && h('button.link', { type: 'button', onclick: demo }, 'Demo oyun'),
        last && Date.now() - last.at < 72e5 && !seat() && h('button.btn.return', { type: 'button', onclick: () => { snd.wake(); send({ t: 'resume', code: last.code, token: last.token }); } }, 'Otağıma qayıt'),
        h('button.link', { type: 'button', onclick: rules }, 'Oyun qaydaları')),
      social(), rights()));
}

// ── Demo: heç kimi çağırmadan oyunu hər iki tərəfdən yoxlamaq ───
function demo() {
  const go = (as) => () => {
    snd.wake();
    if (as === 'player' && !profile.sex) { closeOverlay(); toast(ERR.sex); return; }
    closeOverlay(); send({ t: 'demo', as, name: profile.name, sex: profile.sex });
  };
  openOverlay('rules', h('.sheet.demo', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Demo oyun' },
    h('h2', {}, 'Demo oyun'),
    h('p', {}, 'Oyunu təkbaşına yoxlayın. Digər oyunçuları botlar əvəz edir.'),
    h('button.btn.main', { onclick: go('mod') }, 'Aparıcı kimi yoxla'),
    h('p', {}, 'Masada 7 bot olur. Kart saylarını seçir, kartları paylayır, şübhə xallarını yazır və səsverməyə keçirsiniz.'),
    h('button.btn.main', { onclick: go('player') }, 'Oyunçu kimi yoxla'),
    h('p', {}, 'Öz adınız və şəklinizlə 6 botun yanında oturursunuz. Kartlar 5 saniyəyə paylanır, aparıcını kompüter əvəz edir.'),
    h('button.link', { onclick: closeOverlay }, 'Bağla')));
}

// ── İntro: məxfi istintaq qovluğu ──────────────────────────────
// Brauzerlər toxunuşdan əvvəl səsə icazə vermir, ona görə qovluğu qonaq özü açır.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const VOICE_AT = 6;
function intro() {
  let live = true;
  introEnd = () => { live = false; introEnd = null; snd.stopVoice(); snd.setMood(document.body.dataset.phase); };
  const finish = () => { if (!live) return; box.classList.add('gone'); live = false; setTimeout(() => { if (overlay.contains(box)) closeOverlay(); }, 900); snd.stopVoice(); snd.setMood(document.body.dataset.phase); };
  const typed = h('p.typed', { 'aria-hidden': 'true' });
  const shot = (n, x, y, r, i) => h('figure.clue', { style: `--x:${x}%;--y:${y}%;--r:${r}deg;--i:${i}` }, h('img', { src: `art/face-${n}.jpg`, alt: '' }), h('figcaption', {}, `Şübhəli ${i + 1}`));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'thread');
  svg.innerHTML = '<path d="M22 9 L78 13 L25 62 L77 66 L22 9 M78 13 L77 66"/>';
  const box = h('.case', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Giriş' },
    h('.evidence', { 'aria-hidden': 'true' }, svg, shot(4, 22, 9, -7, 0), shot(8, 78, 13, 5, 1), shot(10, 25, 62, 4, 2), shot(6, 77, 66, -6, 3)),
    h('.beam', { 'aria-hidden': 'true' }),
    h('.reel', {}, typed, h('.logo', {}, h('p', {}, 'Tural AI-\u2060ın yaratdığı'), h('strong', {}, 'MAFIA'), h('em', {}, 'Gecənin Sirləri'), h('p', {}, 'oyununa xoş gəlmisiniz'))),
    h('.folder', {},
      h('.sheetin', {}),
      h('.cover', {}, h('span.tab', {}, 'İş № 2027'), h('span.stamp', { 'aria-hidden': 'true' }, 'Məxfi'),
        h('p.hello', {}, 'Tural AI-\u2060ın yaratdığı mafiya oyununa xoş gəlmisiniz'), h('p.memo', {}, 'Bu qovluqda bir gecənin bütün sirləri var. Oxuduqlarınızı heç kimə danışmayın.'),
        h('button.btn.main.unseal', { onclick: () => run() }, 'Qovluğu aç'))),
    h('button.link.skip', { onclick: finish }, 'Keç'), rights());
  async function type(text, speed = 34) {
    typed.textContent = '';
    for (const ch of text) { if (!live) return; typed.textContent += ch; if (ch !== ' ') snd.play('key'); await wait(speed + Math.random() * 38); }
  }
  async function run() {
    snd.wake(); snd.play('flip'); box.classList.add('open'); $('.unseal', box).disabled = true;
    // Musiqi 80% ilə başlayır, aparıcının səsi düz 6-cı saniyədə, başlıq görünəndən sonra gəlir.
    snd.setMood('intro');
    const t0 = performance.now(), voice = snd.playVoice(VOICE_AT);
    await wait(700); if (!live) return;
    await type('Bakı. Gecə saat üç.'); await wait(400); if (!live) return;
    await type('Hamının sirri var.'); await wait(300); if (!live) return;
    await type('Biri qatildir.'); await wait(350); if (!live) return;
    typed.textContent = ''; box.classList.add('titled'); snd.play('duel');
    const len = await Promise.race([voice, wait(3000).then(() => 0)]);
    const total = Math.max(9000, VOICE_AT * 1000 + len * 1000 + 1200);
    await wait(Math.max(3200, total - (performance.now() - t0)));
    finish();
  }
  openOverlay('intro', box);
}

function rules() {
  openOverlay('rules', h('.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Oyun qaydaları' },
    h('h2', {}, 'Oyun qaydaları'),
    h('p', {}, 'Birinci gecə heç kim vurulmur: hamı kimdən şübhələndiyini seçir və ilk duel olur. Sonrakı gecələr əvvəl mafiya, sonra komissar bir nəfəri vurur. Səhər qəzet nə baş verdiyini yazır. Gündüz canlı müzakirə edirsiniz, hər kəs şübhələndiyi adamın şəklinə toxunub “duelə çıxsın” deyir. Ən çox səs alan və ondan bir səs geri qalan duelə çıxır, bərabər olanların hamısı çıxır. Qalanlar onlardan birinə yenidən səs verir. Çox səs alan oyunu tərk edir.'),
    h('p', {}, 'Şəhər bütün cinayətkarları tapsa, qalib gəlir. Mafiya sayca qalanlarla bərabərləşsə, şəhər onundur.'),
    h('ul.rolelist', {}, Object.entries(ROLE).map(([k, r]) => h('li', { 'data-team': r.team }, h('img', { src: roleArt(k), alt: '', width: 64, height: 86, loading: 'lazy' }), h('div', {}, h('h3', {}, r.name), h('p', {}, r.rule))))),
    h('button.btn.main', { onclick: closeOverlay }, 'Aydındır')));
}

// ── Lobbi ──────────────────────────────────────────────────────
const MAIN = ['mafia', 'detective', 'kamikaze', 'citizen'], EXTRA = ['don', 'doctor', 'singer', 'bodyguard', 'maniac'];
const invite = () => `${/^(localhost|127\.)/.test(location.hostname) && lan[0] ? lan[0] : location.origin}/?r=${S.code}`;
// Mac-dakı oyun http ilə Wi-Fi-da, internetdəki isə https ilə açılır.
const net = location.protocol === 'https:';
// Vətəndaş sayı seçilməyibsə, xüsusi kartlardan qalan bütün oyunçulardır.
const citizens = () => S.settings.citizens ?? Math.max(0, S.players.length - Object.values(S.settings.roles).reduce((a, b) => a + b, 0));
function lobby() {
  const mod = S.me.mod, seats = h('.seats'), talk = chatBox('Masadakılara yazın'), hint = h('p.hint', { 'aria-live': 'polite' });
  if (!mod) {
    const again = picker('recam', true, 480, 600, setPhoto), deck = h('p.deck');
    mount('lobby',
      h('section.room', {}, backBtn(), h('strong.code', {}, S.demo ? 'Demo otağı' : 'Otaqdasınız')),
      h('section.crowd', {}, seats),
      h('section.panel', {}, hint, deck, again, h('label.btn', { for: 'recam' }, 'Şəklimi yenidən çək'), h('button.link', { onclick: leave }, 'Otaqdan çıx')), talk.box);
    ui = { seats, hint, deck, ...talk };
    return;
  }
  const wa = h('a.btn.wa', { target: '_blank', rel: 'noopener' }, 'WhatsApp ilə göndər'), url = h('span.url');
  const copy = async () => {
    snd.play('tap');
    try { await navigator.clipboard.writeText(invite()); toast('Dəvət linki kopyalandı.'); }
    catch { getSelection().selectAllChildren(url); toast('Link seçildi, kopyalayın.'); }
  };
  const row = (r) => {
    const n = h('output'), step = (d) => h('button', { type: 'button', 'aria-label': `${ROLE[r].name}: ${d > 0 ? 'artır' : 'azalt'}`, onclick: () => { snd.play('tap'); send({ t: 'set', v: r === 'citizen' ? { citizens: citizens() + d } : { roles: { [r]: S.settings.roles[r] + d } } }); } }, d > 0 ? '+' : '−');
    return h('li', { 'data-r': r },
      picker(`art-${r}`, false, 600, 800, (d) => { const a = store.get('art') ?? {}; a[r] = d; store.set('art', a); upload(r, d); }),
      h('label.thumb', { for: `art-${r}`, title: 'Şəkli dəyiş' }, h('img', { alt: `${ROLE[r].name} şəkli` }), h('span', {}, 'Dəyiş')),
      h('b', {}, ROLE[r].name), h('.step', {}, step(-1), n, step(1)));
  };
  const tempo = h('.seg', { role: 'group', 'aria-label': 'Tempo' }, Object.entries(TEMPOS).map(([k, [t]]) => h('button', { type: 'button', 'data-k': k, onclick: () => send({ t: 'set', v: { tempo: k } }) }, t)));
  const reveal = h('input', { type: 'checkbox', id: 'set-reveal', onchange: (e) => send({ t: 'set', v: { reveal: e.target.checked } }) });
  const start = h('button.btn.main', { onclick: () => { snd.wake(); send({ t: 'start' }); } }, 'Kartları payla');
  const mix = h('button.btn', { onclick: () => { snd.wake(); wantDraft = true; if (S.draft) drawDraft(); else { snd.play('flip'); send({ t: 'shuffle' }); } } }, 'Kartları qarışdır');
  const bot = h('button.btn', { onclick: () => { snd.play('tap'); send({ t: 'bot' }); } }, 'Bot əlavə et');
  const tempoNote = h('p.hint'), auto = h('button.link.auto', { type: 'button', onclick: () => { snd.play('tap'); send({ t: 'set', v: { citizens: null } }); } }, 'Vətəndaşı oyunçu sayına görə avtomatik say');
  const tunes = h('.tunes', { role: 'radiogroup', 'aria-label': 'Fon musiqisi' }, Object.entries(TUNES).map(([k, [t, d]]) => h('label', {}, h('input', { type: 'radio', name: 'tune', value: k, onchange: () => { snd.wake(); send({ t: 'set', v: { music: k } }); } }), h('span', {}, h('b', {}, t), h('small', {}, d)))));
  const lists = [h('ul.roles', {}, MAIN.map(row)), h('details', {}, h('summary', {}, 'Əlavə rollar'), h('ul.roles', {}, EXTRA.map(row)))];
  mount('lobby',
    h('section.room', {}, backBtn(), h('strong.code', {}, S.demo ? 'Demo otağı' : 'Otağınız açıqdır'), h('p', {}, 'Link açan birbaşa bura düşür, kod lazım deyil.'), h('.share', {}, wa, h('button.btn', { onclick: copy }, 'Linki kopyala'), url)),
    h('section.crowd', {}, h('h2', {}, 'Oyunçular'), seats),
    h('section.panel', {}, h('h2', {}, 'Kartlar'), ...lists, auto, h('.actions', {}, bot, mix, start), hint, h('h3', {}, 'Duel nə qədər çəksin?'), tempo, tempoNote, h('h3', {}, 'Fon musiqisi'), tunes, studio(), h('label.switch', {}, h('span', {}, 'Ölənin rolu açılsın'), reveal), h('button.link', { onclick: leave }, 'Otağı bağla')),
    talk.box);
  ui = { seats, hint, wa, url, tempo, tempoNote, auto, tunes, reveal, start, bot, mix, rows: [...stage.querySelectorAll('.roles li')], ...talk };
}
// Aparıcının öz səsi ilə elanlar. Brauzer mikrofonu yalnız https-də və oyunun açıldığı kompüterdə (localhost) verir.
// İnternetdə yazı aparıcının öz brauzerində qalır, serverə getmir.
const LINES = { night: ['Gecə başlayır', 'Şəhər yatır, mafiya oyanır.'], police: ['Komissarın növbəsi', 'Mafiya yatır, komissar oyanır.'], dawn: ['Səhər', 'Səhər açıldı, hamı oyanır.'], ballot: ['Səsvermə', 'Səsvermə başlayır.'], duel: ['Duel', 'Duel başlayır.'] };
function studio() {
  const local = isSecureContext, box = h('details.studio', {}, h('summary', {}, 'Öz səsinizlə elanlar'));
  if (!local) { box.append(h('p.hint', {}, 'Səsi yalnız oyunun açıldığı kompüterdə, localhost səhifəsində yazmaq olur. Yazılan səs burada da eşidiləcək.')); return box; }
  let live = null;
  const save = async (k, wav) => {
    if (snd.own) { if (!await snd.keep(k, wav)) toast('Səs saxlanmadı, yenidən yoxlayın.'); await snd.lines(); draw(); return; }
    const s = seat(), r = s && await fetch('/voice', { method: wav ? 'POST' : 'DELETE', headers: { 'x-code': s.code, 'x-token': s.token, 'x-kind': k }, body: wav ?? undefined }).catch(() => null);
    if (!r?.ok) toast('Səs saxlanmadı, yenidən yoxlayın.');
    await snd.lines(); draw();
  };
  const make = async (k, buf) => { try { await save(k, await snd.toWav(buf)); } catch (e) { toast(e.message === 'quiet' ? 'Səs eşidilmədi, mikrofona yaxın danışın.' : 'Bu səsi açmaq olmadı.'); draw(); } };
  const rec = async (k) => {
    snd.wake();
    if (live) { live.stop(); return; }
    let mic; try { mic = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast('Mikrofona icazə verilmədi.'); return; }
    const r = live = new MediaRecorder(mic), parts = [];
    r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = async () => { live = null; clearTimeout(end); snd.hush(false); mic.getTracks().forEach((t) => t.stop()); await make(k, await new Blob(parts).arrayBuffer()); };
    const end = setTimeout(() => r.state === 'recording' && r.stop(), 15000);
    snd.hush(true); r.kind = k; r.start(); draw();
  };
  const rows = Object.entries(LINES).map(([k, [t, say]]) => {
    const go = h('button.btn', { type: 'button', onclick: () => rec(k) }), hear = h('button.btn', { type: 'button', onclick: () => { snd.wake(); snd.say(k); } }, 'Dinlə'), del = h('button.link', { type: 'button', onclick: () => save(k) }, 'Sil');
    const file = h('input.file', { id: `v-${k}`, type: 'file', accept: 'audio/*', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) { snd.wake(); await make(k, await f.arrayBuffer()); } } });
    return { k, go, hear, del, el: h('li', {}, h('b', {}, t), h('span', {}, `“${say}”`), h('.voicebtns', {}, go, hear, file, h('label.link', { for: `v-${k}` }, 'Fayl seç'), del)) };
  });
  const draw = () => rows.forEach(({ k, go, hear, del, el }) => { const on = live?.kind === k, has = !!snd.voices[k]; setText(go, on ? 'Bitir' : has ? 'Yenidən yaz' : 'Səsimi yaz'); go.classList.toggle('main', on); go.disabled = !!live && !on; hear.hidden = del.hidden = !has; el.classList.toggle('has', has); });
  box.append(h('p.hint', {}, '“Səsimi yaz” basın, cümləni deyin, “Bitir” basın. Elan mərhələ başlayanda yalnız sizin cihazınızdan səslənir.' + (snd.own ? ' Yazı yalnız bu cihazda saxlanır, başqa telefondan aparıcılıq etsəniz, orada yenidən yazın.' : '')), h('ul', {}, rows.map((r) => r.el)));
  snd.lines().then(draw); draw();
  return box;
}
function drawLobby() {
  const mod = S.me.mod, n = S.players.length;
  syncSeats(ui.seats, S.players);
  for (const p of S.players) {
    const e = ui.seats.querySelector(`[data-id="${p.id}"]`);
    setText($('.tag', e), p.bot ? 'bot' : !p.online ? 'bağlantısı yoxdur' : p.photo ? '' : 'şəkil çəkməyib');
    if (mod && !$('.kick', e)) e.append(h('button.kick', { 'aria-label': `${p.name}: masadan çıxar`, onclick: () => send({ t: 'kick', id: p.id }) }, '×'));
  }
  ui.seats.querySelectorAll('.empty').forEach((e) => e.remove());
  for (let i = n; i < Math.min(S.min, 8); i++) ui.seats.append(h('.seat.empty', { 'aria-hidden': 'true' }));
  if (!mod) {
    setText(ui.hint, S.mod?.online ? `Aparıcı: ${S.mod.name}. Kartları o paylayacaq.` : 'Aparıcının bağlantısı kəsilib, gözləyin.');
    setText(ui.deck, 'Dəst: ' + Object.entries(S.deck).map(([r, c]) => `${c} ${ROLE[r].name.toLocaleLowerCase('az')}`).join(', '));
    for (const r of Object.keys(S.deck)) for (const l of [0, 1]) new Image().src = roleArt(r, l); // əvvəlcədən yüklənir, kart gecikmir
    return;
  }
  const link = invite();
  setText(ui.url, link);
  ui.wa.href = 'https://wa.me/?text=' + encodeURIComponent(`Tural AI-\u2060ın yaratdığı mafiya oyununa xoş gəlmisiniz!\nMAFIA: Gecənin Sirləri\n\n${net ? 'Linki açın' : 'Eyni Wi-Fi-a qoşulub linki açın'}, şəklinizi çəkin, adınızı yazın və oyuna girin.\n${link}`);
  for (const li of ui.rows) {
    const r = li.dataset.r, c = r === 'citizen' ? citizens() : S.settings.roles[r];
    setText($('output', li), String(c)); li.classList.toggle('none', !c);
    const i = $('img', li), src = roleArt(r); if (i.getAttribute('src') !== src) i.src = src;
  }
  for (const b of ui.tempo.children) b.setAttribute('aria-pressed', String(b.dataset.k === S.settings.tempo));
  ui.reveal.checked = S.settings.reveal; ui.bot.disabled = n >= 20; ui.start.disabled = ui.mix.disabled = !S.ready;
  const [, , duel] = TEMPOS[S.settings.tempo];
  setText(ui.tempoNote, `Duel üçün ${duel} saniyə, səsvermə üçün 60 saniyə vaxt olur. Gecənin və müzakirənin vaxtı yoxdur, onları siz bitirirsiniz.`);
  ui.auto.hidden = S.cards === null;
  for (const i of ui.tunes.querySelectorAll('input')) i.checked = i.value === S.settings.music;
  setText(ui.mix, S.draft ? 'Kimə nə düşüb?' : 'Kartları qarışdır');
  drawDraft();
  setText(ui.hint, S.cards !== null && n !== S.cards ? (n < S.cards ? `${S.cards} kart seçmisiniz, masada ${n} nəfər var. Daha ${S.cards - n} oyunçu və ya bot lazımdır.` : `${S.cards} kart seçmisiniz, masada ${n} nəfər var. ${n - S.cards} kart artırın.`) : n < S.min ? `Bu kartlar üçün ən azı ${S.min} oyunçu lazımdır, hələ ${n} nəfərdir.` : 'Rol şəklini dəyişmək üçün kiçik portretə toxunun.');
}
// Aparıcı kartları paylamazdan əvvəl kimə nə düşdüyünü görür və istədiyi qədər yenidən qarışdırır.
let wantDraft = false, draftKey = '';
function drawDraft() {
  if (!wantDraft) return;
  const box = $('.draft', overlay);
  if (!S.draft) { if (box) { wantDraft = false; closeOverlay(); } return; }
  const key = JSON.stringify([S.draft, S.players.map((p) => [p.photo, p.look])]);
  if (box && key === draftKey) return;
  draftKey = key;
  const grid = h('.dealt', {}, S.players.map((p, i) => { const r = S.draft[p.id];
    return h('figure', { 'data-team': ROLE[r].team, style: `--i:${i}` }, h('.duoimg', {}, h('img', { src: face(p), alt: '' }), h('img', { src: roleArt(r, p.look), alt: '' })), h('figcaption', {}, h('b', {}, p.name), h('span', {}, ROLE[r].name))); }));
  if (box) { $('.dealt', box).replaceWith(grid); return; }
  const shut = () => { wantDraft = false; closeOverlay(); };
  openOverlay('rules', h('.sheet.draft', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Kimə hansı kart düşüb' },
    h('h2', {}, 'Kimə hansı kart düşüb'), h('p', {}, 'Bunu yalnız siz görürsünüz. Bəyənməsəniz, yenidən qarışdırın.'), grid,
    h('.actions', {}, h('button.btn', { onclick: () => { snd.play('flip'); send({ t: 'shuffle' }); } }, 'Yenidən qarışdır'), h('button.btn.main', { onclick: () => { snd.wake(); shut(); send({ t: 'start' }); } }, 'Kartları payla')),
    h('button.link', { onclick: shut }, 'Geri')));
}
// Geri: lobbidə oyunçu yerini boşaldır. Aparıcının otağı və gedən oyundakı yer isə saxlanır, ana səhifədən qayıtmaq olur.
function goBack() {
  snd.play('tap');
  const demo = !!S.demo, gone = demo || (!S.me.mod && ['lobby', 'end'].includes(S.phase));
  if (gone) { send({ t: 'leave' }); if (!demo) store.del('last'); } else { const l = store.get('last'); if (l) store.set('last', { ...l, at: Date.now() }); }
  const mod = S.me.mod, back = `?r=${S.code}`;
  awake(false); store.del('seat', sessionStorage); S = null; chat = []; deadline = null; asks.replaceChildren();
  document.body.classList.remove('is-mod');
  history.replaceState(null, '', mod || demo ? location.pathname : back);
  closeOverlay(); home();
  if (!gone) { ws.quiet = true; ws.close(); }
}
const backBtn = () => h('button.goback', { type: 'button', 'aria-label': 'Geri qayıt', onclick: goBack }, h('i', { 'aria-hidden': 'true' }), h('span', {}, 'Geri'));
function leave() {
  if (S?.me.mod ? !confirm('Otaq hamı üçün bağlanacaq. Bağlayırsınız?') : S && !['lobby', 'end'].includes(S.phase) && !confirm('Oyundan çıxsanız, yerinizə bot oynayacaq. Çıxırsınız?')) return;
  // Oyunçu çıxanda da qonaq səhifəsində qalır: təsadüfən ikinci otaq açmasın.
  send({ t: 'leave' }); history.replaceState(null, '', !S || S.me.mod || S.demo ? location.pathname : `?r=${S.code}`); dropSeat();
}

// ── Oyunçu kartları ────────────────────────────────────────────
function syncSeats(box, list, click) {
  const have = new Map([...box.querySelectorAll('[data-id]')].map((e) => [e.dataset.id, e]));
  list.forEach((p, i) => {
    let e = have.get(p.id);
    have.delete(p.id);
    if (!e) {
      e = h('.seat', { 'data-id': p.id, style: `--i:${i}` }, h('button.photo', { type: 'button', onclick: () => click?.(p.id) }, h('img', { alt: '', draggable: 'false' })), h('.votes'), h('span.name'), h('span.tag'));
      if (!click) $('.photo', e).tabIndex = -1;
      box.insertBefore(e, box.children[i] ?? null);
    }
    const img = $('img', e), src = face(p);
    if (img.getAttribute('src') !== src) img.src = src;
    setText($('.name', e), p.id === S.me.id ? `${p.name} (siz)` : p.name);
    e.classList.toggle('me', p.id === S.me.id);
    e.classList.toggle('off', !p.online);
  });
  have.forEach((e) => e.remove());
}

// ── Masa ───────────────────────────────────────────────────────
const fuse = () => h('.fuse', { 'aria-hidden': 'true' }, h('i.filter'), h('i.paper'), h('i.ember'));
function table() {
  const talk = chatBox('Yazın…');
  const seats = h('.seats'), ask = h('h2.ask'), sub = h('p.sub'), when = h('span.when'), secs = h('span.secs', { role: 'timer' }), bar = fuse();
  const gone = h('p.gone', { role: 'status', hidden: true }), eyes = h('p.eyes', { hidden: true }), act = h('.act'), who = h('ul.who', { 'aria-label': 'Kim kimə səs verib' }), role = S.me.mod || S.me.watch ? null : h('button.mycard', { onclick: () => { snd.play('flip'); card(); }, 'aria-label': 'Rol kartım' }, h('img', { src: 'icon.svg', alt: '' }));
  mount('table', h('header.top', {}, backBtn(), role, h('.clock', {}, h('.row', {}, when, secs), bar)), h('section.board', {}, gone, h('.prompt', {}, ask, sub), seats, who, act, eyes), talk.box);
  ui = { gone, eyes, seats, ask, sub, when, secs, bar, act, who, role, ...talk };
}
function tapSeat(id) {
  const me = S.me; snd.wake();
  if (me.watch) return;
  if (me.mod && S.phase !== 'revenge') return;
  if (['night', 'police', 'revenge'].includes(S.phase)) {
    if (!me.targets.includes(id)) { if (me.targets.length && S.phase !== 'revenge') toast(id === me.id ? 'Özünüzü seçə bilməzsiniz.' : ERR.target); return; }
    send({ t: 'act', id }); if (!dark()) { snd.play('tap'); vibrate(12); } // gecə toxunuş eşidilməsin
  } else if (S.phase === 'duel') {
    if (me.alive && !me.canVote) { toast('Dueldə olan səs vermir.'); return; }
    if (me.canVote) { send({ t: 'vote', id }); snd.play('stamp'); vibrate(18); }
  } else if (S.phase === 'day' || S.phase === 'ballot') {
    if (!me.alive) return;
    if (id === me.id) { toast('Özünüzə səs verə bilməzsiniz.'); return; }
    if (!S.players.find((p) => p.id === id)?.alive) return;
    const mine = S.players.find((p) => p.id === me.id); // eyni şəklə ikinci toxunuş səsi geri götürür
    send({ t: 'vote', id: mine.voted === id ? null : id }); snd.play('stamp'); vibrate(18);
  }
}
// “Kim → kimə” sətirləri: ən çox səs alan yuxarıda.
function ballots(votes) {
  const n = (t) => Object.values(votes).filter((x) => x === t).length, by = (id) => S.players.find((p) => p.id === id);
  return Object.entries(votes).filter(([a, b]) => by(a) && by(b)).sort((a, b) => n(b[1]) - n(a[1]) || a[1].localeCompare(b[1]))
    .map(([a, b]) => h('li', {}, h('img', { src: face(by(a)), alt: '' }), h('span', {}, by(a).name), h('i', { 'aria-label': 'səs verdi:' }, '→'), h('b', {}, by(b).name), h('img', { src: face(by(b)), alt: '' })));
}
const votesFor = (p) => S.players.filter((v) => v.voted === p.id).length;
const heat = (p) => votesFor(p) * 100 + (S.marks[p.id] ?? 0); // siyahılarda sıra: əvvəl səs, sonra aparıcının xalı
// Aparıcı üçün: hazırda duelə kim gedir. Qayda game/room.js, resolveBallot ilə eynidir.
function leading() {
  const list = S.players.filter((p) => p.alive && votesFor(p)).sort((a, b) => heat(b) - heat(a));
  const n = list.map(votesFor), low = n[1] >= n[0] - 1 ? n[0] - 1 : n[1] ?? 1;
  return list.filter((p) => votesFor(p) >= low).map((p) => `${p.name} (${votesFor(p)} səs)`).join(', ');
}
// Ehtiyat yol: aparıcı səsverməsiz, özü iki nəfər seçib duelə çıxarır.
function pickDuel() {
  const list = S.players.filter((p) => p.alive).sort((a, b) => heat(b) - heat(a));
  const pts = (p) => (p ? heat(p) : 0);
  let on = [];
  if (pts(list[0]) && pts(list[1]) > pts(list[2])) on = [list[0].id, list[1].id];
  else if (pts(list[0]) > pts(list[1])) on = [list[0].id];
  const go = h('button.btn.main', { onclick: () => { snd.wake(); send({ t: 'duel', ids: on }); } }, 'Dueli başlat');
  const items = list.map((p) => h('button.duelist', { type: 'button', onclick: () => { on = on.includes(p.id) ? on.filter((x) => x !== p.id) : [...on, p.id].slice(-2); snd.play('tap'); show(); } },
    h('img', { src: face(p), alt: '' }), h('b', {}, p.name), h('span', {}, [votesFor(p) && `${votesFor(p)} səs`, S.marks[p.id] && `${S.marks[p.id]} xal`].filter(Boolean).join(', ') || 'səs yoxdur')));
  const show = () => { items.forEach((e, i) => e.setAttribute('aria-pressed', String(on.includes(list[i].id)))); go.disabled = on.length !== 2; };
  show();
  openOverlay('rules', h('.sheet.duelpick', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Duelə çıxanlar' }, h('h2', {}, 'Duelə kim çıxır?'), h('p', {}, 'Ən çox səs toplayanlar yuxarıdadır. İki nəfər seçin.'),
    h('.duelists', {}, items), h('.actions', {}, h('button.btn', { onclick: closeOverlay }, 'Geri'), go)));
}
// Masa kimi çıxarırsa, aparıcı onu siyahıdan seçib oyundan çıxarır.
function pickOut() {
  const tie = S.phase === 'verdict', list = S.players.filter((p) => p.alive).sort((a, b) => heat(b) - heat(a));
  let on = null;
  const go = h('button.btn.main', { onclick: () => { snd.wake(); send({ t: 'expel', id: on }); } });
  const items = list.map((p) => h('button.duelist', { type: 'button', onclick: () => { on = on === p.id ? null : p.id; snd.play('tap'); show(); } },
    h('img', { src: face(p), alt: '' }), h('b', {}, p.name), h('span', {}, votesFor(p) ? `${votesFor(p)} səs` : 'səs yoxdur')));
  const show = () => { items.forEach((e, i) => e.setAttribute('aria-pressed', String(on === list[i].id))); go.disabled = !on; setText(go, on ? `${list.find((p) => p.id === on).name} oyundan çıxsın` : 'Bir nəfər seçin'); };
  show();
  openOverlay('rules', h('.sheet.duelpick', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Oyundan çıxar' }, h('h2', {}, 'Kim oyundan çıxır?'), h('p', {}, 'Masa kimi çıxarırsa, onu seçin. Sonra geri qaytarmaq olmur.'),
    h('.duelists', {}, items), h('.actions', {}, h('button.btn', { onclick: () => (tie ? paper() : closeOverlay()) }, 'Geri'), go)));
}
const outBtn = () => h('button.btn', { onclick: () => { snd.wake(); snd.play('tap'); pickOut(); } }, 'Oyundan çıxar');
// Müzakirə, səsvermə və ya duel gedərkən aparıcı istədiyi an gecəyə keçir.
const toNight = (label = 'Gecəyə keç') => h('button.btn', { onclick: () => { snd.wake(); const { phase } = S; if (!['ballot', 'duel'].includes(phase) || confirm('Səslər sayılmayacaq və bu gün heç kim getməyəcək. Gecəyə keçirsiniz?')) send({ t: 'night', phase }); } }, label);
// Kamikadzenin düyməsi yalnız onun telefonundadır.
const blastBtn = () => h('button.btn.blastbtn', { onclick: () => { snd.wake(); if (confirm('Özünüzü partladırsınız? Oyundan çıxacaqsınız və bir nəfəri özünüzlə aparacaqsınız.')) { closeOverlay(); send({ t: 'blast' }); } } }, 'Özünü partlat');
// Gecə aparıcıya: indi kim seçir, nə seçib və səslə nə demək lazımdır.
const picks = () => S.players.filter((p) => p.alive && S.me.pack[p.id] && (S.phase === 'police' ? p.role === 'detective' : ROLE[p.role].team === 'mafia'));
function script() {
  const nm = (id) => S.players.find((p) => p.id === id).name, done = picks(), said = done.map((p) => `${p.name} → ${nm(S.me.pack[p.id])}`).join(', ');
  if (S.phase === 'police') return done.length ? `${said}. Deyin: “Komissar gözünü yumsun, hamı gözünü açsın”, sonra təsdiqləyin.` : S.players.some((p) => p.alive && p.role === 'detective') ? 'Deyin: “Mafiya gözünü yumsun. Komissar gözünü açsın və telefonda birini seçsin.”' : 'Komissar oyunda yoxdur. Bilinməsin deyə yenə deyin: “Komissar gözünü açsın”, bir az gözləyib davam edin.';
  const all = S.players.filter((p) => p.alive && ROLE[p.role].team === 'mafia').length, split = new Set(done.map((p) => S.me.pack[p.id])).size > 1;
  if (!done.length) return 'Deyin: “Hamı gözünü yumsun. Mafiya gözünü açsın və telefonda birini seçsin.”';
  return `${said}. ${done.length < all ? `Seçdi: ${done.length} / ${all}.` : split ? 'Fərqli adamlar seçiblər, razılaşsınlar.' : 'Hamısı seçdi, təsdiqləyin.'}`;
}
const END = 'Vaxtı bitir', NEXT = { reveal: END, wait: 'Birinci gecəni başlat', night: 'Təsdiqlə, komissara keç', police: 'Təsdiqlə, səhər açılsın', dawn: 'Müzakirəyə keç', ballot: END, duel: END, verdict: 'Davam et', revenge: 'Davam et' };
function drawTable() {
  const { phase, me } = S, police = phase === 'police', night = police || phase === 'night', first = S.first, duel = phase === 'duel', ballot = phase === 'ballot', day = phase === 'day', voting = duel || ballot || day, mod = me.mod, revenge = phase === 'revenge', pick = night || revenge;
  const by = Object.fromEntries(S.players.map((p) => [p.id, p])), myTurn = revenge && S.avenger === me.id, inDuel = duel && S.duel.includes(me.id), canVote = me.canVote, mine = voting ? by[me.id]?.voted : pick ? me.target : null;
  setText(ui.when, night ? `${ord(S.day)} gecə` : duel ? 'Duel' : first ? '1-ci gecə' : ballot ? 'Səsvermə' : revenge ? 'Son partlayış' : S.day ? `${ord(S.day)} gün` : 'Kartlar paylandı');
  const r = ROLE[me.role];
  setText(ui.ask, mod ? { reveal: 'Hər kəs kartını görür', wait: 'Hər şey hazırdır', night: 'Mafiyanın növbəsidir', police: 'Komissarın növbəsidir', dawn: 'Səhər açıldı', day: 'Kim kimdən şübhələnir?', ballot: first ? 'Kim kimdən şübhələnir?' : 'Səsvermə gedir', duel: 'Duel gedir', verdict: 'Qərar verildi', revenge: 'Kamikadze hədəf seçir' }[phase]
    : revenge ? (myTurn ? 'Kimi özünüzlə aparırsınız?' : S.self ? 'Kamikadze özünü partladır!' : 'Kamikadze tək getmir') : me.watch ? 'Siz izləyirsiniz' : !me.alive ? 'Siz artıq kölgəsiniz' : phase === 'wait' ? 'Kartınızı yadda saxlayın' : police && me.role !== 'detective' ? 'Komissar hədəfini seçir' : night && !police && me.role === 'detective' ? 'Növbəniz mafiyadan sonradır' : night && !me.targets.length ? 'Siz yatırsınız' : night ? r.ask : inDuel ? 'Siz dueldəsiniz' : duel ? 'Hansı getməlidir?' : first ? 'Kimdən şübhələnirsiniz?' : ballot ? 'Duelə kim çıxsın?' : 'Kim yalan danışır?');
  setText(ui.sub, mod ? (S.waiting ? 'Vaxt dayanıb. Gözləmək istəmirsinizsə, onsuz davam edin.' : S.paused ? 'Oyun fasilədədir.' : day ? (leading() ? `Duelə gedir: ${leading()}` : 'Oyunçular şübhələndikləri adamın şəklinə toxunur, səslər burada görünür. + ilə öz qeydinizi yaza bilərsiniz.') : ballot ? (leading() ? `Duelə gedir: ${leading()}` : 'Ən çox səs alan və ondan bir səs geri qalan duelə çıxacaq. Bərabər olanların hamısı çıxır.') : night ? script() : duel ? 'Kimin kimə səs verdiyini hamı görür.' : revenge && me.targets.length ? (me.target ? `${by[S.avenger].name} özü ilə ${by[me.target].name} adlı oyunçunu aparır. Düzdürsə, təsdiqləyin.` : `${by[S.avenger].name} kimi deyirsə, onun şəklinə toxunun. Öz telefonundan da seçə bilər.`) : 'Bütün rolları yalnız siz görürsünüz. Ekranı oyunçulara göstərməyin.')
    : S.waiting ? 'Vaxt dayanıb, qayıdan kimi davam edəcəyik.' : S.paused ? 'Aparıcı fasilə elan etdi.' : myTurn ? (me.target ? `Seçiminiz: ${by[me.target].name}. Aparıcı təsdiqləyənədək dəyişə bilərsiniz.` : 'Şəklə toxunun və ya adını aparıcıya deyin.') : revenge ? 'İndi bir nəfəri də özü ilə aparacaq.'
    : me.watch ? 'Kartları yalnız oyunun sonunda görəcəksiniz. Növbəti oyunda masaya oturursunuz.'
    : !me.alive ? 'İzləyin və ruhlarla söhbət edin, dirilər sizi eşitmir.'
    : phase === 'wait' ? 'Gecəni aparıcı başladacaq. Karta yenidən baxmaq üçün yuxarıdakı karta toxunun.'
    : police && me.role !== 'detective' ? 'Bir azdan səhər açılacaq.' : night && !police && me.role === 'detective' ? 'Mafiya seçimini bitirəndən sonra siz vuracaqsınız.'
    : night && !me.targets.length ? 'Gecə yalnız mafiya oyaqdır. Səhəri gözləyin.'
    : night ? (me.target ? `Seçiminiz: ${by[me.target].name}. ${S.duration ? 'Vaxt bitənədək' : 'Aparıcı təsdiqləyənədək'} dəyişə bilərsiniz.` : ['mafia', 'don'].includes(me.role) ? 'Şəklə toxunun. Aşağıda yoldaşlarınızla yazışın, başqa heç kim görmür.' : 'Portretə toxunun.')
    : inDuel ? 'Özünüzü müdafiə edin. Qalanlar sizlərdən birinə səs verir.'
    : duel ? (mine ? `Seçiminiz: ${by[mine].name}. Vaxt bitənədək dəyişə bilərsiniz.` : 'Getməli olanın şəklinə toxunun. Yalnız birinə səs verə bilərsiniz.') : ballot ? (mine ? `Səsiniz: ${by[mine].name}. Vaxt bitənədək dəyişə bilərsiniz.` : 'Şübhələndiyinizin şəklinə toxunun. Ən çox səs alanlar duelə çıxacaq.') : mine ? `“${by[mine].name} duelə çıxsın” dediniz. Dəyişmək üçün başqa şəklə toxunun, geri götürmək üçün yenə ona.` : 'Kimdən şübhələnirsinizsə, şəklinə toxunun: duelə çıxsın. Ən çox səs alanlar çıxacaq. Kimin kimə səs verdiyini hamı görür.');
  const lost = lostNames();
  ui.gone.hidden = !lost.length; setText(ui.gone, lost.length ? `${lost.join(', ')} oyunda yoxdur. ${lost.length > 1 ? 'Geri dönsünlər' : 'Geri dönsün'}, davam edəcəyik.` : '');
  ui.eyes.hidden = !S.watchers.length; setText(ui.eyes, `İzləyir: ${S.watchers.join(', ')}`);
  const shown = duel ? S.duel.map((id) => by[id]) : S.players;
  syncSeats(ui.seats, shown, tapSeat);
  ui.sub.classList.toggle('lead', mod && !duel && voting && !S.paused && !!leading());
  ui.seats.classList.toggle('arena', duel); ui.seats.classList.toggle('crowded', duel && shown.length > 2);
  ui.seats.classList.toggle('many', !mod && S.players.length > 8); ui.seats.classList.toggle('duo', mod && !duel);
  for (const p of shown) {
    const e = ui.seats.querySelector(`[data-id="${p.id}"]`), b = $('.photo', e);
    const can = pick ? me.targets.includes(p.id) : duel ? canVote : canVote && p.alive && p.id !== me.id;
    // Yan-yana oturanlar ekrana baxa bilər: mafiya yoldaşı yalnız gecə görünür.
    const role = p.role && (mod || !p.alive || (night && p.id !== me.id)) ? p.role : null;
    e.classList.toggle('dead', !p.alive); e.classList.toggle('chosen', !!mine && mine === p.id);
    e.classList.toggle('dim', night && me.targets.length > 0 && !can && p.alive);
    if (role) e.dataset.team = ROLE[role].team; else delete e.dataset.team;
    if (mod && p.role) { let i = $('.roleimg', b); if (!i) b.append(i = h('img.roleimg', { alt: '' })); const src = roleArt(p.role, p.look); if (i.getAttribute('src') !== src) i.src = src; }
    b.setAttribute('aria-disabled', String(!can)); b.setAttribute('aria-pressed', String(!!mine && mine === p.id));
    if (duel && canVote) b.dataset.vote = mine === p.id ? 'Səsiniz burada' : 'Səs ver'; else if (!duel && canVote && mine === p.id) b.dataset.vote = 'Duelə çıxsın'; else if (revenge && mine === p.id) b.dataset.vote = 'Özü ilə aparır'; else delete b.dataset.vote;
    const sus = S.marks[p.id] ?? 0;
    if (sus && p.alive) e.dataset.sus = sus; else delete e.dataset.sus;
    if (mod) {
      let s = $('.step', e);
      if (!s) e.append(s = h('.step', {}, h('button', { type: 'button', 'aria-label': `${p.name}: şübhəni azalt`, onclick: () => { snd.play('tap'); send({ t: 'suspect', id: p.id, d: -1 }); } }, '−'), h('output'), h('button', { type: 'button', 'aria-label': `${p.name}: şübhə əlavə et`, onclick: () => { snd.wake(); snd.play('stamp'); send({ t: 'suspect', id: p.id, d: 1 }); } }, '+')));
      s.hidden = !day || !p.alive; setText($('output', s), String(sus));
    }
    const aim = mod && me.pack[p.id] ? ` → ${by[me.pack[p.id]].name}` : '';
    const tag = role ? ROLE[role].name + aim : !p.alive ? 'öldü' : S.called?.[p.id] ? `${S.called[p.id]} səslə çıxdı` : sus && !mod ? `${sus} şübhə` : S.away.includes(p.id) || !p.online ? 'oyunda yoxdur' : '';
    e.classList.toggle('off', S.away.includes(p.id) || !p.online);
    setText($('.tag', e), tag);
    b.setAttribute('aria-label', [p.name, tag].filter(Boolean).join(', '));
    const who = voting ? S.players.filter((v) => v.voted === p.id) : pick && !mod ? Object.keys(me.pack).filter((k) => k !== me.id && me.pack[k] === p.id).map((k) => by[k]) : [];
    const box = $('.votes', e), key = who.map((v) => v.id).join();
    if (box.dataset.key !== key) { box.dataset.key = key; box.replaceChildren(...who.map((v) => h('img', { src: face(v), alt: v.name, title: v.name }))); }
  }
  const said = voting ? ballots(Object.fromEntries(S.players.filter((p) => p.voted).map((p) => [p.id, p.voted]))) : [], saidKey = voting ? S.players.map((p) => p.voted ?? '').join() : '';
  if (ui.who.dataset.k !== saidKey) { ui.who.dataset.k = saidKey; ui.who.replaceChildren(...said); }
  const voters = voting ? S.players.filter((p) => p.voter) : [], cast = voting ? `Səs verdi: ${voters.filter((p) => p.cast).length} / ${voters.length}` : '';
  let k = '', el = [];
  if (mod) {
    k = `m${phase}${S.paused}${S.waiting}${cast}${revenge && !!me.target}${night && picks().length}`;
    el = day ? [toNight(), outBtn(), h('button.btn', { onclick: () => { snd.wake(); snd.play('tap'); pickDuel(); } }, 'Duelə özüm seçim'), h('button.btn.main', { onclick: () => { snd.wake(); send({ t: 'ballot' }); } }, 'Səsverməyə keç'), h('p.cast', {}, cast)] : [S.duration > 0 && h('button.btn', { onclick: () => send({ t: 'pause' }) }, S.waiting ? 'Onsuz davam et' : S.paused ? 'Davam etdir' : 'Fasilə'), voting && toNight(), voting && outBtn(), phase === 'wait' && toNight('Birbaşa mafiya gecəsi'), phase === 'wait' && h('button.btn', { onclick: () => { snd.play('flip'); wantDraft = true; send({ t: 'shuffle' }); } }, 'Yenidən qarışdır'), h('button.btn.main', { onclick: () => { snd.wake(); const p = S.phase; if (dark() && !picks().length && !confirm(p === 'night' ? 'Mafiya hələ heç kimi seçməyib. Seçimsiz davam edirsiniz?' : 'Komissar hələ heç kimi seçməyib. Seçimsiz səhər açılsın?')) return; send({ t: 'next', phase: p }); } }, night && !picks().length ? 'Seçimsiz davam et' : revenge && me.targets.length ? (me.target ? 'Təsdiqlə, oyundan getsin' : 'Heç kimi aparmasın') : NEXT[phase]), voting && h('p.cast', {}, cast)].filter(Boolean);
  } else { k = cast + me.blast; el = [me.blast && blastBtn(), voting && h('p.cast', {}, cast)].filter(Boolean); }
  if (ui.act.dataset.k !== k) { ui.act.dataset.k = k; ui.act.replaceChildren(...el); }
}

// ── Söhbət ─────────────────────────────────────────────────────
function chatBox(placeholder) {
  const log = h('.log', { role: 'log', 'aria-live': 'polite' }), input = h('input', { id: 'say', maxlength: 240, placeholder, autocomplete: 'off', enterkeyhint: 'send', 'aria-label': 'Mesaj' });
  const form = h('form.say', { onsubmit: (e) => { e.preventDefault(); const t = input.value.trim(); if (t) { snd.wake(); send({ t: 'say', text: t, ch: S.me.channel }); input.value = ''; } } }, input, h('button.send', { 'aria-label': 'Göndər' }, '➤'));
  const quiet = h('p.quiet', { hidden: true });
  return { box: h('aside.chat', {}, h('h3.ch'), log, quiet, form, social(), rights()), log, input, form, quiet };
}
const CH = { all: 'Masa', mafia: 'Mafiyanın gizli söhbəti', ghost: 'Ruhların söhbəti' };
function drawChat() {
  if (!ui.log || !S) return;
  const c = S.me.channel;
  setText($('.ch', stage), CH[c] ?? 'Sükut');
  if (ui.log.dataset.ch === 'mafia' && c !== 'mafia') ui.input.value = ''; // yarımçıq gizli söz ümumi söhbətə keçməsin
  ui.log.dataset.ch = c ?? '';
  ui.form.hidden = !c; ui.quiet.hidden = !!c;
  setText(ui.quiet, S.me.watch ? 'İzləyicilər söhbətə yaza bilmir.' : 'Gecə şəhər susur. Səhər danışarsınız.');
  if (screen === 'table') ui.input.placeholder = c === 'mafia' ? 'Kimi vuraq? Yazın…' : 'Yazın…'; ui.input.closest('.chat').classList.toggle('secret', c === 'mafia');
  const byId = Object.fromEntries(S.players.map((p) => [p.id, p]));
  const near = ui.log.scrollHeight - ui.log.scrollTop - ui.log.clientHeight < 60;
  // Mafiyanın yazışması yalnız gecə görünür: gündüz yanındakı adam ekrana baxa bilər.
  const list = chat.filter((m) => m.ch !== 'mafia' || c === 'mafia' || S.me.mod || S.phase === 'end'), room = S.code + (c === 'mafia');
  if (ui.log.dataset.room !== room || (ui.log.firstChild && Number(ui.log.firstChild.dataset.n) !== list[0]?.n)) { ui.log.replaceChildren(); ui.log.dataset.room = room; }
  const seen = Number(ui.log.lastChild?.dataset.n ?? 0);
  for (const m of list) if (m.n > seen) ui.log.append(h('p', { 'data-n': m.n, 'data-ch': m.ch, class: m.from === S.me.id ? 'own' : null },
    byId[m.from] && h('img', { src: face(byId[m.from]), alt: '' }), h('span', {}, h('b', {}, m.name), ' ', m.text)));
  if (near || !seen) ui.log.scrollTop = ui.log.scrollHeight;
}

// ── Üst qatlar: kart, qəzet, final ─────────────────────────────
// Səhər kamikadze vurulubsa, əvvəl o partlayır.
const boomNext = () => S.event.kind === 'dawn' && S.event.deaths.some((id) => S.players.find((p) => p.id === id).role === 'kamikaze');
function openOverlay(kind, ...kids) {
  if (S?.me.mod && kind === 'news') kids.push(h('.actions', {}, S.event.kind === 'verdict' && S.event.tie && h('button.btn', { onclick: () => send({ t: 'duel' }) }, 'Dueli təkrarla'), S.event.kind === 'verdict' && S.event.tie && outBtn(), !boomNext() && (S.event.kind === 'dawn' || S.event.kind === 'revenge') && toNight('Mafiya gecəsinə keç'), h('button.btn.main', { onclick: () => send({ t: 'next', phase: S.phase }) }, S.event.kind === 'dawn' && !boomNext() ? 'Müzakirəyə keç' : S.event.tie ? 'Gecəyə keç' : 'Davam et'))); overlay.className = 'on ' + kind; overlay.replaceChildren(...kids); }
function closeOverlay() { clearTimeout(dealTimer); introEnd?.(); overlay.className = ''; overlay.replaceChildren(); cardOpen = false; }

let dealTimer, introEnd = null;
function flipCard(role, { open = false, small = false, name, look } = {}) {
  const r = ROLE[role];
  return h('.flip' + (open ? '.open' : '') + (small ? '.small' : '') + (lettered(role) ? '.lettered' : ''), { 'data-team': r.team },
    h('.back', {}, h('img', { src: 'icon.svg', alt: '' })),
    h('.front', {}, h('img', { src: roleArt(role, look), alt: '' }), h('.cap', {}, h('strong', {}, r.name), h('span', {}, name ?? TEAM[r.team]))));
}
// Oyunçunun öz şəkli və düşən kart yan-yana.
function pair(role, me) {
  const c = flipCard(role, { look: me.look }), wrap = h('.deal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Rol kartınız' });
  const info = h('.info', { 'aria-live': 'polite' });
  wrap.append(h('.pair', {}, h('figure.self', {}, h('img', { src: face(me), alt: '' }), h('.cap', {}, h('strong', {}, me.name), h('span', {}, 'Siz'))), h('.scene', {}, c)), info);
  return { c, wrap, info };
}
function roleInfo(role) {
  const r = ROLE[role], pals = r.team === 'mafia' ? S.players.filter((p) => p.role && p.id !== S.me.id && ROLE[p.role].team === 'mafia') : [];
  // Yoldaşların şəkli qaydadan əvvəldir ki, telefonda sürüşdürmədən görünsün.
  return [r.team === 'mafia' ? h('.pals', {}, h('b', {}, pals.length ? 'Sizinlə birgə mafiya:' : 'Bu oyunda tək mafiya sizsiniz.'), pals.length > 0 && h('ul', {}, pals.map((p) => h('li', {}, h('img', { src: face(p), alt: '' }), h('span', {}, p.name + (p.role === 'don' ? ' (Don)' : '')))))) : null, h('p.line', {}, r.line), h('p', {}, r.rule)].filter(Boolean);
}
const self = () => S.players.find((p) => p.id === S.me.id);
// 10 saniyə: 5 saniyə kart qaranlıqda fırlanır, sonra dayanıb xarakteri göstərir.
const SPIN = 5000;
function deal() {
  const role = S.me.role, { c, wrap, info } = pair(role, self()), late = Math.max(0, S.duration - S.remaining);
  const line = h('p.line', {}, 'Taleyiniz seçilir…');
  info.append(line, h('p', {}, 'Ekranı heç kimə göstərməyin.')); wrap.classList.add('dealing');
  openOverlay('deck', wrap);
  snd.dealCue(late / 1000);
  const open = () => {
    wrap.classList.replace('dealing', 'opened'); c.classList.add('open'); wrap.dataset.team = ROLE[role].team;
    info.replaceChildren(...roleInfo(role)); vibrate([60, 40, 160]);
  };
  if (late >= SPIN || matchMedia('(prefers-reduced-motion: reduce)').matches) { dealTimer = setTimeout(open, Math.max(0, SPIN - late)); return; }
  // Son yarım dövrəyə qədər kartın hər iki üzü bağlıdır, xarakter vaxtından əvvəl görünmür.
  const a = c.animate([
    { transform: 'rotateX(6deg) rotateY(0deg) scale(.86)', easing: 'cubic-bezier(.45,0,.75,.6)' },
    { transform: 'rotateX(-5deg) rotateY(1080deg) scale(.94)', offset: 0.45, easing: 'cubic-bezier(.25,.4,.5,1)' },
    { transform: 'rotateX(0deg) rotateY(2160deg) scale(1.02)', offset: 0.82, easing: 'cubic-bezier(.6,0,.3,1)' },
    { transform: 'rotateX(0deg) rotateY(2340deg) scale(1)' }], { duration: SPIN, fill: 'forwards' });
  a.currentTime = late;
  dealTimer = setTimeout(() => {
    c.classList.add('bare');
    dealTimer = setTimeout(() => { open(); a.cancel(); }, SPIN - Math.max(late, SPIN * 0.82));
  }, Math.max(0, SPIN * 0.82 - late));
}
const verdict = (n) => (n.boom ? (n.hit ? 'kamikadzedir. Vurdunuz, partladı və bir nəfəri özü ilə aparır.' : 'kamikadzedir, amma həkim onu xilas etdi.') : !n.guilty ? 'vətəndaşdır, səhv vurdunuz. Güllə yan keçdi, oyunda qalır.' : n.hit ? 'düz vurdunuz, oyunu tərk etdi.' : 'günahkardır, amma həkim onu xilas etdi.');
function card() {
  const { c, wrap, info } = pair(S.me.role, self());
  const checks = S.me.notes.filter((n) => n.kind === 'check').map((n) => h('p.note', {}, `${ord(n.night)} gecə: ${S.players.find((p) => p.id === n.target)?.name} ${verdict(n)}`));
  info.append(...roleInfo(S.me.role), ...checks, ...(S.me.blast ? [blastBtn()] : []), h('button.btn.main', { onclick: closeOverlay }, 'Gizlət'));
  openOverlay('deck', wrap); cardOpen = true;
  dealTimer = setTimeout(() => c.classList.add('open'), 150);
}

function paper() {
  const e = S.event, by = (id) => S.players.find((p) => p.id === id);
  const known = (p) => p.role && S.settings.reveal ? `Rolu: ${ROLE[p.role].name.toLocaleLowerCase('az')}.` : 'Rolu sirr olaraq qaldı.';
  let head, body, pics = [], note = null;
  if (e.kind === 'dawn') {
    const d = e.deaths.map(by);
    const cop = d.find((p) => p.id === e.mob && p.role === 'detective');
    head = cop ? 'Mafiyalar komissarı vurdu' : d.length > 1 ? 'Qanlı gecə' : e.shot && d[0].role === 'kamikaze' ? `Komissar kamikadzeni vurdu` : e.shot ? `Komissar ${d[0].name} adlı cinayətkarı vurdu` : d.length ? `${d[0].name} ölü tapıldı` : e.saved ? 'Həkim bir canı xilas etdi' : e.miss ? 'Komissar səhv vurdu' : 'Şəhər sakit gecə keçirdi';
    body = d.length ? d.map((p) => `${p.id === e.shot ? `${p.name} komissarın gülləsinə tuş gəldi.${p.role === 'kamikaze' ? ' İndi partlayır və bir nəfəri özü ilə aparacaq.' : ''}` : p === cop ? `Mafiyalar komissarı vurdu: ${p.name} səhər küçədə tapılıb.` : `${p.name} səhər küçədə tapılıb.`} ${known(p)}`).join(' ') : e.saved ? 'Gecə hücum olub, amma qurban sağdır. Adı açıqlanmır.' : e.miss ? 'Bu gecə heç kim ölmədi.' : 'Bu gecə heç kim ölmədi. Səbəbini isə hər kəs özü düşünsün.';
    if (e.miss) body += ' Komissar səhv vurdu: vətəndaşı vurdu, güllə yan keçdi. Vətəndaş oyunda qalır.';
    pics = d;
    const n = S.me.notes.filter((x) => x.night === S.day);
    const lines = n.map((x) => x.kind === 'check' ? `${by(x.target).name}: ${verdict(x)}` : x.kind === 'blocked' ? 'Bu gecə Müğənni sizi oyaladı.' : x.saved ? `${by(x.target).name} sizin sayənizdə sağdır.` : null).filter(Boolean);
    if (lines.length) note = h('.slip', {}, h('b', {}, 'Yalnız sizin üçün'), ...lines.map((t) => h('p', {}, t)));
  } else if (e.kind === 'revenge') {
    const a = by(e.by), t = e.took && by(e.took);
    head = e.self ? `${a.name} özünü partlatdı` : t ? `${a.name} tək getmədi` : `${a.name} tək getdi`;
    body = t ? `Kamikadze ${t.name} adlı oyunçunu da özü ilə apardı. ${known(t)}` : 'Kamikadze heç kimi özü ilə aparmadı.';
    pics = t ? [a, t] : [a];
  } else {
    const p = e.out && by(e.out), two = (e.duel ?? []).map(by).sort((a, b) => e.tally[b.id] - e.tally[a.id]);
    const score = two.map((x) => `${x.name}: ${e.tally[x.id]} səs`).join(', ');
    head = p ? `${p.name} oyunu tərk etdi` : 'Duel həll olunmadı';
    body = p && !e.duel ? `Masa qərarını verdi. ${known(p)}` : p ? `Dueldə son sözü masa dedi. ${score}. ${known(p)}` : `${score}. Səslər bərabərdir, heç kim getmir. Qərar aparıcınındır.`;
    pics = p ? [p] : two;
    if (Object.keys(e.votes ?? {}).length) note = h('.slip', {}, h('b', {}, 'Kim kimə səs verdi'), h('ul.who', {}, ballots(e.votes)));
  }
  openOverlay('news', h('.press', {}, h('article.paper', { 'data-n': pics.length },
    h('header', {}, h('span', {}, e.kind === 'dawn' ? 'Bakı' : 'Elan'), h('strong', {}, 'Gecə Xəbərləri'), h('span', {}, `№ ${S.day * 2 - (e.kind === 'dawn' ? 1 : 0)}`)),
    h('h2', {}, head),
    pics.length ? h('.pics', {}, pics.map((p) => h('figure', {}, h('img', { src: face(p), alt: p.name })))) : null,
    h('p', {}, body), h('.cols', { 'aria-hidden': 'true' })), note));
}
// Gecə vurulan: avtomat qəzetdəki şəkli gülləbaran edir, kağız deşik-deşik qalır.
function hole(x, y, size) {
  const rag = (r, n, k) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.283 + Math.random() * 0.25, d = r * (1 - k + Math.random() * k * 2); return `${(50 + Math.cos(a) * d).toFixed(1)},${(50 + Math.sin(a) * d).toFixed(1)}`; }).join(' ');
  const cracks = Array.from({ length: 7 }, () => { const a = Math.random() * 6.283, l = 30 + Math.random() * 18, b = a + (Math.random() - 0.5) * 0.5; return `M${50 + Math.cos(a) * 15} ${50 + Math.sin(a) * 15}L${50 + Math.cos(b) * l * 0.7} ${50 + Math.sin(b) * l * 0.7}L${50 + Math.cos(a) * l} ${50 + Math.sin(a) * l}`; }).join('');
  const e = h('i.hole', { style: `left:${x}%;top:${y}%;--s:${size}px;--r:${Math.random() * 360 | 0}deg` });
  e.innerHTML = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="34" fill="rgba(20,10,4,.45)" filter="blur(6px)"/><path d="${cracks}" fill="none" stroke="rgba(15,8,4,.75)" stroke-width="1.6"/><polygon points="${rag(25, 15, 0.22)}" fill="#efe3c8"/><polygon points="${rag(21, 14, 0.2)}" fill="#8d6c43"/><polygon points="${rag(17, 13, 0.16)}" fill="#050302"/></svg>`;
  return e;
}
function gunfire() {
  const box = $('.press', overlay), figs = [...box.querySelectorAll('.pics figure')], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Hər şəklə 13 güllə: qısa seriyalarla, şəklin hər yerinə səpələnir.
  const shots = figs.flatMap((f, k) => Array.from({ length: 13 }, (_, i) => ({ f, at: 1250 + k * 1900 + i * 95 + (i > 4) * 260 + (i > 8) * 220, x: 12 + ((i * 37 + Math.random() * 14) % 78), y: 9 + ((i * 23 + Math.random() * 12) % 82), s: 46 + Math.random() * 34 })));
  const last = shots.at(-1).at, gun = h('i.tommy', { 'aria-hidden': 'true' });
  gun.innerHTML = '<svg viewBox="0 0 320 130"><g fill="#0b0806" stroke="#6b5231" stroke-width="1.5"><path d="M2 58l66-10 22 2v22l-20 4L10 96z"/><path d="M88 46h112v25H88z"/><path d="M200 51h50v14h-50z"/><path d="M250 54h54v8h-54zM300 50h12v16h-12z"/><path d="M104 71l-10 38 17 3 12-41zM206 65l-4 25 13 2 6-27z"/><circle cx="160" cy="83" r="24"/><circle cx="160" cy="83" r="9"/><path d="M196 40h5v8h-5zM304 44h4v8h-4z"/></g></svg><b></b>';
  const hit = (s) => { s.f.append(hole(s.x, s.y, s.s)); };
  // Vətəndaşı kim vurursa vursun, gülləbaran bitən an uduzma trubası çalınır. Rollar gizlidirsə, hər qurbanda səslənir ki, səsdən rol bilinməsin.
  const lost = !S.settings.reveal || S.event.miss || S.event.deaths.some((id) => S.players.find((p) => p.id === id).role === 'citizen');
  if (calm) { shots.forEach(hit); if (lost) snd.lose(); else snd.play('death'); return; }
  box.append(gun); snd.guns(shots.map((s) => s.at / 1000)); if (lost) snd.lose(last / 1000 + 0.2);
  for (const s of shots) setTimeout(() => {
    if (!s.f.isConnected) return;
    hit(s); gun.classList.toggle('jolt'); vibrate(28);
    gun.classList.add('fire'); setTimeout(() => gun.classList.remove('fire'), 45);
    s.f.animate([{ transform: `translate(${(Math.random() * 10 - 5).toFixed(1)}px,${(Math.random() * 10 - 5).toFixed(1)}px) rotate(${(Math.random() * 3 - 1.5).toFixed(1)}deg)`, filter: 'brightness(1.7)' }, { transform: 'none', filter: 'none' }], 90);
    const chips = Array.from({ length: 4 }, () => h('i.chip', { style: `left:${s.x}%;top:${s.y}%;--x:${(Math.random() * 120 - 60) | 0}px;--y:${(Math.random() * 90 + 20) | 0}px` }));
    s.f.append(...chips); setTimeout(() => chips.forEach((c) => c.remove()), 600);
  }, s.at);
  setTimeout(() => { if (gun.isConnected) { gun.classList.add('away'); if (!lost) snd.play('death'); setTimeout(() => gun.remove(), 600); } }, last + 450);
}
const lostNames = () => [...S.away.map((id) => S.players.find((p) => p.id === id)?.name), S.mod?.away && !S.me.mod && `Aparıcı ${S.mod.name}`].filter(Boolean);
// Oyunun sonu: gecə-gündüz nə baş verib, kim kimi seçib, kim kimə səs verib.
function story() {
  const by = (id) => S.players.find((p) => p.id === id), nm = (id) => by(id)?.name ?? '?', rl = (id) => ROLE[by(id)?.role]?.name.toLocaleLowerCase('az') ?? '';
  const who = (id) => `${nm(id)} (${rl(id)})`, line = (t) => h('p', {}, t);
  return h('section.story', { 'aria-label': 'Oyunun gedişatı' }, h('h2', {}, 'Oyunun gedişatı'), h('ol', {}, S.history.map((e) => {
    if (e.kind === 'dawn') {
      const left = e.deaths.filter((id) => id !== e.shot);
      return h('li', {}, h('h3', {}, `${ord(e.day)} gecə`), ...e.moves.map(([a, b]) => line(`${who(a)} ${nm(b)} adlı oyunçunu seçdi.`)),
        h('p.res', {}, [...left.map((id) => `${who(id)} öldürüldü.`), e.shot && `Komissar ${who(e.shot)} vurdu, düz tapdı.`, e.miss && 'Komissar səhv vurdu, güllə vətəndaşın yanından keçdi.', e.saved && 'Həkim bir nəfəri xilas etdi.', !e.deaths.length && 'Heç kim ölmədi.'].filter(Boolean).join(' ')));
    }
    if (e.kind === 'revenge') return h('li', {}, h('h3', {}, 'Partlayış'), h('p.res', {}, `${who(e.by)} partladı${e.took ? ` və ${who(e.took)} özü ilə getdi` : ', heç kimi aparmadı'}.`));
    const duel = (e.duel ?? []).map((id) => `${nm(id)}: ${e.tally?.[id] ?? 0} səs`).join(', ');
    return h('li', {}, h('h3', {}, e.duel ? `${ord(e.day)} gün, duel` : `${ord(e.day)} gün`), duel && line(`${duel}.`), h('p.res', {}, e.out ? `${who(e.out)} oyundan çıxdı.` : 'Səslər bərabər oldu, heç kim getmədi.'),
      Object.keys(e.votes ?? {}).length > 0 && h('details', {}, h('summary', {}, 'Kim kimə səs verdi'), h('ul.who', {}, ballots(e.votes))));
  })));
}
// Partlayış: 3D bomba 3-2-1 sayır. Cihaz çatdırmırsa, sadə işıq və alov halqası qəzetin üstündən keçir.
function explode() {
  const bang = () => { snd.play('boom'); vibrate([350, 60, 160, 50, 90]); };
  const flat = () => {
    overlay.classList.add('boom');
    overlay.append(h('.blast', { 'aria-hidden': 'true' }, h('i.flash'), h('i.ball'), h('i.ring'), h('strong', {}, 'BUM!'),
      Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 6.283 + Math.random() * 0.25, d = 34 + Math.random() * 40; return h('i.bit', { style: `--x:${(Math.cos(a) * d).toFixed(1)}vmax;--y:${(Math.sin(a) * d).toFixed(1)}vmax;--r:${Math.round(Math.random() * 900 - 450)}deg;--s:${(8 + Math.random() * 16).toFixed(0)}px` }); })));
  };
  if (bomb(overlay, $('.press', overlay), { boom: (weak) => { bang(); if (weak) flat(); }, stop: snd.stopCue })) snd.play('fuse');
  else { flat(); bang(); }
}

function ending() {
  setPhase('end');
  const [t, sub] = WIN[S.winner], host = S.me.mod, best = S.stats.hunch;
  const order = { mafia: 0, maniac: 1, town: 2 };
  const cards = [...S.players].sort((a, b) => order[ROLE[a.role].team] - order[ROLE[b.role].team]).map((p) => {
    const c = h('figure.fate', { 'data-team': ROLE[p.role].team }, h('.two', {}, h('img', { src: face(p), alt: p.name }), h('.scene', {}, flipCard(p.role, { small: true, name: ' ', look: p.look }))), h('figcaption', {}, p.name)); if (!p.alive) c.classList.add('fallen'); return c;
  });
  const talk = chatBox('Son söz…');
  mount('end', ...[h('header.final', { 'data-win': S.winner }, backBtn(), h('h1', {}, t), h('p', {}, sub)),
    h('.reveal', {}, cards),
    h('p.stats', {}, `Oyun ${S.stats.nights} gecə çəkdi.` + (best ? ` Ən iti intuisiya: ${S.players.find((p) => p.id === best.id).name}, ${best.of} səsdən ${best.hits}-i düz çıxdı.` : '')),
    S.history?.length > 0 && story(), talk.box,
    h('.actions', {}, host ? h('button.btn.main', { onclick: () => send({ t: 'again' }) }, 'Yenidən oyna') : S.demo ? h('button.btn.main', { onclick: () => { send({ t: 'leave' }); send({ t: 'demo', as: 'player', name: profile.name, sex: profile.sex }); } }, 'Yeni demo') : h('p.hint', {}, 'Yeni oyunu aparıcı başladır.'), h('button.btn', { onclick: leave }, host ? 'Otağı bağla' : 'Çıx'))].filter(Boolean));
  ui = talk;
  cards.forEach((c, i) => setTimeout(() => { $('.flip', c).classList.add('open'); if (i < 6) snd.play('flip'); }, 700 + i * 220));
  drawChat();
}

// ── Mərhələ dəyişəndə ──────────────────────────────────────────
function setPhase(p) {
  document.body.dataset.phase = p;
  const night = ['home', 'lobby', 'reveal', 'wait', 'night', 'police'].includes(p) || (p === 'ballot' && S?.first) || (p === 'end' && S?.winner !== 'town');
  document.body.classList.toggle('is-night', night);
  rain(night); snd.setMood(p);
}
function update(old) {
  const fresh = old?.phase !== S.phase || old?.day !== S.day || old?.code !== S.code || JSON.stringify(old?.event) !== JSON.stringify(S.event); // bərabər dueldən sonra çıxarılanda mərhələ eyni qalır, elan dəyişir
  awake(true);
  snd.setTheme(S.settings.music, true);
  if (old?.me.watch && !S.me.watch) { if (profile.photo) upload('me', profile.photo); toast('Yeni oyunda siz də oynayırsınız.'); }
  if (old && old.code === S.code && !['lobby', 'end'].includes(S.phase)) {
    const was = old.away.filter((id) => !S.away.includes(id)), now = S.away.filter((id) => !old.away.includes(id)), n = (id) => S.players.find((p) => p.id === id)?.name;
    if (now.length && overlay.className) toast(`${now.map(n).join(', ')} oyunda yoxdur. Geri dönsün, davam edəcəyik.`);
    else if (was.length && S.players.find((p) => p.id === was[0])?.alive) toast(`${was.map(n).join(', ')} qayıtdı, davam edirik.`);
  }
  setPhase(S.phase);
  if (S.phase === 'lobby') {
    if (fresh) closeOverlay();
    if (screen !== 'lobby') lobby();
    drawLobby();
  } else if (S.phase === 'end') {
    if (fresh || screen !== 'end') { closeOverlay(); snd.play(S.winner === 'town' ? 'town' : 'mafia'); ending(); }
  } else {
    if (screen !== 'table') table();
    document.body.classList.toggle('is-mod', S.me.mod);
    if (fresh && old?.phase === 'reveal') snd.stopCue();
    if (fresh) {
      if (S.phase === 'reveal') { chat = []; if (S.me.mod || S.me.watch) { closeOverlay(); snd.dealCue(0); } else deal(); }
      else if (S.phase === 'dawn' || S.phase === 'verdict') {
        const hit = S.event.deaths?.length || S.event.out;
        const boom = S.event.kind === 'revenge' && (S.event.took || S.event.self);
        paper(); if (boom) explode(); else if (S.event.kind === 'dawn' && S.event.deaths.length) gunfire(); else if (S.event.miss) { snd.guns([0.1], true); snd.lose(0.45); } else snd.play(hit ? 'death' : 'dawn');
        if (hit === S.me.id || S.event.deaths?.includes(S.me.id)) vibrate([80, 60, 200]);
      } else { closeOverlay(); snd.play({ night: 'night', police: 'vote', duel: 'duel', ballot: 'vote', revenge: 'vote' }[S.phase] ?? 'tap'); }
    }
    if (fresh && (S.me.mod || S.demo === 'player')) snd.say(S.phase); // elan bir cihazdan gəlir ki, telefonlar bir-birini yamsılamasın
    if (S.me.mod || S.me.watch || ['wait', 'night', 'police', 'day', 'ballot', 'duel', 'revenge'].includes(S.phase)) drawTable();
  }
  drawChat();
}

// İnternetdəki server 15 dəqiqə səssizlikdən sonra yatır: otaq açıq olduqca onu oyaq saxlayırıq.
setInterval(() => { if (S) send({ t: 'hi' }); }, 240_000);

// Taymer: hər saniyədə dörd dəfə, layout-a toxunmadan.
setInterval(() => {
  if (!S || !ui.bar) { return; }
  ui.bar.hidden = ui.secs.hidden = deadline == null;
  if (deadline == null || S.paused) return;
  const left = Math.max(0, deadline - performance.now()), s = Math.ceil(left / 1000);
  setText(ui.secs, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
  ui.bar.style.setProperty('--left', S.duration ? Math.min(1, left / S.duration) : 0);
  ui.bar.parentElement.classList.toggle('late', s <= 10);
  if (s <= 10 && s > 0 && s !== lastBeat && ['night', 'police', 'ballot', 'duel'].includes(S.phase)) snd.play('beat');
  lastBeat = s;
}, 250);

const sound = $('#sound');
const drawSound = () => { sound.setAttribute('aria-pressed', String(!snd.muted)); sound.classList.toggle('mute', snd.muted); };
sound.append(h('i'), h('i'), h('i'));
sound.addEventListener('click', () => { snd.toggle(); drawSound(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && (cardOpen || overlay.classList.contains('rules'))) closeOverlay(); });
addEventListener('pointerdown', () => snd.wake()); // iOS səsi hər fasilədən sonra yenidən oyatmağı tələb edir
// Bəzi telefonlar kilidlənəndə xəbər vermir: saat 4 saniyədən çox “yatıbsa”, ekran bağlı olub.
let beat = Date.now();
setInterval(() => { const n = Date.now(); if (n - beat > 4000 && S && !S.me.mod) snd.still(); beat = n; }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ws?.readyState === 3 && !ws.stop) connect(); if (!S?.me.mod) { if (S && document.hidden) snd.still(); snd.sleep(document.hidden); if (S) send({ t: 'away', v: document.hidden }); } }); // zəng gəldi: masa bilsin
drawSound(); home(); if (!seat()) intro(); connect();
