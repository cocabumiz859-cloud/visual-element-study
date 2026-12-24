"""원경(matte) 공용 도구: C 커널(침식·노이즈·시야·안개), 캐시, EXR 읽기, OIDN 디노이저.
C 소스는 이 파일 안에 문자열로 두고 실행할 때 gcc 로 컴파일해 ctypes 로 부른다(순수 numpy 로는 수십 배 느리다)."""
import os, sys, ctypes as C, hashlib, subprocess, struct, zlib, time, inspect
import numpy as np

OUT = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))+'/matte'
CACHE = OUT+'/cache'; TEX = OUT+'/tex'; PREV = OUT+'/preview'; EXR = OUT+'/exr'
for _d in (OUT, CACHE, TEX, PREV, EXR): os.makedirs(_d, exist_ok=True)
THREADS = 2

C_SRC = r'''
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <omp.h>
#define MAXF(a,b) ((a)>(b)?(a):(b))
#define MINF(a,b) ((a)<(b)?(a):(b))
#define CLAMP(x,a,b) ((x)<(a)?(a):((x)>(b)?(b):(x)))
static float GV[256][3]; static int ginit=0;
static void init_g(void){ if(ginit) return; uint64_t s=88172645463325252ull;
  for(int i=0;i<256;i++){ float x,y,z,l; do{ float v[3]; for(int k=0;k<3;k++){ s^=s<<13; s^=s>>7; s^=s<<17; v[k]=(float)((s>>11)&0xFFFFFF)/8388608.f-1.f; } x=v[0];y=v[1];z=v[2]; l=x*x+y*y+z*z; }while(l>1.f||l<1e-3f); l=1.f/sqrtf(l); GV[i][0]=x*l;GV[i][1]=y*l;GV[i][2]=z*l; } ginit=1; }
void core_init(int threads){ init_g(); omp_set_num_threads(threads); }
static inline uint32_t hsh(int32_t x,int32_t y,int32_t z,uint32_t s){ uint32_t h=s*0x9E3779B1u+0x7F4A7C15u;
  h^=(uint32_t)x*0x85EBCA77u; h=(h<<13)|(h>>19); h*=0xC2B2AE3Du; h^=(uint32_t)y*0x27D4EB2Fu; h=(h<<15)|(h>>17); h*=0x165667B1u;
  h^=(uint32_t)z*0x9E3779B1u; h=(h<<11)|(h>>21); h*=0x85EBCA77u; h^=h>>15; h*=0xC2B2AE3Du; h^=h>>13; return h; }
static inline float u01(uint32_t h){ return (float)(h>>8)*(1.f/16777216.f); }
static inline float fade(float t){ return t*t*t*(t*(t*6.f-15.f)+10.f); }
static inline float gn(float x,float y,float z,uint32_t s){
  float fx=floorf(x),fy=floorf(y),fz=floorf(z); int xi=(int)fx,yi=(int)fy,zi=(int)fz; x-=fx;y-=fy;z-=fz; float u=fade(x),v=fade(y),w=fade(z); float r[8];
  for(int k=0;k<8;k++){ int a=k&1,b=(k>>1)&1,c=k>>2; const float*g=GV[hsh(xi+a,yi+b,zi+c,s)&255]; r[k]=g[0]*(x-a)+g[1]*(y-b)+g[2]*(z-c); }
  float x0=r[0]+u*(r[1]-r[0]),x1=r[2]+u*(r[3]-r[2]),x2=r[4]+u*(r[5]-r[4]),x3=r[6]+u*(r[7]-r[6]); float y0=x0+v*(x1-x0),y1=x2+v*(x3-x2); return (y0+w*(y1-y0))*1.6f; }
/* mode 0 fbm, 1 능선(ridged), 2 뭉게(billow), 3 능선형 멀티프랙탈(신호 되먹임) */
static inline float fractal(float x,float y,float z,float f,int oct,float gain,float lac,int mode,uint32_t seed){
  float s=0,a=1,t=0,prev=1; for(int o=0;o<oct;o++){ float n=gn(x*f+o*17.13f,y*f-o*9.71f,z*f+o*5.37f,seed+o*7919u);
    if(mode==1) n=1.f-2.f*fabsf(n); else if(mode==2) n=2.f*fabsf(n)-1.f; else if(mode==3){ n=1.f-fabsf(n)*1.35f; n=n*n*prev; prev=CLAMP(n*1.6f,0.f,1.f); }
    s+=a*n; t+=a; a*=gain; f*=lac; } return s/t; }
void noise(const float*x,const float*y,const float*z,long n,float f,int oct,float gain,float lac,int mode,uint32_t seed,float*out){
  init_g();
  #pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++) out[i]=fractal(x[i],y[i],z[i],f,oct,gain,lac,mode,seed); }
/* 3D 워리: F1,F2, 셀 난수 */
void worley(const float*x,const float*y,const float*z,long n,uint32_t seed,float jit,float*f1,float*f2,float*id){
  #pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++){ float px=x[i],py=y[i],pz=z[i]; int xi=(int)floorf(px),yi=(int)floorf(py),zi=(int)floorf(pz); float a=9,b=9,d; uint32_t best=0;
    for(int c=-1;c<=1;c++)for(int q=-1;q<=1;q++)for(int k=-1;k<=1;k++){ uint32_t h=hsh(xi+k,yi+q,zi+c,seed); float jx=(u01(h)-.5f)*jit+.5f,jy=(u01(h*0x9E3779B1u)-.5f)*jit+.5f,jz=(u01(h*0x85EBCA77u+77u)-.5f)*jit+.5f;
      float dx=xi+k+jx-px,dy=yi+q+jy-py,dz=zi+c+jz-pz; d=dx*dx+dy*dy+dz*dz; if(d<a){b=a;a=d;best=h;} else if(d<b) b=d; }
    f1[i]=sqrtf(a); f2[i]=sqrtf(b); id[i]=u01(best*0xC2B2AE3Du+13u); } }
/* 3D 워리 조각면: 칸마다 제멋대로 기운 평면이라 모서리가 또렷한 바위면이 된다. tilt=기운 정도, edge=칸 경계까지 거리 */
void facet(const float*x,const float*y,const float*z,long n,uint32_t seed,float jit,float*tilt,float*edge,float*id){ init_g();
  #pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++){ float px=x[i],py=y[i],pz=z[i]; int xi=(int)floorf(px),yi=(int)floorf(py),zi=(int)floorf(pz); float a=99,b=99,d,A[3]={0},B[3]={0}; uint32_t best=0;
    for(int c=-1;c<=1;c++)for(int q=-1;q<=1;q++)for(int k=-1;k<=1;k++){ uint32_t h=hsh(xi+k,yi+q,zi+c,seed); float jx=(u01(h)-.5f)*jit+.5f,jy=(u01(h*0x9E3779B1u)-.5f)*jit+.5f,jz=(u01(h*0x85EBCA77u+77u)-.5f)*jit+.5f;
      float X=xi+k+jx-px,Y=yi+q+jy-py,Z=zi+c+jz-pz; d=X*X+Y*Y+Z*Z; if(d<a){ b=a;B[0]=A[0];B[1]=A[1];B[2]=A[2]; a=d;A[0]=X;A[1]=Y;A[2]=Z;best=h; } else if(d<b){ b=d;B[0]=X;B[1]=Y;B[2]=Z; } }
    const float*g=GV[(best*0xC2B2AE3Du>>9)&255]; tilt[i]=-(A[0]*g[0]+A[1]*g[1]+A[2]*g[2]); float ex=B[0]-A[0],ey=B[1]-A[1],ez=B[2]-A[2]; edge[i]=(b-a)/(2.f*sqrtf(ex*ex+ey*ey+ez*ez)+1e-6f); id[i]=u01(best*0x27D4EB2Fu+5u); } }
/* ── 격자 표본: 겹선형 / 캣멀롬 ── */
static inline float bil(const float*h,int nx,int ny,float gx,float gy){ gx=CLAMP(gx,0.f,nx-1.001f); gy=CLAMP(gy,0.f,ny-1.001f); int i=(int)gx,j=(int)gy; float u=gx-i,v=gy-j; const float*p=h+(long)j*nx+i; return (p[0]*(1-u)+p[1]*u)*(1-v)+(p[nx]*(1-u)+p[nx+1]*u)*v; }
static inline void cw(float t,float*w){ float t2=t*t,t3=t2*t; w[0]=.5f*(-t+2*t2-t3); w[1]=.5f*(2-5*t2+3*t3); w[2]=.5f*(t+4*t2-3*t3); w[3]=.5f*(-t2+t3); }
static inline float cub(const float*h,int nx,int ny,float gx,float gy){ gx=CLAMP(gx,1.f,nx-2.001f); gy=CLAMP(gy,1.f,ny-2.001f); int i=(int)gx,j=(int)gy; float a[4],b[4]; cw(gx-i,a); cw(gy-j,b); float s=0; for(int q=0;q<4;q++){ const float*p=h+(long)(j-1+q)*nx+i-1; s+=b[q]*(a[0]*p[0]+a[1]*p[1]+a[2]*p[2]+a[3]*p[3]); } return s; }
void sample(const float*h,int nx,int ny,const float*gx,const float*gy,long n,int cubic,float*out){
  #pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++) out[i]=cubic?cub(h,nx,ny,gx[i],gy[i]):bil(h,nx,ny,gx[i],gy[i]); }
/* ── 하천력(stream power) 침식: 암시적 해, 우선순위 범람으로 함몰지 배수, 임계 사면각 ── */
#define BQ 48.f  /* 버킷 큐 해상도: 1/48 m */
void spl(int nx,int ny,float dx,float*h,const float*U,const float*K,const float*tc,const uint8_t*fix,const float*jx,const float*jy,float m,float dt,int iters,float D,float fill,float*Aout){
  long n=(long)nx*ny; float*f=malloc(n*4),*A=malloc(n*4),*tmp=malloc(n*4); int32_t*rcv=malloc(n*4),*ord=malloc(n*4),*nxt=malloc(n*4),*bk=malloc(n*4); uint8_t*vis=malloc(n);
  const int NB=(int)(2600*BQ); int32_t*hd=malloc(NB*4),*tl=malloc(NB*4);
  static const int ox[8]={1,1,0,-1,-1,-1,0,1},oy[8]={0,1,1,1,0,-1,-1,-1};
  #define PUSH(q,fv) { int bb=(int)((fv+200.f)*BQ); bb=CLAMP(bb,cur,NB-1); bk[q]=bb; nxt[q]=-1; if(hd[bb]<0) hd[bb]=q; else nxt[tl[bb]]=q; tl[bb]=q; }
  for(int it=0;it<iters;it++){
    memset(vis,0,n); memset(hd,0xff,NB*4); long no=0; int cur=0;
    for(long i=0;i<n;i++) if(fix[i]){ f[i]=h[i]; rcv[i]=i; vis[i]=1; PUSH(i,h[i]) }
    while(cur<NB){ int ci=hd[cur]; if(ci<0){ cur++; continue; } hd[cur]=nxt[ci]; int cx=ci%nx,cy=ci/nx; float fc=f[ci]; ord[no++]=ci;
      for(int k=0;k<8;k++){ int x=cx+ox[k],y=cy+oy[k]; if(x<0||y<0||x>=nx||y>=ny) continue; int q=y*nx+x; if(vis[q]) continue; vis[q]=1; rcv[q]=ci; f[q]=h[q]<=fc?fc:h[q]; PUSH(q,f[q]) } }
    #pragma omp parallel for schedule(static)
    for(int y=0;y<ny;y++) for(int x=0;x<nx;x++){ int i=y*nx+x; A[i]=dx*dx; if(fix[i]||f[i]>h[i]) continue; float best=0; int br=rcv[i];
      for(int k=0;k<8;k++){ int X=x+ox[k],Y=y+oy[k]; if(X<0||Y<0||X>=nx||Y>=ny) continue; int q=Y*nx+X; if(bk[q]>=bk[i]) continue; float ax=ox[k]+jx[q]-jx[i],ay=oy[k]+jy[q]-jy[i]; float d=sqrtf(ax*ax+ay*ay)*dx; float s=(f[i]-f[q])/d; if(s>best){best=s;br=q;} } rcv[i]=br; }
    for(long k=no-1;k>=0;k--){ int i=ord[k],r=rcv[i]; if(r!=i) A[r]+=A[i]; }
    #pragma omp parallel for schedule(static)
    for(long i=0;i<n;i++) tmp[i]=K[i]*dt*powf(A[i],m);
    for(long k=0;k<no;k++){ int i=ord[k],r=rcv[i]; if(fix[i]||r==i) continue; int x=i%nx,y=i/nx,X=r%nx,Y=r/nx; float ax=X-x+jx[r]-jx[i],ay=Y-y+jy[r]-jy[i]; float d=MAXF(sqrtf(ax*ax+ay*ay),.3f)*dx;
      if(f[i]>h[i]){ h[i]+=fill*(f[i]-h[i]); continue; }
      float F=tmp[i]/d; float v=(h[i]+dt*U[i]+F*h[r])/(1.f+F); float lim=h[r]+tc[i]*d; if(v>lim) v=lim; h[i]=v; }
    if(D>0){ float c=D*dt/(dx*dx); int sub=1+(int)(c/.2f); c/=sub; for(int s=0;s<sub;s++){ memcpy(tmp,h,n*4);
      #pragma omp parallel for schedule(static)
      for(int y=1;y<ny-1;y++) for(int x=1;x<nx-1;x++){ long i=(long)y*nx+x; if(fix[i]) continue; h[i]=tmp[i]+c*(tmp[i-1]+tmp[i+1]+tmp[i-nx]+tmp[i+nx]-4*tmp[i]); } } }
  }
  if(Aout) memcpy(Aout,A,n*4); free(f);free(A);free(tmp);free(rcv);free(ord);free(vis);free(nxt);free(bk);free(hd);free(tl); }
/* 흔든 격자점의 높이를 규칙 격자로 되돌린다(가우스 가중) */
void unjitter(int nx,int ny,const float*h,const float*jx,const float*jy,float s,float*out){
  #pragma omp parallel for schedule(static)
  for(int y=0;y<ny;y++) for(int x=0;x<nx;x++){ float w=0,v=0; for(int b=-1;b<=1;b++) for(int a=-1;a<=1;a++){ int X=x+a,Y=y+b; if(X<0||Y<0||X>=nx||Y>=ny) continue; long q=(long)Y*nx+X; float dx=a+jx[q],dy=b+jy[q]; float e=expf(-(dx*dx+dy*dy)/(2*s*s)); w+=e; v+=e*h[q]; } out[(long)y*nx+x]=v/w; } }
/* ── 물방울 침식 ── */
void droplets(int nx,int ny,float dx,float*h,const float*mask,long N,uint32_t seed,int steps,float inertia,float cap,float ero,float dep,float evap,float grav,int rad,float maxd,float*flow){
  #pragma omp parallel for schedule(dynamic,4096)
  for(long d=0;d<N;d++){ uint32_t a=hsh((int)(d&0x7fffffff),(int)(d>>31),1,seed),b=hsh((int)(d&0x7fffffff),(int)(d>>31),2,seed),e=hsh((int)(d&0x7fffffff),(int)(d>>31),3,seed);
    float px=2+u01(a)*(nx-5),py=2+u01(b)*(ny-5); if(mask&&u01(e)>mask[(long)py*nx+(long)px]) continue; float vx=0,vy=0,v=1,w=1,sed=0;
    for(int s=0;s<steps;s++){ int i=(int)px,j=(int)py; float u=px-i,q=py-j; long c=(long)j*nx+i; float h00=h[c],h10=h[c+1],h01=h[c+nx],h11=h[c+nx+1];
      float gx=((h10-h00)*(1-q)+(h11-h01)*q)/dx,gy=((h01-h00)*(1-u)+(h11-h10)*u)/dx; float H=(h00*(1-u)+h10*u)*(1-q)+(h01*(1-u)+h11*u)*q;
      vx=vx*inertia-gx*(1-inertia); vy=vy*inertia-gy*(1-inertia); float l=sqrtf(vx*vx+vy*vy); if(l<1e-6f) break; vx/=l;vy/=l; float X=px+vx,Y=py+vy; if(X<2||Y<2||X>nx-4||Y>ny-4) break;
      int I=(int)X,J=(int)Y; float U=X-I,Q=Y-J; long c2=(long)J*nx+I; float H2=(h[c2]*(1-U)+h[c2+1]*U)*(1-Q)+(h[c2+nx]*(1-U)+h[c2+nx+1]*U)*Q; float dh=H2-H; if(flow) flow[c]+=w;
      float cp=MAXF(-dh/dx,.01f)*v*w*cap;
      if(sed>cp||dh>0){ float am=dh>0?MINF(dh,sed):(sed-cp)*dep; sed-=am; h[c]+=am*(1-u)*(1-q);h[c+1]+=am*u*(1-q);h[c+nx]+=am*(1-u)*q;h[c+nx+1]+=am*u*q; }
      else { float am=MINF(MINF((cp-sed)*ero,-dh),maxd); float ws=0; for(int y=-rad;y<=rad;y++)for(int x=-rad;x<=rad;x++){ float r=sqrtf((x-u)*(x-u)+(y-q)*(y-q)); if(r<rad) ws+=rad-r; }
        if(ws>0) for(int y=-rad;y<=rad;y++)for(int x=-rad;x<=rad;x++){ int xx=i+x,yy=j+y; if(xx<0||yy<0||xx>=nx||yy>=ny) continue; float r=sqrtf((x-u)*(x-u)+(y-q)*(y-q)); if(r<rad) h[(long)yy*nx+xx]-=am*(rad-r)/ws; } sed+=am; }
      v=sqrtf(MAXF(v*v-dh/dx*grav,.0f)); v=MINF(v,6.f); w*=1-evap; px=X;py=Y; if(w<.02f) break; } } }
/* ── 열적(안식각) 침식 ── */
void thermal(int nx,int ny,float dx,float*h,const float*tc,int iters,float k){ long n=(long)nx*ny; float*d=malloc(n*4); static const int ox[8]={1,1,0,-1,-1,-1,0,1},oy[8]={0,1,1,1,0,-1,-1,-1};
  for(int it=0;it<iters;it++){ memset(d,0,n*4);
    for(int y=1;y<ny-1;y++) for(int x=1;x<nx-1;x++){ long i=(long)y*nx+x; float t=tc[i]*dx,s=0,mx=0,ex[8]; for(int q=0;q<8;q++){ float L=(q&1)?1.41421f:1.f; float e=h[i]-h[i+oy[q]*(long)nx+ox[q]]-t*L; ex[q]=e>0?e/L:0; s+=ex[q]; mx=MAXF(mx,e); } if(s<=0) continue; float mv=mx*k; d[i]-=mv; for(int q=0;q<8;q++) if(ex[q]>0) d[i+oy[q]*(long)nx+ox[q]]+=mv*ex[q]/s; }
    #pragma omp parallel for schedule(static)
    for(long i=0;i<n;i++) h[i]+=d[i]; } free(d); }
/* ── 높이장 파노라마(미리보기·가시성). 방위 az(라디안, +Y 기준 시계방향) ── */
void hf_pano(const float*h,int nx,int ny,float dx,float x0,float y0,float cz,float az0,float daz,int naz,float eltop,float del,int nel,float r0,float r1,float ks,float*dist){
  #pragma omp parallel for schedule(dynamic,8)
  for(int c=0;c<naz;c++){ float a=az0+(c+.5f)*daz,sa=sinf(a),ca=cosf(a); for(int j=0;j<nel;j++) dist[(long)j*naz+c]=-1; float r=r0; int row=nel; float pe=-1.5f,pr=r0;
    while(r<r1){ float gx=(r*sa-x0)/dx,gy=(r*ca-y0)/dx; if(gx>=1&&gy>=1&&gx<nx-2&&gy<ny-2){ float z=cub(h,nx,ny,gx,gy); float e=atan2f(z-cz,r); if(e>pe){ int jr=(int)ceilf((eltop-e)/del-.5f); if(jr<0) jr=0; for(int j=row-1;j>=jr;j--){ float ee=eltop-(j+.5f)*del; float t=(e-pe)>1e-9f?(ee-pe)/(e-pe):1; t=CLAMP(t,0.f,1.f); if(pe<-1.f) t=1; dist[(long)j*naz+c]=pr+(r-pr)*t; } if(jr<row) row=jr; pe=e; } pr=r; } r+=MAXF(dx*.35f,r*ks); } } }
/* 극좌표 누적 최대 고도각(가시성 표) */
void hf_horizon(const float*h,int nx,int ny,float dx,float x0,float y0,float cz,float az0,float daz,int naz,float r0,float kr,int nr,float*el,float*hor){
  #pragma omp parallel for schedule(dynamic,8)
  for(int c=0;c<naz;c++){ float a=az0+(c+.5f)*daz,sa=sinf(a),ca=cosf(a),m=-1.5f; for(int k=0;k<nr;k++){ float r=r0*powf(kr,k); float z=cub(h,nx,ny,(r*sa-x0)/dx,(r*ca-y0)/dx); float e=atan2f(z-cz,r); hor[(long)c*nr+k]=m; el[(long)c*nr+k]=e; if(e>m) m=e; } } }
/* ── 안개 광선행진(카메라 절두체 볼륨). 수평거리 t[k] 까지의 누적 투과율과 산란광을 담는다.
   ftop: 안개 윗면 높이, dm: 밀도(1/m), S1/S2: 달/해 그림자 높이 지도. 출력 [ne][na][nt] ── */
static inline float sst(float x){ x=CLAMP(x,0.f,1.f); return x*x*(3-2*x); }
void fog(const float*ftop,const float*dm,const float*sf,const float*S1,const float*S2,int nx,int ny,float dx,float x0,float y0,float cz,const float*az,int na,const float*el,int ne,const float*t,int nt,float nf,float namp,uint32_t seed,float cov1,float cov2,const float*zb,const float*db,float thb,float*T,float*I1,float*I2,float*Ia){
  #pragma omp parallel for schedule(dynamic,4)
  for(int e=0;e<ne;e++) for(int a=0;a<na;a++){ float sa=sinf(az[a]),ca=cosf(az[a]),te=tanf(el[e]),sc=1.f/cosf(el[e]); float Tr=1,i1=0,i2=0,ia=0; long o=((long)e*na+a)*nt; float p=0;
    for(int k=0;k<nt;k++){ float m=.5f*(p+t[k]),ds=(t[k]-p)*sc; p=t[k]; float x=m*sa,y=m*ca,z=cz+m*te; float gx=(x-x0)/dx,gy=(y-y0)/dx; if(gx>=0&&gy>=0&&gx<nx-1.01f&&gy<ny-1.01f&&Tr>1e-4f){ float ft=bil(ftop,nx,ny,gx,gy),so=bil(sf,nx,ny,gx,gy); float q=(ft-z)/so; float dbl=bil(db,nx,ny,gx,gy),qb=(z-bil(zb,nx,ny,gx,gy))/thb; float rb=0; if(dbl>1e-7f&&fabsf(qb)<4.f){ float w=fractal(x,y,z*5.5f,nf*1.7f,5,.55f,2.1f,0,seed+77u); qb+=w*.9f; rb=dbl*expf(-qb*qb)*sst(.42f+1.15f*fractal(x,y,z*3.f,nf*.62f,3,.5f,2.f,0,seed+99u)); } if(q>-1.6f||rb>0){
          float n=fractal(x,y,z*2.4f,nf,5,.55f,2.1f,0,seed); float s=sst(.5f+.5f*(q+n*namp)); float d=bil(dm,nx,ny,gx,gy); float rho=d*s*(1.f+.55f*n)+rb; if(rho>0){ float tau=rho*ds,ab=1.f-expf(-tau); float up=MAXF(0.f,ft-z)*d; float v1=sst((z-bil(S1,nx,ny,gx,gy))/70.f+.5f),v2=sst((z-bil(S2,nx,ny,gx,gy))/70.f+.5f);
            i1+=Tr*ab*v1*expf(-cov1*up); i2+=Tr*ab*v2*expf(-cov2*up); ia+=Tr*ab*(.30f+.70f*expf(-.9f*up)); Tr*=1.f-ab; } } } T[o+k]=Tr; I1[o+k]=i1; I2[o+k]=i2; Ia[o+k]=ia; } } }
/* 픽셀(방위 열 u, 고도 행 v, 거리 색인 w)마다 삼선형으로 뽑는다 */
void fog_look(const float*V,int ne,int na,int nt,const float*u,const float*v,const float*w,long n,float*out){
  #pragma omp parallel for schedule(static)
  for(long i=0;i<n;i++){ float a=CLAMP(u[i],0.f,na-1.001f),e=CLAMP(v[i],0.f,ne-1.001f),k=CLAMP(w[i],0.f,nt-1.001f); int ai=(int)a,ei=(int)e,ki=(int)k; a-=ai;e-=ei;k-=ki; const float*p=V+((long)ei*na+ai)*nt+ki; long A=nt,E=(long)na*nt;
    #define LK(q) ((q)[0]*(1-k)+(q)[1]*k)
    out[i]=(LK(p)*(1-a)+LK(p+A)*a)*(1-e)+(LK(p+E)*(1-a)+LK(p+E+A)*a)*e; } }
/* 선적분 합성곱(LIC): 바람결을 따라 노이즈를 문지른다. x 는 순환. (vx,vy)=픽셀 단위 방향 */
void lic(const float*a,const float*vx,const float*vy,const float*len,int W,int H,float step,float fadep,float*out){
  #pragma omp parallel for schedule(dynamic,8)
  for(int y=0;y<H;y++) for(int x=0;x<W;x++){ long i=(long)y*W+x; float s=a[i],w=1; int n=(int)(len[i]/step); for(int d=-1;d<=1;d+=2){ float px=x,py=y; for(int k=1;k<=n;k++){ int xi=((int)floorf(px)%W+W)%W,yi=CLAMP((int)py,0,H-1); long q=(long)yi*W+xi; px+=d*step*vx[q]; py+=d*step*vy[q]; if(py<0||py>H-1) break; float fx=floorf(px),fy=floorf(py),u=px-fx,v=py-fy; int X=(((int)fx)%W+W)%W,X1=(X+1)%W,Y=(int)fy,Y1=MINF(Y+1,H-1); float t=(a[(long)Y*W+X]*(1-u)+a[(long)Y*W+X1]*u)*(1-v)+(a[(long)Y1*W+X]*(1-u)+a[(long)Y1*W+X1]*u)*v; float g=powf(1.f-(float)k/(n+1),fadep); s+=t*g; w+=g; } } out[i]=s/w; } }
/* 다이싱 밀도표: 카메라에서 보이는 면의 화면 길이(픽셀) */
void dice_table(const float*h,int nx,int ny,float dx,float x0,float y0,float cz,const float*az,int naz,const float*r,int nr,float px,float*W){
  #pragma omp parallel for schedule(dynamic,8)
  for(int c=0;c<naz;c++){ float sa=sinf(az[c]),ca=cosf(az[c]),m=-1.5f,pe=atan2f(-cz,r[0]); for(int k=0;k<nr;k++){ float z=cub(h,nx,ny,(r[k]*sa-x0)/dx,(r[k]*ca-y0)/dx); float e=atan2f(z-cz,r[k]); float d=fabsf(e-pe)/px; W[(long)c*nr+k]=(e>m-2.f*px)?d:d*.06f; if(e>m) m=e; pe=e; } } }
/* 광원 그림자 높이: 이 높이보다 낮으면 그늘. (lx,ly) = 광원 쪽 수평 단위벡터 */
void shadow_h(const float*h,int nx,int ny,float dx,float lx,float ly,float tanel,float maxd,float*S){
  #pragma omp parallel for schedule(dynamic,8)
  for(int y=0;y<ny;y++) for(int x=0;x<nx;x++){ float m=-1e9f; for(float t=1.f;t*dx<maxd;t*=1.02f,t+=.6f){ float gx=x+lx*t,gy=y+ly*t; if(gx<0||gy<0||gx>nx-1.01f||gy>ny-1.01f) break; float v=bil(h,nx,ny,gx,gy)-t*dx*tanel; if(v>m) m=v; } S[(long)y*nx+x]=m; } }
'''


def _lib():
    h = hashlib.md5(C_SRC.encode()).hexdigest()[:12]; so = f'{CACHE}/core_{h}.so'
    if not os.path.exists(so):
        src = f'{CACHE}/core_{h}.c'; open(src, 'w').write(C_SRC)
        subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fno-finite-math-only', '-fopenmp', '-shared', '-fPIC', '-o', so, src, '-lm'], check=True)
    L = C.CDLL(so); L.core_init(THREADS); return L


LIB = _lib()
_f = lambda a: a.ctypes.data_as(C.c_void_p)
F32 = lambda a: np.ascontiguousarray(a, np.float32)
cf, ci, cl, cu = C.c_float, C.c_int, C.c_long, C.c_uint32


def noise(x, y, z=0., f=1., oct=6, gain=.5, lac=2.03, mode='fbm', seed=0):
    """점 배열에서 3D 프랙탈 노이즈. mode: fbm | ridged | billow | rmf(능선형 멀티프랙탈)."""
    x = F32(x); y = F32(y); z = F32(np.broadcast_to(np.asarray(z, np.float32), x.shape)); o = np.empty(x.shape, np.float32)
    LIB.noise(_f(x), _f(y), _f(z), cl(x.size), cf(f), ci(oct), cf(gain), cf(lac), ci(dict(fbm=0, ridged=1, billow=2, rmf=3)[mode]), cu(seed), _f(o)); return o


def worley(x, y, z=0., seed=0, jit=1.):
    x = F32(x); y = F32(y); z = F32(np.broadcast_to(np.asarray(z, np.float32), x.shape)); a, b, c = (np.empty(x.shape, np.float32) for _ in range(3))
    LIB.worley(_f(x), _f(y), _f(z), cl(x.size), cu(seed), cf(jit), _f(a), _f(b), _f(c)); return a, b, c


def facet(x, y, z=0., seed=0, jit=1.):
    """각진 바위 조각면 → (기움, 경계 거리, 칸 난수)."""
    x = F32(x); y = F32(y); z = F32(np.broadcast_to(np.asarray(z, np.float32), x.shape)); a, b, c = (np.empty(x.shape, np.float32) for _ in range(3))
    LIB.facet(_f(x), _f(y), _f(z), cl(x.size), cu(seed), cf(jit), _f(a), _f(b), _f(c)); return a, b, c


def sample(h, gx, gy, cubic=True):
    h = F32(h); gx = F32(gx); gy = F32(gy); o = np.empty(gx.shape, np.float32); LIB.sample(_f(h), ci(h.shape[1]), ci(h.shape[0]), _f(gx), _f(gy), cl(gx.size), ci(int(cubic)), _f(o)); return o


def spl(h, U, K, tc, fix, dx, m=.38, dt=1., iters=50, D=0., fill=.6, seed=0, jitter=.32):
    """하천력 침식. 격자점을 조금 흔들어 45도 방향 버릇을 없앤다. (h, 유역면적) 반환."""
    ny, nx = h.shape; h = F32(h).copy(); r = np.random.default_rng(seed); jx = F32((r.random((ny, nx))-.5)*2*jitter); jy = F32((r.random((ny, nx))-.5)*2*jitter); A = np.empty_like(h)
    U, K, tc = (F32(np.broadcast_to(np.asarray(v, np.float32), h.shape)) for v in (U, K, tc)); fx = np.ascontiguousarray(fix, np.uint8)
    LIB.spl(ci(nx), ci(ny), cf(dx), _f(h), _f(U), _f(K), _f(tc), _f(fx), _f(jx), _f(jy), cf(m), cf(dt), ci(iters), cf(D), cf(fill), _f(A)); o = np.empty_like(h); LIB.unjitter(ci(nx), ci(ny), _f(h), _f(jx), _f(jy), cf(.42), _f(o)); return o, A


def droplets(h, dx, N, mask=None, seed=0, steps=48, inertia=.08, cap=3., ero=.3, dep=.3, evap=.02, grav=3., rad=2, maxd=.5):
    h = F32(h).copy(); fl = np.zeros_like(h); mk = None if mask is None else F32(mask)
    LIB.droplets(ci(h.shape[1]), ci(h.shape[0]), cf(dx), _f(h), None if mk is None else _f(mk), cl(int(N)), cu(seed), ci(steps), cf(inertia), cf(cap), cf(ero), cf(dep), cf(evap), cf(grav), ci(rad), cf(maxd), _f(fl)); return h, fl


def thermal(h, dx, tc, iters=10, k=.3):
    h = F32(h).copy(); tc = F32(np.broadcast_to(np.asarray(tc, np.float32), h.shape)); LIB.thermal(ci(h.shape[1]), ci(h.shape[0]), cf(dx), _f(h), _f(tc), ci(iters), cf(k)); return h


def hf_pano(h, dx, x0, y0, cz, az0, daz, naz, eltop, del_, nel, r0=60, r1=13000, ks=6e-4):
    """높이장을 정거원통 파노라마로 훑어 거리맵(nel,naz)을 만든다. 각도는 라디안, 하늘 = -1."""
    h = F32(h); d = np.empty((nel, naz), np.float32); LIB.hf_pano(_f(h), ci(h.shape[1]), ci(h.shape[0]), cf(dx), cf(x0), cf(y0), cf(cz), cf(az0), cf(daz), ci(naz), cf(eltop), cf(del_), ci(nel), cf(r0), cf(r1), cf(ks), _f(d)); return d


def hf_horizon(h, dx, x0, y0, cz, az0, daz, naz, r0, kr, nr):
    h = F32(h); e = np.empty((naz, nr), np.float32); m = np.empty((naz, nr), np.float32); LIB.hf_horizon(_f(h), ci(h.shape[1]), ci(h.shape[0]), cf(dx), cf(x0), cf(y0), cf(cz), cf(az0), cf(daz), ci(naz), cf(r0), cf(kr), ci(nr), _f(e), _f(m)); return e, m


def fog(ftop, dm, soft, S1, S2, dx, x0, y0, cz, az, el, t, nf=1/420, namp=1.2, seed=0, cov1=1.6, cov2=3., zb=0., db=0., thb=26.):
    """안개 절두체 볼륨 → (T, 달빛 산란, 햇빛 산란, 하늘빛 산란) 각각 (ne,na,nt)."""
    M = [F32(np.broadcast_to(np.asarray(m, np.float32), ftop.shape)) for m in (ftop, dm, soft, S1, S2, zb, db)]; az, el, t = F32(az), F32(el), F32(t); O = [np.empty((len(el), len(az), len(t)), np.float32) for _ in range(4)]
    LIB.fog(*[_f(m) for m in M[:5]], ci(ftop.shape[1]), ci(ftop.shape[0]), cf(dx), cf(x0), cf(y0), cf(cz), _f(az), ci(len(az)), _f(el), ci(len(el)), _f(t), ci(len(t)), cf(nf), cf(namp), cu(seed), cf(cov1), cf(cov2), _f(M[5]), _f(M[6]), cf(thb), *[_f(o) for o in O]); return O


def fog_look(V, u, v, w):
    V = F32(V); u, v, w = (F32(np.broadcast_to(a, w.shape)) for a in (u, v, w)); o = np.empty(w.shape, np.float32); LIB.fog_look(_f(V), ci(V.shape[0]), ci(V.shape[1]), ci(V.shape[2]), _f(u), _f(v), _f(w), cl(w.size), _f(o)); return o


def lic(a, vx, vy, length, step=1.5, fadep=1.):
    a = F32(a); H, W = a.shape; o = np.empty_like(a); le = F32(np.broadcast_to(np.asarray(length, np.float32), a.shape)); vx = F32(vx); vy = F32(vy); LIB.lic(_f(a), _f(vx), _f(vy), _f(le), ci(W), ci(H), cf(step), cf(fadep), _f(o)); return o


def dice_table(h, dx, x0, y0, cz, az, r, px):
    h = F32(h); az = F32(az); r = F32(r); W = np.empty((len(az), len(r)), np.float32); LIB.dice_table(_f(h), ci(h.shape[1]), ci(h.shape[0]), cf(dx), cf(x0), cf(y0), cf(cz), _f(az), ci(len(az)), _f(r), ci(len(r)), cf(px), _f(W)); return W


def shadow_h(h, dx, az, el, maxd=6000):
    h = F32(h); S = np.empty_like(h); a = np.radians(az); LIB.shadow_h(_f(h), ci(h.shape[1]), ci(h.shape[0]), cf(dx), cf(np.sin(a)), cf(np.cos(a)), cf(np.tan(np.radians(el))), cf(maxd), _f(S)); return S


# ───────────────────────── 캐시 ─────────────────────────
def src_hash(*objs):
    """함수/문자열/숫자 묶음의 해시. 코드가 바뀌면 캐시가 무효가 된다."""
    m = hashlib.md5()
    for o in objs: m.update((inspect.getsource(o) if callable(o) else repr(o)).encode())
    return m.hexdigest()[:10]


def cached(name, key, fn):
    """배열 dict 를 npz(비압축)로 캐시."""
    p = f'{CACHE}/{name}_{key}.npz'
    if os.path.exists(p):
        z = np.load(p); return {k: z[k] for k in z.files}
    t = time.time(); r = fn(); np.savez(p, **r); print(f'[cache] {name} {time.time()-t:.1f}s', flush=True)
    for f in os.listdir(CACHE):
        if f.startswith(name+'_') and f.endswith('.npz') and f != os.path.basename(p): os.remove(f'{CACHE}/{f}')
    return r


# ───────────────────────── EXR 읽기(스캔라인, NONE/ZIP/ZIPS) ─────────────────────────
def read_exr(path, want=None):
    """멀티파트/멀티레이어 EXR → {채널이름: (H,W) float32}. want: 이름에 들어갈 조각들(없으면 전부)."""
    b = open(path, 'rb').read(); assert struct.unpack('<I', b[:4])[0] == 20000630; multi = bool(struct.unpack('<I', b[4:8])[0] & 0x1000); p = 8; heads = []
    def cstr(p): e = b.index(b'\0', p); return b[p:e].decode(), e+1
    while True:
        hd = {}
        while b[p]: n, p = cstr(p); t, p = cstr(p); s = struct.unpack('<i', b[p:p+4])[0]; hd[n] = b[p+4:p+4+s]; p += 4+s
        p += 1; heads.append(hd)
        if not multi or b[p] == 0: p += multi; break
    out = {}
    for hd in heads:
        x0, y0, x1, y1 = struct.unpack('<4i', hd['dataWindow']); W, H = x1-x0+1, y1-y0+1; comp = hd['compression'][0]; ch = []; q = 0; c = hd['channels']
        while c[q]: e = c.index(b'\0', q); ch.append((c[q:e].decode(), struct.unpack('<i', c[e+1:e+5])[0])); q = e+17
        nl = {0: 1, 2: 1, 3: 16}[comp]; nb = (H+nl-1)//nl; off = struct.unpack(f'<{nb}Q', b[p:p+8*nb]); p += 8*nb
        if want and not any(w in n for n, _ in ch for w in want): continue
        sz = [2 if t == 1 else 4 for _, t in ch]; row = sum(sz)*W; o_ = {n: np.empty((H, W), np.float32) for n, _ in ch}
        for o in off:
            o += 4*multi; y, s = struct.unpack('<ii', b[o:o+8]); d = b[o+8:o+8+s]; k = min(nl, y1+1-y); full = row*k
            if comp and s < full:
                a = np.frombuffer(zlib.decompress(d), np.uint8).copy(); a[1:] += 128; a = np.cumsum(a, dtype=np.uint8); r = np.empty(full, np.uint8); h = (full+1)//2; r[0::2] = a[:h]; r[1::2] = a[h:]
            else: r = np.frombuffer(d, np.uint8)
            r = r.reshape(k, row); q = 0
            for (n, t), z in zip(ch, sz): v = r[:, q:q+z*W]; q += z*W; o_[n][y-y0:y-y0+k] = np.frombuffer(v.tobytes(), {0: '<u4', 1: '<f2', 2: '<f4'}[t]).reshape(k, W)
        out.update(o_)
    return out


# ───────────────────────── OIDN (Blender 에 들어 있는 라이브러리를 직접 부른다) ─────────────────────────
_OIDN = None


def oidn(color, albedo=None, normal=None, hdr=True, threads=THREADS, clean_aux=False):
    """color/albedo/normal: (H,W,3) float32 → 잡음 제거된 color."""
    global _OIDN
    if _OIDN is None:
        so = next(p for p in (os.path.join(d, 'bpy', 'lib', 'libOpenImageDenoise.so.2') for d in sys.path) if os.path.exists(p)); L = C.CDLL(so); V = C.c_void_p
        for n, r, a in [('oidnNewDevice', V, [ci]), ('oidnNewFilter', V, [V, C.c_char_p]), ('oidnCommitDevice', None, [V]), ('oidnCommitFilter', None, [V]), ('oidnExecuteFilter', None, [V]), ('oidnReleaseFilter', None, [V]),
                        ('oidnSetDeviceInt', None, [V, C.c_char_p, ci]), ('oidnSetDeviceBool', None, [V, C.c_char_p, C.c_bool]), ('oidnSetFilterBool', None, [V, C.c_char_p, C.c_bool]), ('oidnSetFilterInt', None, [V, C.c_char_p, ci]),
                        ('oidnSetSharedFilterImage', None, [V, C.c_char_p, V, ci] + [C.c_size_t]*5), ('oidnGetDeviceError', ci, [V, C.POINTER(C.c_char_p)])]:
            f = getattr(L, n); f.restype = r; f.argtypes = a
        d = L.oidnNewDevice(1); L.oidnSetDeviceInt(d, b'numThreads', threads); L.oidnSetDeviceBool(d, b'setAffinity', False); L.oidnCommitDevice(d); _OIDN = (L, d)
    L, d = _OIDN; H, W = color.shape[:2]; f = L.oidnNewFilter(d, b'RT'); keep = []
    def img(n, a): a = F32(a); keep.append(a); L.oidnSetSharedFilterImage(f, n, _f(a), 3, W, H, 0, 0, 0)
    img(b'color', color)
    if albedo is not None: img(b'albedo', albedo)
    if normal is not None and albedo is not None: img(b'normal', normal)
    o = np.empty((H, W, 3), np.float32); L.oidnSetSharedFilterImage(f, b'output', _f(o), 3, W, H, 0, 0, 0); L.oidnSetFilterBool(f, b'hdr', hdr)
    if clean_aux: L.oidnSetFilterBool(f, b'cleanAux', True)
    L.oidnCommitFilter(f); L.oidnExecuteFilter(f); m = C.c_char_p(); e = L.oidnGetDeviceError(d, C.byref(m)); L.oidnReleaseFilter(f)
    if e: raise RuntimeError('OIDN: '+(m.value or b'?').decode())
    return o


# ───────────────────────── 색 ─────────────────────────
def to_lin(c): c = np.asarray(c, np.float32); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def to_srgb(c): c = np.clip(np.asarray(c, np.float32), 0, None); return np.where(c <= .0031308, c*12.92, 1.055*c**(1/2.4)-.055)
def hexl(s): s = s.lstrip('#'); return to_lin([int(s[i:i+2], 16)/255 for i in (0, 2, 4)]).astype(np.float32)
def smooth(a, b, x): t = np.clip((x-a)/(b-a+1e-12), 0, 1); return t*t*(3-2*t)
def lerp(a, b, t): return a+(b-a)*t
def save(path, a):
    from PIL import Image
    a = np.clip(np.asarray(a, np.float32), 0, 1)*255; Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8)).save(path, compress_level=3) if path.endswith('.png') else Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8)).save(path); return path
