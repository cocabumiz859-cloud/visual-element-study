"""인물 카드의 배경: 일월오봉도, 파도, 소나무, 구름, 창살 등. 인물보다 한 발 물러난 광물 채색."""
from cards_parts import *
from cards_flora import *


def ground(a, top, bot, y0=30, y1=1040): a.grad(rect(0, 0, CW, CH), top, bot, (384, y0), (384, y1))


def silk(a, col, al=.10, d=9):
    """비단 바탕의 가는 능직 결."""
    a.line([P([(x, 0), (x+CH*.5, CH)]) for x in range(-600, CW, d)], .8, col, al)


def disc(a, x, y, r, c, glow=.35, ring=True):
    if glow: a.soft(circ(x, y, r*1.12), c, glow, r*.36)
    a.fill(circ(x, y, r), c)
    with a.clip(circ(x, y, r)): a.rim(circ(x, y, r), dark(c, .35), .35, r*.3, 3, 4)
    if ring: a.line(circ(x, y, r), 2.8, GOLD, closed=True); a.line(circ(x, y, r+6.5), 1.1, GOLD, .85, closed=True)


def hump(cx, top, hw, H_, seed=0, sc=1.0):
    """둥근 바위 봉우리 윤곽(가장자리가 몽글몽글)."""
    rg = np.random.default_rng(seed); t = np.r_[0, .012, .045, .10, .18, .28, .40, .54, .70, .86, 1.0]; w = hw*np.array([0, .13, .235, .32, .405, .50, .60, .71, .82, .92, 1.0]); L = [(cx-x+rg.uniform(-1, 1)*hw*.022, top+H_*y) for x, y in zip(w, t)]; R_ = [(cx+x+rg.uniform(-1, 1)*hw*.022, top+H_*y) for x, y in zip(w, t)][1:]; s = H(L[::-1]+R_)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(s, axis=0).T))]; g = np.gradient(s, axis=0); g /= np.hypot(*g.T)[:, None]+1e-9; n = np.stack([g[:, 1], -g[:, 0]], -1); per = max(16, hw*.30)*sc; ph = rg.uniform(0, 6); env = np.clip(np.abs(d-d[-1]/2)/(hw*.35), 0, 1); return s+n*(np.abs(np.sin(d/per*np.pi+ph))*hw*.035*env)[:, None]


def mountain(a, cx, top, hw, base, pal, seed=0, line='#1d3a44', subs=6, ew=3.2, gold=True, dots=True):
    """오봉도의 봉우리 하나: 큰 봉우리 안에 작은 능선이 겹겹이."""
    c0, c1, c2 = pal; rg = np.random.default_rng(seed); Hh = base-top
    def one(cx, top, hw, H_, sd, first):
        s = hump(cx, top, hw, H_, sd); q = np.vstack([s, [(cx+hw, base+400), (cx-hw, base+400)]]); A, B = (c0, c2) if first or rg.random() < .5 else (c1, c2); a.grad(q, A, B, (cx, top), (cx, top+H_*.92))
        with a.clip(q):
            a.rim(q, dark(A, .4), .45, hw*.13, hw*.05, 3); a.rim(q, lite(c2, .55), .35, hw*.07, -hw*.05, -2)
            for k in np.linspace(-.72, .72, 7): a.ink(H([(cx+k*hw*.10, top+H_*.05), (cx+k*hw*.55, top+H_*.36), (cx+k*hw*1.02, top+H_*.98)]), 1.5, line, 'both', .34)
        if gold: a.ink(s+(2.4, 2.8), 1.2, GOLD, 'even', .75)
        a.ink(s, ew if first else ew*.72, line, 'even'); d_, g_ = along(s, np.linspace(.10, .90, max(7, int(hw/6)))); a.fill([circ(x-math.sin(g)*hw*.075, y+math.cos(g)*hw*.075, max(1.2, hw*.019)) for (x, y), g in zip(d_, g_)], '#fff7e2', .9)
    one(cx, top, hw, Hh, seed, True); L = [(-.30, .30, .40), (.34, .36, .38), (.02, .50, .40), (-.58, .58, .33), (.62, .62, .32), (-.26, .74, .34), (.32, .78, .33)][:subs]
    for i, (u, v, k) in enumerate(L): one(cx+u*hw, top+v*Hh, k*hw, (1-v)*Hh*1.02, seed*7+i+1, False)


def waves(a, y0, x0=0, x1=CW, cols=('#2d6f7d', '#1f4f63'), foam='#f3ead2', w=58, row=20, y1=CH, al=1.0):
    """둥근 물결을 겹겹이 쌓은 바다."""
    a.grad(rect(x0, y0, x1-x0, y1-y0), cols[0], cols[1], (0, y0), (0, y1), al, al); j = 0; y = y0+6
    while y < y1+w:
        for i in range(int((x1-x0)/w)+3):
            cx = x0+(i-.5+(j % 2)*.5)*w; c = circ(cx, y+w*.32, w*.52, a0=np.pi*1.02, a1=np.pi*1.98); a.fill(np.vstack([c, [(cx+w*.52, y+w), (cx-w*.52, y+w)]]), mix(cols[0], cols[1], min(1, (y-y0)/(y1-y0+1))))
            for k, r in enumerate((.52, .41, .30, .19)): a.ink(circ(cx, y+w*.32, w*r, a0=np.pi*1.02, a1=np.pi*1.98), (2.4, 1.6, 1.4, 1.2)[k], foam if k < 1 else GOLD if k == 1 else foam, 'both', .95 if k < 2 else .6, jit=0)
        y += row; j += 1
    for i in range(int((x1-x0)/w)+3):     # 물마루의 포말
        cx = x0+(i-.35)*w; s = H([(cx-w*.46, y0+14), (cx-w*.30, y0-6), (cx, y0-15), (cx+w*.24, y0-6), (cx+w*.20, y0+6), (cx+w*.06, y0+4), (cx+w*.10, y0-3)]); a.ink(s, 4.6, foam, 'brush'); a.fill([circ(cx+w*.36, y0-13, 2.8), circ(cx+w*.46, y0-3, 2.0), circ(cx-w*.10, y0-23, 1.8)], foam)


def pine_pad(a, x, y, w, col='#2f6b4c', dk='#173d2e', hi='#7fb089', seed=0, ln='#0f2a20'):
    """솔잎 뭉치 하나: 구름처럼 둥근 윗면 + 부챗살 잎."""
    rg = np.random.default_rng(seed); n = max(4, int(w/15)); pts = [(x-w/2, y+w*.05, 1)]
    for i in range(n): t = (i+.5)/n; X = x-w/2+w*t; Y = y-w*.30*math.sin(np.pi*t)**.8-3; pts.append((X, Y-5)); pts.append((x-w/2+w*(i+1)/n, y-w*.30*max(0, math.sin(np.pi*(i+1)/n))**.8+2, 1))
    pts += [(x+w*.22, y+w*.12), (x-w*.22, y+w*.12)]; s = H(pts, True); a.fill(s, col)
    with a.clip(s):
        a.rim(s, dk, .6, w*.10, 2, 5); L = []
        for i in range(n): t = (i+.5)/n; cx = x-w/2+w*t; cy = y+w*.06-w*.10*math.sin(np.pi*t); L += [P([(cx, cy), (cx+math.cos(b)*w*.24, cy+math.sin(b)*w*.24)]) for b in np.linspace(-2.75, -.40, 11)]
        a.ink(L, 1.5, hi, 'out', .75, jit=0)
    a.edge(s, 2.4, ln, k=.3)


def pine(a, trunk, pads, w=20, bark='#a34e30', seed=0):
    """붉은 줄기 소나무."""
    t = H(trunk); pr = [(0, 1), (.5, .74), (1, .30)]; a.ink(t, w+5, '#3a1810', pr, jit=.04); a.ink(t, w, bark, pr, jit=.04); c, an = along(t, np.linspace(.03, .92, 26)); rg = np.random.default_rng(seed)
    a.ink([circ(q[0]+rg.uniform(-.2, .2)*w, q[1], w*.20, a0=.2+g-1.6, a1=g+1.2-1.6, n=8) for q, g in zip(c, an)], 1.6, '#5a2314', 'both', .8)
    for i, (x, y, pw) in enumerate(pads):
        q, _ = along(t, float(np.clip(np.argmin(np.hypot(*(t-(x, y+pw*.1)).T))/len(t)-.03, 0, 1))); a.ink(H([q, ((q[0]+x)/2, (q[1]+y)/2-4), (x, y+pw*.04)]), w*.34, '#3a1810', 'out'); a.ink(H([q, ((q[0]+x)/2, (q[1]+y)/2-4), (x, y+pw*.04)]), w*.18, bark, 'out')
    for i, (x, y, pw) in enumerate(pads): pine_pad(a, x, y, pw, seed=seed+i)


def cloud_band(a, x, y, w, col='#f7efdc', line=GOLD, s=1.0, fx=False, al=1.0, lw=2.0):
    """꼬리가 흐르는 채운(彩雲): 여의두 머리 + 가로로 긴 꼬리. 왼쪽 머리 기준."""
    with a.at(x, y, s, fx=fx):
        top = H([(0, 0), (-14, -8), (-12, -26), (6, -30), (14, -44), (38, -46), (48, -30), (66, -34), (80, -22), (78, -8), (w*.72, -5), (w, 2, 1), (w*.70, 8), (60, 14), (20, 14)], True); a.fill(top, col, al); a.edge(top, lw*1.15, line, k=.2)
        a.ink([H([(2, -8), (14, -10), (18, -20), (8, -24)]), H([(26, -14), (40, -16), (42, -30), (28, -32)]), H([(56, -8), (68, -12), (68, -22), (58, -22)]), H([(50, 2), (w*.55, 1), (w*.9, 2)])], lw, line, 'both')


def ilwol(a, sky=('#ecdfc2', '#e2cfa8'), pal=('#1f5f86', '#2f8a7c', '#a9cfae'), sun='#c8321f', moon='#f8f0d8', line='#173642', sea=('#2f7a86', '#1c4a62'), pines=True, seed=0, sunleft=False):
    """일월오봉도 — 임금 뒤에 서는 병풍."""
    ground(a, *sky); silk(a, '#b99a62', .16)
    sx, mx = (262, 640) if sunleft else (642, 262); disc(a, sx, 116, 44, sun); disc(a, mx, 116, 41, moon, .55)
    mountain(a, 452, 168, 235, 900, pal, seed+5, line, dots=False); mountain(a, 262, 268, 118, 880, pal, seed+3, line); mountain(a, 664, 262, 122, 880, pal, seed+4, line); mountain(a, 92, 452, 118, 900, pal, seed+1, line); mountain(a, 790, 420, 100, 900, pal, seed+2, line)
    waves(a, 842, 0, 420, sea)
    if pines: pine(a, [(58, 1050), (66, 940), (48, 850), (74, 760), (62, 690)], [(108, 832, 92), (30, 770, 78), (96, 716, 86), (48, 662, 92)], 22, seed=seed)


def crane(a, x, y, s=1.0, fx=False, rot=0.0, ln='#1a1614', white='#fbf6ea'):
    """나는 두루미(왼쪽을 향해). 폭 ≈ 250."""
    with a.at(x, y, s, rot, fx=fx):
        lg = [H([(36, 6), (74, 14), (112, 16), (128, 20)]), H([(34, 9), (72, 20), (110, 25), (126, 31)])]; a.ink(lg, 4.4, ln, 'out', jit=0)
        tl = [H([(26, 0), (52, -4), (74, 6), (84, 18)]), H([(26, 3), (50, 2), (68, 13), (74, 25)]), H([(24, 6), (44, 9), (58, 20), (60, 31)])]; a.ink(tl, 9.5, ln, [(0, 1), (.6, .8), (1, .1)], jit=0)
        def wing(root, tips, black):      # 깃 하나하나를 부챗살로
            fs = [H([root[0], ((root[0][0]+tx)/2+bx, (root[0][1]+ty)/2+by), (tx, ty)]) for tx, ty, bx, by in tips]
            for i, f in enumerate(fs): a.ink(f, 17, ln, [(0, .5), (.55, 1), (.9, .8), (1, .15)], jit=0); a.ink(f, 12.6, '#26201e' if i >= black else white, [(0, .5), (.55, 1), (.9, .76), (1, .1)], jit=0); a.ink(f, 1.1, ln if i < black else '#8a7f76', 'out', .6, jit=0)
        wing([(6, -2)], [(-34, -128, -10, 0), (-14, -140, -8, 0), (8, -146, -6, 0), (30, -144, -4, 0), (50, -134, 0, 0), (66, -116, 4, 2), (76, -94, 6, 4), (80, -70, 6, 6), (76, -46, 4, 6)], 6)
        cv = H([(-20, -4, 1), (-30, -44), (-26, -84), (-8, -96), (18, -84), (36, -52), (34, -10, 1)], True); a.fill(cv, white); a.edge(cv, 2.6, ln, k=.2); a.ink([circ(-12+i*15, -62+j*20+abs(i-1)*4, 9, a0=.2, a1=np.pi-.2) for j in range(3) for i in range(3)], 1.5, '#a89c8c', 'both')
        nk = H([(-22, -2), (-52, -16), (-78, -8), (-104, -18)]); a.ink(nk, 18, ln, [(0, 1), (.5, .62), (1, .62)], jit=0); a.ink(nk, 13, '#26201e', [(0, .9), (.5, .6), (1, .6)], jit=0)
        b = Hc([(-34, -4), (-12, -16), (20, -12), (42, 2), (22, 14), (-8, 14), (-28, 8)]); a.fill(b, white); a.edge(b, 2.8, ln, k=.25); a.ink(H([(-26, 4), (-4, 8), (20, 6)]), 1.5, '#a89c8c')
        h = circ(-108, -19, 9.5, 8); a.fill(h, white); a.edge(h, 2.6, ln, k=.2); a.fill(circ(-109, -25, 6.5, 3.6), '#c8321f'); a.ink(H([(-116, -18), (-132, -14), (-148, -9)]), 6.0, ln, 'out', jit=0); a.fill(circ(-111, -18.5, 1.7), ln)
