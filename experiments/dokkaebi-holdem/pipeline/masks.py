"""도깨비 셋의 나무탈: 허생원(양반), 연화 각시, 범 영감. `python masks.py [이름|all] [해상도] [studio|night|none]`"""
from maskkit import *
OUT = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))+'/masks/'

def brush(f, pts, w, mirror=False, R=.2, rough=.006, soft=.006, ends=(.03, .12), seed=3, bristle=.0):
    """먹붓 획 마스크 0..1. w: t 에 따른 반폭(q)."""
    d, t, sd = f.curve(pts, R=R, mirror=mirror); n = f.n; e = fbm(n, n, 26, 26, 4, seed=seed)*rough; W = f.prof(w, t)*np.minimum(1, np.sqrt(np.clip(t/ends[0], 0, 1)))*np.sqrt(np.clip((1-t)/ends[1], 0, 1))
    m = smooth(soft, -soft, d+e-W)
    if bristle: m = m*(1-bristle*smooth(.1, .6, fbm(n, n, 70, 70, 2, seed=seed+5)+.5*np.sin(sd*d*700+t*20)))
    return m

def curvature(f, chis=True):
    """때(오목 +) / 마모(볼록 -). 끌 자국은 넣지 않는다."""
    keep = f.fine; f.fine = keep*0; c = f.cavity(); f.fine = keep; return c

def crackle(f, cells, width=.022, seed=8, warp_amt=1/70, where=None):
    n = f.n; f1, f2, idv = worley(n, n, cells, cells, seed=seed); wv = [fbm(n, n, 20, 20, 4, seed=seed*7+k)*n*warp_amt for k in (0, 1)]
    c = smooth(width, width*.15, warp(f2-f1, *wv)); return c if where is None else c*where, warp(idv, *wv)

def chips(f, amount, seed=11, edge=None):
    """칠이 떨어져 나간 자리: 날카로운 가장자리를 가진 불규칙 섬."""
    n = f.n; a = fbm(n, n, 7, 7, 6, gain=.62, seed=seed)+(.0 if edge is None else edge); return smooth(amount, amount-.018, -a+0)

def finish(f, name, c, rough, ao, hole, extra_h=0):
    mh = gaussian_filter(f.h, f.n/1024*1.5); f.fine = f.fine+extra_h
    save_png(OUT+f'tex/{name}_col.png', c); save_png(OUT+f'tex/{name}_orm.png', orm(ao*(1-hole*.92), np.clip(rough, .16, .95), hole)); save_png(OUT+f'tex/{name}_nrm.png', f.normal(mh)); save_png(OUT+f'tex/{name}_hole.png', hole)
    f.h = mh; return f

# ───────────────────────────────── 허생원 ─────────────────────────────────
def yangban(N):
    f = Face(N, W=.143, H=.162, D=.064, flat=.70, width=((-1, 1.22), (-.75, 1.14), (-.35, 1.05), (0, 1.03), (.45, 1.0), (1, 1.05)), depth=((-1, .84), (-.5, 1.0), (0, 1.0), (.55, .97), (1, .78)), seed=4)
    f.bump(0, .52, .62, .34, .010); f.bump(.41, -.03, .26, .215, .031, rot=.35, mirror=True); f.bump(.30, .27, .19, .10, -.012, mirror=True); f.bump(0, -.74, .30, .17, .020); f.bump(0, -.34, .34, .13, .010); f.bump(.72, -.35, .25, .4, .010, mirror=True)
    f.ridge([(.09, .27), (.22, .42), (.42, .455), (.60, .34), (.72, .18)], [.07, .088, .085, .06], [.012, .023, .020, .008], mirror=True)
    f.ridge([(0, .37), (0, .18), (0, .02), (0, -.09)], [.070, .078, .098, .120], [.010, .029, .039, .034], ends=(.25, 0), p=2.0)
    f.bump(0, -.110, .125, .092, .019); f.bump(.138, -.140, .070, .066, .027, mirror=True)
    f.groove([(.185, -.050), (.222, -.140), (.180, -.218), (.06, -.226)], .014, .0060, mirror=True, ends=(.2, .3)); f.bump(.062, -.212, .034, .022, -.011, mirror=True)
    f.groove([(.045, .30), (.055, .40), (.035, .50)], .013, .0045, mirror=True)
    for k, (y, a, w) in enumerate([(.60, .0040, .016), (.700, .0044, .017), (.79, .0034, .015)]):
        f.groove([(-.56+.05*k, y-.085), (-.28, y+.012), (0, y-.035), (.28, y+.012), (.56-.05*k, y-.085)], w, a, ends=(.14, .14))
    eu = [(.140, .105), (.225, .175), (.345, .198), (.465, .150), (.570, .040)]; el = [(.140, .105), (.235, .138), (.345, .146), (.455, .103), (.570, .040)]
    eye = f.region(eu, el, soft=.007, mirror=True)
    f.fold([(.120, .115), (.215, .200), (.345, .228), (.475, .178), (.61, .045)], [.06, .075, .06], [.006, .010, .005], side=1, mirror=True); f.fold([(.135, .085), (.235, .115), (.345, .120), (.455, .080), (.58, .010)], [.05, .07, .05], [.004, .009, .004], side=-1, mirror=True)
    for a, b, c in [((.61, .075), (.70, .13), (.79, .22)), ((.625, .035), (.73, .055), (.83, .09)), ((.61, -.005), (.72, -.03), (.82, -.05))]: f.groove([a, b, c], .0115, .0036, mirror=True, ends=(.15, .4))
    f.fold([(.175, -.130), (.29, -.215), (.405, -.36), (.43, -.53), (.33, -.72)], [.09, .13, .10, .06], [.008, .018, .013, .004], side=-1, mirror=True, ends=(.12, .25), sharp=.13); f.groove([(.19, -.150), (.295, -.235), (.397, -.37), (.415, -.53), (.32, -.71)], .012, .005, mirror=True, ends=(.12, .25))
    f.groove([(.53, -.18), (.590, -.36), (.55, -.56)], .014, .0040, mirror=True); f.groove([(.64, -.12), (.705, -.32), (.67, -.52)], .013, .0026, mirror=True); f.bump(0, -.290, .026, .050, -.0036); f.bump(.045, -.290, .022, .050, .0022, mirror=True)
    mu = [(-.335, -.355), (-.20, -.400), (0, -.415), (.20, -.400), (.335, -.355)]; ml = [(-.335, -.355), (-.22, -.500), (0, -.560), (.22, -.500), (.335, -.355)]; mouth = f.region(mu, ml, soft=.008)
    f.ridge([(-.36, -.335), (-.2, -.372), (0, -.385), (.2, -.372), (.36, -.335)], .027, .0080, ends=(.08, .08)); f.ridge([(-.33, -.41), (-.22, -.535), (0, -.598), (.22, -.535), (.33, -.41)], .031, .0090, ends=(.1, .1)); f.groove([(-.17, -.690), (0, -.715), (.17, -.690)], .018, .0045)
    # 턱을 따로 매단 이음새(양반탈의 특징)
    f.groove([(-.80, -.36), (-.62, -.47), (-.40, -.445)], .011, .0050, ends=(.05, .1)); f.groove([(.80, -.36), (.62, -.47), (.40, -.445)], .011, .0050, ends=(.05, .1))
    cav = curvature(f); ed = f.edges(); ao = f.ao(); f.carve(eye, .020); f.carve(mouth, .026); hole = np.maximum(eye, mouth)
    n = f.n; f.chisel(.00022, (34, 28)); gr = f.grain(.00010); big, mid, hi = fbm(n, n, 3, 3, 5, seed=21), fbm(n, n, 14, 14, 5, seed=22), fbm(n, n, 60, 60, 3, seed=23)
    c = ramp(np.clip(.5+.55*big+.22*mid, 0, 1), [(0, hexc('#84321a')), (.5, hexc('#a54520')), (1, hexc('#bb5a2a'))]); c = paint(c, hexc('#c96f38'), np.clip(f.bump(.41, -.03, .24, .19, 1, rot=.35, mirror=True, add=False)+f.bump(0, -.10, .12, .10, 1, add=False), 0, 1)*.40)
    c = paint(c, hexc('#4a150b'), np.clip(cav*1.5, 0, 1)*.85)
    brow = brush(f, [(.070, .275), (.20, .415), (.42, .465), (.62, .350), (.76, .16)], [.030, .062, .066, .044, .012], True, seed=3, bristle=.35, rough=.022); c = paint(c, hexc('#14100e'), brow*.96)
    hair = smooth(.80, .84, f.qy+.16*np.abs(f.qx)**2+.012*hi); c = paint(c, hexc('#120d0c'), hair)
    lip = np.maximum(brush(f, [(-.345, -.340), (-.2, -.378), (0, -.392), (.2, -.378), (.345, -.340)], .026, ends=(.05, .05)), brush(f, [(-.33, -.40), (-.22, -.530), (0, -.592), (.22, -.530), (.33, -.40)], .029, ends=(.05, .05))); c = paint(c, hexc('#7d1a12'), lip*.80)
    # 듬성듬성한 수염: 가는 먹선
    r = np.random.default_rng(2); st = np.zeros((n, n))
    for sg in (-1, 1):
        for k in range(9):
            x0 = sg*(.05+.032*k); y0 = -.318-.012*abs(k-4)*.5; st = np.maximum(st, brush(f, [(x0, y0), (x0+sg*(.020+.006*k), y0-.030), (x0+sg*(.045+.012*k), y0-.050-.004*k)], .0038, R=.05, rough=.002, soft=.003))
    c = paint(c, hexc('#1a1210'), st*.8)
    wood = ramp(gr, [(0, hexc('#8a5a33')), (1, hexc('#c39560'))]); edge = ed; wear = np.maximum(smooth(.62, .80, edge*.95+.36*mid+.22*hi)*(1-.75*brow), chips(f, -.40, 12, edge*.10)*(1-.6*brow)); c = c*(1-wear[..., None]*.9)+wood*wear[..., None]*.9
    crk, _ = crackle(f, 15, .020, where=smooth(.0, .35, big+.10)); c = paint(c, hexc('#260c06'), crk*.8); f.fine -= crk*.00030+wear*.00022; c = paint(c, hexc('#060302'), hole)
    rough = .37+.09*mid+.26*wear+.22*np.clip(cav, 0, 1)-.04*hair+.05*hi
    return finish(f, 'mask_yangban', c, rough, ao, hole)

# ───────────────────────────────── 연화 각시 ─────────────────────────────────
def gaksi(N):
    f = Face(N, W=.122, H=.166, D=.060, flat=.72, width=((-1, .92), (-.62, .98), (-.15, 1.07), (.35, 1.05), (1, 1.04)), depth=((-1, .80), (-.55, .97), (0, 1.0), (.5, 1.0), (1, .80)), seed=12, wobble=.006)
    f.bump(0, .50, .50, .30, .010); f.bump(.34, -.24, .25, .23, .017, mirror=True); f.bump(0, -.78, .20, .14, .013); f.bump(0, -.46, .26, .13, .010)
    f.ridge([(.08, .24), (.20, .34), (.36, .365), (.55, .26)], .075, [.004, .008, .007, .003], mirror=True); f.bump(.32, .16, .22, .11, -.009, mirror=True)
    f.ridge([(0, .30), (0, .10), (0, -.08), (0, -.17)], [.045, .042, .052, .062], [.006, .020, .030, .026], ends=(.3, 0), p=2.0); f.bump(0, -.172, .060, .048, .011); f.bump(.066, -.192, .038, .036, .012, mirror=True); f.groove([(.092, -.150), (.110, -.195), (.082, -.236)], .009, .0030, mirror=True); f.bump(.032, -.226, .017, .011, -.006, mirror=True)
    # 내리깐 눈: 도톰한 윗꺼풀 아래 가는 틈
    f.bump(.325, .070, .185, .080, .0120, mirror=True, p=2.6)
    eu = [(.135, .038), (.215, .004), (.325, -.008), (.440, .014), (.545, .072)]; el = [(.135, .038), (.215, -.018), (.325, -.036), (.440, -.012), (.545, .072)]; eye = f.region(eu, el, soft=.005, mirror=True)
    f.fold([(.115, .050), (.21, .012), (.325, .002), (.445, .024), (.570, .092)], [.05, .06, .05], [.003, .006, .003], side=1, mirror=True); f.fold([(.13, .020), (.22, -.034), (.325, -.052), (.45, -.026), (.56, .050)], [.04, .05, .04], [.002, .0045, .002], side=-1, mirror=True); f.groove([(.12, .125), (.22, .160), (.34, .165), (.47, .135), (.57, .100)], .010, .0024, mirror=True, ends=(.3, .3))
    # 작은 입: 살짝 올라간 미소
    f.bump(0, -.432, .115, .036, .0085, p=2.4); f.bump(.055, -.420, .050, .026, .0035, mirror=True); f.bump(0, -.512, .092, .038, .0105, p=2.4)
    f.groove([(-.175, -.448), (-.09, -.474), (0, -.468), (.09, -.474), (.175, -.448)], .0085, .0068, ends=(.12, .12), lip=.15); f.bump(.190, -.446, .024, .024, -.0035, mirror=True); f.bump(0, -.320, .022, .058, -.0030); f.bump(.038, -.320, .018, .055, .0016, mirror=True); f.bump(0, -.595, .110, .030, -.0036)
    f.groove([(.135, -.255), (.215, -.345), (.245, -.440)], .020, .0018, mirror=True, ends=(.3, .4))
    cav = curvature(f); ed = f.edges(); ao = f.ao(); n = f.n
    # 가운데 가르마를 탄 머리: 결을 새긴 얹은 살
    hl = catmull([(0, .735), (.18, .690), (.40, .560), (.58, .360), (.70, .120), (.76, -.14)], 300); yl = np.interp(np.abs(f.qx), hl[:, 0], hl[:, 1], right=-1.5); hair = smooth(-.012, .012, f.qy-yl)
    ang = np.arctan2(np.abs(f.qx)+.02, np.clip(1.10-f.qy, .02, None)); strand = np.sin(ang*170+fbm(n, n, 5, 5, 3, seed=5)*5)*.5+.5; part = smooth(.018, .004, np.abs(f.qx))*hair
    f.h += hair*.0062*smooth(-.012, .09, f.qy-yl)**.5-part*.004; f.fine += hair*(strand-.5)*.00055
    f.carve(eye, .018); hole = eye
    f.chisel(.00010, (30, 26)); gr = f.grain(.00007); big, mid, hi = fbm(n, n, 3, 3, 5, seed=51), fbm(n, n, 12, 12, 5, seed=52), fbm(n, n, 60, 60, 3, seed=53)
    c = ramp(np.clip(.5+.6*big+.2*mid, 0, 1), [(0, hexc('#d9bfa6')), (.5, hexc('#e8d3bd')), (1, hexc('#f1e2d0'))]); c = paint(c, hexc('#dc9a82'), np.clip(f.bump(.36, -.24, .24, .20, 1, mirror=True, add=False)+f.bump(0, -.18, .07, .06, .7, add=False)+f.bump(0, -.80, .14, .09, .6, add=False)+f.bump(.33, .10, .20, .07, .8, mirror=True, add=False), 0, 1)*.42)
    c = paint(c, hexc('#8c5a3e'), np.clip(cav*1.35, 0, 1)*.62)
    dot = lambda x, y, r: smooth(r+.004, r-.004, np.hypot(np.abs(f.qx)-x, f.qy-y)+fbm(n, n, 18, 18, 3, seed=61)*.010); rouge = np.maximum(dot(.405, -.225, .072), dot(0, .475, .054)*(np.abs(f.qx) < .2)); c = paint(c, hexc('#b5231b'), rouge*.93)
    brow = brush(f, [(.085, .290), (.20, .368), (.34, .388), (.47, .345), (.585, .250)], [.010, .019, .018, .012, .003], True, rough=.006, bristle=.2); c = paint(c, hexc('#1c1715'), brow*.93)
    lash = brush(f, [(.120, .050), (.215, .010), (.325, -.002), (.440, .020), (.570, .090)], [.003, .008, .009, .008, .003], True, rough=.003); c = paint(c, hexc('#1a1211'), lash*.92)
    lipu = f.region([(-.165, -.445), (-.095, -.412), (-.045, -.396), (0, -.405), (.045, -.396), (.095, -.412), (.165, -.445)], [(-.165, -.450), (-.09, -.474), (0, -.468), (.09, -.474), (.165, -.450)], soft=.005); lipl = f.region([(-.150, -.456), (-.09, -.474), (0, -.468), (.09, -.474), (.150, -.456)], [(-.150, -.458), (-.085, -.520), (0, -.545), (.085, -.520), (.150, -.458)], soft=.005); lip = np.maximum(lipu, lipl); c = paint(c, hexc('#a81d1a'), lip*.95)
    c = paint(c, ramp(strand, [(0, hexc('#0b0908')), (1, hexc('#231c1a'))]), hair) if False else c*(1-hair[..., None])+ramp(strand, [(0, hexc('#0b0908')), (1, hexc('#241d1b'))])*hair[..., None]; c = paint(c, hexc('#c9ae95'), part*.8)
    wood = ramp(gr, [(0, hexc('#93683f')), (1, hexc('#c8a06c'))]); edge = ed; wear = np.maximum(smooth(.74, .84, edge*.9+.40*mid+.24*hi), chips(f, -.45, 71, edge*.10))*(1-hair*.75)*(1-lip*.8)*(1-brow*.8); c = c*(1-wear[..., None]*.88)+wood*wear[..., None]*.88
    crk, idv = crackle(f, 30, .024, seed=9, where=smooth(-.10, .30, big+.12)*(1-hair)); c = paint(c, hexc('#7c5138'), crk*.55); c *= 1+(idv[..., None]-.5)*.035*(1-hair[..., None]); f.fine -= crk*.00016+wear*.00030; c = paint(c, hexc('#070304'), hole)
    rough = .34+.07*mid+.30*wear+.20*np.clip(cav, 0, 1)-.02*hair-.10*lip-.08*rouge+.04*hi
    return finish(f, 'mask_gaksi', c, rough, ao, hole)

# ───────────────────────────────── 범 영감 ─────────────────────────────────
def beom(N):
    f = Face(N, W=.160, H=.160, D=.066, flat=.70, width=((-1, 1.05), (-.55, 1.12), (-.05, 1.10), (.45, 1.0), (1, 1.0)), depth=((-1, .82), (-.5, 1.0), (0, 1.02), (.5, .96), (1, .78)), seed=23, wobble=.012)
    f.bump(0, .50, .60, .30, .010); f.bump(.56, -.16, .26, .32, .020, rot=.3, mirror=True); f.bump(.335, .135, .235, .20, -.013, mirror=True)
    # 불꽃 같은 눈썹
    f.ridge([(.085, .235), (.20, .345), (.38, .425), (.60, .510), (.80, .640)], [.060, .090, .095, .080, .035], [.012, .026, .026, .019, .006], mirror=True, ends=(.12, .1)); f.ridge([(.42, .455), (.56, .570), (.66, .700)], [.055, .05, .02], [.010, .013, .004], mirror=True, ends=(.3, .1))
    # 부리부리한 퉁방울눈
    ex, ey, er = .335, .125, .150; de = np.hypot(np.abs(f.qx)-ex, (f.qy-ey)*1.06); ball = np.sqrt(np.clip(1-(de/er)**2, 0, 1)); f.h += ball*.024; f.ridge([(ex+er*1.06*math.cos(a), ey+er*1.0*math.sin(a)) for a in np.linspace(0, 2*math.pi, 13)], .026, .0085, mirror=True, ends=(.0001, .0001))
    # 콧잔등, 코, 주둥이
    f.ridge([(0, .36), (0, .16), (0, -.02), (0, -.12)], [.085, .100, .125, .150], [.012, .024, .032, .030], ends=(.25, 0)); f.bump(0, -.150, .160, .080, .022, p=2.4); f.bump(.090, -.165, .060, .052, .012, mirror=True); f.bump(.070, -.196, .036, .022, -.014, mirror=True)
    for y, a in ((.13, .0030), (.06, .0032), (-.01, .0026)): f.groove([(-.13, y+.030), (0, y), (.13, y+.030)], .012, a)
    f.bump(.190, -.315, .215, .150, .037, mirror=True, p=2.5); f.groove([(0, -.215), (0, -.30), (0, -.395)], .016, .012, ends=(.1, .1))
    mu = [(-.47, -.405), (-.34, -.470), (-.18, -.478), (0, -.418), (.18, -.478), (.34, -.470), (.47, -.405)]; ml = [(-.47, -.405), (-.35, -.610), (-.17, -.715), (0, -.742), (.17, -.715), (.35, -.610), (.47, -.405)]; mouth = f.region(mu, ml, soft=.009)
    f.ridge([(-.49, -.39), (-.40, -.585), (-.19, -.762), (0, -.795), (.19, -.762), (.40, -.585), (.49, -.39)], .034, .012, ends=(.05, .05)); f.bump(0, -.89, .20, .10, .012)
    f.fold([(.40, -.13), (.50, -.25), (.555, -.40), (.50, -.60)], [.08, .10, .06], [.006, .013, .005], side=-1, mirror=True, ends=(.2, .3))
    for a, b, c in [((.53, .14), (.65, .19), (.78, .28)), ((.54, .07), (.68, .08), (.83, .12)), ((.52, .00), (.66, -.03), (.82, -.05))]: f.groove([a, b, c], .014, .0040, mirror=True, ends=(.15, .4))
    cav = curvature(f); ed = f.edges(); ao = f.ao(); n = f.n
    # 입속: 혀와 이빨
    lipz = gaussian_filter(f.h, n/1024*14); f.carve(mouth, .030); teeth = np.zeros((n, n))
    def tooth(x0, y0, x1, y1, w0, rise):
        d, t, _ = f.curve([(x0, y0), ((x0+x1)/2, (y0+y1)/2), (x1, y1)], R=.09, mirror=True); w = w0*np.clip(1-t**2.2, .06, 1)**.6; k = np.clip(1-(d/w)**2, 0, 1)*(t > 0)
        z = lipz-.030+(.030+rise)*np.sqrt(k)*(1-.45*t**2); m = smooth(0, .12, k); f.h = np.where(m > 0, np.maximum(f.h, lerp(f.h, z, m)), f.h); return m
    for a_ in [(.250, -.455, .236, -.612, .040, .004), (.046, -.425, .046, -.494, .030, -.006), (.112, -.452, .110, -.516, .029, -.006), (.176, -.466, .172, -.524, .027, -.006), (.330, -.462, .322, -.532, .027, -.004), (.232, -.716, .246, -.590, .034, .000), (.052, -.765, .052, -.696, .029, -.010), (.114, -.756, .116, -.690, .028, -.010), (.172, -.742, .175, -.680, .026, -.010)]: teeth = np.maximum(teeth, tooth(*a_))
    tongue = f.bump(0, -.655, .150, .085, 1, p=4, add=False)*mouth*(1-teeth); f.h += tongue*.013; f.h -= tongue*smooth(.016, .0, np.abs(f.qx))*.004
    pup = smooth(.052, .044, np.hypot(np.abs(f.qx)-ex+.018, f.qy-ey)); f.carve(pup, .022); hole = np.maximum(pup, mouth*(1-teeth)*(1-smooth(.15, .5, tongue)))
    # 털결: 얼굴 가운데서 바깥으로 흐르는 칼집
    r2 = np.hypot(f.qx, f.qy+.05); th = np.arctan2(f.qy+.05, f.qx); fw = fbm(n, n, 6, 6, 5, seed=77)*17+fbm(n, n, 22, 22, 3, seed=78)*3; fur = (np.sin(th*112+fw+r2*6)*.6+np.sin(th*241+fw*1.7-r2*9)*.4)*.5+.5; furm = smooth(.52, .86, r2)*(1-mouth); f.fine += furm*(fur-.5)*.00055
    f.chisel(.00020, (34, 30)); gr = f.grain(.00010); big, mid, hi = fbm(n, n, 3, 3, 5, seed=81), fbm(n, n, 13, 13, 5, seed=82), fbm(n, n, 60, 60, 3, seed=83)
    c = ramp(np.clip(.5+.55*big+.22*mid, 0, 1), [(0, hexc('#a85414')), (.5, hexc('#c8701d')), (1, hexc('#dc8c2e'))])
    white = np.clip(f.bump(.190, -.315, .205, .140, 1, mirror=True, p=3.4, add=False)+f.bump(.60, -.30, .17, .30, 1, rot=.25, mirror=True, p=3, add=False)+f.bump(ex, ey+.245, .15, .06, .95, rot=.45, mirror=True, p=3, add=False)+f.bump(0, -.90, .26, .12, 1, p=3, add=False), 0, 1); white = smooth(.30, .62, white+.16*mid+.14*(fur-.5)*furm); c = c*(1-white[..., None])+np.array(hexc('#e9dcc2'))*white[..., None]
    c = paint(c, hexc('#4a1d08'), np.clip(cav*1.45, 0, 1)*.80)
    ink = np.zeros((n, n)); S = lambda p, w, **k: brush(f, p, w, True, R=.16, rough=.020, bristle=.30, **k)
    for p, w in [([(.085, .225), (.20, .345), (.40, .435), (.62, .525), (.84, .665)], [.020, .050, .055, .040, .008]), ([(.44, .475), (.57, .585), (.68, .72)], [.018, .032, .006]),
                 ([(0.0, .905), (.10, .860), (.21, .865)], [.024, .028, .006]), ([(0, .775), (.13, .715), (.29, .735)], [.026, .034, .006]), ([(0, .640), (.10, .570), (.21, .560)], [.026, .032, .006]),
                 ([(.93, .33), (.80, .24), (.66, .215)], [.040, .034, .005]), ([(1.0, .10), (.86, .055), (.70, .060)], [.044, .036, .005]), ([(1.03, -.15), (.88, -.150), (.71, -.105)], [.046, .038, .005]), ([(1.0, -.39), (.86, -.345), (.70, -.270)], [.044, .036, .005]), ([(.90, -.62), (.77, -.525), (.64, -.44)], [.040, .032, .005]), ([(.74, .80), (.62, .70), (.52, .665)], [.034, .026, .004])]: ink = np.maximum(ink, S(p, w, seed=int(abs(p[0][0]*97+p[0][1]*31))+3))
    ink = np.maximum(ink, smooth(.012, -.004, np.abs(de-er*1.07)-.020+.010*mid)); c = paint(c, hexc('#120f0d'), ink*.95)
    nosep = smooth(.45, .62, f.bump(0, -.158, .150, .068, 1, p=3.4, add=False)+.05*mid); c = paint(c, hexc('#3b1510'), nosep*.92)
    for (x, y) in [(.12, -.29), (.19, -.275), (.26, -.29), (.13, -.35), (.205, -.34), (.28, -.35), (.15, -.405), (.225, -.40)]: c = paint(c, hexc('#1a1210'), smooth(.0135, .0085, np.hypot(np.abs(f.qx)-x, f.qy-y))*.9); f.h -= smooth(.0135, .006, np.hypot(np.abs(f.qx)-x, f.qy-y))*.0022
    eyec = smooth(er*.985, er*.955, de); irr = np.arctan2(f.qy-ey, np.abs(f.qx)-ex); iris = ramp(np.clip(de/er+.05*np.sin(irr*40)*smooth(.2, .8, de/er), 0, 1), [(0, hexc('#f0c23a')), (.45, hexc('#e9a51f')), (.80, hexc('#e8dcb8')), (1, hexc('#b8321a'))]); c = c*(1-eyec[..., None])+iris*eyec[..., None]; c = paint(c, hexc('#0c0a09'), smooth(.074, .066, np.hypot(np.abs(f.qx)-ex+.018, f.qy-ey)))
    lipm = brush(f, [(-.49, -.395), (-.40, -.585), (-.19, -.757), (0, -.790), (.19, -.757), (.40, -.585), (.49, -.395)], .028, ends=(.04, .04), R=.1); c = paint(c, hexc('#7f1a12'), lipm*.85); c = paint(c, hexc('#a3231a'), smooth(.12, .4, tongue)); c = c*(1-teeth[..., None])+ramp(np.clip(.6+.5*mid, 0, 1), [(0, hexc('#c9b283')), (1, hexc('#efe4c8'))])*teeth[..., None]
    wood = ramp(gr, [(0, hexc('#7d5230')), (1, hexc('#b98d5a'))]); edge = ed; wear = np.maximum(smooth(.64, .82, edge*.95+.36*mid+.22*hi)*(1-.6*ink), chips(f, -.41, 91, edge*.10))*(1-teeth)*(1-eyec*.8)*(1-.5*white); c = c*(1-wear[..., None]*.88)+wood*wear[..., None]*.88
    crk, _ = crackle(f, 14, .020, seed=19, where=smooth(.0, .35, big+.10)); c = paint(c, hexc('#241006'), crk*.75); f.fine -= crk*.00030+wear*.00024; c = paint(c, hexc('#060302'), hole)
    rough = .40+.09*mid+.24*wear+.20*np.clip(cav, 0, 1)-.16*eyec-.12*teeth-.10*nosep-.10*smooth(.12, .4, tongue)+.05*hi
    return finish(f, 'mask_beom', c, rough, ao, hole)

MAKERS = dict(yangban=yangban, gaksi=gaksi, beom=beom)
PARAM = dict(coat=.35, coat_rough=.22)

def mat_mask(name, *a, **k):
    m = mat_tex(name, *a, **k); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    for l in list(b.inputs['Metallic'].links): nt.links.remove(l)
    b.inputs['Metallic'].default_value = 0; return m

def build_mask(key, N=1024, m=170, target=None):
    f = MAKERS[key](N); t = f'{OUT}tex/mask_{key}'; mt = mat_mask(f'mask_{key}', t+'_col.png', t+'_nrm.png', t+'_orm.png', **PARAM); return f.shell(f'mask_{key}', mt, m, target=target)

if __name__ == '__main__':
    os.makedirs(OUT+'tex', exist_ok=True); which = sys.argv[1] if len(sys.argv) > 1 else 'all'; N = int(sys.argv[2]) if len(sys.argv) > 2 else 768; mode = sys.argv[3] if len(sys.argv) > 3 else 'studio'
    for k in (list(MAKERS) if which == 'all' else which.split(',')):
        t0 = time.time(); reset(20, 560, 640); o = build_mask(k, N, 190); print(k, 'tris', tris([o]), round(time.time()-t0, 1), 's')
        if mode == 'none': continue
        if mode == 'studio': studio_rig((0, -.05, 0), 1.0, 30, .30)
        else:
            night_rig()
            for l in bpy.data.objects:
                if l.type == 'LIGHT' and l.data.type != 'SUN': l.location -= Vector((0, 1.40, L.MASK_Z))
        render(OUT+f'{k}_f.png', camera((0, -1.35, .03), (0, 0, 0), 16.5)); render(OUT+f'{k}_s.png', camera((-1.0, -.88, .12), (0, -.03, 0), 16.5)); sheet([OUT+f'{k}_f.png', OUT+f'{k}_s.png'], OUT+f'{k}_{mode}.png', 2, 560)
