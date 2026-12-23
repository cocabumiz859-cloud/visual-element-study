"""눈 덮인 뜰 텍스처(모두 numpy/cairo 로 생성, 타일링). T(name) 이 경로 dict, M(name) 이 머티리얼을 돌려준다."""
from garden_util import *

mix = lambda a, b, t: np.asarray(a)*(1-t[..., None])+np.asarray(b)*t[..., None]
C = lambda s: np.array(hexc(s))


# ───────── 눈 ─────────
def _grain(n, seed, a=(.9, 1.5, .8)):
    r = np.random.default_rng(seed); return blur(r.standard_normal((n, n)), .75)*a[0]+blur(r.standard_normal((n, n)), 1.7)*a[1]+blur(r.standard_normal((n, n)), 4)*a[2]*3

def _glint(n, cells, frac, tilt, seed):
    """드문드문 기울어진 눈 결정: 노멀 xy 기울기와 마스크"""
    f1, f2, i = worley(n, n, cells, cells, seed); m = (i < frac)*smooth(.55, .25, f1); a = (i*7919 % 1)*2*np.pi; t = tilt*(.4+.6*(i*104729 % 1)); return np.cos(a)*t*m, np.sin(a)*t*m, m

def make_snow():
    """눈밭: 2.4 m 타일. 끊어진 바람결 + 폭신한 요철 + 결정 알갱이"""
    n = 1024; X, Y = uvgrid(n); mm = 2400/n; w1 = fbm(n, n, 2, 2, 5, seed=11); w2 = fbm(n, n, 6, 6, 3, seed=12)
    ph = 2*np.pi*(7*X+16*Y)+w1*9+w2*2.4; rip = .5+.5*np.sin(ph+.6*np.sin(ph)); ph2 = 2*np.pi*(17*X+29*Y)+w1*15+w2*4; rip2 = .5+.5*np.sin(ph2)
    m = smooth(-.12, .42, fbm(n, n, 2, 3, 4, seed=13)); m2 = smooth(.0, .5, fbm(n, n, 4, 3, 4, seed=17)); soft = fbm(n, n, 4, 4, 5, seed=14)
    h = rip*m*3.4+rip2*m2*1.0+soft*8+_grain(n, 5)*.62
    nm = normal_map(h, 1/mm)*2-1; gx, gy, gm = _glint(n, 250, .05, .75, 6); nm[..., 0] += gx; nm[..., 1] += gy; nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
    lo = fbm(n, n, 3, 3, 5, seed=15); fine = _grain(n, 8); hol = norm01(blur(h, 6)-blur(h, 24), -2.2, 2.2)
    c = mix(C('#e3e8f0'), C('#f3f5f8'), np.clip(.5+.35*lo+.35*(hol-.5), 0, 1))*(1+.016*fine[..., None])
    ao = np.clip(.90+.14*hol, 0, 1); ro = np.clip(.80+.07*lo+.03*fine, .5, .98)*(1-.6*gm)
    return dict(col=c, nrm=nm*.5+.5, orm=orm(ao, ro, 0))

def make_snowcap():
    """물건 위에 쌓인 눈: 0.9 m 타일. 바람결 없이 부드러운 덩이와 알갱이"""
    n = 1024; mm = 900/n; soft = fbm(n, n, 4, 4, 5, seed=21); clump = fbm(n, n, 13, 13, 4, seed=22); f1, f2, i = worley(n, n, 22, 22, 23); pit = smooth(.30, .05, f1)*(i > .72)
    h = soft*7+clump*2.0-pit*1.6+_grain(n, 24, (.5, 1.1, 1.2))*.50; nm = normal_map(h, 1/mm)*2-1; gx, gy, gm = _glint(n, 180, .05, .7, 26); nm[..., 0] += gx; nm[..., 1] += gy; nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
    lo = fbm(n, n, 3, 3, 5, seed=25); hol = norm01(blur(h, 4)-blur(h, 18), -1.8, 1.8); c = mix(C('#e4e9f1'), C('#f5f6f9'), np.clip(.55+.3*lo+.35*(hol-.5), 0, 1))*(1+.014*_grain(n, 27)[..., None])
    return dict(col=c, nrm=nm*.5+.5, orm=orm(np.clip(.92+.12*hol-.2*pit, 0, 1), np.clip(.80+.08*lo, .5, .98)*(1-.6*gm), 0))


# ───────── 나무껍질 ─────────
def _ragged(n, cy, cx, seed, big, small, jit=.95):
    """가장자리가 너덜너덜한 갈라짐: 여러 크기의 뒤틀림을 준 보로노이. (가장자리까지 거리, id)"""
    f1, f2, i = worley(n, n, cy, cx, seed, jit); dx = np.zeros((n, n)); dy = np.zeros((n, n))
    for k, (fr, am) in enumerate([(3, big), (11, big*.38), (38, small), (110, small*.45)]): dx += fbm(n, n, fr, fr, 2, seed=seed*7+k*2+1)*am; dy += fbm(n, n, fr, fr, 2, seed=seed*7+k*2+2)*am*1.5
    e = warp(f2-f1, dx, dy); from scipy.ndimage import map_coordinates
    Yg, Xg = np.mgrid[0:n, 0:n].astype(float); return e, map_coordinates(i, [Yg+dy, Xg+dx], order=0, mode='grid-wrap')

def make_plumbark():
    """늙은 매화 껍질: 0.5 m 타일. 먹빛의 거친 세로 골, 들뜬 비늘, 회녹색 지의류"""
    n = 1024; e1, i1 = _ragged(n, 5, 13, 33, 60, 11); e2, i2 = _ragged(n, 15, 24, 34, 44, 9); wx, wy = fbm(n, n, 3, 4, 5, seed=31), fbm(n, n, 4, 3, 5, seed=32); rid = warp(fbm(n, n, 2, 11, 6, seed=35, ridged=True), wx*90, wy*30); rid2 = warp(fbm(n, n, 5, 30, 5, seed=43, ridged=True), wx*70, wy*30)
    wv = norm01(fbm(n, n, 4, 6, 4, seed=36), -.5, .5); c1 = smooth(.0, .10+.30*wv, e1); c2 = smooth(-.02, .10+.22*(1-wv), e2); fine = fbm(n, n, 36, 70, 4, seed=37); fl = fbm(n, n, 6, 16, 5, seed=38); st = norm01(fl, -.7, .7)*4+i2*1.5; ter = (np.floor(st)+smooth(0, .3, st % 1))/5.5
    h = norm01(.42*norm01(rid)+.26*c1+.16*c2*c1+.22*ter*c1+.14*norm01(rid2)+.05*fine); cav = norm01(blur(h, 1.5)-blur(h, 16), -.16, .16)
    c = ramp(np.clip(.55*h+.45*cav, 0, 1), [(0, C('#0e0a09')), (.3, C('#211916')), (.55, C('#3a2f29')), (.8, C('#57493f')), (1, C('#7a6a5d'))]); c = mix(c, c*np.array([1.16, .92, .80]), smooth(.05, .5, fbm(n, n, 5, 5, 4, seed=39))*(1-c1*.4)); c *= (1+.10*fine[..., None])
    q = fbm(n, n, 5, 5, 7, seed=40)+.16*fine+.25*(cav-.5); li = smooth(.17, .30, q)*smooth(.25, .5, cav); c = mix(c, C('#838c7c')*(.72+.5*cav[..., None]), li*.62); q2 = fbm(n, n, 9, 9, 6, seed=41)+.14*fine; c = mix(c, C('#a9ada1')*(.75+.4*cav[..., None]), smooth(.33, .42, q2)*.55*smooth(.3, .5, cav))
    return dict(col=c, nrm=normal_map(h, 21), orm=orm(np.clip(.30+.95*cav, .15, 1), np.clip(.93-.14*h+.06*fine, .5, 1), 0))

def make_pinebark():
    """소나무 껍질: 0.7 m 타일. 거북등처럼 깊게 갈라진 판, 얇게 벗겨지는 겹비늘(속은 붉고 겉은 회갈색)"""
    n = 1024; e, i = _ragged(n, 4, 8, 53, 74, 13, .9); e2, i2 = _ragged(n, 11, 17, 54, 40, 10); wv = norm01(fbm(n, n, 3, 5, 4, seed=51), -.5, .5); fine = fbm(n, n, 40, 60, 4, seed=56); w = .05+.24*wv; pl = smooth(.0, w, e)
    lay = np.clip((e-w*.6)*2.3, 0, 1)*3.2+fbm(n, n, 7, 13, 6, seed=55)*1.9+i2*.9+i*.8; st = np.clip(lay, 0, 5.2); fr = st % 1; ter = (np.floor(st)+smooth(.0, .22, fr))/6.; c2 = smooth(-.01, .10, e2)
    h = norm01(pl*.55+pl*ter*.62+.05*fine+.06*c2*pl); cav = norm01(blur(h, 1.3)-blur(h, 13), -.14, .14); t = np.clip(ter*1.05+.10*fine, 0, 1)
    c = ramp(t, [(0, C('#6a3524')), (.22, C('#8a4a33')), (.42, C('#a4624a')), (.60, C('#9a6850')), (.8, C('#8c6f5f')), (1, C('#9b877a'))]); c = mix(c, c*np.array([.82, .86, .92]), smooth(.45, .9, i)*.8); c = c*(.68+.50*cav[..., None])*(1+.10*fine[..., None]); ck = ramp(norm01(fbm(n, n, 14, 14, 4, seed=57)), [(0, C('#1d0f0a')), (1, C('#43241a'))]); c = mix(ck, c, np.clip(pl**1.3, 0, 1))
    li = smooth(.22, .36, fbm(n, n, 5, 5, 6, seed=58)+.15*fine)*smooth(.4, .6, cav)*pl; c = mix(c, C('#8f9484'), li*.35)
    return dict(col=c, nrm=normal_map(h, 24), orm=orm(np.clip(.22+.5*pl+.45*cav, .12, 1), np.clip(.90-.14*h+.05*fine, .5, 1), 0))


def make_needlemass():
    """솔잎 덩어리: 0.9 m 타일. v+ 쪽(바깥)으로 부챗살처럼 뻗은 솔잎 다발을 어두운 속부터 밝은 겉까지 겹쳐 그린다"""
    import cairo
    n = 1024; r = np.random.default_rng(161); s = cairo.ImageSurface(cairo.FORMAT_RGB24, n, n); q = cairo.Context(s); q.set_source_rgb(*hexc('#0c140d')); q.paint(); hs = cairo.ImageSurface(cairo.FORMAT_RGB24, n, n); hq = cairo.Context(hs); hq.set_source_rgb(0, 0, 0); hq.paint()
    for c in (q, hq): c.set_line_cap(cairo.LINE_CAP_ROUND)
    N = 820; dk, lt = np.array(hexc('#1b2e20')), np.array(hexc('#73905a'))
    for k in range(N):
        d = k/N; cx, cy = r.random(2)*n; ax = -np.pi/2+r.normal()*.55; L_ = r.uniform(70, 128); col = lerp(dk, lt, d**1.6)*r.uniform(.78, 1.18)*np.array([r.uniform(.9, 1.2), 1, r.uniform(.8, 1.1)]); off = [(i*n, j*n) for i in (-1, 0, 1) for j in (-1, 0, 1) if -150 < cx+i*n < n+150 and -150 < cy+j*n < n+150]
        for j in range(17):
            a = ax+np.clip(r.normal()*.52, -1.25, 1.25); l = L_*r.uniform(.72, 1.08)*(1-.18*abs(a-ax)); b = r.normal()*.10; w = r.uniform(1.6, 2.6); sh = r.uniform(.72, 1.15); x1, y1 = l*math.cos(a+b), l*math.sin(a+b); xm, ym = l*.5*math.cos(a), l*.5*math.sin(a)
            for ox, oy in off:
                X, Y = cx+ox, cy+oy; g = cairo.LinearGradient(X, Y, X+x1, Y+y1); g.add_color_stop_rgb(0, *np.clip(col*.45*sh, 0, 1)); g.add_color_stop_rgb(.6, *np.clip(col*sh, 0, 1)); g.add_color_stop_rgb(1, *np.clip(col*1.25*sh+.02, 0, 1)); q.set_source(g); q.set_line_width(w); q.move_to(X, Y); q.curve_to(X+xm, Y+ym, X+xm, Y+ym, X+x1, Y+y1); q.stroke(); v = .12+.72*d+.12*sh; hq.set_source_rgb(v, v, v); hq.set_line_width(w); hq.move_to(X, Y); hq.curve_to(X+xm, Y+ym, X+xm, Y+ym, X+x1, Y+y1); hq.stroke()
    def arr(z): z.flush(); return np.frombuffer(z.get_data(), np.uint8).reshape(n, z.get_stride()//4, 4)[:, :n, 2::-1]/255.
    c = arr(s).copy(); h = arr(hs)[..., 0].copy(); cav = norm01(blur(h, 1.5)-blur(h, 26), -.35, .35); c = c*(.45+.8*cav[..., None]); return dict(col=c, nrm=normal_map(blur(h, .7), 6.5), orm=orm(np.clip(.25+.9*cav, .1, 1), .62+.12*(1-cav), 0))


# ───────── 돌 ─────────
def make_granite():
    """화강암: 0.8 m 타일. 석영·장석·흑운모가 섞인 자잘한 알갱이 + 정으로 쫀 잔다듬 자국 + 빗물 얼룩과 지의류"""
    n = 1024; wx, wy = fbm(n, n, 90, 90, 2, seed=59), fbm(n, n, 90, 90, 2, seed=60); a = blur(worley(n, n, 190, 190, 61)[2], .5); b = warp(worley(n, n, 104, 104, 62)[2], wx*5, wy*5); k = a*.42+b*.58; fine = fbm(n, n, 48, 48, 4, seed=67)
    c = ramp(k, [(0, C('#6d6a67')), (.2, C('#8b8781')), (.45, C('#a29d95')), (.65, C('#b0a99f')), (.82, C('#bdaea0')), (1, C('#cfcac1'))]); bi = warp(worley(n, n, 130, 130, 63)[2], wx*6, wy*6); c = mix(c, C('#3a3837'), blur(((bi > .88)*1.), .7)*.62*norm01(.6+fbm(n, n, 7, 7, 3, seed=58), 0, 1))
    st = fbm(n, n, 3, 3, 6, seed=64); st2 = warp(fbm(n, n, 2, 9, 5, seed=65), fine*20, fine*20); c = c*(1-.30*smooth(-.05, .6, st))[..., None]; c = mix(c, c*np.array([.78, .74, .66]), smooth(-.02, .5, st2)*.75)
    q1, q2, qi = worley(n, n, 46, 34, 66); chis = smooth(.50, .10, warp(q1, wx*8, wy*8))*(.35+.65*qi); big = fbm(n, n, 4, 4, 5, seed=68); p1, p2, pi_ = worley(n, n, 30, 30, 69); pits = smooth(.26, .04, warp(p1, wx*9, wy*9))*(pi_ > .55)
    h = .55*big-.34*chis+.18*fine-.34*pits+.05*(k-.5); hn = norm01(blur(h, 1.2)-blur(h, 10), -.30, .30); c = c*(.80+.30*hn[..., None])
    q = fbm(n, n, 5, 5, 7, seed=70)+.14*fine; c = mix(c, C('#7e8873')*(.82+.35*k[..., None]), smooth(.22, .34, q)*.50); q = fbm(n, n, 8, 8, 6, seed=71)+.12*fine; c = mix(c, C('#c3c5b4')*(.85+.2*k[..., None]), smooth(.34, .41, q)*.55); q = fbm(n, n, 7, 7, 6, seed=72)+.12*fine; c = mix(c, C('#a8834a')*(.8+.3*k[..., None]), smooth(.40, .47, q)*.45)
    return dict(col=c, nrm=normal_map(h, 8), orm=orm(np.clip(.72+.32*hn-.25*pits, 0, 1), np.clip(.80+.08*fine-.08*(k > .8)+.06*st, .5, 1), 0))

def make_rock():
    """괴석: 0.9 m 타일. 청회색 석회암, 비스듬한 결, 구멍과 흰 맥"""
    n = 1024; wx, wy = fbm(n, n, 3, 3, 5, seed=81), fbm(n, n, 3, 3, 5, seed=82); st = warp(fbm(n, n, 14, 3, 6, seed=83), wx*80, wy*120); rg = warp(fbm(n, n, 5, 5, 6, seed=84, ridged=True), wx*60, wy*60); f1, f2, i = worley(n, n, 13, 13, 85); pit = smooth(.34, .05, warp(f1, wx*30, wy*30))*(warp(i, wx*30, wy*30) > .45); fine = fbm(n, n, 40, 40, 4, seed=86)
    h = norm01(.5*st+.45*rg-.42*pit+.10*fine); c = ramp(h, [(0, C('#2a2e33')), (.35, C('#565d63')), (.6, C('#7c8387')), (.82, C('#9ba0a2')), (1, C('#bbbdbb'))]); c = mix(c, c*np.array([1.10, 1.0, .86]), smooth(0, .6, fbm(n, n, 4, 4, 5, seed=87))*.8)
    v = smooth(.035, .0, np.abs(warp(fbm(n, n, 2, 2, 4, seed=88), wx*50, wy*50)))*smooth(-.1, .3, fbm(n, n, 4, 4, 3, seed=89)); c = mix(c, C('#c2c4c0'), v*.55); li = smooth(.24, .42, fbm(n, n, 6, 6, 6, seed=90)+.12*fine)*smooth(.35, .6, h); c = mix(c, C('#7c8672'), li*.45)
    return dict(col=c, nrm=normal_map(h, 20), orm=orm(np.clip(.35+.85*blur(h, 3), 0, 1), np.clip(.80+.10*fine-.06*h, .45, 1), 0))

def _wallstones(H, WW, seed):
    """막돌 흙담 한 타일: 높이, 돌 id, 돌 마스크. 줄 높이가 들쭉날쭉하고, 일부 칸은 작은 돌 둘로 나뉘며, 틈에는 잔돌을 괴었다"""
    r = np.random.default_rng(seed); Y, X = np.mgrid[0:H, 0:WW].astype(float); wx, wy = fbm(H, WW, 3, 12, 6, seed=seed+1)*20, fbm(H, WW, 3, 12, 6, seed=seed+2)*22; X = X+wx; Y = Y+wy; hmap = np.zeros((H, WW)); idm = np.zeros((H, WW)); m = np.zeros((H, WW)); k = [0]
    def stone(xc, yc, w, hh, sm=1.):
        k[0] += 1; a = w/2-r.uniform(2, 5)*sm; b = hh/2-r.uniform(1.5, 4)*sm; th = r.uniform(-.10, .10); p = r.uniform(2.3, 4.6); sk = r.uniform(-.16, .16, 4); dx = (X-xc+WW/2) % WW-WW/2; dy = Y-yc; u = (dx*math.cos(th)+dy*math.sin(th))/a; v = (-dx*math.sin(th)+dy*math.cos(th))/b; u = u*(1+sk[0]*v)+sk[2]*.4*v*v; v = v*(1+sk[1]*u)+sk[3]*.4*u*u
        q = (np.abs(u)**p+np.abs(v)**p)**(1/p); mk = smooth(1.02, .965, q); dome = np.clip(1-np.clip(q, 0, 1)**3.2, 0, 1)**.55; t = r.uniform(-.18, .18, 2); hs = (.42+.58*dome+u*t[0]+v*t[1])*r.uniform(.72, 1.05)*(1 if sm == 1 else .7); up = mk > m; hmap[:] = np.where(up, hs, hmap); idm[:] = np.where(up, (k[0]*.61803) % 1, idm); m[:] = np.maximum(m, mk)
    rows = r.permutation([118, 104, 92, 84, 100]); rows = (rows*H/rows.sum()); y = 0
    for ri, rh in enumerate(rows):
        yc0 = H-(y+rh/2); start = r.uniform(0, 80); x = start
        while x < start+WW-30:
            w = r.uniform(.75, 2.15)*rh; w = w if start+WW-x-w > 60 else start+WW-x
            if r.random() < .22 and w < 1.5*rh: f = r.uniform(.4, .6); stone(x+w/2, yc0+rh*(1-f)/2, w, rh*f); stone(x+w/2, yc0-rh*f/2, w*r.uniform(.8, 1), rh*(1-f))
            else: stone(x+w/2, yc0+r.uniform(-4, 4), w, rh*r.uniform(.90, 1.04))
            x += w
        y += rh
    from scipy.ndimage import distance_transform_edt
    for _ in range(90):   # 잔돌 괴기
        d = distance_transform_edt(np.pad(m < .05, ((0, 0), (40, 40)), mode='wrap'))[:, 40:-40]; d[:9] = 0; d[-9:] = 0; j = r.choice(np.argsort(d.ravel())[-260:]); yy, xx = divmod(int(j), WW); rad = d[yy, xx]
        if rad < 7: break
        stone(X[yy, xx], Y[yy, xx], rad*r.uniform(2.2, 3.4), rad*r.uniform(1.9, 2.4), .3)
    return hmap, idm, m

def make_wall():
    """막돌 흙담(토석담): 가로 3.8 m × 세로 0.95 m 타일. 돌 사이는 황토 반죽, 드문드문 돌 어깨에 눈이 끼어 있다"""
    H, WW = 512, 2048; hs, i, m = _wallstones(H, WW, 101); fine = fbm(H, WW, 48, 192, 3, seed=102); mid = fbm(H, WW, 6, 24, 6, seed=103); clay = fbm(H, WW, 8, 32, 6, seed=104); f1, f2, j = worley(H, WW, 50, 200, 105)
    ear = .17+.12*clay+.05*fine+.05*smooth(.4, .1, f1)*(j > .7); h = lerp(ear, np.maximum(hs+.16*mid+.04*fine, ear), m)
    pal = [C('#6d6a66'), C('#827b70'), C('#59595c'), C('#8b7f6c'), C('#716c6a'), C('#4d4f54'), C('#7c6a58'), C('#94908a'), C('#665f58'), C('#7a7a78')]; ci = (i*10).astype(int) % 10; c = np.stack([np.choose(ci, [q[z] for q in pal]) for z in range(3)], -1); k = blur(worley(H, WW, 200, 800, 106)[2], .5); c = c*(.84+.32*k[..., None])*(1+.26*mid[..., None]); c = mix(c, c*np.array([1.08, .97, .84]), smooth(.0, .4, fbm(H, WW, 5, 20, 5, seed=111))*.7); q = fbm(H, WW, 7, 28, 6, seed=107)+.1*fine; c = mix(c, C('#7f8871')*(.8+.4*k[..., None]), smooth(.2, .34, q)*.5)
    cl = mix(C('#54412e'), C('#86704f'), norm01(clay)); cl = mix(cl, C('#a08a60'), smooth(.80, .95, warp(norm01(fbm(H, WW, 60, 24, 3, seed=108)), clay*40, fine*30))*.6); c = np.clip(mix(cl, c, m)*1.27, 0, 1)
    ao = np.clip(.45+.9*(blur(h, 2.5)-blur(h, 22)+.28), .22, 1); c = c*(.55+.50*ao[..., None]); g = blur(h, 2.2); up = np.roll(g, 7, 0)-np.roll(g, -7, 0); ys = np.linspace(1, 0, H)[:, None]   # up: 위쪽을 향한 어깨(행 0 = 위)
    led = smooth(.14, .34, -up+.09*mid)*smooth(.0, .28, fbm(H, WW, 4, 16, 5, seed=109)+.04+.26*(i-.5)); sn = np.clip(blur(led, .9)*1.2, 0, 1); h2 = h+sn*.13; c = mix(c, C('#e9edf4'), sn*.92)
    mo = smooth(.12, .42, fbm(H, WW, 6, 24, 5, seed=110)+.35*(1-ys)-.14)*(1-m*.5)*(1-sn); c = mix(c, C('#3b4726')*(.8+.5*norm01(fine)[..., None]), mo*.5)
    return dict(col=c, nrm=normal_map(h2, 19), orm=orm(ao, np.clip(.88-.12*m*(k > .6)+.05*fine, .5, 1), 0))

def make_tile():
    """기와: 0.5 m 타일. 연기 먹은 흙기와의 은회색~먹색, 물때"""
    n = 512; a = fbm(n, n, 3, 5, 6, seed=121); b = fbm(n, n, 3, 60, 3, seed=122); f = fbm(n, n, 40, 40, 4, seed=123); h = .5*a+.2*b+.22*f; c = ramp(norm01(a+.25*f), [(0, C('#1d1f22')), (.5, C('#34373b')), (1, C('#565a5e'))]); c = mix(c, C('#5c5f50'), smooth(.2, .5, fbm(n, n, 5, 5, 5, seed=124))*.45)
    return dict(col=c, nrm=normal_map(h, 3.2), orm=orm(np.clip(.85+.2*a, 0, 1), np.clip(.62+.14*a+.08*f, .35, 1), 0))


# ───────── 옹기 ─────────
def make_onggi():
    """옹기 유약: u=둘레(0..1), v=높이(0..1). 물레 자국, 손가락으로 훑은 환치기 무늬, 잿물이 흘러 뭉친 농담"""
    import cairo
    n = 1024; X, Y = uvgrid(n); Y = 1-Y; r = np.random.default_rng(131); flow = fbm(n, n, 2, 14, 6, seed=132); low = fbm(n, n, 3, 4, 5, seed=133); fine = fbm(n, n, 60, 60, 4, seed=134); ring = np.sin(2*np.pi*(Y*46+.25*fbm(n, n, 2, 2, 3, seed=135)))*.5+np.sin(2*np.pi*(Y*17+.1))*.5
    s = cairo.ImageSurface(cairo.FORMAT_A8, n, n); q = cairo.Context(s); q.set_line_cap(cairo.LINE_CAP_ROUND); q.set_line_join(cairo.LINE_JOIN_ROUND)   # 환치기: 세 손가락으로 훑은 굽이
    for k, (y0, amp, wn, off) in enumerate([(.735, .050, 5, 0.), (.705, .050, 5, 0.), (.675, .050, 5, 0.)]):
        q.set_line_width(9-k); x = np.linspace(-.05, 1.05, 500); yy = y0+amp*np.sin(2*np.pi*wn*x+off)*np.sign(np.cos(2*np.pi*wn*x*.5+.3))**0-.012*np.cos(2*np.pi*wn*2*x); q.move_to(x[0]*n, (1-yy[0])*n); [q.line_to(a*n, (1-b)*n) for a, b in zip(x[1:], yy[1:])]; q.stroke()
    for yb, wd in [(.815, 7), (.80, 4), (.585, 7), (.57, 4), (.30, 5)]: q.set_line_width(wd); q.move_to(-9, (1-yb)*n); q.line_to(n+9, (1-yb)*n); q.stroke()
    s.flush(); st = s.get_stride(); wip = np.frombuffer(s.get_data(), np.uint8).reshape(n, st)[:, :n]/255.; wip = warp(blur(wip, 1.2), low*5, fine*3)*(.55+.45*norm01(flow))
    g = norm01(.55*flow+.55*low+.25*(Y-.5)); c = ramp(g, [(0, C('#2a140a')), (.35, C('#472312')), (.6, C('#65361b')), (.82, C('#865026')), (1, C('#a56c36'))]); c = mix(c, C('#8d5a30'), wip*.62); c = c*(1+.05*ring[..., None])*(1+.05*fine[..., None])
    sp = (worley(n, n, 60, 60, 136)[2] > .95)*smooth(.35, .1, worley(n, n, 60, 60, 136)[0]); c = mix(c, C('#120906'), sp*.7); un = smooth(.055, .02, Y+.012*flow); c = mix(c, C('#7a5237'), un*.8)
    h = .5*ring-.9*wip+.5*flow+.20*fine-.4*sp; frost = smooth(.25, .6, fbm(n, n, 5, 7, 6, seed=137)+.1*fine)*smooth(.55, .9, Y)
    return dict(col=c, nrm=normal_map(blur(h, .8), 1.5), orm=orm(1, np.clip(.20+.09*norm01(low)+.05*fine+.14*wip+.45*un+.22*frost, .1, 1), 0))


# ───────── 묵은 나무 ─────────
def make_oldwood():
    """비바람에 바랜 나무(솟대): 0.35 m × 1.0 m 타일. 은회색 결과 세로 갈라짐"""
    H, WW = 1024, 512; wx = fbm(H, WW, 3, 3, 4, seed=141); g = warp(fbm(H, WW, 2, 22, 6, seed=142), wx*16, wx*0); cr = warp(fbm(H, WW, 1, 11, 4, seed=143, ridged=True), wx*18, wx*0); crack = smooth(.70, .92, cr)*smooth(-.2, .3, fbm(H, WW, 3, 6, 4, seed=144)); f = fbm(H, WW, 12, 90, 4, seed=145); h = norm01(.6*g+.2*f)-crack*.8
    c = ramp(norm01(g+.3*f), [(0, C('#4a423a')), (.5, C('#7c7267')), (1, C('#a59b8e'))]); c = mix(c, c*np.array([1.08, .95, .80]), smooth(0, .5, fbm(H, WW, 3, 3, 4, seed=146))); c = mix(c, C('#191411'), crack*.9)
    return dict(col=c, nrm=normal_map(h, 5.5), orm=orm(np.clip(1-.7*blur(crack, 1.5), 0, 1), np.clip(.84+.08*f, .5, 1), 0))


# ───────── 석등 불빛 ─────────
def make_glow():
    """화창(불창) 한지: 0..1 한 장. 아래쪽 심지불의 둥근 번짐, 닥종이 섬유, 그을음"""
    n = 512; X, Y = uvgrid(n); Y = 1-Y; d = np.hypot((X-.5)/.62, (Y-.34)/.80); g = np.exp(-(d/.62)**2*1.25); fl = np.exp(-(((X-.5)/.085)**2+((Y-.36)/.17)**2)*1.2); fib = np.zeros((n, n)); r = np.random.default_rng(151)
    import cairo
    s = cairo.ImageSurface(cairo.FORMAT_A8, n, n); q = cairo.Context(s); q.set_line_width(1.3)
    for _ in range(230): x, y, a, l = *r.random(2)*n, r.random()*6.28, r.uniform(20, 90); q.set_source_rgba(0, 0, 0, r.uniform(.15, .6)); q.move_to(x, y); q.curve_to(x+l*.4*math.cos(a)+r.normal()*9, y+l*.4*math.sin(a)+r.normal()*9, x+l*.7*math.cos(a)+r.normal()*9, y+l*.7*math.sin(a)+r.normal()*9, x+l*math.cos(a), y+l*math.sin(a)); q.stroke()
    s.flush(); fib = blur(np.frombuffer(s.get_data(), np.uint8).reshape(n, s.get_stride())[:, :n]/255., .8); cl = fbm(n, n, 5, 5, 5, seed=152); v = np.clip(.16+.80*g+.05*cl-.13*fib+.55*fl, 0, 1.2); c = ramp(np.clip(v/1.15, 0, 1), [(0, C('#4a1c07')), (.25, C('#a34a12')), (.5, C('#ee8a30')), (.75, C('#ffc06a')), (1, C('#fff1cf'))]); return dict(col=c, emit=c)      # emit: 같은 그림을 발광 색으로(불꽃 심지가 밝고 가장자리는 그을음)


# ───────── 등록 ─────────
MAKERS = dict(gar_snow=(make_snow, (_grain, _glint)), gar_snowcap=(make_snowcap, (_grain, _glint)), gar_plumbark=(make_plumbark, ()), gar_pinebark=(make_pinebark, ()), gar_needlemass=(make_needlemass, ()), gar_granite=(make_granite, ()), gar_rock=(make_rock, ()),
              gar_wall=(make_wall, (_wallstones,)), gar_tile=(make_tile, ()), gar_onggi=(make_onggi, ()), gar_oldwood=(make_oldwood, ()), gar_glow=(make_glow, ()))
def T(name):
    fn, deps = MAKERS[name]; return cached(name, fn, deps, ('col', 'emit') if name == 'gar_glow' else ('col', 'nrm', 'orm'))

def M(name):
    """이름으로 머티리얼을 만든다(정점색 틴트 사용)."""
    if name == 'gar_petal': return mat_tex(name, color=(1, 1, 1), rough=.55, vc=True, double=True)
    if name == 'gar_needle': return mat_tex(name, color=(1, 1, 1), rough=.62, vc=True, double=True)
    if name == 'gar_reed': return mat_tex(name, color=(1, 1, 1), rough=.8, vc=True, double=True)
    if name == 'gar_feather': return mat_tex(name, color=(1, 1, 1), rough=.42, vc=True, double=True)
    t = T(name)
    if name == 'gar_glow': return mat_tex(name, t['col'], rough=.8, emit=hexc('#ff9a3c'), emit_strength=6.)
    return mat_tex(name, t['col'], t['nrm'], t['orm'], vc=True)

if __name__ == '__main__':
    names = sys.argv[1:] or list(MAKERS); ps = []
    from PIL import Image
    for k in names:
        t = T(k)
        for m in ('col', 'nrm', 'orm'):
            if m in t: ps.append(t[m])
    ims = [Image.open(p).convert('RGB') for p in ps]; w = 420; S = Image.new('RGB', (w*3, w*((len(ims)+2)//3)))
    for i, im in enumerate(ims): im = im.resize((w, w)); S.paste(im, ((i % 3)*w, (i//3)*w))
    S.save(PRE+'tex_sheet.png'); print(PRE+'tex_sheet.png', S.size)
