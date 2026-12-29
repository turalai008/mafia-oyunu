const src = Object.fromEntries(await Promise.all(['common', 'street', 'bust'].map(async (n) => [n, await (await fetch(n + '.glsl')).text()])));
const log = (s) => { document.getElementById('log').textContent = s; };
const gc = document.createElement('canvas');
const gl = gc.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
const progs = {};
function program(n) {
  if (progs[n]) return progs[n];
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, src.common + src[n]]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(n + ': ' + gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p); return (progs[n] = p);
}
async function render(n, w, h, uni, ss = 2) {
  const T = 256, p = program(n), out = document.createElement('canvas'); out.width = w; out.height = h;
  const big = document.createElement('canvas'); big.width = w * ss; big.height = h * ss; const b = big.getContext('2d');
  gc.width = gc.height = T; gl.viewport(0, 0, T, T); gl.useProgram(p);
  const L = (k) => gl.getUniformLocation(p, k);
  gl.uniform2f(L('uRes'), w * ss, h * ss);
  for (const [k, v] of Object.entries(uni)) {
    if (Array.isArray(v)) gl.uniform3f(L(k), ...v); else if (['uHat', 'uHair', 'uWear'].includes(k)) gl.uniform1i(L(k), v); else gl.uniform1f(L(k), v);
  }
  for (let y = 0; y < h * ss; y += T) for (let x = 0; x < w * ss; x += T) {
    gl.uniform2f(L('uOff'), x, y); gl.drawArrays(gl.TRIANGLES, 0, 3);
    b.drawImage(gc, x, h * ss - y - T);
    if (x % 1024 === 0) await new Promise((r) => setTimeout(r));
  }
  const o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(big, 0, 0, w, h);
  return out;
}
async function save(cv, name, q = 0.86) {
  const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q));
  const r = await fetch('/' + name, { method: 'POST', body: blob }); if (!r.ok) throw Error('yazılmadı: ' + name);
}
const gold = [1, .74, .44], red = [1, .08, .05], S = { fair: [.62, .42, .31], olive: [.50, .33, .22], tan: [.42, .26, .165], pale: [.60, .47, .40] };
const H = { black: [.018, .014, .012], brown: [.030, .016, .009], grey: [.26, .245, .23], silver: [.30, .285, .27], auburn: [.075, .018, .008] };
const base = { uSkin: S.olive, uHairC: H.black, uCloth: [.028, .024, .024], uAcc: [.5, .03, .03], uKey: gold, uRim: red, uSex: 0, uJaw: 1, uAge: .2, uTurn: .18, uTilt: 0, uGlass: 0, uBeard: 0, uSmile: 0, uHat: 0, uHair: 1, uWear: 0 };
const cast = {
  'role-don': { uHairC: H.silver, uAge: 1, uJaw: 1.08, uTurn: .24, uTilt: .04, uBeard: 1, uSmile: .1 },
  'role-mafia': { uHat: 1, uAge: .4, uJaw: 1.1, uTurn: -.2, uTilt: -.05, uWear: 0, uSkin: S.tan },
  'role-detective': { uHat: 1, uWear: 1, uCloth: [.20, .145, .085], uAcc: [.10, .07, .04], uAge: .7, uSkin: S.fair, uTurn: .28, uRim: [1, .5, .2], uHairC: H.brown },
  'role-doctor': { uSex: 1, uHair: 4, uHairC: H.brown, uWear: 3, uCloth: [.52, .49, .44], uGlass: 1, uSkin: S.fair, uTurn: -.2, uRim: [.9, .55, .3], uAcc: [.12, .05, .04] },
  'role-singer': { uSex: 1, uHair: 3, uWear: 2, uCloth: [.20, .010, .014], uSkin: S.pale, uTurn: .32, uTilt: .08, uSmile: .12 },
  'role-bodyguard': { uHair: 0, uWear: 5, uCloth: [.035, .024, .018], uJaw: 1.2, uAge: .4, uSkin: S.tan, uTurn: -.12, uRim: [1, .45, .2] },
  'role-maniac': { uHair: 1, uHairC: H.black, uJaw: .86, uAge: .6, uSkin: S.pale, uSmile: .55, uTurn: -.08, uTilt: .13, uKey: [1, .16, .10], uRim: [1, .7, .4], uWear: 5, uCloth: [.02, .018, .018] },
  'role-citizen': { uHat: 2, uWear: 4, uCloth: [.11, .075, .045], uAcc: [.20, .13, .06], uSkin: S.fair, uHairC: H.brown, uTurn: .16, uRim: [.9, .5, .25], uJaw: .94, uAge: 0 },
  'role-kamikaze': { uHairC: H.brown, uAge: .5, uJaw: 1.04, uSkin: S.olive, uWear: 1, uCloth: [.05, .032, .024], uAcc: [.5, .05, .03], uTurn: -.3, uTilt: -.06, uKey: [1, .42, .16], uRim: [1, .3, .06], uSmile: .25 },
  'face-0': { uSex: 1, uHat: 3, uHair: 2, uCloth: [.16, .012, .016], uWear: 2, uSkin: S.fair },
  'face-1': { uAge: 1, uBeard: 1, uHairC: H.grey, uTurn: -.24, uAcc: [.35, .2, .05] },
  'face-2': { uSex: 1, uAge: .6, uHair: 4, uHairC: H.silver, uWear: 2, uSkin: S.pale, uTurn: .25 },
  'face-3': { uHair: 1, uAge: 0, uTurn: .3, uSkin: S.fair, uJaw: .95, uAcc: [.35, .22, .06] },
  'face-4': { uHat: 2, uBeard: 2, uHairC: H.grey, uAge: 1, uWear: 4, uCloth: [.06, .045, .035], uTurn: -.16, uAcc: [.12, .02, .02] },
  'face-5': { uSex: 1, uHair: 2, uWear: 2, uCloth: [.02, .018, .018], uSkin: S.pale, uTurn: -.28 },
  'face-6': { uHat: 1, uGlass: 1, uTurn: .14, uWear: 1, uCloth: [.07, .055, .045], uSkin: S.olive },
  'face-7': { uSex: 1, uHat: 4, uHair: 1, uAcc: [.55, .04, .035], uWear: 2, uSkin: S.olive, uTurn: .2 },
  'face-8': { uSex: 1, uHat: 3, uHair: 3, uHairC: H.brown, uCloth: [.025, .022, .024], uAcc: [.45, .28, .08], uWear: 2, uTurn: -.3 },
  'face-9': { uHair: 1, uHairC: H.brown, uBeard: 2, uTurn: -.2, uWear: 4, uCloth: [.09, .07, .055], uSkin: S.tan, uAge: .3 },
  'face-10': { uSex: 1, uHair: 5, uHairC: H.auburn, uWear: 2, uCloth: [.05, .04, .03], uSkin: S.pale, uTurn: .22 },
  'face-11': { uHair: 0, uAge: .9, uBeard: 1, uHairC: H.grey, uWear: 4, uCloth: [.10, .02, .02], uAcc: [.3, .2, .06], uJaw: 1.12, uTurn: .1 },
};
const q = new URLSearchParams(location.search), out = document.getElementById('out');
const only = q.get('only')?.split(','), scale = Number(q.get('s') ?? 1), keep = q.has('save');
const jobs = [];
for (const [k, v] of Object.entries(cast)) jobs.push([k, 'bust', ...(k[0] === 'r' ? [640, 860] : [440, 500]), { ...base, ...v }]);
for (const [k, d] of [['night', 0], ['dawn', 1]]) { jobs.push([`${k}-wide`, 'street', 1920, 1080, { uDawn: d }]); jobs.push([`${k}-tall`, 'street', 900, 1600, { uDawn: d }]); }
try {
  for (const [name, sh, w, h, u] of jobs) {
    if (only && !only.some((o) => name.startsWith(o))) continue;
    log('çəkilir: ' + name);
    const cv = await render(sh, Math.round(w * scale), Math.round(h * scale), u, scale < 1 ? 1 : 2);
    out.append(cv); if (keep) await save(cv, name + '.jpg');
  }
  log('BİTDİ');
} catch (e) { log('XƏTA ' + e.message); console.error(e); }
