"""원경 검수: 실제 게임 카메라(layout.CAMS)에 파노라마·달·구름·하늘을 투영하고 임시 대역(기둥·난간·도깨비)을 얹어 본다.
대역은 미리보기 전용이며 .blend 에 저장하지 않는다."""
from matte_core import *
import layout as LY
from PIL import Image

RES = dict(main=(1280, 720), title=(1280, 720), port=(590, 1280), rtitle=(1280, 720), rsky=(1280, 720), rdawn=(1280, 720), rport=(590, 1280))
_b = lambda x, y, z: (x, -z, y)                 # three.js(Y 위) → Blender(Z 위)
# 실시간 카메라(src/core/rig.js): 첫 화면·하늘·새벽·세로 첫 화면
RCAM = dict(rtitle=(_b(-6.0, .72, 13.4), _b(-1.0, 1.10, 0), 40., 16/9), rsky=(_b(0, 1.16, 1.70), _b(-.16, 1.12, -.9), 49., 16/9), rdawn=(_b(-.25, 1.18, 1.85), _b(.25, .92, -.6), 50., 16/9), rport=(_b(-4.2, .95, 14.8), _b(-.35, 1.75, 0), 50., 9/19.5))
# 화면마다 달의 자리(방위, 고도): 밤이 깊을수록 서쪽 → 동쪽으로 흐른다(src/stage.js 의 MOONS)
MOON_AT = dict(main=(-13, 6.6), port=(-6.5, 7.8), title=(4.5, 13), rtitle=(4.5, 13), rsky=(-6.5, 7.8), rdawn=(9, 6.0), rport=(9, 20))
MOON_PATH = [(-19, 5.2), (-13, 6.6), (-6.5, 7.8), (1.5, 7.6), (9, 6.0)]


def rays(name, w=None, h=None):
    """카메라 화면 픽셀마다 (방위°, 고도°)."""
    loc, tgt, fov, asp = (RCAM.get(name) or LY.CAMS[name]); W, H = RES[name]; w = w or W; h = h or H; f = np.array(tgt, float)-loc; f /= np.linalg.norm(f); r = np.cross(f, [0, 0, 1.]); r /= np.linalg.norm(r); u = np.cross(r, f); t = np.tan(np.radians(fov)/2); y, x = np.mgrid[0:h, 0:w]; X = ((x+.5)/w*2-1)*t*w/h; Y = (1-(y+.5)/h*2)*t; d = f+X[..., None]*r+Y[..., None]*u; d /= np.linalg.norm(d, axis=-1, keepdims=True); return np.degrees(np.arctan2(d[..., 0], d[..., 1])), np.degrees(np.arcsin(d[..., 2])), d


def tex(im, u, v, wrapx=False):
    """겹선형 표본(u,v 는 픽셀 좌표)."""
    from scipy.ndimage import map_coordinates
    m = 'grid-wrap' if wrapx else 'nearest'; return np.stack([map_coordinates(im[..., i], [v, u], order=1, mode=m) for i in range(im.shape[2])], -1)


V3 = lambda *a: np.array(a, np.float32)
pw = lambda x, k: np.maximum(x, 0)**k
MOON_R = .062                                  # 실시간 셰이더가 쓰는 달 반지름(tan). 지름 약 7.1도


def sky(az, el, d, mode='moon', cloud=None, moon=None, stars=True, at=None):
    """실시간 하늘 셰이더(src/render/air.js)와 같은 식의 numpy 판. 산과 하늘의 이음새를 정직하게 보려고 그대로 옮겼다."""
    y = np.maximum(d[..., 2], 0)[..., None]; md = V3(*LY.azel(*(at or LY.MOON_VISIBLE_AZEL))); mu = np.clip(d@md, 0, 1)[..., None]
    c = lerp(V3(.026, .050, .108), V3(.0070, .0150, .044), smooth(0, .60, y)**.60); c = lerp(c, V3(.0030, .0062, .021), smooth(.35, 1, y))+V3(.22, .33, .52)*(pw(mu, 60)*.20+pw(mu, 9)*.060)
    if mode != 'moon':
        sn = V3(*LY.azel(46, 9)); q = np.stack([d[..., 0], d[..., 1], np.maximum(d[..., 2], 0)*.6], -1); q /= np.linalg.norm(q, axis=-1, keepdims=True); su = (q@sn)[..., None]*.5+.5
        c = lerp(lerp(V3(.62, .44, .52), V3(2.3, 1.06, .52), pw(su, 3.2)), lerp(V3(.20, .27, .50), V3(.52, .42, .56), su), smooth(0, .34, y)); c = lerp(c, V3(.105, .170, .385), smooth(.16, .80, y))+V3(2.6, 1.1, .42)*pw(su, 26)*.65*(1-smooth(0, .35, y))
    elif stars: r = np.random.default_rng(3); m = (r.random(az.shape) < .0009)*pw(r.random(az.shape), 4)*1.6*smooth(.02, .22, d[..., 2]); c = c+gaussian(m, .45)[..., None]*3*V3(.8, .9, 1.1)
    mAl = np.zeros_like(mu); mc = 0
    if moon is not None:
        f = md; r_ = np.cross(f, [0, 0, 1.]); r_ /= np.linalg.norm(r_); u_ = np.cross(r_, f); X, Y, Z = d@r_, d@u_, d@f; n = moon.shape[0]; qx, qy = X/MOON_R, Y/MOON_R; md_ = np.hypot(qx, qy); ok = (Z > 0) & (md_ < 1.03); t = np.zeros(az.shape+(3,), np.float32); t[ok] = to_lin(tex(moon[..., :3], ((qx*.5+.5)*n-.5)[ok][None], ((.5-qy*.5)*n-.5)[ok][None])[0]); mAl = (smooth(1.0, .985, md_)*(Z > 0))[..., None]*(n > 8); mc = t*V3(3.4, 3.5, 3.55)*(1. if mode == 'moon' else .20); k = np.maximum(md_-1, 0)[..., None]; hl = np.exp(-k*.62)*.20+np.exp(-k*.16)*.055; c = c+V3(.62, .80, 1.08)*hl*(Z > 0)[..., None]*(1. if mode == 'moon' else .1); c = lerp(c, mc, mAl)
    if cloud is not None:
        H, W = cloud.shape[:2]; cu = np.radians(az)/6.2832*1.6; cv = 1-np.clip(np.radians(el)/1.05, 0, 1)*.98; k = tex(cloud, (cu % 1)*W, cv*(H-1), True); k2 = tex(cloud, ((cu*1.7+.31) % 1)*W, np.clip(cv*1.35+.07, 0, 1)*(H-1), True); dn = np.clip(k[..., :1]*.80+k2[..., 2:3]*.34*(1-k[..., :1]), 0, 1); ed = np.clip(k[..., 1:2]*.85+k2[..., 2:3]*.25, 0, 1); g = pw(mu, 26); cld = dn*smooth(-.02, .10, np.radians(el))[..., None]; cl = lerp(V3(.030, .050, .095)*(.55+.9*ed), V3(.42, .56, .80)*(.35+ed), g*.9)
        if mode != 'moon': cl = lerp(V3(.34, .27, .40), V3(2.1, .92, .52), pw(su, 2.4))*(.40+ed*.9)
        c = lerp(c, cl+mc*mAl*.35*(1-cld), cld*(.90-.25*mAl))
    return F32(c)


def gaussian(a, s):
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(np.asarray(a, np.float32), s if a.ndim == 2 else (s, s, 0))


_M = lambda *c: np.array(c, np.float32).T      # GLSL mat3 는 열 우선
AG = dict(A=_M((.6274, .0691, .0164), (.3293, .9195, .0880), (.0433, .0113, .8956)), B=_M((1.6605, -.1246, -.0182), (-.5876, 1.1329, -.1006), (-.0728, -.0083, 1.1187)), I=_M((.8566271533, .1373189729, .11189821299), (.09512124054, .76124199060, .07679941860), (.04825160614, .10143903646, .81130236839)), O=_M((1.12710058181, -.14132976349, -.14132976349), (-.11060664309, 1.15782370221, -.11060664309), (-.01649393871, -.01649393871, 1.25193640659)))


def film(c, exp=1.5, sat=1.12, con=1.10, bloom=.055, hi=.06, lo=.05):
    """실시간 최종 패스(AgX 그레이딩)를 옮긴 것: 선형 장면색 → 화면 sRGB."""
    if bloom: h = c.shape[0]; c = lerp(c, sum(gaussian(c, h*k) for k in (.006, .02, .06))/3, bloom)
    x = np.maximum(c*exp, 0)@AG['A'].T@AG['I'].T; x = np.clip((np.log2(np.maximum(x, 1e-10))+12.47393)/16.5, 0, 1); x2 = x*x; x4 = x2*x2; x = 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232; x = pw(x, con); l = (x@V3(.2126, .7152, .0722))[..., None]; x = np.maximum(l+sat*(x-l), 0)@AG['O'].T; x = np.clip(pw(x, 2.2)@AG['B'].T, 0, 1); l = (x@V3(.2126, .7152, .0722))[..., None]; x = x+V3(.05, .012, -.045)*hi*smooth(.25, .9, l)+V3(-.03, .004, .06)*lo*(1-smooth(0, .35, l))*smooth(0, .05, l); return to_srgb(np.clip(x, 0, 1))


def standins(name):
    """임시 대역을 투명 배경으로 렌더(한 번만)."""
    p = f'{CACHE}/stand_{name}.png'
    if os.path.exists(p): return p
    import kit; from kit import math; w, h = RES[name]; kit._REG.clear(); sc = kit.reset(24, w, h, .6); sc.render.film_transparent = True; m = lambda n, c, r=.5, **k: kit.mat_tex('chk_'+n, color=c, rough=r, **k); wood, red, dan, lac, silk = m('wood', (.33, .21, .13)), m('red', (.43, .17, .11)), m('dan', (.14, .34, .28)), m('lac', (.06, .04, .035), .15, coat=1.), m('silk', (.07, .13, .29), .7)
    B = kit.rounded_box; B('f', 5.1, 5.1, .08, .01, 2, wood, (0, 0, -.04)); B('b', 6.1, 6.1, .45, .02, 2, m('stone', (.42, .42, .43), .8), (0, 0, -.52)); g = B('g', 300, 300, .1, 0, 1, m('snow', (.86, .90, .95), .8), (0, 0, -.80))
    cyl = lambda n, r, z0, z1, x, y, mt: setattr(kit.lathe(n, [(0, z0), (r, z0), (r, z1), (0, z1)], 32, mt), 'location', (x, y, 0))
    for sx in (-1, 1):
        for sy in (-1, 1): cyl('c', .12, 0, 2.3, sx*2.2, sy*2.2, red)
    for s in (-1, 1): B('l', 4.7, .18, .22, .02, 2, dan, (0, s*2.2, 2.33)); B('l', .18, 4.7, .22, .02, 2, dan, (s*2.2, 0, 2.33))
    for (x, y, rz) in ((0, 2.42, 0), (-2.42, 0, math.pi/2), (2.42, 0, math.pi/2)):
        B('r', 4.6, .07, .06, .02, 2, red, (x, y, .49), (0, 0, rz)); B('r', 4.6, .04, .22, .01, 1, dan, (x, y, .16), (0, 0, rz))
        for i in range(8): t = -2.2+i*4.4/7; B('p', .05, .05, .46, .01, 1, red, (x+(t if rz == 0 else 0), y+(t if rz else 0), .24))
    n = 24; P = []
    for q in range(4):
        G = np.zeros((n+1, n+1, 3))
        for j in range(n+1):
            t = j/n; hw = 3.55*(1-t)+.12*t
            for i in range(n+1): u = i/n*2-1; y = -(hw+.30*abs(u)**3*(1-t)); x = u*hw*(1+.08*abs(u)**3*(1-t)); z = 2.62+2.08*t**1.35+.36*abs(u)**3*(1-t)**2; a = q*math.pi/2; G[j, i] = (x*math.cos(a)-y*math.sin(a), x*math.sin(a)+y*math.cos(a), z)
        o = kit.grid_surface('roof', G, mat=m('rsnow', (.86, .90, .95), .8)); kit.add_mod(o, 'SOLIDIFY', thickness=.2, offset=1); o2 = kit.grid_surface('under', G-[0, 0, .03], mat=dan, flip=True)
    kit.lathe('t', [(0, .33), (.80, .33), (.84, .36), (.80, .372), (0, .372)], 48, lac); kit.lathe('cl', [(0, .3745), (.655, .3745)], 48, silk)
    for k, (nm, c) in enumerate(dict(yangban=(.80, .78, .72), gaksi=(.60, .14, .12), beom=(.10, .14, .26)).items()):
        x, y = LY.seat_xy(nm); a = math.radians(LY.SEATS[nm]); o = kit.lathe('r'+nm, [(0, .05), (.50, .05), (.46, .3), (.34, .62), (.30, .76), (.16, .88), (0, .92)], 40, m('robe'+nm, c, .8)); o.location = (x, y, 0); h_ = kit.lathe('m'+nm, [(0, .93), (.10, .96), (.135, 1.1), (.11, 1.23), (0, 1.28)], 32, m('mask'+nm, ((.55, .30, .16), (.88, .82, .74), (.70, .42, .12))[k], .4)); h_.location = (x-.08*math.cos(a), y-.08*math.sin(a), 0)
        hat = [[(0, 1.25), (.34, 1.25), (.345, 1.256), (.12, 1.262), (.105, 1.46), (0, 1.47)], [(0, 1.02), (.18, 1.04), (.20, 1.18), (.13, 1.32), (.06, 1.36), (.06, 1.42), (0, 1.44)], [(0, 1.52), (.45, 1.22), (.44, 1.21), (0, 1.48)]][k]; q = kit.lathe('h'+nm, hat, 40, m('hat'+nm, ((.05, .05, .06), (.05, .05, .06), (.55, .42, .22))[k], .5)); q.location = (x+(.05*math.cos(a) if k == 1 else 0), y+(.05*math.sin(a) if k == 1 else 0), 0)
    for i, p_ in enumerate([LY.MAIN_LANTERN]+LY.EAVE_LANTERNS): s = 1.5 if i == 0 else 1; o = kit.lathe('ln%d' % i, [(0, -.14*s), (.09*s, -.14*s), (.11*s, 0), (.09*s, .14*s), (0, .14*s)], 24, m('hanji', (1, .85, .6), .8, emit=(1, .70, .38), emit_strength=6)); o.location = p_
    cyl('sl', .18, -.75, .55, LY.STONE_LANTERN[0], LY.STONE_LANTERN[1], m('stone', (.42, .42, .43), .8)); kit.night_rig(); sc.render.image_settings.color_mode = 'RGBA'; kit.render(p, kit.preset_cam(name)); return p


def view(name, pano, alpha, mode='moon', w=None, h=None, stand=True, cloud=None, moon=None, blur=0., at=None):
    """파노라마를 실제 카메라로 본 그림(sRGB, 실시간 톤매핑 포함). pano: sRGB (H,W,3), alpha (H,W)."""
    az, el, d = rays(name, w, h); H, W = alpha.shape; u = (az+100)/200*W-.5; v = (20-el)/25*H-.5; P = np.dstack([to_lin(pano), alpha]).astype(np.float32); k = W/200*np.degrees(np.ptp(np.radians(az[az.shape[0]//2])))/az.shape[1]
    if k > 1.2 or blur: s = max(.42*k, blur); P = np.stack([gaussian(P[..., i], s) for i in range(4)], -1)
    q = tex(P, u, v); inside = (np.abs(az) < 100) & (el < 20) & (el > -5); a = np.where(inside, q[..., 3], el < 0)[..., None]; c = q[..., :3]*a+sky(az, el, d, mode, cloud, moon, at=at or MOON_AT[name])*(1-a); c = lerp(c, V3(.030, .052, .105) if mode == 'moon' else V3(.52, .36, .36), smooth(0, -.09, np.radians(el))[..., None]); c = film(F32(c))   # 지평선 아래는 실시간 셰이더처럼 땅빛으로 덮는다
    if stand and name in LY.CAMS: s = np.asarray(Image.open(standins(name)).resize((az.shape[1], az.shape[0]), Image.LANCZOS), np.float32)/255; g = s[..., 3:]; c = c*(1-g)+s[..., :3]*g
    return np.clip(c, 0, 1)


def all_views(pano, alpha, tag, mode='moon', names=('main', 'title', 'port', 'rtitle', 'rsky', 'rdawn')):
    mo = np.asarray(Image.open(TEX+'/moon.png'), np.float32)/255 if os.path.exists(TEX+'/moon.png') else None; cl = np.asarray(Image.open(TEX+'/clouds.png'), np.float32)/255 if os.path.exists(TEX+'/clouds.png') else None
    for n in names: save(f'{PREV}/{tag}_{n}.png', view(n, pano, alpha, mode, cloud=cl, moon=mo, blur=.8 if n == 'main' else 0)); print('view', tag, n, flush=True)


if __name__ == '__main__':
    for n in LY.CAMS: standins(n)
