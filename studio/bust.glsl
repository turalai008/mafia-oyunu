uniform vec3 uSkin,uHairC,uCloth,uAcc,uKey,uRim;
uniform float uSex,uJaw,uAge,uTurn,uTilt,uGlass,uBeard,uSmile;
uniform int uHat,uHair,uWear;
// saç: 0 keçəl 1 yığılmış 2 kare 3 dalğalı 4 topuz · papaq: 0 yox 1 fedora 2 kepka 3 kloş 4 örpək · geyim: 0 kostyum 1 plaş 2 paltar 3 xalat 4 jilet 5 svitr
vec3 hd(vec3 p){p.xz=rot(uTurn)*p.xz;p.xy=rot(uTilt)*p.xy;return p;}
float face(vec3 p){
  vec3 q=vec3(abs(p.x),p.yz);float f=uSex;
  float d=ell(p-vec3(0.,.3,-.12),vec3(.70,.80,.88));
  d=smin(d,ell(p-vec3(0.,-.32,.14),vec3(mix(.50,.44,f)*uJaw,.60,.58)),.34);
  d=smin(d,length(p-vec3(0.,-.84,.5))-mix(.17,.12,f),.26);
  d=smin(d,length(q-vec3(.37*uJaw,-.46,.10))-mix(.15,.07,f),.25);
  d=smin(d,length(q-vec3(.40,-.12,.50))-.15,.24);
  d=smin(d,cap(q,vec3(.1,.22,.76),vec3(.42,.24,.58),mix(.075,.045,f)),.16);
  d=smax(d,-(length(q-vec3(.285,.05,.98))-.215),.17);
  d=smin(d,cone(p,vec3(0.,.14,.79),vec3(0.,-.27,1.0),.05,mix(.085,.07,f)),.11);
  d=smin(d,length(q-vec3(.085,-.30,.88))-.062,.06);
  d=smax(d,-(length(q-vec3(.052,-.365,.93))-.022),.03);
  float sm=uSmile*q.x*q.x*1.2;
  d=smin(d,ell(q-vec3(0.,-.545+sm,.78),vec3(.185,.045,.10)),.05);
  d=smin(d,ell(q-vec3(0.,-.645+sm,.765),vec3(.15,mix(.046,.058,f),.105)),.05);
  d=smax(d,-(ell(q-vec3(0.,-.592+sm,.90),vec3(.23,.010,.09))),.02);
  d+=uAge*.010*sin(p.y*34.+q.x*q.x*9.)*smoothstep(.34,.5,p.y)*smoothstep(.75,.6,p.y);
  d=smax(d,-(cap(q,vec3(.17,-.34,.83),vec3(.30,-.62,.70),.012+.006*uAge)),.05*uAge+.02);
  float lid=max(length(q-vec3(.285,.045,.60))-.187,-(length(q-vec3(.285,.045,.66))-.168));
  float cut=q.y-.03;float op=max(cut-.036+(q.x-.285)*(q.x-.285)*1.6,-cut-.040+(q.x-.285)*(q.x-.285)*1.2);
  float lids=max(length(q-vec3(.285,.045,.60))-.192,-op*.7);d=smin(d,lids,.035);
  d=smin(d,ell(q-vec3(.76,-.03,-.08),vec3(.075,.2,.13)),.06);
  float nk=cone(p,vec3(0.,-.75,-.12),vec3(0.,-1.75,-.28),mix(.42,.31,f),mix(.47,.34,f));d=smin(d,nk,.16);
  return d;
}
float hairS(vec3 p){
  vec3 q=vec3(abs(p.x),p.yz);float d=1e3;
  float st=.010*(noise(vec3(atan(p.x,p.z+.1)*22.,p.y*2.5,3.))-.5);
  if(uHair==1){d=ell(p-vec3(0.,.36,-.16),vec3(.80,.85,.95))+st*.7;d=smax(d,-(length(vec3(p.x*.82,p.y+.18,p.z-1.1))-1.02),.08);d=smax(d,-(p.y+.18+.5*p.z),.1);}
  if(uHair==2){d=ell(p-vec3(0.,.12,-.16),vec3(.93,1.08,1.0))+st;d=smax(d,-(length(vec3(p.x*1.03,(p.y+.25)*.80,p.z-1.12))-.76),.08);d=smax(d,-(p.y+.72),.12);}
  if(uHair==3){float wv=.055*sin(p.y*9.+q.x*3.+sin(p.x*3.));d=ell(p-vec3(0.,.16,-.18),vec3(.99,1.12,1.06))+wv*.8+st;d=smin(d,cone(q,vec3(.72,-.4,-.15),vec3(.80,-1.35,-.05),.30,.2)+wv+st,.2);d=smax(d,-(length(vec3(p.x*1.05+.14*p.y,(p.y+.22)*.82,p.z-1.16))-.76),.07);}
  if(uHair==4){d=ell(p-vec3(0.,.34,-.16),vec3(.83,.88,.96))+st;d=min(d,length(p-vec3(0.,1.02,-.55))-.42+st);d=smax(d,-(length(vec3(p.x*.86,p.y+.2,p.z-1.12))-1.02),.08);}
  if(uHair==5){float cr=.09*(noise(p*7.)-.5)+.05*(noise(p*17.)-.5);d=ell(p-vec3(0.,.18,-.2),vec3(1.12,1.14,1.05))+cr*1.6;d=smax(d,-(length(vec3(p.x*1.,(p.y+.25)*.82,p.z-1.16))-.78),.1);d=smax(d,-(p.y+.95),.2);}
  return d;
}
float beardS(vec3 p){vec3 q=vec3(abs(p.x),p.yz);float d=1e3,n=.03*(noise(vec3(p.x*38.,p.y*9.,p.z*20.))-.5);
  if(uBeard>.5)d=smin(cap(q,vec3(.03,-.435,.90),vec3(.27,-.52,.74),.052)+n*.5,1e3,.1);
  if(uBeard>1.5){float b=ell(p-vec3(0.,-.66,.24),vec3(.60,.52,.60))+n;b=smax(b,-(length(vec3(p.x*.85,p.y+.1,p.z-1.))-.52),.1);b=max(b,p.y+.1+.0*q.x);d=min(d,b);}
  return d;}
vec2 hat(vec3 p){
  float d=1e3,m=4.;
  if(uHat==1){vec3 h=p-vec3(0.,.66,-.08);h.yz=rot(-.13)*h.yz;vec3 b=h;b.y-=.17*b.x*b.x-.10*b.z*step(0.,b.z)*.8;float r=length(b.xz*vec2(1.06,.94));
    d=max(abs(b.y)-.022,r-1.34)-.015;float cr=ell(vec3(h.x,h.y-.28,h.z),vec3(.80,.74,.92));cr=smax(cr,-h.y,.04);
    cr=smax(cr,-(ell(vec3(h.x,h.y-1.1,h.z),vec3(.17,.26,.75))),.2);cr=smax(cr,-(ell(vec3(abs(h.x)-.62,h.y-.88,h.z-.62),vec3(.27,.34,.34))),.2);d=smin(d,cr,.05);
    if(h.y>.03&&h.y<.24&&cr<.05)m=5.;}
  if(uHat==2){vec3 h=p-vec3(0.,.62,-.1);h.yz=rot(-.1)*h.yz;d=ell(h-vec3(0.,.12,-.02),vec3(.98,.36,1.08))+.012*sin(atan(h.x,h.z)*8.);
    float v=max(ell(h-vec3(0.,-.02,.72),vec3(.66,.10,.56)),-(ell(h-vec3(0.,-.14,.66),vec3(.68,.1,.58))));d=smin(d,v,.05);d=max(d,-(h.y+.14));}
  if(uHat==3){vec3 h=p-vec3(0.,.42,-.1);d=ell(h-vec3(0.,.06,0.),vec3(.92,.86,1.02));d=smax(d,-(h.y+.16),.03);
    vec3 b=h;b.y+=.2+.16*b.z*step(0.,b.z)*0.+.1*dot(b.xz,b.xz);d=smin(d,max(abs(b.y)-.02,length(b.xz)-1.14)-.015,.07);if(h.y>-.12&&h.y<.08)m=5.;}
  if(uHat==4){d=ell(p-vec3(0.,.14,-.2),vec3(.90,1.02,1.04))+.018*sin(p.y*16.+abs(p.x)*12.);d=smax(d,-(length(vec3(p.x*.98,(p.y+.22)*.80,p.z-1.14))-.80),.05);
    d=smin(d,cone(p,vec3(0.,-.9,.1),vec3(0.,-1.25,.0),.42,.6)+.02*sin(p.x*20.+p.y*8.),.15);d=max(d,-(length(p.xy-vec2(0.,-.3))-.52+step(p.z,.3)));}
  return vec2(d,m);
}
vec2 body(vec3 p){
  vec3 q=vec3(abs(p.x),p.yz);float w=mix(1.28,.98,uSex)*(uWear==5?1.12:1.);
  float d=cone(q,vec3(.25,-1.78,-.3),vec3(w,-2.16,-.34),.42,.40);d=smin(d,ell(p-vec3(0.,-3.0,-.15),vec3(w*1.05,1.35,.82)),.3);
  d+=.012*sin(p.x*5.+p.y*9.+noise(p*2.)*6.);float m=6.;
  float v=(p.y+2.75)*.44;                        // V yaxa
  if(uWear==0||uWear==1||uWear==3||uWear==4){
    if(q.x<v&&p.z>0.)m=7.;
    float la=max(abs(q.x-v-.17-.05*sin(p.y*3.))-.17,abs(p.y+2.2)-.62);if(p.z>0.)d-=.06*smoothstep(.04,-.02,la);
    float tie=abs(p.x)-.075-.05*smoothstep(-1.75,-2.6,p.y);if(uWear!=3&&p.z>0.&&tie<0.&&p.y<-1.5){m=8.;d-=.05;}
    float kn=box(p-vec3(0.,-1.63,.32),vec3(.10,.09,.07),.04);if(uWear!=3&&kn<d){d=kn;m=8.;}
    vec3 c=vec3(q.x-.23,p.y+1.60+.35*q.x,p.z-.18);float co=box(c,vec3(.22,.12,.20),.03);if(co<d){d=co;m=7.;}
  }
  if(uWear==5){float nk=cone(p,vec3(0.,-1.12,-.16),vec3(0.,-1.7,-.24),.47,.56)+.01*sin(p.y*50.);if(nk<d)d=smin(d,nk,.08);m=7.5;if(q.x>.42+.2*(p.y+2.8)){m=6.;d-=.05;}}
  return vec2(d,m);
}
float glasses(vec3 p){vec3 q=vec3(abs(p.x),p.yz);vec3 c=q-vec3(.30,.03,.93+.0);float r=length(vec2(length(c.xy)-.215,c.z+.25*max(c.x,0.)))-.017;
  r=min(r,cap(q,vec3(0.,.07,.97),vec3(.09,.06,.95),.015));return min(r,cap(q,vec3(.51,.06,.88),vec3(.78,.08,.0),.014));}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
vec2 map(vec3 w){
  vec3 p=hd(w);float ho=length(w-vec3(0.,.1,0.));
  vec2 r=body(w-vec3(0.,.36,.02));
  if(ho<2.6){r=U(r,vec2(face(p),1.));
    vec3 q=vec3(abs(p.x),p.yz);r=U(r,vec2(length(q-vec3(.285,.045,.60))-.170,2.));
    r=U(r,vec2(hairS(p),3.));r=U(r,vec2(beardS(p),3.));r=U(r,hat(p));
    float br=cap(q,vec3(.13,.225,.845),vec3(.44,.265,.655),mix(.026,.016,uSex))+.008*(noise(vec3(q.x*24.,p.y*18.,1.))-.5);r=U(r,vec2(br,3.));
    if(uGlass>.5)r=U(r,vec2(glasses(p),9.));
    if(uSex>.5&&uHair!=5&&uHat!=4)r=U(r,vec2(length(q-vec3(.79,-.29,-.04))-.06,9.));}
  if(uSex>.5&&uWear==2){float a=atan(w.x,w.z+.22);vec3 c=vec3(w.x,w.y+1.42+.10*cos(a),w.z+.22);float rr=length(vec2(length(c.xz)-.50,c.y))-.045;float bead=.03*abs(sin(a*20.));r=U(r,vec2(rr+bead,10.));}
  if(uWear==3){vec3 q=vec3(abs(w.x),w.yz);float a=cap(q,vec3(.34,-1.55,.25),vec3(.36,-2.6,.62),.035);r=U(r,vec2(a,11.));}
  if(uWear==0&&uAcc.r>.4&&uAge>.7){vec3 c=w-vec3(.62,-2.02,.52);float ro=length(c)-.15+.03*sin(atan(c.x,c.y)*5.+length(c.xy)*40.);r=U(r,vec2(ro,8.));}
  return r;
}
vec3 nrm(vec3 p){vec2 e=vec2(.0016,0.);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
float shad(vec3 o,vec3 d){float s=1.,t=.03;for(int i=0;i<70;i++){float h=map(o+d*t).x;s=min(s,9.*h/t);t+=clamp(h*.7,.015,.25);if(s<.005||t>6.)break;}s=clamp(s,0.,1.);return s*s*(3.-2.*s);}
vec3 lit(vec3 p,vec3 n,vec3 v,vec3 l,vec3 col,vec3 al,float gl,float sp,float wrap,float sh){
  float nl=dot(n,l);vec3 df=vec3(max(nl,0.));if(wrap>0.)df=max((vec3(nl)+vec3(.34,.13,.07)*wrap)/(1.+vec3(.34,.13,.07)*wrap),0.);
  float h=pow(max(dot(n,normalize(l-v)),0.),gl);return col*sh*(al*df+sp*h*step(0.,nl));}
void main(){
  vec2 px=gl_FragCoord.xy+uOff,uv=(2.*px-uRes)/uRes.y;
  vec3 o=vec3(0.,-.28,8.6),d=normalize(vec3(uv*.80+vec2(0.,.035),-3.9));
  float t=5.;vec2 r;bool hit=false;for(int i=0;i<200;i++){r=map(o+d*t);if(abs(r.x)<.0008){hit=true;break;}t+=r.x*.62;if(t>13.)break;}
  vec3 K=normalize(vec3(-.86,.66,.36)),R=normalize(vec3(.92,.22,-.55)),R2=normalize(vec3(-.8,.5,-.8));
  float bg=fbm(vec3(uv*1.3,3.)+vec3(fbm(vec3(uv*2.,7.))));vec3 c=uKey*.030*pow(max(0.,1.15-length(uv-vec2(-.55,.35))),2.)+vec3(.010,.007,.006);
  c+=uKey*.03*pow(bg,3.)*1.6+uRim*.05*pow(max(0.,1.1-length(uv-vec2(.8,-.1))),2.)*bg;
  if(hit){vec3 p=o+d*t,n=nrm(p),q=hd(p);float m=r.y,gl=20.,sp=.15,wr=0.;vec3 al=vec3(.2),aq=vec3(abs(q.x),q.yz);
    if(m<1.5){al=uSkin;wr=1.;float bl=noise(q*5.);al*=.86+.22*bl;al=mix(al,al*vec3(1.12,.74,.68),smoothstep(.4,.05,length(aq-vec3(.42,-.2,.55)))*.6+smoothstep(.2,.05,length(q-vec3(0.,-.27,1.)))*.45);
      float lp=max(ell(aq-vec3(0.,-.545+uSmile*aq.x*aq.x*1.2,.78),vec3(.185,.045,.135))*-1.,ell(aq-vec3(0.,-.645+uSmile*aq.x*aq.x*1.2,.765),vec3(.15,.055,.135))*-1.);
      float lm=smoothstep(-.012,.012,lp)*step(.6,q.z);al=mix(al,uSex>.5?vec3(.33,.018,.022):al*vec3(.80,.52,.48),lm);
      if(uSex<.5&&uBeard<1.5)al*=1.-.30*smoothstep(-.32,-.5,q.y)*smoothstep(-1.,-.8,q.y)*(.6+.6*noise(q*60.));
      if(uSex>.5)al=mix(al,vec3(.05,.03,.03),.55*smoothstep(.10,.02,abs(length(aq.xy-vec2(.285,.03))-.17))*smoothstep(.05,.11,q.y));
      n=normalize(n+(vec3(noise(q*70.),noise(q*70.+5.),noise(q*70.+11.))-.5)*(.10+.10*uAge));gl=mix(26.,60.,lm);sp=mix(.16,.5,lm);}
    else if(m<2.5){vec3 e=aq-vec3(.285,.045,.60);vec2 g=vec2(e.x*sign(q.x),e.y)-vec2(.0+uTurn*.08,0.);float a=length(g);al=vec3(.34,.29,.25)*(1.-.3*smoothstep(.06,.16,a));
      al=mix(al,uHairC*.7+vec3(.09,.055,.03)+.05*noise(vec3(atan(g.x,g.y)*9.,1.,1.)),smoothstep(.080,.070,a));al=mix(al,vec3(.004),smoothstep(.036,.030,a)+smoothstep(.010,.0,abs(a-.076))*.7);
      al*=smoothstep(.075,.0,e.y-.0)*.75+.25;gl=220.;sp=3.;}
    else if(m<3.5){al=uHairC;float s=noise(vec3(atan(q.x,q.z+.1)*46.,q.y*3.,2.));al*=.55+.8*s;n=normalize(n+vec3((s-.5)*.5,0.,(s-.5)*.3));gl=34.;sp=.32*(.4+s);}
    else if(m<4.5){al=uHat==4?uAcc*.55:uCloth*1.15+.004;n=normalize(n+(vec3(noise(q*40.),noise(q*40.+3.),noise(q*40.+8.))-.5)*.35);gl=8.;sp=.05;}
    else if(m<5.5){al=uAcc*.35;gl=40.;sp=.25;}
    else if(m<6.5){al=uCloth;float st=0.;if(uWear==0)st=smoothstep(.06,.0,abs(fract(p.x*7.)-.5))*.35;al+=st*vec3(.10,.085,.07);if(uWear==2){gl=5.;sp=.12;al*=.7+.6*pow(1.-max(dot(n,-d),0.),2.);}
      n=normalize(n+(vec3(noise(p*55.),noise(p*55.+3.),noise(p*55.+8.))-.5)*.3);gl=uWear==5?30.:9.;sp=uWear==5?.35:.06;}
    else if(m<7.2){al=vec3(.36,.32,.27);if(uWear==3)al=uAcc*.3;gl=8.;sp=.04;}
    else if(m<7.8){al=vec3(.018);gl=6.;}
    else if(m<8.5){al=uAcc*.5;gl=28.;sp=.25;n=normalize(n+(noise(p*vec3(60.,60.,20.))-.5)*.2);}
    else if(m<9.5){al=vec3(.35,.22,.07);gl=90.;sp=3.2;}
    else if(m<10.5){al=vec3(.55,.50,.43);gl=80.;sp=1.1;}
    else{al=vec3(.02);gl=60.;sp=.9;}
    float ao=0.;for(int i=1;i<5;i++){float h=.06*float(i*i);ao+=clamp(map(p+n*h).x/h,0.,1.)*.25;}
    float sk=shad(p+n*.012,K);
    c=lit(p,n,d,K,uKey*1.75,al,gl,sp,wr,sk);
    c+=lit(p,n,d,R,uRim*1.15,al+.03,gl*.6,sp*1.2,0.,shad(p+n*.012,R));
    c+=lit(p,n,d,R2,uKey*.55,al+.02,gl,sp,0.,1.)*ao;
    c+=al*ao*(uKey*.045+vec3(.028,.022,.022)*(1.+n.y));
    c+=al*ao*uKey*.075*max(dot(n,normalize(vec3(.35,-.1,1.))),0.);
    if(m>1.5&&m<2.5){vec3 h=normalize(K+vec3(.18,-.06,.35)-d);c+=vec3(1.4)*pow(max(dot(n,h),0.),500.);}
    c=mix(c,vec3(.02,.012,.01),smoothstep(-1.9,-3.3,p.y)*.75);
  }
  if(uGlass>.5){}
  float sm=fbm(vec3(uv*vec2(1.6,1.1)+vec2(.3,-.4)+fbm(vec3(uv*1.4,9.))*.8,4.));c+=uKey*.05*pow(sm,4.)*3.;
  c*=.98;c*=1.-.30*dot(uv,uv)*.6;c=pow(aces(c),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.4);c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.22);frag=vec4(c+(h21(px)-.5)*.03,1.);
}
