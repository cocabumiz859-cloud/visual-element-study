// 모든 셰이더가 나눠 쓰는 GLSL 조각: 수학·잡음·환경 반사·등불 그림자·조명·안개
export const COMMON = /* glsl */`
#define PI 3.14159265359
float sat(float x){return clamp(x,0.,1.);} vec3 sat3(vec3 x){return clamp(x,0.,1.);} float sq(float x){return x*x;} vec3 sq3(vec3 x){return x*x;}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float hash11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 hash31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y);}
float vfbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vnoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
`;

export const SCENE_UNIFORMS = /* glsl */`
uniform float uTime, uDawn, uAllIn; uniform vec3 uLantPos, uLantCol; uniform vec3 uMoonDir, uMoonCol, uSkyCol, uSunDir, uSunCol; uniform vec3 uFirePos[4], uFireCol[4];
uniform vec3 uLm; /* 라이트맵 배율: 등불, 달/하늘/해, 도깨비불 */ uniform float uWarm; /* 등불 세기 0..1+ (깜박임 포함) */
uniform vec3 uFogCol, uFogGlow; uniform float uFogDen;
uniform sampler2D tEnv; /* 위 절반 따뜻한 빛, 아래 절반 찬 빛. 각 6단 거칠기 */ uniform float uEnvScale; uniform vec3 uShW[9], uShC[9]; uniform float uEnvCool;
uniform highp sampler2D tShadow; uniform mat4 uShadowM; uniform float uShadowOn, uShadowTexel; uniform int uShadowTaps;
`;

export const LIGHTING = /* glsl */`
#ifndef FIRE_W
#define FIRE_W(i) 1.
#endif
#ifndef STAR_LIGHT
#define STAR_LIGHT 1.15
#endif
#ifndef FACE_FILL
#define FACE_FILL .10
#endif
#ifndef FIRE_WRAP
#define FIRE_WRAP .1
#endif
struct Surf{vec3 P,N,Ng,V,albedo,F0,sheenCol,emis;float rough,metal,ao,coat,coatRough,sheen,alpha,shadowBias,specOcc,trans;};
#define ENV_LV 6.
vec3 envTap(vec2 uv,float lv,float half_){float h=1./(ENV_LV*2.);float v=clamp(uv.y,.5/256.,1.-.5/256.);vec3 t=textureLod(tEnv,vec2(uv.x,(half_*ENV_LV+lv+v)*h),0.).rgb;t*=t;return t*t*uEnvScale;}
vec3 envMap(vec3 d,float rough){vec2 uv=vec2(atan(d.x,-d.z)/(2.*PI)+.5,acos(clamp(d.y,-1.,1.))/PI);float l=sqrt(rough)*(ENV_LV-1.);float a=floor(l),f=l-a;float b=min(a+1.,ENV_LV-1.);
  return mix(envTap(uv,a,0.),envTap(uv,b,0.),f)*uWarm+mix(envTap(uv,a,1.),envTap(uv,b,1.),f)*uEnvCool*mix(vec3(1.),vec3(1.9,1.25,1.05),uDawn);}
vec3 shEval(vec3 c[9],vec3 n){return max(vec3(0.),c[0]+c[1]*n.y+c[2]*n.z+c[3]*n.x+c[4]*n.x*n.y+c[5]*n.y*n.z+c[6]*(3.*n.z*n.z-1.)+c[7]*n.x*n.z+c[8]*(n.x*n.x-n.y*n.y));}
vec3 ambient(vec3 n){return shEval(uShW,n)*uWarm+shEval(uShC,n)*uEnvCool*mix(vec3(1.),vec3(2.1,1.3,1.1),uDawn);}
vec2 envBRDF(float r,float nv){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04);vec4 q=r*c0+c1;float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y;return vec2(-1.04,1.04)*a+q.zw;}
float dGGX(float nh,float a){float a2=a*a;float d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d+1e-7);}
float vSmith(float nl,float nv,float a){float a2=a*a;return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);}
vec3 fSch(vec3 f0,float vh){float f=pow(1.-vh,5.);return f0+(max(vec3(1.-0.),f0)-f0)*f;}
float dCharlie(float nh,float r){float ia=1./max(r,.07);float s2=max(1.-nh*nh,.0078);return (2.+ia)*pow(s2,ia*.5)/(2.*PI);}
vec3 lightSpec(Surf s,vec3 L,float srcA){vec3 H=normalize(L+s.V);float nl=sat(dot(s.N,L)),nv=abs(dot(s.N,s.V))+1e-4,nh=sat(dot(s.N,H)),vh=sat(dot(s.V,H));float a=max(sq(s.rough),.002);float a1=sat(a+srcA);float norm_=sq(a/a1);
  vec3 r=dGGX(nh,a1)*norm_*vSmith(nl,nv,a)*fSch(s.F0,vh)*nl;
#ifdef SHEEN
  r+=s.sheenCol*s.sheen*dCharlie(nh,s.rough)*nl/(4.*(nl+nv-nl*nv)+1e-3);
#endif
  if(s.coat>0.){float ac=max(sq(s.coatRough),.0012);float a2=sat(ac+srcA);float fc=(.04+.96*pow(1.-vh,5.))*s.coat;float nl2=sat(dot(s.Ng,L)),nh2=sat(dot(s.Ng,H)),nv2=abs(dot(s.Ng,s.V))+1e-4;r=r*(1.-fc)+dGGX(nh2,a2)*sq(ac/a2)*vSmith(nl2,nv2,ac)*fc*nl2;}
  return r;}
/* 등불 그림자: 반그림자가 거리에 따라 퍼지는 PCSS */
const vec2 VD[32]=vec2[32](vec2(.1250,.0000),vec2(-.1596,.1462),vec2(.0244,-.2784),vec2(.2012,.2625),vec2(-.3693,-.0653),vec2(.3498,-.2225),vec2(-.1170,.4352),vec2(-.2231,-.4296),vec2(.4841,.1768),vec2(-.5036,.2079),vec2(.2428,-.5188),vec2(.1794,.5720),vec2(-.5408,-.3134),vec2(.6344,-.1395),vec2(-.3871,.5507),vec2(-.0894,-.6902),vec2(.5491,.4628),vec2(-.7389,.0306),vec2(.5390,-.5363),vec2(-.0361,.7798),vec2(-.5128,-.6145),vec2(.8124,.1093),vec2(-.6883,.4789),vec2(.1881,-.8361),vec2(.4350,.7592),vec2(-.8504,-.2713),vec2(.8261,-.3817),vec2(-.3579,.8552),vec2(-.3194,-.8880),vec2(.8499,.4467),vec2(-.9440,.2488),vec2(.5366,-.8345));
float lantShadow(vec3 P,vec3 N,float bias){
#ifdef NO_SHADOW
  return 1.;
#else
  if(uShadowOn<.5)return 1.;vec3 L=uLantPos-P;float d=length(L);vec4 q=uShadowM*vec4(P+N*(.0025+bias)+L/d*.002,1.);vec3 c=q.xyz/q.w;bool in_=q.w>0.&&abs(c.x-.5)<.498&&abs(c.y-.5)<.498;
  /* 이웃한 네 화소가 나선 표본 하나를 나눠 뽑고 서로 평균한다: 같은 값으로 두 배 고운 반그림자. 짝수 번째 표본은 가로 이웃끼리, 홀수 번째는 세로 이웃끼리만 달라서
     미분을 네 화소에 하나만 셈하는 기기에서도 점무늬가 남지 않는다 */
  vec2 fq=floor(gl_FragCoord.xy),qd=mod(fq,2.),h=qd-.5;int ex=int(qd.x),ey=int(qd.y);float zR=c.z-.00012;
  float near_=.14,far_=3.6;float zl=(near_*far_)/(far_-zR*(far_-near_));float v=1.,sr=.060/zl;vec2 b=vec2(0.);
  if(in_)for(int i=0;i<8;i++){float z=textureLod(tShadow,c.xy+VD[2*i+((i&1)==0?ex:ey)]*sr,0.).r;if(z<zR)b+=vec2((near_*far_)/(far_-z*(far_-near_)),1.);}
  b-=dFdx(b)*h.x;b-=dFdy(b)*h.y;
  if(b.y>.3){float blk=b.x/b.y;float pen=clamp((zl-blk)/blk*.16,.0012,.12)/zl*.62;pen=max(pen,uShadowTexel*1.2)*sqrt(16./float(uShadowTaps));float s=0.;
  for(int i=0;i<uShadowTaps;i++){float z=textureLod(tShadow,c.xy+VD[2*i+((i&1)==0?ex:ey)]*pen,0.).r;s+=step(zR,z);}v=s/float(uShadowTaps);}
  v-=dFdx(v)*h.x;v-=dFdy(v)*h.y;return clamp(v,0.,1.);
#endif
}
/* 달빛은 처마 밑으로 비스듬히 들어온다: 처마선보다 위로 지나가는 광선은 지붕에 막힌다 */
float moonVis(vec3 P){vec3 d=uMoonDir;vec2 k=(vec2(3.55)*sign(d.xz)-P.xz)/d.xz;float t=min(k.x,k.y);bool inside=max(abs(P.x),abs(P.z))<3.55&&P.y<3.;return inside?smoothstep(2.66,2.44,P.y+d.y*t):1.;}
void addLight(Surf s,vec3 L,vec3 rad,float srcA,float wrap,inout vec3 dif,inout vec3 spe){float nl=dot(s.N,L);float w=sat((nl+wrap)/((1.+wrap)*(1.+wrap)));dif+=rad*w/PI;if(s.trans>0.)dif+=rad*s.trans*sat(-nl*.8+.2)/PI;if(nl>0.)spe+=rad*lightSpec(s,L,srcA);}
void shadeDynamic(Surf s,float sh,inout vec3 dif,inout vec3 spe){
  float wrap=
#ifdef SHEEN
  .22;
#else
  0.;
#endif
  vec3 L=uLantPos-s.P;float d2=dot(L,L),d=sqrt(d2);L/=d;addLight(s,L,uLantCol*uWarm/d2*sh,.16/d*.5,wrap,dif,spe);
  float mv=moonVis(s.P)*smoothstep(.10,.55,s.ao);if(mv>0.)addLight(s,uMoonDir,uMoonCol*mv,.02,wrap,dif,spe);
  if(uDawn>0.){float sv=smoothstep(2.62,2.2,s.P.y+uSunDir.y/max(abs(uSunDir.x),.05)*(3.55-s.P.x*sign(uSunDir.x)));addLight(s,uSunDir,uSunCol*uDawn*sv,.02,wrap,dif,spe);}
  for(int i=0;i<4;i++){vec3 F=uFirePos[i]-s.P;float f2=dot(F,F)+.012;float f=sqrt(f2);addLight(s,F/f,uFireCol[i]/f2*smoothstep(3.2,.6,f)*FIRE_W(i),.09/f*.5,FIRE_WRAP,dif,spe);}
  { /* 상이 아래에서 얼굴을 비춘다: 평소에는 등불을 받은 비단이 따뜻하게, 올인에는 빛나는 별자리가 푸르게. 상 위의 가장 가까운 자리를 광원으로 삼는다 */
    vec2 h=s.P.xz*min(1.,.40/max(length(s.P.xz),1e-3)); vec3 G=vec3(h.x,.362,h.y)-s.P; float g2=dot(G,G)+.03; G/=sqrt(g2); float up_=sat(.12-G.y)/g2; addLight(s,G,vec3(1.,.60,.32)*mix(uWarm,1.6,uAllIn)*FACE_FILL*up_,.35,wrap,dif,spe);
    if(uAllIn>.01)addLight(s,G,vec3(.34,.55,1.)*uAllIn*STAR_LIGHT*up_,.25,wrap,dif,spe); }
  dif+=ambient(s.N)*s.ao+uLantCol*uWarm/d2*(1.-s.ao)*.075*s.albedo; /* 골진 자리: 곁의 옷감이 되비춘 등불 빛 */
}
vec3 envSpec(Surf s){float nv=abs(dot(s.N,s.V));vec3 R=reflect(-s.V,s.N);vec2 b=envBRDF(s.rough,nv);float so=sat(pow(nv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao)*s.specOcc;vec3 r=envMap(R,s.rough)*(s.F0*b.x+b.y)*so;
#ifdef SHEEN
  r+=s.sheenCol*s.sheen*ambient(R)*pow(1.-nv,3.)*.55*s.ao;
#endif
  if(s.coat>0.){float nvc=abs(dot(s.Ng,s.V));float fc=(.04+.96*pow(1.-nvc,5.))*s.coat;r=r*(1.-fc)+envMap(reflect(-s.V,s.Ng),s.coatRough)*fc*so;}return r;}
vec3 fog(vec3 c,vec3 P,vec3 cam){vec3 v=P-cam;float d=length(v);v/=d;float a=1.-exp(-max(0.,d-3.)*uFogDen);float g=pow(sat(dot(v,uMoonDir)*.5+.5),6.);return mix(c,mix(uFogCol,uFogGlow,g),a);}
mat3 tbn(vec3 N,vec3 P,vec2 uv){vec3 dp1=dFdx(P),dp2=dFdy(P);vec2 d1=dFdx(uv),d2=dFdy(uv);d1.y=-d1.y;d2.y=-d2.y;vec3 p2=cross(dp2,N),p1=cross(N,dp1);vec3 T=p2*d1.x+p1*d2.x,B=p2*d1.y+p1*d2.y;float m=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));return mat3(T*m,B*m,N);}
vec3 nmap(sampler2D t,vec2 uv,float k,vec3 N,vec3 P){vec3 n=texture(t,uv).xyz*2.-1.;n.xy*=k;return normalize(tbn(N,P,uv)*n);}
`;
