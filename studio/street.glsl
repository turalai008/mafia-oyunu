uniform float uDawn;
#define L1 vec3(-1.15,3.35,12.6)
#define L2 vec3(2.35,3.5,22.)
#define L3 vec3(-2.3,3.6,34.)
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
float facade(vec3 p,out float mat){
  float s=sign(p.x);p.x=abs(p.x);
  float id=floor(p.z/6.5),z=mod(p.z,6.5)-3.25;float r=h11(id*3.7+s*11.3+4.);
  float H=6.2+r*3.6,X=3.15+h11(id+s*5.)*.45;
  float y=p.y,d=box(vec3(p.x-X-3.,y-H*.5,z),vec3(3.,H*.5,3.22),.04);mat=1.;
  d=min(d,box(vec3(p.x-X-2.9,y-H+.1,z),vec3(3.12,.13,3.24),.03));
  d=min(d,box(vec3(p.x-X-2.95,y-2.95,z),vec3(3.05,.07,3.24),.02));
  float wz=abs(mod(z+3.25,2.167)-1.083);float fl=y<2.95?0.:1.+floor((y-3.05)/2.3);
  float wy=fl<.5?y-1.15:mod(y-3.05,2.3)-1.1;float hh=fl<.5?1.15:.62,ww=fl<.5?.5:.4;
  float hole=max(wz-ww,max(-wy-hh,length(vec2(wz,max(wy-hh*.55,0.)))-ww*1.02));
  hole=max(hole,abs(p.x-X)-.3);
  if(y<H-.4)d=smax(d,-hole,.03);
  float fr=max(max(wz-ww-.1,abs(wy)-hh-.12),abs(p.x-X)-.05);fr=max(fr,-(hole-.01));if(fl>.5&&y<H-.4)d=min(d,fr);
  if(r>.35){ // taxta eyvan
    vec3 b=vec3(p.x-X+.42,y-4.35,z-(r-.6)*2.);
    float w=box(b,vec3(.52,1.08,1.45),.03);
    vec3 c=b;c.z=mod(c.z+.29,.58)-.29;c.y-=.28;
    w=smax(w,-box(c-vec3(-.5,0.,0.),vec3(.1,.5,.22),.02),.02);
    vec3 e=b;e.x=mod(e.x+.25,.5)-.25;e.y-=.28;w=smax(w,-box(vec3(e.x,e.y,abs(b.z)-1.45),vec3(.17,.5,.09),.02),.02);
    w=min(w,box(b-vec3(0.,1.12,0.),vec3(.66,.06,1.6),.02));
    w=min(w,box(b-vec3(0.,-1.1,0.),vec3(.58,.07,1.52),.02));
    vec3 k=b;k.z=abs(k.z)-1.05;w=min(w,cap(k,vec3(-.4,-1.12,0.),vec3(.42,-1.85,0.),.055));
    if(w<d){d=w;mat=2.;}
  }
  return d;
}
float man(vec3 p){
  p-=vec3(.12,0.,11.);p.xz=rot(.25)*p.xz;
  float d=cone(p,vec3(0.,.62,0.),vec3(0.,1.32,0.),.27,.21);
  d=smin(d,cap(p,vec3(-.17,1.4,0.),vec3(.17,1.4,0.),.1),.12);
  d=min(d,cone(p,vec3(-.1,0.05,0.),vec3(-.09,.6,0.),.055,.085));d=min(d,cone(p,vec3(.12,0.05,.06),vec3(.09,.6,0.),.055,.085));
  d=smin(d,cap(p,vec3(-.25,1.36,0.),vec3(-.27,.85,-.06),.065),.05);d=smin(d,cap(p,vec3(.25,1.36,0.),vec3(.27,.85,-.06),.065),.05);
  d=min(d,ell(p-vec3(0.,1.62,0.),vec3(.095,.13,.11)));
  vec3 h=p-vec3(0.,1.69,0.);h.y-=h.x*h.x*.5;d=min(d,cyl(h,.2,.006)-.006);d=min(d,cone(p,vec3(0.,1.71,0.),vec3(0.,1.79,0.),.115,.09));
  return d;
}
vec2 car(vec3 p){
  p-=vec3(1.95,0.,8.6);p.xz=rot(-.06)*p.xz;
  float bb=box(p-vec3(0.,.8,0.),vec3(1.2,1.,2.6),0.);if(bb>.6)return vec2(bb,3.);
  vec3 q=vec3(abs(p.x),p.yz);
  float d=box(p-vec3(0.,.72,.35),vec3(.68,.36,1.9),.3);
  d=smin(d,ell(p-vec3(0.,1.12,.55),vec3(.68,.58,1.3)),.12);
  d=smin(d,cone(p,vec3(0.,.8,-.6),vec3(0.,.72,-1.75),.44,.3),.2);
  d=smin(d,ell(q-vec3(.66,.55,-1.35),vec3(.24,.36,.62)),.08);d=smin(d,ell(q-vec3(.68,.55,1.45),vec3(.2,.38,.62)),.08);
  d=max(d,-(length(q.yz-vec2(.34,-1.35))-.36+step(q.x,.55)));
  float w=length(q.yz-vec2(.33,-1.35))-.32;w=min(w,length(q.yz-vec2(.33,1.45))-.32);w=max(w,abs(q.x-.68)-.1);
  vec2 r=vec2(d,3.);
  if(w<r.x)r=vec2(w,4.);
  float b=cap(q,vec3(0.,.42,-2.02),vec3(.75,.42,-1.92),.055);
  b=min(b,length(q-vec3(.52,.82,-1.72))-.13);
  if(b<r.x)r=vec2(b,5.);
  return r;
}
vec2 map(vec3 p){
  float m;vec2 r=vec2(p.y,0.);
  float f=facade(p,m);r=U(r,vec2(f*.75,m));
  r=U(r,vec2(box(vec3(abs(p.x)-2.95,p.y-.05,p.z),vec3(.45,.08,200.),.03),8.));
  float cd=length(p.xz-vec2(.12,11.));r=U(r,cd<1.?vec2(man(p),6.):vec2(cd-.7,6.));
  r=U(r,car(p));
  vec3 a=p-vec3(L1.x,0.,L1.z);float l=cyl(a-vec3(0.,1.5,0.),.045,1.5);l=min(l,cone(a,vec3(0.),vec3(0.,.6,0.),.12,.05));
  l=min(l,cyl(a-vec3(0.,3.02,0.),.13,.03));l=min(l,cone(a,vec3(0.,3.62,0.),vec3(0.,3.8,0.),.2,.02));
  vec3 e=a;e.xz=abs(e.xz);l=min(l,cap(e,vec3(.08,3.05,.08),vec3(.13,3.6,.13),.012));
  l=min(l,cap(p,vec3(2.35,3.8,22.),vec3(3.4,3.8,22.),.03));l=min(l,cap(p,vec3(-2.3,3.9,34.),vec3(-3.4,3.9,34.),.03));
  r=U(r,vec2(l,7.));
  vec3 t=p-vec3(1.5,0.,88.);float an=atan(t.x,t.z);float tw=length(t.xz)-6.-.14*sin(p.y*7.)*step(p.y,28.);
  tw=smin(tw,length(t.xz-vec2(6.6,0.))-1.7,.6);tw=max(tw,p.y-29.-.5*step(0.,sin(an*14.)));r=U(r,vec2(tw*.8,9.));
  return r;
}
vec3 nrm(vec3 p,float t){vec2 e=vec2(.0006*t+.0008,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
vec2 march(vec3 o,vec3 d,int n,float mx){float t=.05;vec2 r;for(int i=0;i<n;i++){r=map(o+d*t);if(abs(r.x)<.0006*t+.0004||t>mx)break;t+=r.x*.6;}return t>mx?vec2(mx,-1.):vec2(t,r.y);}
float shad(vec3 o,vec3 d,float mx){float s=1.,t=.06;for(int i=0;i<170;i++){float h=map(o+d*t).x;s=min(s,14.*h/t);t+=clamp(h*.5,.02,.22+t*.02);if(s<.01||t>mx)break;}return clamp(s,0.,1.);}
vec3 SUN(){return normalize(vec3(-.18,.2,1.));}
vec3 sky(vec3 d){
  float n=fbm(vec3(d.xy*vec2(3.,7.)/max(d.z+.3,.2),1.3));
  vec3 night=mix(vec3(.030,.018,.017),vec3(.007,.006,.010),smoothstep(0.,.55,d.y))+vec3(.03,.016,.013)*n*n*(1.-d.y);
  vec3 dawn=mix(vec3(1.25,.62,.26),vec3(.26,.25,.32),smoothstep(-.02,.62,d.y));dawn=mix(dawn,vec3(1.05,.55,.36),smoothstep(.45,.8,n)*.6);
  dawn+=vec3(1.6,.8,.3)*pow(max(dot(d,SUN()),0.),24.);
  return mix(night,dawn,uDawn);
}
vec3 glow(vec3 o,vec3 d,float t,vec3 l){vec3 q=o-l;float b=dot(d,q),c=dot(q,q),s=1./sqrt(max(c-b*b,.004));return vec3(1.,.55,.2)*s*(atan((t+b)*s)-atan(b*s));}
vec3 lamp(vec3 p,vec3 n,vec3 v,vec3 l,float gl,float sp,bool sh){vec3 q=l-p;float r=length(q);q/=r;float s=sh?shad(p+n*.02,q,r-.35):1.;
  float df=max(dot(n,q),0.),h=pow(max(dot(n,normalize(q-v)),0.),gl);return vec3(1.,.56,.22)*(df+vec3(h*sp))*s/(1.+r*r*.16);}
vec3 surf(vec3 p,vec3 n,vec3 v,float m,float t,bool sh,out float wet){
  wet=0.;vec3 al=vec3(.3),em=vec3(0.);float gl=12.,sp=.1;
  float g=fbm(p*3.),g2=noise(p*26.);
  if(m<.5||m>7.5&&m<8.5){vec2 c=p.xz*vec2(4.2,3.4);c.x+=.5*mod(floor(c.y),2.);vec2 f=fract(c)-.5;float k=h21(floor(c));
    float e=smoothstep(.5,.3,max(abs(f.x),abs(f.y)));al=vec3(.13,.115,.1)*(.5+k*.7)*mix(.3,1.,e);
    float fade=exp(-t*.05);n=normalize(n+fade*vec3(f.x*e*.55+(k-.5)*.12,0.,f.y*e*.55+(g2-.5)*.1));
    wet=mix(.35,1.,smoothstep(.42,.6,fbm(vec3(p.xz*.55,2.))))*(m<.5?1.:.5);gl=60.;sp=.8;}
  else if(m<1.5){vec2 b=vec2(p.z,p.y)*vec2(1.6,3.2);b.x+=.5*mod(floor(b.y),2.);vec2 f=abs(fract(b)-.5);float j=smoothstep(.5,.46,max(f.x,f.y));
    al=vec3(.42,.34,.24)*(.55+.5*g+.18*h21(floor(b)))*mix(.6,1.,j);n=normalize(n+(vec3(noise(p*14.),noise(p*14.+9.),noise(p*14.+19.))-.5)*.35);
    float s=sign(p.x),ax=abs(p.x),id=floor(p.z/6.5),X=3.15+h11(id+s*5.)*.45;
    if(ax>X+.2&&abs(n.x)>.7){al=vec3(.02);sp=.8;gl=80.;float wi=floor(mod(p.z,6.5)/2.167)+id*3.;float k=h21(vec2(wi+s*31.,floor((p.y-3.05)/2.3)));
      vec2 mu=abs(fract(vec2(p.z,p.y)*vec2(2.,1.6))-.5);float bar=smoothstep(.49,.45,max(mu.x,mu.y));
      if(p.y>3.&&k>.74)em=vec3(1.,.5,.17)*(.55+.4*g)*bar;if(p.y>3.&&s>0.&&abs(p.z-11.92)<.75&&p.y<5.2)em=vec3(2.6,.06,.04)*bar;em*=1.-uDawn*.85;}}
  else if(m<2.5){al=vec3(.14,.075,.04)*(.5+noise(p*vec3(30.,3.,30.)));gl=24.;sp=.25;}
  else if(m<3.5){al=vec3(.012);gl=140.;sp=2.2;}
  else if(m<4.5){al=vec3(.015);}
  else if(m<5.5){al=vec3(.35,.3,.25);gl=60.;sp=2.;}
  else if(m<6.5){al=vec3(.022,.018,.018);gl=8.;sp=.12;}
  else if(m<7.5){al=vec3(.02);gl=40.;sp=.6;}
  else{al=vec3(.3,.23,.17)*(.6+.5*g);}
  float ao=clamp(map(p+n*.35).x/.35,0.,1.)*.6+.4*clamp(map(p+n*.09).x/.09,0.,1.);
  vec3 nl=(lamp(p,n,v,L1,gl,sp,sh)*7.+lamp(p,n,v,L2,gl,sp,false)*2.6+lamp(p,n,v,L3,gl,sp,false)*2.6);
  nl+=vec3(1.,.05,.03)*max(dot(n,normalize(vec3(2.6,4.2,11.9)-p)),0.)*2./(1.+dot(p-vec3(2.6,4.2,11.9),p-vec3(2.6,4.2,11.9))*.3);
  nl+=(vec3(.05,.047,.06)*(.45+.55*n.y)+vec3(.06,.045,.04)*max(dot(n,normalize(vec3(.3,.6,-.7))),0.))*ao;
  vec3 dl=vec3(3.2,1.7,.75)*max(dot(n,SUN()),0.)*(sh?shad(p+n*.03,SUN(),40.):.5)+(vec3(.55,.45,.44)*(.6+.4*n.y)+vec3(.3,.2,.13)*max(n.z,0.))*ao;
  dl+=vec3(1.5,.8,.4)*sp*pow(max(dot(n,normalize(SUN()-v)),0.),gl);
  return al*mix(nl,dl,uDawn)+em;
}
vec3 fogit(vec3 c,vec3 o,vec3 d,float t){
  float f=1.-exp(-t*mix(.011,.0085,uDawn));vec3 fc=mix(vec3(.030,.016,.012),vec3(.98,.46,.22),uDawn);c=mix(c,fc,f);
  float k=.034*(1.-uDawn);return c+(glow(o,d,t,L1)*1.1+glow(o,d,t,L2)*.8+glow(o,d,t,L3)*.9)*k*(.75+.5*fbm(o+d*min(t,14.)*.6));
}
void main(){
  vec2 px=gl_FragCoord.xy+uOff,uv=(2.*px-uRes)/uRes.y;bool tall=uRes.y>uRes.x;
  vec3 o=vec3(-.25,1.25,1.2),d=normalize(vec3(uv*(tall?.72:.56)+vec2(tall?.03:.02,tall?.17:.2),1.35));
  vec2 h=march(o,d,300,140.);vec3 c;float w;
  if(h.y<0.)c=sky(d);else{vec3 p=o+d*h.x,n=nrm(p,h.x);c=surf(p,n,d,h.y,h.x,true,w);
    if(w>0.){vec3 q=p*vec3(6.,1.,6.);vec3 rn=normalize(vec3((noise(q)-.5)*.10+(noise(q*3.)-.5)*.07,1.,(noise(q+40.)-.5)*.10));
      vec3 r=reflect(d,rn);r.y=abs(r.y);vec2 k=march(p+vec3(0.,.02,0.),r,140,120.);vec3 rc;float ww;
      if(k.y<0.)rc=sky(r);else{vec3 pp=p+r*k.x;rc=surf(pp,nrm(pp,k.x+h.x),r,k.y,k.x+h.x,false,ww);}
      rc=fogit(rc,p,r,k.x);float fr=.06+.94*pow(1.-max(dot(-d,rn),0.),4.);c=mix(c,rc,clamp(fr*w*1.2,0.,.9));}
  }
  c=fogit(c,o,d,h.x);
  float bulb=1.-uDawn;vec3 q=L1-o;float b=dot(q,d);if(b<h.x+.3)c+=vec3(3.,1.9,.8)*bulb*smoothstep(.16,.05,length(q-d*b));
  c*=mix(.92,.82,uDawn);c*=1.-.32*dot(uv*vec2(uRes.y/uRes.x,1.),uv*vec2(uRes.y/uRes.x,1.))*.7;
  c=pow(aces(c),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.35);frag=vec4(c+(h21(px)-.5)*.02,1.);
}
