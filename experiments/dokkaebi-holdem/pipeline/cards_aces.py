"""에이스 네 장: ♠ 귀면와, ♥ 모란, ♦ 칠보와 박쥐, ♣ 소나무와 두루미."""
from cards_orn import *
from cards_scenery import *
from cards_suits import index, suit, SCOL

EX, EY, EH = 384, 537, 470      # 문장(紋章) 중심과 높이


def rays(a, k, n=144, s=EH/100):
    """문장 뒤의 금빛 햇살: 길이가 번갈아 바뀌는 가는 금선과 점."""
    out = xf(suit(k, -5.5), EX, EY, s); L, D = [], []
    for i in range(n):
        t = i*2*np.pi/n+np.pi/n; r1 = (322, 252, 284, 252)[i % 4]; d = np.array([math.cos(t), math.sin(t)]); L.append(P([(EX, EY), (EX+d[0]*r1, EY+d[1]*r1*1.16)]))
        if i % 4 == 0: D.append(circ(EX+d[0]*(r1+7), EY+d[1]*(r1*1.16+7), 2.6))
    with a.clip(window(9, 14, 208)):
        with a.clip([rect(-10, -10, CW+20, CH+20)]+out, eo=True): a.line(L, 1.15, GOLD, .62, foil=1); a.fill(D, GOLD)


def emblem(a, k, fn, col=None, dk='#000000'):
    """큰 무늬 바탕 + 안쪽 그림 fn(a) + 겹금테."""
    s = EH/100; o = xf(suit(k), EX, EY, s); a.fill(o, col or SCOL[k])
    with a.clip(o):
        a.rim(o, dk, .45, 22, 6, 8)
        with a.clip(xf(suit(k, 4.2), EX, EY, s)):
            with a.at(EX, EY): fn(a)
    a.line(xf(suit(k, 3.5), EX, EY, s), 5.0, col or SCOL[k], closed=True); a.line(xf(suit(k, 3.0), EX, EY, s), 3.0, GOLD, closed=True); a.line(xf(suit(k, 4.4), EX, EY, s), 1.3, GOLD, closed=True); a.line(xf(suit(k, -2.4), EX, EY, s), 1.9, GOLD, closed=True)


def ace(a, k, fn, **kw):
    halo = xf(suit(k, -5.5), EX, EY, EH/100); rays(a, k); gframe(a, avoid=halo)
    with a.clip([rect(-10, -10, CW+20, CH+20)]+halo, eo=True): corners(a, k)
    emblem(a, k, fn, **kw); index(a, 'A', k)


def ace_spades(a):
    def fn(a):
        a.fill([circ(x, y, 1.5) for x, y in np.random.default_rng(3).uniform((-230, -240), (230, 240), (260, 2))], GOLD, .75)
        with a.at(0, 50, 90):
            for sd in (-1, 1):      # 자루 쪽과 꼭지의 구름불꽃
                for p0, p1, c, r, t, w in (((.10, -1.9), (.34, -2.20), (.24, -2.46), .13, -1, .12), ((.50, 1.00), (1.00, 1.22), (1.40, 1.12), .17, -1, .14), ((1.70, .70), (2.06, .62), (2.18, .34), .16, -1, .13), ((2.00, -.60), (2.10, -.94), (1.90, -1.16), .15, -1, .12)): lick(a, tendril(p0, p1, c, r, t)*np.array([sd, 1]), w, GOLD, INK, .04, ((0, .6), (.3, 1), (.6, .7), (1, .6)), False)
            lick(a, H([(0, -1.5), (.05, -2.3), (0, -3.05)], step=.02), .26, GOLD, INK, .05); mane(a, o=.055, dots=True); horn(a, o=.055, lean=-.02); ears(a, o=.055); beard(a, o=.055)
            for sd in (-1, 1): lick(a, H([(.05*sd, 1.40), (.10*sd, 1.72), (.24*sd, 2.02)], step=.02), .12, GOLD, INK, .04)
            goblin(a, o=.055)
    ace(a, 's', fn)


def ace_hearts(a):
    def fn(a):
        dk = '#4a0c08'
        def stem(q, w=5.6): a.ink(H(q), w+3.4, dk, 'both', jit=0); a.ink(H(q), w, GOLD, 'both', jit=0)
        def gl(x, y, t, L):
            for u, s_ in ((-.72, .74), (.72, .74), (0, 1)):
                w = L*s_*.42; l = L*s_; s = xf(H([(0, 0, 1), (-w*.5, -l*.30), (-w*.46, -l*.60), (0, -l, 1), (w*.46, -l*.60), (w*.5, -l*.30)], True), x, y, 1, t+u); a.fill(s, GOLD); a.rim(s, '#7a4a10', .55, l*.10, 2, 3); a.edge(s, 2.4, dk, k=.2); a.ink([xf(H([(0, 0), (0, -l*.5), (0, -l*.93)]), x, y, 1, t+u)]+[xf(H([(0, -l*v), (sd*w*.18, -l*(v+.08)), (sd*w*.36, -l*(v+.20))]), x, y, 1, t+u) for v in (.16, .34, .52) for sd in (-1, 1)], 1.7, dk, 'out', jit=0)
        for sd in (-1, 1): stem([(0, 214), (30*sd, 150), (100*sd, 70), (172*sd, -20)]); stem([(172*sd, -20), (196*sd, -70), (190*sd, -110)], 4)
        for x, y, t, L in ((142, -40, 1.75, 62), (134, 10, 1.85, 72), (112, 62, 2.2, 70), (78, 104, 2.5, 66), (190, -84, 1.35, 44), (58, -160, -.35, 60), (100, -182, .25, 56), (158, -164, .8, 60), (192, -122, 1.3, 50), (34, -112, -.1, 46), (72, -92, 2.4, 44)): gl(x, y, t, L); gl(-x, y, -t, L)
        gl(0, 146, math.pi, 76)
        for sd in (-1, 1): peony(a, 124*sd, -112, 62, '#b8203a', '#f4a6a4', '#5a0c18', 21+sd, .95, .2*sd, True, 1.7)
        peony(a, 0, 12, 118, '#de5a76', '#fff6ee', '#7a1420', 5, .95, 0, True, 2.1)
    ace(a, 'h', fn, dk='#5a0a08')


def ace_diamonds(a):
    def fn(a):
        L = m_chilbo(GOLD, 26, 1.5, 1); a.tile(rect(-220, -260, 440, 520), L, 26*math.sqrt(2)*1.0, 26*math.sqrt(2)*.5, a=.8)
        for sd in (-1, 1):
            with a.at(0, 0, rot=0 if sd > 0 else np.pi):
                c = H([(0, -214, 1), (22, -190), (16, -172), (40, -164), (44, -140), (30, -124), (0, -118), (-30, -124), (-44, -140), (-40, -164), (-16, -172), (-22, -190)], True); a.fill(c, '#8a1410'); a.line(c, 3.0, GOLD, closed=True); a.ink([tendril((0, -128), (sg*12, -134), (sg*21, -146), 9, -sg) for sg in (-1, 1)], 3.4, GOLD, 'even', jit=0); a.fill(circ(0, -176, 7), '#2f8a7c'); a.line(circ(0, -176, 7), 2, GOLD, closed=True)
                q = H([(-196, 0, 1), (-176, -14), (-150, -22), (-128, -14), (-122, 0), (-128, 14), (-150, 22), (-176, 14)], True); a.fill(q, '#8a1410'); a.line(q, 2.6, GOLD, closed=True); a.fill(circ(-146, 0, 9), GOLD); a.fill(circ(-146, 0, 5), '#2f8a7c')
        a.fill(circ(0, 0, 122), '#8a1410'); a.rim(circ(0, 0, 122), '#2a0404', .6, 14, 4, 6); a.line(circ(0, 0, 122), 4.4, GOLD, closed=True); a.line(circ(0, 0, 114), 1.5, GOLD, closed=True)
        for i in range(4):
            with a.at(rot=i*np.pi/2):
                bat(a, 0, -78, 1.0, 0, GOLD, '#3a0806')
                with a.at(rot=np.pi/4): gcloud(a, 0, -90, .95); gcloud(a, 0, -66, .55)
        a.fill(circ(0, 0, 50), '#3a0806'); a.line(circ(0, 0, 50), 2.2, GOLD, closed=True); yeopjeon(a, 0, 0, 43)
    ace(a, 'd', fn, dk='#5a0a08')


def ace_clubs(a):
    def fn(a):
        a.fill([circ(x, y, 1.4) for x, y in np.random.default_rng(8).uniform((-230, -240), (230, 240), (220, 2))], GOLD, .8)
        sun = circ(0, -125, 92); a.fill(sun, '#c42c1b'); a.rim(sun, '#5a0c0a', .55, 18, 5, 8)
        for i, (x, y, w, s_, f) in enumerate(((-188, 6, 120, .86, 0), (190, -8, 120, .86, 1), (-62, -52, 90, .62, 1), (66, -58, 90, .62, 0), (-196, 122, 100, .6, 0), (196, 104, 100, .6, 1))): cloud_band(a, x, y, w, '#2c2420', GOLD, s_, bool(f), 1.0, 3.0)
        t = H([(8, 240), (-7, 180), (15, 118), (-8, 62), (8, 4), (-2, -34)]); br = '#b85a3a'; pr = [(0, 1), (.6, .7), (1, .3)]
        arms = [[(6, 112), (-46, 92), (-96, 106), (-150, 84)], [(5, 88), (54, 66), (104, 88), (160, 62)], [(-2, 50), (-40, 26), (-86, 34)], [(4, 34), (44, 6), (88, 14)]]
        for q, w in [(H(z), 15) for z in arms]+[(t, 34)]: a.ink(q, w+8, GOLD, pr); a.ink(q, w+3.4, '#120d0b', pr); a.ink(q, w, br, pr)
        c, an = along(t, np.linspace(.04, .94, 19)); a.ink([circ(q[0]+(i % 2-.5)*9, q[1], 7.5, a0=g-1.4, a1=g-.4) for i, (q, g) in enumerate(zip(c, an))], 2.0, '#4a1a10', 'both')
        for x, y, w, sd in ((-2, -30, 118, 1), (-88, 26, 104, 2), (90, 4, 104, 3), (-160, 76, 110, 4), (162, 52, 110, 5), (-98, 112, 124, 6), (104, 90, 124, 7), (-38, 66, 92, 8), (44, 44, 92, 9)): pine_pad(a, x, y, w, '#2b7758', '#0f3a2b', '#b4e2c0', seed=sd, ln='#0a1c15'); pine_glow(a, x, y, w, sd)
        crane(a, 8, -92, .60, False, 0, '#160f0d', '#fffaf0')
        a.ink([circ(sd*(12+25*i), 254, 25-6.5*j, a0=np.pi, a1=2*np.pi) for sd in (-1, 1) for i in range(3) for j in range(3)], 2.2, GOLD, 'even', jit=0)
    ace(a, 'c', fn)


def pine_glow(a, x, y, w, seed):
    """솔잎 뭉치 윗면을 따라 얹은 금선(칠보의 금사)."""
    n = max(4, int(w/15)); L = []
    for i in range(n): t = (i+.5)/n; X = x-w/2+w*t; Y = y-w*.30*math.sin(np.pi*t)**.8-8; L.append(circ(X, Y+w/n*.42, w/n*.56, a0=np.pi*1.12, a1=np.pi*1.88))
    a.ink(L, 2.3, GOLD, 'both', jit=0)


ACES = dict(s=ace_spades, h=ace_hearts, d=ace_diamonds, c=ace_clubs)
