// Kamikadze partlayışının 3D səhnəsi: fitilli bomba 3-2-1 sayır, sonra alov, tüstü və qırıntılar.
export const LEAD = 2.7;
const LIFE = 3.1;
const VS='attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS=`precision highp float;uniform vec2 R;uniform float T,E,F;const float L=3.1,K=.55;
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p=p*2.07+3.1;a*=.5;}return v;}
mat2 r(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 fu(float k){return vec3(.42*k*k,.98+.55*k-.18*k*k,0.);}
float cap(vec3 p,vec3 a,vec3 b,float w){vec3 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-w;}
vec3 sp(vec3 p){p.xz*=r(T*1.5);p.xy*=r(.22*sin(T*2.1));return p;}
vec2 map(vec3 p){p=sp(p);vec2 o=vec2(length(p)-.8,1.);
float t=length(vec2(length(p.xz)-.79,p.y))-.06;if(t<o.x)o=vec2(t,2.);
float c=max(length(p.xz)-.24,abs(p.y-.86)-.13)-.02;if(c<o.x)o=vec2(c,2.);
float a=atan(p.z,p.x),s=floor(a/.785+.5)*.785;vec3 b=p;b.xz*=r(s);float d=length(b-vec3(.85,0.,0.))-.055;if(d<o.x)o=vec2(d,2.);
float f=9.;for(int i=0;i<4;i++){float k=float(i)*.25*F;f=min(f,cap(p,fu(k),fu(k+.25*F),.045));}if(f<o.x)o=vec2(f,3.);return o;}
void main(){vec2 u=(2.*gl_FragCoord.xy-R)/min(R.x,R.y);u.y-=.12;vec3 ro=vec3(0,0,5),rd=normalize(vec3(u,-2.4));vec4 c=vec4(0.);
if(E<0.){float t=3.,m=0.;vec2 q;for(int i=0;i<56;i++){q=map(ro+rd*t);if(q.x<.002){m=q.y;break;}t+=q.x*.85;if(t>7.)break;}
 float shake=smoothstep(-.7,0.,E);
 if(m>0.){vec3 p=ro+rd*t;vec2 e=vec2(.002,0);vec3 N=normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));
  vec3 l=normalize(vec3(-.6,.8,.7)),H=normalize(l-rd);float d=max(dot(N,l),0.),s=pow(max(dot(N,H),0.),m<1.5?60.:26.),fr=pow(1.-max(dot(N,-rd),0.),3.);
  vec3 b=m<1.5?vec3(.055,.05,.055)*(1.+.6*fbm(sp(p)*5.)):m<2.5?vec3(.75,.48,.17):vec3(.5,.36,.2);
  vec3 col=b*(.3+1.4*d)+s*(m<1.5?vec3(.95):vec3(1.,.8,.45))+fr*vec3(.9,.25,.08)*.8;col+=shake*vec3(1.,.16,.03)*(.35+.5*fr+.4*step(1.5,m));c=vec4(col,1.);}
 vec3 s=fu(F);s.xy*=r(-.22*sin(T*2.1));s.xz*=r(-T*1.5);vec2 w=s.xy*2.4/(5.-s.z);vec2 v=u-w;float g=length(v),a=atan(v.y,v.x);
 float st=.010/(g*g+.004)*(.6+.8*n(vec3(a*4.,T*22.,1.)));st*=smoothstep(.55,.0,g);vec3 k=vec3(1.,.72,.3)*st;c.rgb+=k;c.a=max(c.a,clamp(st,0.,1.));
}else{float rad=2.5*(1.-exp(-4.2*E))+.12*E,fade=1.-smoothstep(L*.5,L,E);float up=.28*E*E*.5;
 vec3 C=vec3(0.,up,0.);float B=rad*1.45,b=dot(ro-C,rd),q=b*b-dot(ro-C,ro-C)+B*B;
 if(q>0.&&fade>0.){q=sqrt(q);float t=max(-b-q,.1),z=(-b+q-t)/30.;t+=z*h(vec3(gl_FragCoord.xy,T));vec3 A=vec3(0.);float al=0.;
 for(int i=0;i<30;i++){if(al>.98)break;vec3 p=ro+rd*t-C;float ln=length(p);vec3 qn=p*(1.7/(.35+.42*rad))+vec3(0.,-E*.9,E*.35);float f=fbm(qn);
  float d=(rad-ln)/rad+(f-.5)*1.9;float de=clamp(d*2.6,0.,1.)*mix(1.,fade,.85)*smoothstep(0.,.5,fade+f-.35);
  if(de>.01){float heat=clamp(d*.75+(f-.5)*2.6+.62-E*(.5+.06*K),0.,1.5);vec3 fire=vec3(.55,.035,.004)*smoothstep(.02,.35,heat)+vec3(1.5,.42,.035)*smoothstep(.3,.75,heat)+vec3(1.6,1.5,.75)*smoothstep(.75,1.3,heat);
   float li=.5+.5*clamp((fbm(qn+vec3(-.25,.35,.2))-f)*-4.+.3,0.,1.);vec3 sm=mix(vec3(.17,.13,.105),vec3(.115,.10,.095),K)*li*li*1.9;
   float a=1.-exp(-de*z*(3.+4.*K+3.*smoothstep(.3,1.,heat)));A+=(1.-al)*a*(sm+fire);al+=(1.-al)*a;}
  t+=z;}c=vec4(A,al);}
 float rg=abs(length(u)-E*5.);c.rgb+=vec3(1.,.8,.5)*smoothstep(.16,0.,rg)*exp(-E*4.5)*.9;c.a=max(c.a,smoothstep(.16,0.,rg)*exp(-E*4.5)*.7);}
if(E>=0.)c.rgb=pow(1.-exp(-c.rgb*1.5),vec3(1.12));gl_FragColor=vec4(min(c.rgb,vec3(1.)),c.a);}`;
const DV=`attribute vec3 p,q;uniform mat3 M;uniform vec3 O,Z;uniform float A;varying vec3 N;varying vec3 W;void main(){N=M*q;W=M*(p*Z)+O;gl_Position=vec4(W.x*2.4/A,(W.y*2.4)+.12*(5.-W.z),-(W.z-5.)*1.02-.2,5.-W.z);if(A<1.){gl_Position.x=W.x*2.4;gl_Position.y=(W.y*2.4+.12*(5.-W.z))*A;}else{gl_Position.x=W.x*2.4/A;}}`;
const DF=`precision mediump float;varying vec3 N,W;uniform float G,P;uniform vec3 C;void main(){vec3 n=normalize(N);float d=max(dot(n,normalize(vec3(-.5,.8,.6))),0.);vec3 c=C*(.3+1.2*d)+pow(d,12.)*.35+G*vec3(1.4,.36,.04)*pow(1.-abs(n.z),1.6);gl_FragColor=vec4(c,1.)*P;}`;

function program(vs, fs, attrs) {
  const c = document.createElement('canvas'), g = c.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!g) throw new Error('webgl');
  const p = g.createProgram();
  for (const [t, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) {
    const x = g.createShader(t); g.shaderSource(x, src); g.compileShader(x);
    if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x) ?? 'shader');
    g.attachShader(p, x);
  }
  g.linkProgram(p); g.useProgram(p);
  for (const [n, size, data] of attrs) {
    const l = g.getAttribLocation(p, n); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array(data), g.STATIC_DRAW);
    g.enableVertexAttribArray(l); g.vertexAttribPointer(l, size, g.FLOAT, false, 0, 0);
  }
  g.clearColor(0, 0, 0, 0);
  const seen = {}; return { c, g, u: (n) => seen[n] ??= g.getUniformLocation(p, n) };
}
function cube() {
  const P = [], Q = [];
  for (let x = 0; x < 3; x++) for (const s of [-1, 1]) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
    const r = [0, 0, 0], n = [0, 0, 0]; r[x] = s; r[(x + 1) % 3] = i; r[(x + 2) % 3] = j; n[x] = s; P.push(...r); Q.push(...n);
  }
  return [['p', 3, P], ['q', 3, Q]];
}
function rot(x,y,z){const[a,b,c,d,e,f]=[Math.cos(x),Math.sin(x),Math.cos(y),Math.sin(y),Math.cos(z),Math.sin(z)];return[c*e,c*f,-d,b*d*e-a*f,b*d*f+a*e,b*c,a*d*e+b*f,a*d*f-b*e,a*c];}
const rnd = (x, y) => x + Math.random() * (y - x);
const debris = () => Array.from({ length: 46 }, (_, i) => {
  const t = rnd(0, 6.283), z = rnd(-0.5, 1), k = Math.sqrt(1 - z * z * 0.8), v = rnd(2.2, 5.4), s = rnd(0.025, 0.085);
  return { v: [Math.cos(t) * k * v, Math.sin(t) * k * v + 0.8, i < 9 ? rnd(4.5, 7) : z * v], w: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)], s: [s * rnd(0.6, 1.9), s * rnd(0.5, 1.2), s * rnd(0.2, 0.8)], c: i % 4 ? [0.13, 0.11, 0.11] : [0.62, 0.4, 0.15] };
});

let fx = null, bits3d = null, broken = false;
// Səhnəni qoşur. Cihaz 3D göstərə bilmirsə false qaytarır, oyun sadə effekti açır.
// boom(slow): partlayış anı; slow doğrudursa cihaz çatdırmır və alovu sadə effekt əvəz edir. stop: səhnə vaxtından əvvəl bağlanıb.
export function bomb(host, press, { boom, stop }) {
  if (broken || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    if (!fx || fx.g.isContextLost()) fx = program(VS, FS, [['a', 2, [-1, -1, 3, -1, -1, 3]]]);
    if (!bits3d || bits3d.g.isContextLost()) { bits3d = program(DV, DF, cube()); bits3d.g.enable(bits3d.g.DEPTH_TEST); }
  } catch { broken = true; fx = bits3d = null; return false; }
  const el = (n) => { const e = document.createElement('div'); e.className = n; return e; };
  const box = el('bomb'), flash = el('flash'), txt = el('bum'), num = el('num'); box.setAttribute('aria-hidden', 'true'); txt.textContent = 'BUM!';
  box.append(fx.c, bits3d.c, flash, txt, num); host.append(box);
  const bits = debris(), W = innerWidth, H = innerHeight, dpr = devicePixelRatio || 1;
  bits3d.c.width = W * Math.min(dpr, 2); bits3d.c.height = H * Math.min(dpr, 2);
  let q = 1, slow = 0, hit = false, t0 = 0, last = 0;
  const size = (e) => { const k = q * (e < 0 ? Math.min(dpr, 1.5, Math.sqrt(620000 / (W * H))) : Math.min(0.75, Math.sqrt(230000 / (W * H)))), w = Math.round(W * k), h = Math.round(H * k); if (fx.c.width !== w || fx.c.height !== h) { fx.c.width = w; fx.c.height = h; } };
  const draw = (t) => {
    const e = t - LEAD, g = fx.g, G = bits3d.g; size(e);
    g.viewport(0, 0, fx.c.width, fx.c.height); g.uniform2f(fx.u('R'), fx.c.width, fx.c.height); g.uniform1f(fx.u('T'), t); g.uniform1f(fx.u('E'), e); g.uniform1f(fx.u('F'), Math.max(0.06, Math.min(1, -e / LEAD)));
    g.clear(g.COLOR_BUFFER_BIT); g.drawArrays(g.TRIANGLES, 0, 3);
    G.viewport(0, 0, bits3d.c.width, bits3d.c.height); G.clear(G.COLOR_BUFFER_BIT | G.DEPTH_BUFFER_BIT);
    if (e >= 0 && e < 3) {
      G.uniform1f(bits3d.u('A'), W / H); G.uniform1f(bits3d.u('G'), Math.max(0, 1.1 - e * 0.9)); G.uniform1f(bits3d.u('P'), Math.min(1, (3 - e) * 2));
      for (const x of bits) {
        const k = (1 - Math.exp(-1.1 * e)) / 1.1 * 1.35, z = x.v[2] * k; if (z > 4.6) continue;
        G.uniformMatrix3fv(bits3d.u('M'), false, rot(x.w[0] * e, x.w[1] * e, x.w[2] * e)); G.uniform3f(bits3d.u('O'), x.v[0] * k, x.v[1] * k - 1.5 * e * e, z);
        G.uniform3fv(bits3d.u('Z'), x.s); G.uniform3fv(bits3d.u('C'), x.c); G.drawArrays(G.TRIANGLES, 0, 36);
      }
    }
    num.textContent = e < 0 ? String(Math.min(3, Math.ceil(-e / 0.9))) : '';
    flash.style.opacity = e < 0 ? 0 : Math.max(0, 0.95 - e * 4.5);
    const s = e - 0.12; txt.style.opacity = s < 0 ? 0 : Math.min(1, s * 9) * Math.max(0, Math.min(1, (1.75 - s) * 2.5)); txt.style.transform = `scale(${s < 0 ? 0.2 : 1 + 0.45 * Math.exp(-s * 7) * Math.cos(s * 17)}) rotate(-6deg)`;
    const j = e < 0 ? Math.max(0, e + 0.7) * 3 : Math.max(0, 1 - e / 1.1) * 17; press.style.transform = j ? `translate(${Math.sin(t * 71) * j}px,${Math.cos(t * 83) * j}px) rotate(${Math.sin(t * 59) * j * 0.13}deg)` : '';
  };
  const end = () => { box.remove(); press.style.transform = ''; };
  draw(0);
  const go = (now) => {
    if (!box.isConnected) { if (!hit) stop(); return; }
    t0 ||= now; const t = (now - t0) / 1000, dt = last ? now - last : 16; last = now;
    if (dt < 400) { slow = slow * 0.85 + dt * 0.15; if (slow > 38 && q > 0.45) { q *= 0.75; slow = 20; } }
    if (!hit && t >= LEAD) {
      hit = true; const weak = q <= 0.45 && slow > 45; host.classList.add('burnt'); boom(weak);
      if (weak) return end();
    }
    if (t > LEAD + LIFE + 0.1) return end();
    draw(t); requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
  return true;
}
