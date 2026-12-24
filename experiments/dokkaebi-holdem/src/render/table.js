// 나전칠기 상: 무지갯빛 자개(시야각에 따라 색이 도는 박막), 시각을 가리키는 십이지 판, 별자리 비단
import * as T from '../../vendor/three.js';
import { lit, U } from './material.js';

/** 북쪽 처마의 두 등: 나그네 쪽으로 반사가 돌아와 쇠붙이와 금박에 또렷한 반짝임을 남긴다 */
export const EAVES = 'for(int i=0;i<2;i++){ vec3 L=vec3(i==0?-1.30:1.30,1.74,-2.36)-vP; float d2=dot(L,L); L/=sqrt(d2); col+=vec3(1.,.56,.24)*uWarm*6./d2*lightSpec(s,L,.08); }';

/** 조개 안쪽의 무지개: 얇은 막에서 갈라진 빛. 조각마다 방향이 달라 고개를 돌리면 차례로 반짝인다 */
export const NACRE = /* glsl */`
vec3 thinFilm(float c,float th){ float c2=sqrt(1.-(1.-c*c)/(1.55*1.55)); vec3 ph=12.566*1.55*th*c2/vec3(650.,540.,450.); return .5+.5*cos(ph+PI); }
vec3 nacre(vec3 N,vec3 V,vec3 T0,float shard,vec2 u,out vec3 Nn){ float a=shard*6.283; vec3 B=normalize(cross(N,T0)); vec3 t=T0*cos(a)+B*sin(a); float wav=vfbm(u*vec2(5.,9.)+shard*31.); float w2=sin((wav*9.+u.x*5.+shard*17.)*3.1)*.5+.5; Nn=normalize(N+t*(shard-.5)*.16+(t*(w2-.5)+B*(wav-.5))*.10); float c=clamp(dot(Nn,V),.03,1.); float th=330.+60.*shard+230.*wav+70.*w2; vec3 f=thinFilm(c,th); f=mix(vec3(dot(f,vec3(.333))),f,.62); return mix(vec3(.62,.86,.80),vec3(1.),.35)*(.52+.66*f); }`;

export class TableFx {
  constructor(eng) { this.eng = eng; this.u = { uHour: { value: 10 }, uHourK: { value: 1 }, uPulse: { value: 0 }, uStars: { value: 0 }, uKnock: { value: new T.Vector4(0, 0, 0, -9) }, uPile: { value: Array.from({ length: 9 }, () => new T.Vector4(0, 0, 1, 0)) }, ...eng.reflU }; this._pulse = 0; }
  /** 테: 옻칠 + 자개. uv.x = 각도/2π (+X 에서 반시계), uv.y 0 천 쪽 → 1 바깥 */
  rim(m, o = {}) {
    const uniforms = { ...this.u, tPearl: { value: m.pearl }, tGlow: { value: m.glow || null } };
    return lit({ name: 'tab_rim', baked: true, dynShadow: true, maps: { col: m.col, nrm: m.nrm, orm: m.orm }, ormNoMetal: true, nrm: o.nrm ?? .4, metal: 0, coat: 1, coatRough: .045, uniforms, defines: m.glow ? { HAS_GLOW: 1 } : {},
      fragPars: `uniform sampler2D tPearl,tGlow,tRefl; uniform mat4 uReflM; uniform vec2 uReflRes; uniform float uHour,uHourK,uPulse; ${NACRE}`,
      surf: /* glsl */`
        { mat3 F=tbn(gN,vP,uv); F[0]=normalize(F[0]); F[1]=normalize(F[1]); vec3 nt=texture(tNrm,uv).xyz*2.-1.; nt.xy*=uNrm; s.N=normalize(F*nt); } vec3 pk=texture(tPearl,uv).rgb; vec2 ps_=fwidth(uv)*vec2(textureSize(tPearl,0)); float mp_=smoothstep(.9,2.4,max(ps_.x,ps_.y)); pk.g=mix(texture(tPearl,uv,-1.5).g,.5,mp_); float pearl=smoothstep(mix(.35,.26,mp_),mix(.65,.90,mp_),pk.r); vec3 Tn=normalize(vec3(-gN.z,0.,gN.x)+vec3(1e-4)); if(abs(gN.y)>.6)Tn=normalize(vec3(-vP.z,0.,vP.x)); vec3 Nn; vec3 nac=nacre(gN,s.V,Tn,pk.g,vP.xz*6.,Nn);
        s.albedo=mix(s.albedo,mix(vec3(dot(nac,vec3(.33))),nac,.94)*vec3(.86,.86,.83)*(.42+.58*pk.b),pearl); s.metal=max(orm.b,pearl*.42); s.rough=mix(s.rough,.20,pearl); s.coat*=1.-orm.b*.6; s.N=normalize(mix(s.N,Nn,pearl*.85)); s.coatRough=.05+.05*pearl;
        /* 지금 시각의 판이 등불처럼 달아오른다. 자(子)가 북쪽(-Z), 시계방향 */
        float ang=uv.x*12.; float cen=3.-uHour; float dh=abs(mod(ang-cen+6.,12.)-6.); float now_=smoothstep(.56,.42,dh)*step(.28,uv.y); float br=.80+.20*sin(uTime*1.7);
        vec3 hot=vec3(1.,.62,.24);
        #ifdef HAS_GLOW
        /* 글자와 테두리 구슬은 환하게, 꽃과 새는 은은하게 */
        float gl=texture(tGlow,uv).r; s.emis+=now_*uHourK*br*(hot*(1.55*gl+.22*pearl)+nac*hot*(.22*pearl+.5*gl))*(.6+.4*pk.b)*(1.+uPulse*2.2); s.emis+=gl*(1.-now_)*vec3(.030,.034,.030);
        #else
        s.emis+=pearl*now_*uHourK*br*(hot*1.05+nac*hot*.7)*(.45+.55*pk.b)*(1.+uPulse*2.2);
        #endif
        s.emis+=pearl*uAllIn*(nac*vec3(.10,.17,.26));`,
      post: /* glsl */`
        /* 옻칠 위에 비친 불꽃과 등불 */
        { vec4 q=uReflM*vec4(vP,1.); vec2 ru=q.xy/q.w; vec2 d=(s.N.xz-vec2(gN.x,gN.z))*.055; vec3 rf=textureLod(tRefl,ru+d*vec2(1.,-1.),1.1+2.4*vfbm(uv*vec2(260.,30.))*.6).rgb; float nvc=max(dot(gN,s.V),0.); float fc=(.045+.955*pow(1.-nvc,5.))*smoothstep(.80,.985,gN.y); col+=(rf-envMap(reflect(-s.V,gN),.05))*fc*mix(1.,.8,pearl)+rf*fc*.35; col=max(col,0.); }` });
  }
  /** 비단: 쪽빛 + 금박 천상열차분야지도. 판이 깊어질수록 별이 켜진다 */
  cloth(m, o = {}) {
    const uniforms = { ...this.u, tGold: { value: m.gold }, tLeaf: { value: m.leaf || null } };
    return lit({ name: 'tab_cloth', baked: true, dynShadow: true, maps: { col: m.col, nrm: m.nrm, orm: m.orm }, ormNoMetal: true, nrm: o.nrm ?? 1, metal: 0, sheen: .32, sheenCol: [.30, .44, 1.0], uniforms, defines: m.leaf ? { HAS_LEAF: 1 } : {}, uvHook: 'vec2 uv0=uv; uv*=10.;',
      post: EAVES, fragPars: 'uniform sampler2D tGold,tLeaf; uniform float uPulse,uStars; uniform vec4 uKnock, uPile[9];',
      surf: /* glsl */`
        vec2 dx_=dFdx(uv0),dy_=dFdy(uv0); vec2 mj=dot(dx_,dx_)>dot(dy_,dy_)?dx_:dy_; float la=length(mj)*2048.+1e-6, lb=2048.*2048.*abs(dx_.x*dy_.y-dx_.y*dy_.x)/la; float w=clamp(lb*.55,.40,14.)/16.; float lod=max(log2(lb*.6*float(textureSize(tGold,0).x)/2048.),0.); int nt=int(clamp(ceil(la/max(lb,1.)),1.,float(uShadowTaps/2))); vec3 gm=vec3(0.),sd=vec3(0.);
        for(int i=0;i<nt;i++){ vec3 q=textureLod(tGold,uv0+mj*((float(i)+.5)/float(nt)-.5),lod).rgb*2.-1.; sd+=q; gm+=smoothstep(vec3(-w),vec3(w),q); } sd/=float(nt); gm/=float(nt); float g=max(gm.r*.92,max(gm.g,gm.b*.90)); 
        #ifdef HAS_LEAF
        vec3 lf=texture(tLeaf,uv0*14.).rgb;
        #else
        vec3 lf=vec3(.75+.25*vnoise(uv0*340.),.40,.9);
        #endif
        g*=lf.r; { vec2 ul=uv0*14.; const float e_=1./512.; vec2 lg=vec2(texture(tLeaf,ul+vec2(e_,0.)).b,texture(tLeaf,ul+vec2(0.,e_)).b)-lf.b; s.N=normalize(s.N+vec3(-lg.x,0.,-lg.y)*4.5*g); } s.albedo=mix(s.albedo,vec3(1.,.69,.265)*(.45+.72*lf.b),g); s.metal=g*.80; s.rough=mix(s.rough,lf.g,g); s.sheen*=1.-g;
        vec2 c=uv0-.5; float r=length(c)*2.; float tw=.5+.5*sin(uTime*(1.2+3.*hash12(floor(uv0*48.)))+hash12(floor(uv0*48.)+7.)*40.); float sweep=smoothstep(.0,.10,uStars*1.25-r)*smoothstep(0.,.05,uStars);
        float ring=0.; { float t=uTime-uKnock.w; if(t<1.4){ float d=length(vP.xz-uKnock.xz); ring=exp(-sq((d-t*.62)*16.))*(1.-t/1.4); } }
        vec3 gold=vec3(1.,.60,.20), ice=vec3(.36,.62,1.); float halo=smoothstep(-.95,.25,sd.g)*(1.-gm.g);
        /* 엽전 더미가 앉은 자리: 둘레의 비단이 그늘진다 */
        float pit=1.; for(int i=0;i<9;i++)if(uPile[i].w>0.){ float d=length(vP.xz-uPile[i].xy)/uPile[i].z; pit*=1.-uPile[i].w*smoothstep(1.55,.70,d); } s.albedo*=pit; s.ao*=pit; s.specOcc*=pit;
        s.emis+=gold*(gm.g*(.18+.55*sweep*tw)+halo*.10*sweep+gm.r*(.05+.16*sweep)+gm.b*.05*sweep)*(1.+uPulse*1.8); s.emis+=mix(gold,ice,.72)*uAllIn*(gm.g*(.95+1.35*tw)+halo*.30+gm.r*.50+gm.b*.30); s.emis+=gold*ring*(g*1.7+.05);` });
  }
  pulse(k = 1) { this._pulse = Math.min(1.4, this._pulse + k); }
  knock(p) { this.u.uKnock.value.set(p.x, p.y, p.z, U.uTime.value); }
  stars(n, clock) { const a = this.u.uStars.value, b = n / 5; clock.to(.9, k => { this.u.uStars.value = a + (b - a) * k; }); }
  setHour(h, clock) { const u = this.u; clock.to(.45, k => { u.uHourK.value = 1 - k; }).then(() => { u.uHour.value = h; return clock.to(.9, k => { u.uHourK.value = k; }); }); }
  update(dt) { this._pulse = Math.max(0, this._pulse - dt * .9); this.u.uPulse.value = this._pulse; }
}
