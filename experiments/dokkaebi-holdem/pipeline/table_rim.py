"""상 테두리(변죽) 나전칠기 — 판 구성, 극좌표 띠 사상, 텍스처 출력.

판 좌표(mm): X = 위에서 내려다보고 바깥쪽을 위로 두었을 때 오른쪽(=시계방향), Y = 상 중심에서 바깥쪽 거리.
Y_LIP 바깥은 변죽을 펼친 길이(언롤)로 잰다. 띠 사상: u = θ/2π (+X 에서 반시계), v = 0(비단 쪽) → 1(변죽 아래 끝).
위에서 보면 (u,v) 는 거울상이므로 PNG 를 그냥 열면 글자가 좌우로 뒤집혀 보이는 것이 정상이다.
"""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from table_art import *

W, H = 8192, 1024
RI = L.CLOTH_R*1000
AP = L.TABLE_R*1000*math.cos(math.pi/L.TABLE_N)      # 변심거리
HALF = math.pi/L.TABLE_N                             # 판 반각 15°
D_LIP = 35.                                          # 바깥 변에서 변죽이 솟기 시작하는 곳까지
Y_LIP = AP-D_LIP
VF = .67                                             # 평평한 바닥이 쓰는 v 범위
Z_FIELD = 363.4; Z_CREST = L.RIM_Z*1000              # 자개 바닥 / 변죽 마루 높이(mm)
R_CORNER = 42.                                       # 십이각 모서리를 굴리는 반지름


# ───────────────────────── 변죽 단면 ─────────────────────────
def lip_profile(n=400):
    """변죽 단면: (바깥 변에서 안쪽 거리 d, 높이 z) mm. 안 → 바깥 → 아래."""
    t = np.linspace(0, 1, 120); d = D_LIP+(12.5-D_LIP)*t; z = Z_FIELD+(Z_CREST-Z_FIELD)*(t*t*(3-2*t))
    a = np.linspace(0, np.pi/2, 90)[1:]; q = 2/2.35; d2 = 12.5-12.5*np.sin(a)**q; z2 = Z_CREST-14.5*(1-np.cos(a)**q)
    d3 = np.zeros(20); z3 = np.linspace(Z_CREST-14.5, Z_CREST-25, 21)[1:]
    a = np.linspace(0, np.pi/2, 50)[1:]; d4 = 6*(1-np.cos(a)); z4 = Z_CREST-25-6*np.sin(a)
    P = np.stack([np.r_[d, d2, d3, d4], np.r_[z, z2, z3, z4]], -1); return resample(P, n=n)


LIP = lip_profile(); LIP_S = arclen(LIP); S_LIP = float(LIP_S[-1])


# ───────────────────────── 띠 사상 ─────────────────────────
def panel_to_uv(P, thc):
    P = np.asarray(P, float); X, Y = P[:, 0], P[:, 1]; s = np.clip(Y-Y_LIP, 0, None); Yp = np.where(Y > Y_LIP, AP-np.interp(s, LIP_S, LIP[:, 0]), Y)
    a = np.arctan2(X, Yp); r = np.hypot(X, Yp); Rl = Y_LIP/np.cos(np.clip(a, -.5, .5))
    v = np.where(Y > Y_LIP, VF+(1-VF)*s/S_LIP, VF*(r-RI)/(Rl-RI)); return np.stack([(thc-a)/TAU, v], -1)


def polar_to_uv(P):
    """P: (θ rad, r mm) — 비단과 동심인 띠용."""
    P = np.asarray(P, float); th, r = P[:, 0], P[:, 1]; a = (th+HALF) % (2*HALF)-HALF; Rl = Y_LIP/np.cos(a); return np.stack([th/TAU, VF*(r-RI)/(Rl-RI)], -1)


ORDER = '子丑寅卯辰巳午未申酉戌亥'            # 북쪽부터 시계방향
def panel_angle(i): return math.pi/2-i*TAU/12       # i번째 글자의 판 중심 각(반시계, +X 기준)


# ───────────────────────── 빈 곳 채우기 ─────────────────────────
class Field:
    """한쪽 들판(메달리온~모서리)의 빈 자리를 재며 잎과 덩굴손을 자라게 한다."""
    K = 3.2

    def __init__(s, poly, rng, pad=1.6):
        s.rng = rng; s.o = poly.min(0)-3; s.sz = np.ceil((np.ptp(poly, axis=0)+6)*s.K).astype(int); s.out = []; s.stems = []
        f = lambda p: (np.asarray(p, float)-s.o)*s.K; s.cv = Canvas(int(s.sz[0]), int(s.sz[1]), f, 1)
        c = s.cv.ctx['pearl']; c.new_path(); s.cv._path(c, [f(poly)]); c.set_source_rgba(0, 0, 0, 1); c.paint(); c.set_operator(cairo.OPERATOR_DEST_OUT); c.fill(); c.set_operator(cairo.OPERATOR_OVER); s.pad = pad

    def add(s, pieces, stem_path=None, grow=0.):
        s.out += pieces
        for p in pieces:
            q = Piece(p.polys, gap=0, shard=0, bold=p.bold+grow); s.cv.draw(q)
        if stem_path is not None: s.stems.append(resample(stem_path, 1.2))

    def block(s, polys):
        for q in polys: s.cv.draw(Piece([q], gap=0, shard=0))

    def dist(s):
        from scipy.ndimage import distance_transform_edt
        return distance_transform_edt(np.pad(s.cv.arr('pearl') < 60, 1))[1:-1, 1:-1]/s.K

    def at(s, D, q):
        i = np.clip(((q-s.o)*s.K).astype(int), 0, s.sz-1); return D[i[:, 1], i[:, 0]]

    def tendrils(s, n, L=(18, 34), clear=1.5, w=(1.15, .85)):
        """줄기에서 갈라져 말리는 덩굴손: 후보를 많이 던져 빈 곳에 가장 길게 들어가는 것을 고른다."""
        rng = s.rng
        for _ in range(n):
            D = s.dist(); best = None
            for _ in range(260):
                st = s.stems[rng.integers(len(s.stems))]; i = rng.integers(2, max(3, len(st)-2)); t = tangents(st)[i]; sd = rng.choice([-1, 1]); a = math.atan2(t[1], t[0])+sd*rng.uniform(.25, .75); l = rng.uniform(*L)
                q = curl(st[i], a, l, sd*rng.uniform(-.02, .05), sd*rng.uniform(.30, .52), 50); d = s.at(D, q[6:]); d0 = s.at(D, q[2:6])
                if d.min() < clear or d0.min() < .05: continue
                sc = l+min(4, d.mean())*2.5
                if best is None or sc > best[0]: best = (sc, q)
            if best is None: return
            q = best[1]; s.add([stem(q, *w, seg=6.5, rng=rng, gap=.5), ball(q[-1], 1.15)], q)

    def leaves(s, rmin=2.6, rmax=10.5, n=90, clear=1.05):
        """가장 큰 빈 원을 찾아 가까운 줄기에서 잎을 하나씩 피운다. 긴 잎자루는 다시 줄기가 된다."""
        rng = s.rng; dead = []; Y, X = np.ogrid[0:s.sz[1], 0:s.sz[0]]; Y = Y/s.K+s.o[1]; X = X/s.K+s.o[0]
        for _ in range(n):
            D = s.dist(); E = D
            for c, r in dead: E = np.where((X-c[0])**2+(Y-c[1])**2 < r*r, 0, E)
            j = np.unravel_index(np.argmax(E), E.shape); rho = E[j]
            if rho < rmin: break
            c = np.array([j[1], j[0]])/s.K+s.o; rho = min(rho-clear, rmax); cand = []
            for st in s.stems:
                T = tangents(st); v = c-st; d = np.hypot(*v.T); dv = v/(d[:, None]+1e-9); co = np.sum(dv*T, 1)
                for sg in (1, -1):
                    ang = np.arccos(np.clip(co*sg, -1, 1)); cost = d*.75+13*np.abs(ang-.85)+np.where(ang > 1.9, 18, 0)+(9 if sg < 0 else 0); ok = d < rho*2.8+16; ok[-2:] = False; ok[:1] = False
                    for i in np.nonzero(ok)[0][::2]: cand.append((cost[i], st[i], T[i]*sg, dv[i], d[i]))
            cand.sort(key=lambda q: q[0]); best = None
            for cost, p, t, dv, k in cand[:90]:
                q = bez(p, p+t*k*.42, c-dv*rho*.35, c+dv*rho*.98, 40); chk = s.at(D, q[np.hypot(*(q-p).T) > 1.6])
                if len(chk) and chk[:-2].min() < .35: continue
                best = q; break
            if best is None: dead.append((c, max(1.6, rho*.7))); continue
            q = best; sl = arclen(q); L = sl[-1]; ll = min(rho*2.05, L*.97); k = int(np.searchsorted(sl, L-ll)); st_, lf = q[:k+2], q[k:]; add = []
            if k > 3: add.append(stem(st_, 1.05, .85, seg=7, rng=rng, gap=.45))
            add += leaf(lf, rho*(.60 if rho > 5 else .56), 3 if rho > 6.2 else (2 if rho > 4.4 else 0), .30, rng, asym=rng.normal(0, .06)); s.add(add, st_ if L-ll > 7 else None)


# ───────────────────────── 메달리온 ─────────────────────────
R_MED = 52.5
def medallion(cv, fm, i, c, font, rng):
    """가운데 메달리온: 꼰 금속선 · 연주문 · 연판문 · 글자."""
    cv.draw(Piece([ellipse(c, R_MED+1.2, n=120)], gap=.8, kind='cut'), fm)
    wire_ring(cv, fm, c, R_MED-.2, 1.7)
    n = 72; r = R_MED-4.4
    for k in range(n): cv.draw(Piece([ellipse(c+unit(TAU*k/n)*r, 1.42, n=14)], gap=.3, shard=0, glow=.45), fm)
    ring_line(cv, fm, c, R_MED-7.7, .95, 9., rng)
    n = 36; r0, r1 = R_MED-16.4, R_MED-9.6
    for k in range(n):
        a = TAU*(k+.5)/n; w = TAU*r1/n*.5-.42; cv.draw(place([lotus(r1-r0, w, rng)], c+unit(a)*r0, a-math.pi/2), fm)
    ring_line(cv, fm, c, R_MED-17.7, .95, 7., rng)
    g = glyph_polys(font, ORDER[i], 49.); g = [q+c for q in g]
    cv.draw(Piece(g, gap=1.2, shard=13., glow=1., bold=.62, jit=.30), fm)


def ring_line(cv, fm, c, r, w, seg, rng, kind='pearl'):
    n = max(6, int(round(TAU*r/seg))); g = rng.random()
    for k in range(n):
        a = np.linspace(TAU*k/n+.10/r, TAU*(k+1)/n-.10/r, 8); q = c+np.stack([np.cos(a), np.sin(a)], -1)*r; cv.draw(Piece([ribbon(q, w)], gap=0, shard=0, kind=kind, g=(g+rng.normal(0, .3)) % 1), fm)


def wire_ring(cv, fm, c, r, w): twist(cv, fm, c+np.stack([np.cos(t := np.linspace(0, TAU, 361)), np.sin(t)], -1)*r, w)


def twist(cv, fm, path, w, pitch=3.3):
    """꼰 금속선: 비스듬한 황동 토막이 새끼줄처럼 이어진다."""
    p = resample(path, .5); s = arclen(p); n = normals(p); T = tangents(p); m = max(2, int(round(s[-1]/pitch))); at = lambda q, x: np.array([np.interp(x, s, q[:, 0]), np.interp(x, s, q[:, 1])]); h = w/2; ps = s[-1]/m
    for k in range(m):
        x = (k+.5)*ps; c, nn, t = at(p, x), at(n, x), at(T, x); l = ps*.74; e = np.array([[-l*.72, -h], [-l*.10, -h*1.0], [l*.52, -h*.35], [l*.72, h], [l*.10, h*1.0], [-l*.52, h*.35]]); q = c+e[:, :1]*t+e[:, 1:]*nn
        cv.draw(Piece([cr(q, 24, True)], gap=0, shard=0, kind='wire'), fm)


# ───────────────────────── 테두리 띠 ─────────────────────────
def seg_strip(cv, fm, a, b, w, rng, g=None, gap=0.): cv.draw(Piece([ribbon(np.array([a, b], float), w)], gap=gap, shard=0, g=g), fm)


def hex_band(cv, r0, r1, rng, to_px):
    """거북등(귀갑) 띠: 뾰족한 쪽이 위아래로 가는 육각을 이어 붙이고 속에 작은 육각을 넣는다."""
    rm = (r0+r1)/2; fm = lambda P: to_px(polar_to_uv(np.asarray(P, float)*[1/rm, 1])); h = (r1-r0)/2; n = 444; w = TAU*rm/n; lw = .95
    P = lambda k, x, y: np.array([-HALF*rm+(k+x)*w, rm+y*h]); g = rng.random(n*4)
    def bar(a, b, gi): d = b-a; d /= np.linalg.norm(d); cv.draw(Piece([ribbon(np.array([a+d*.16, b-d*.16]), lw)], gap=0, shard=0, g=gi), fm)
    for k in range(n):
        bar(P(k, 0, -.5), P(k, 0, .5), g[k*4]); bar(P(k, 0, .5), P(k, .5, 1), g[k*4+1]); bar(P(k, .5, 1), P(k, 1, .5), g[k*4+2])
        bar(P(k, 0, -.5), P(k, .5, -1), g[k*4+3]); bar(P(k, .5, -1), P(k, 1, -.5), (g[k*4+1]+.37) % 1)
        a = np.arange(6)*math.pi/3+math.pi/6; cv.draw(Piece([P(k, .5, 0)+np.stack([np.cos(a), np.sin(a)], -1)*2.45], gap=0, shard=0), fm)


FRET = [(4, 0), (0, 0), (0, 4), (4, 4), (4, 1), (1.02, 1), (1.02, 3), (3, 3), (3, 2), (2.0, 2)]
def fret_band(cv, fm, x0, x1, y0, h, lw, rng):
    """끊음질 뇌문(쌍회문): 곧은 띠 토막으로만 짠 네모 소용돌이."""
    q = h/4; n = int(round((x1-x0)/(5.05*q)/2)*2); ux = (x1-x0)/n; F = np.array(FRET, float)*[q, q]
    for k in range(n):
        o = np.array([x0+(k+.5)*ux-2*q, y0]); G = F.copy(); mir = k % 2; g0 = rng.random()
        if mir: G[:, 0] = 4*q-G[:, 0]; G[:, 1] = 4*q-G[:, 1]
        for i in range(len(G)-1):
            a, b = G[i]+o, G[i+1]+o; d = (b-a)/np.linalg.norm(b-a); seg_strip(cv, fm, a-d*(lw/2-.12), b+d*(lw/2-.12)*(1 if i == len(G)-2 else -1.0), lw, rng, (g0+rng.normal(0, .25)) % 1)


def vine_band(cv, fm, x0, x1, y0, y1, rng):
    """변죽 바깥 옆면의 매화당초 띠: 물결 줄기의 골마다 다섯 잎 꽃과 잎 짝이 번갈아 앉는다."""
    ym, A = (y0+y1)/2, (y1-y0)*.31; n = int(round((x1-x0)/13.2/2)*2); w = (x1-x0)/n; t = np.linspace(x0, x1, n*18+1); path = np.stack([t, ym+A*np.sin((t-x0)/w*np.pi)], -1); P = []
    for k in range(n):
        c = np.array([x0+(k+.5)*w, ym-(A*.52)*(1 if k % 2 == 0 else -1)]); sg = -1 if k % 2 == 0 else 1
        if k % 2 == 0:
            for j in range(5): P += place([petal(3.5, 1.75, rng, scal=0, amp=0, veins=0, shard=0, gap=.34)], c+unit(TAU*j/5+math.pi/2)*.75, TAU*j/5)
            P.append(Piece([ellipse(c, .95, n=12)], gap=.3, shard=0, kind='wire'))
        else:
            for a, l in ((.0, 5.2), (math.pi, 5.2), (math.pi/2*sg, 3.6)): P += leaf(curl(c+[0, -sg*1.1]+unit(a)*.5, a+(.42*sg if a == 0 else (-.42*sg if a == math.pi else 0)), l, 0, .02, 20), 1.45, 0, rng=rng, split=False, vein=False, shard=0, gap=.34)
        for s in (-1, 1): q = np.array([x0+(k+.5)*w+s*w*.36, ym+A*.62*(1 if k % 2 == 0 else -1)]); P += leaf(curl(q, (math.pi/2 if k % 2 == 0 else -math.pi/2)*.35+(0 if s > 0 else math.pi)+(0 if s > 0 else (-1.1 if k % 2 == 0 else 1.1)*.0), 3.4, 0, .05, 16), .95, 0, rng=rng, split=False, vein=False, shard=0, gap=.3)
    cv.draw(P, fm); m = max(1, int(round((x1-x0)/26)))
    for i in range(m): a, b = i*(len(path)-1)//m, (i+1)*(len(path)-1)//m; cv.draw(stem(path[a:b+1], 1.05, 1.05, seg=9, rng=rng, gap=.4), fm)
    for x in (x0, x1): cv.draw([Piece([np.array([x, ym])+np.array([[0, -4.6], [2.5, 0], [0, 4.6], [-2.5, 0]])], gap=.7, shard=0), Piece([ellipse((x, ym), .9, n=10)], gap=.4, shard=0, kind='wire')], fm)


# 띠 자리(mm)
B_W1 = 661.6; B_HEX = (664.0, 674.6); B_W2 = 677.0; R_FIELD = 679.6
Y_W3 = Y_LIP-1.6; Y_FIELD = Y_LIP-4.2
Y_FRET = Y_LIP+4.2; H_FRET = 10.4; Y_L1 = Y_LIP+17.6


def edge_x(Y):
    """판 좌표 Y 에서 모서리까지의 X (변죽은 펼친 길이로 환산)."""
    Yp = AP-np.interp(Y-Y_LIP, LIP_S, LIP[:, 0]) if Y > Y_LIP else Y; return Yp*math.tan(HALF)


def bands(cv, to_px, rng):
    """열두 판을 잇는 띠들."""
    pol = lambda P: to_px(polar_to_uv(P*[1/RI, 1]))         # (호 길이@RI, r)
    for r in (B_W1, B_W2): t = np.linspace(-HALF, TAU-HALF, 1441); twist_polar(cv, to_px, t, r, 1.6)
    hex_band(cv, *B_HEX, rng, to_px)
    for i in range(12):
        th = panel_angle(i); fm = lambda P, th=th: to_px(wrap_u(panel_to_uv(P, th))); ex = edge_x(Y_W3); twist(cv, fm, np.array([[-ex, Y_W3], [ex, Y_W3]]), 1.6)
        ex = edge_x(Y_FRET+H_FRET/2)-9.0; fret_band(cv, fm, -ex, ex, Y_FRET, H_FRET, 1.15, rng)
        for y in (Y_L1, Y_LIP+44.6, Y_LIP+59.4):
            ex = edge_x(y); n = int(2*ex/11); xs = np.linspace(-ex, ex, n+1); g = rng.random()
            for a, b in zip(xs[:-1], xs[1:]): seg_strip(cv, fm, (a+.12, y), (b-.12, y), 1.0, rng, (g+rng.normal(0, .3)) % 1)
        ex = edge_x(Y_LIP+52); vine_band(cv, fm, -ex, ex, Y_LIP+46.4, Y_LIP+57.6, rng)


def twist_polar(cv, to_px, t, r, w):
    fm = lambda P: to_px(polar_to_uv(np.asarray(P, float)*[1/r, 1])); n = 144; k = np.linspace(t[0], t[-1], n+1)*r
    for a, b in zip(k[:-1], k[1:]): twist(cv, fm, np.stack([np.linspace(a, b, 12), np.full(12, r)], -1), w)


def wrap_u(uv):
    """이음새를 卯·辰 사이 모서리(-15°)에 두기 위해 u 를 -15°..345° 로 접는다(조각 단위)."""
    lo = -HALF/TAU; k = math.floor((uv[:, 0].mean()-lo)); return uv-[k, 0]


def divider(cv, to_px, rng):
    """판 사이 모서리 기둥: 꼰 금속선 두 줄 사이에 마름모 사슬."""
    for i in range(12):
        th = panel_angle(i)-HALF; ed = lambda P, th=th: to_px(wrap_u(corner_uv(P, th)))      # 모서리에서는 X=모서리에서의 거리, Y=반지름 방향
        y0, y1 = R_FIELD-1.2, Y_W3/math.cos(HALF)-.4
        for s in (-1, 1): twist(cv, ed, np.array([[s*4.9, y0], [s*4.9, y1]]), 1.35)
        n = 11; h = (y1-y0-3)/n
        for k in range(n):
            c = np.array([0, y0+1.5+(k+.5)*h]); cv.draw(Piece([c+np.array([[0, -h*.47], [2.7, 0], [0, h*.47], [-2.7, 0]])], gap=0, shard=0), ed)
            if k < n-1:
                for s in (-1, 1): cv.draw(Piece([ellipse(c+[s*2.55, h/2], .62, n=8)], gap=0, shard=0, kind='wire'), ed)
        # 변죽 모서리의 네 잎 꽃
        yc = (Y_FRET+H_FRET/2-Y_LIP)
        fm = lambda P, th=th: to_px(wrap_u(corner_lip_uv(P, th)))
        cv.draw([Piece([ellipse((0, yc), 1.3, n=14)], gap=.4, shard=0, kind='wire')], fm)
        for k in range(4): cv.draw(place([petal(5.4, 2.7, rng, scal=2, amp=.12, veins=1, shard=0, gap=.4)], np.array([0, yc])+unit(k*math.pi/2+math.pi/4)*1.6, k*math.pi/2-math.pi/4), fm)
        for s in (-1, 1): seg_strip(cv, fm, (s*7.6, yc-H_FRET/2-.6), (s*7.6, yc+H_FRET/2+.6), .95, rng)


def corner_uv(P, th):
    P = np.asarray(P, float); X, r = P[:, 0], P[:, 1]; t = th-X/r; return polar_to_uv(np.stack([t, r], -1))


def corner_lip_uv(P, th):
    """모서리 위 변죽: X=모서리선에서의 거리, Y=변죽을 펼친 길이."""
    P = np.asarray(P, float); X, s = P[:, 0], P[:, 1]; d = np.interp(s, LIP_S, LIP[:, 0]); r = (AP-d)/math.cos(HALF); return np.stack([(th-X/r)/TAU, VF+(1-VF)*s/S_LIP], -1)


# ───────────────────────── 들판(메달리온 양옆) ─────────────────────────
YC = (R_FIELD+Y_FIELD)/2


def half_field(inset=0.):
    """오른쪽 들판 경계 다각형(판 좌표)."""
    a1 = HALF-7.0/730; R = R_MED+3.0+inset; r0 = R_FIELD+1.0+inset; y1 = Y_FIELD-.4-inset
    c = np.array([0, YC]); th0 = math.asin(np.clip((y1-YC)/R, -1, 1)) if y1-YC < R else math.pi/2; lo = [t for t in np.linspace(th0, -math.pi/2, 200) if np.hypot(*(c+unit(t)*R)) > r0]
    arc = np.array([c+unit(t)*R for t in lo]); x0 = arc[-1, 0]; b0 = math.asin(x0/r0); ib = inset/730
    bot = np.array([[r0*math.sin(t), r0*math.cos(t)] for t in np.linspace(b0, a1-ib, 60)]); top = np.array([[y1*math.tan(a1-ib), y1], [arc[0, 0], y1]])
    return np.vstack([arc, bot, top])


def frame(cv, fm, m, rng):
    """능화창 선: 들판을 두르는 가는 자개 선. 바깥 두 귀는 안으로 굽은 능화."""
    a1 = HALF-7.0/730; ins = 2.6; r0 = R_FIELD+1.0+ins; y1 = Y_FIELD-.4-ins; ib = ins/730; R = R_MED+3.0+ins*.55; c = np.array([0, YC])
    x_top = math.sqrt(max(0, R*R-(y1-YC)**2)); t = np.linspace(-1.3, -.2, 200); q = c+np.stack([np.cos(t), np.sin(t)], -1)*R; k = np.argmin(np.abs(np.hypot(*q.T)-r0)); x_bot = q[k, 0]
    A = np.array([y1*math.tan(a1-ib), y1]); B = np.array([r0*math.sin(a1-ib), r0*math.cos(a1-ib)]); ur = np.array([math.sin(a1-ib), math.cos(a1-ib)]); s = 9.0
    top = np.stack([np.linspace(x_top+2.5, A[0]-s, 40), np.full(40, y1)], -1); al = B[0]-s; bot = np.array([[r0*math.sin(t), r0*math.cos(t)] for t in np.linspace(math.asin(al/r0), math.asin((x_bot+2.5)/r0), 40)])
    A1 = A-ur*s; B1 = B+ur*s; side = np.stack([np.linspace(A1[0], B1[0], 40), np.linspace(A1[1], B1[1], 40)], -1); inn = lambda p, q, o: bez(p, p*.45+o*.55, q*.45+o*.55, q, 14)
    oA = A-ur*s*.86-[s*.80, 0]; oB = B+ur*s*.86-[s*.86, -.6]
    path = np.vstack([top, inn(top[-1], A1, oA)[1:], side[1:], inn(B1, bot[0], oB)[1:], bot[1:]])*[m, 1]; cv.draw(stem(path, .95, .95, seg=11, rng=rng, gap=.3), fm)
    for p in (path[0], path[-1]): cv.draw(ball(p, 1.35, kind='wire', gap=.3), fm)
    for o, C in ((oA, A), (oB, B)):       # 귀에 작은 구름꽃
        d = (C-o)/np.linalg.norm(C-o); cc = (C-d*3.9)*[m, 1]; cv.draw(Piece([ellipse(cc, 1.5, n=12)], gap=.3, shard=0), fm)


def compose_half(cv, fm, m, kind, seed):
    """오른쪽 들판을 그린 뒤 m=-1 이면 좌우로 뒤집는다(대칭 구도, 낱낱의 조각은 다르다)."""
    rng = np.random.default_rng(seed); frame(cv, fm, m, rng); F = Field(half_field(5.2), rng); o = np.array([0, YC]); C = lambda pts: cr(np.array(pts, float)+o, 170)
    def st(pts, w0, w1, end=True, tip=1.35):
        q = C(pts); F.add([stem(q, w0, w1, rng=rng, taper_end=end)]+([ball(q[-1], tip)] if tip else []), q); return q
    if kind == 'A':       # 모란 + 나비
        st([(61, -31), (74, -42), (99, -46), (124, -43), (142, -28), (149, -5), (144, 17), (130, 30), (115, 32), (107, 25), (112, 19)], 1.75, 1.1)
        st([(66, -36), (63, -18), (63.5, 2), (68, 19), (79, 31), (92, 32)], 1.35, 1.0, tip=0); st([(127, -41.5), (145, -50), (161, -52), (172, -45), (171.5, -39)], 1.45, 1.1, False, 0); st([(84, -43.8), (94, -39), (100.5, -31), (101, -22)], 1.6, 1.4, False, 0)
        F.add(place(peony_side(27., rng), o+[101, -9.5], .06)); F.add(place(mum(9.0, rng), o+[163, -34])); F.add(place(bud(5.6, rng), o+[95, 31], -1.75)); F.add(place(butterfly(16.6, rng), o+[169.5, 12], .80), grow=.9); n, rm = 6, 10.5
    elif kind == 'B':     # 학 + 구름 + 모란
        st([(61, -30), (74, -42), (97, -46.5), (121, -47), (139, -40), (146, -29), (139, -20), (130, -24)], 1.75, 1.1)
        st([(66, -36), (62.5, -16), (63.5, 3), (69, 20), (81, 31), (94, 30), (99, 22)], 1.35, 1.0); st([(72, -41), (82, -39.5), (87, -30)], 1.6, 1.4, False, 0)
        F.add(place(peony_front(21.5, rng, (-.10, .12)), o+[88.5, -13])); F.add(place(crane(23.5, rng), o+[147, 7], .12, mirror=True), grow=1.)
        F.add(place(cloud(7.2, rng, .75), o+[121, 31], 0, mirror=True), grow=.6); F.add(place(cloud(7.4, rng, .72), o+[164, -46], .16), grow=.6); F.add(place(cloud(5.6, rng, .7), o+[171, 30], .1, mirror=True), grow=.6); n, rm = 6, 9.5
    else:                 # 국화당초
        st([(61, -26), (71, -39), (88, -42.5), (103, -32), (110, -12), (116, 9), (127, 25), (144, 31), (159, 23), (165, 5), (159, -13), (147, -17), (141, -9)], 1.7, 1.05)
        st([(66, -34), (62.5, -12), (64, 8), (72, 24), (84, 30)], 1.35, 1.0, tip=0); st([(104, -30.5), (118, -45), (137, -51), (154, -50), (161, -45)], 1.4, 1.0, tip=0); st([(152, 28.5), (164, 33), (176, 32)], 1.25, .95, tip=0)
        for (x, y), r, (a, b) in (((86, -15), 13.0, ((77, -42.5), (86, -29))), ((94, 20), 10.4, ((84, 30), (88, 27))), ((139, 7), 12.4, ((134, 29), (137, 19))), ((134, -35.5), 10.2, ((117, -44.5), (125, -41))), ((177, 19), 9.0, ((176, 32), (177, 28))), ((162, -35), 9.0, ((161, -45), (162, -44)))):
            q = C([a, ((a[0]+b[0])/2+1, (a[1]+b[1])/2), b]); F.add([stem(q, 1.2, 1.0, rng=rng)], q); F.add(place(mum(r, rng, 18 if r > 11 else 15), o+[x, y]))
        n, rm = 6, 6.6
    F.tendrils(n); F.leaves(rmax=rm)
    P = [p.xf(np.diag([m, 1.]), np.zeros(2)) for p in F.out]; cv.draw(P, fm); return F


def panel(cv, fm, i, font, seed):
    rng = np.random.default_rng(seed); kind = 'ABC'[i % 3]
    for m in (1, -1): compose_half(cv, fm, m, kind, seed*10+m)
    medallion(cv, fm, i, np.array([0, YC]), font, rng)


# ───────────────────────── 텍스처 출력 ─────────────────────────
SS = 2; SHIFT = 341                       # 이음새(卯·辰 사이 모서리)를 화판 가장자리에 두고, 마지막에 u=0 이 왼쪽 끝이 되도록 돌린다
def _chunk(arr, W, H, ss, mode='mean'):
    a = np.roll(arr[:, :W*ss], -SHIFT*ss, 1)
    if mode == 'near': b = a.reshape(H, ss, W, ss); n = b[:, 0, :, 0]; return np.where(n == 0, b.max((1, 3)), n).astype(np.uint8)
    return a.reshape(H, ss, W, ss).astype(np.uint16).sum((1, 3)).astype(np.float32)/(255*ss*ss)


def draw_strip(font_path, only=None, seed=11):
    from fontTools.ttLib import TTFont
    font = TTFont(font_path); w, h = W*SS, H*SS; to_px = lambda uv: np.stack([uv[:, 0]*w+SHIFT*SS, (1-uv[:, 1])*h], -1)
    cv = Canvas(w, h, None, seed, dup=w); rng = np.random.default_rng(seed); bands(cv, to_px, rng); divider(cv, to_px, rng)
    for i in (range(12) if only is None else only):
        th = panel_angle(i); fm = lambda P, th=th: to_px(wrap_u(panel_to_uv(P, th))); panel(cv, fm, i, font, 100+i); print('   판', ORDER[i], cv.n, flush=True)
    return cv


def make_rim(font_path, *paths):
    """[pearl, glow, wire(중간물)] 저장."""
    from PIL import Image
    cv = draw_strip(font_path); f = lambda k, m='mean': _chunk(cv.buf[k], W, H, SS, m)
    P, E, B, Gl = f('pearl'), f('eng'), f('wire'), f('glow'); G = f('g', 'near'); u8 = lambda a: np.clip(np.rint(a*255), 0, 255).astype(np.uint8)
    G = np.where(P > 0, G, 0); Image.fromarray(np.stack([u8(P), G, 255-u8(E*P)], -1)).save(paths[0], compress_level=6)      # B: 매끈한 자개 1, 새김선·금 0
    Image.fromarray(u8(Gl)).save(paths[1], compress_level=6); Image.fromarray(u8(B)).save(paths[2], compress_level=6)


ART = [W, H, SS, SHIFT, VF, D_LIP, Z_FIELD, Z_CREST, B_HEX, Y_FRET, lip_profile, panel_to_uv, polar_to_uv, panel_angle, Field, medallion, ring_line, wire_ring, twist, seg_strip, hex_band, FRET, fret_band, vine_band, edge_x, bands, twist_polar, wrap_u, divider, corner_uv, corner_lip_uv, half_field, frame, compose_half, panel, _chunk, draw_strip, make_rim]      # 그림이 달라지는 코드(캐시 열쇠)


# ───────────────────────── 재질 지도(노멀·ORM·색) ─────────────────────────
NRM_K = 2.5        # 노멀을 이만큼 과장해 저장한다(8비트 계단 방지). 재질의 nrm_strength = 1/NRM_K
def mm_per_px():
    """행마다 (가로, 세로) 1픽셀의 실제 길이(mm)."""
    v = 1-(np.arange(H)+.5)/H; Rl = Y_LIP*1.0116; r = np.where(v < VF, RI+v/VF*(Rl-RI), (AP-np.interp((v-VF)/(1-VF)*S_LIP, LIP_S, LIP[:, 0]))*1.0116); return (TAU*r/W).astype(np.float32), np.where(v < VF, (Rl-RI)/(VF*H), S_LIP/((1-VF)*H)).astype(np.float32)


def make_rim_maps(src_pearl, src_wire, *paths):
    """[nrm, orm, col] — 자개와 옻칠의 아주 작은 단차, 조각마다 다른 기울기, 붓자국 없이 고른 옻칠의 미세한 귤껍질, 실금 같은 흠집."""
    import kit as K
    from PIL import Image
    from scipy.ndimage import gaussian_filter, distance_transform_edt as edt
    P = np.asarray(Image.open(src_pearl)).astype(np.float32)/255; m, g, e = P[..., 0], P[..., 1], 1-P[..., 2]; w = np.asarray(Image.open(src_wire)).astype(np.float32)/255; mx, my = mm_per_px(); mx = mx[:, None]; my = my[:, None]
    gx = lambda h: (np.roll(h, -1, 1)-np.roll(h, 1, 1))/(2*mx)
    def gy(h): a = np.pad(h, ((1, 1), (0, 0)), 'edge'); return (a[:-2]-a[2:])/(2*my)
    sm = lambda a, s: gaussian_filter(a, (s/float(my.mean()), s/float(mx.mean())), mode=('nearest', 'wrap'))
    d = edt(w > .5, sampling=(float(my.mean()), float(mx.mean()))).astype(np.float32); hw = .42*np.sqrt(np.clip(1-(1-np.clip(d/.72, 0, 1))**2, 0, 1)); hw = sm(hw, .10)
    h = .034*sm(m, .14)-.026*sm(e*m, .08)+hw; sx, sy = gx(h), gy(h)
    # 조각 기울기: 난수값마다 다른 방향으로 1~2도 누운 자개 → 등불에 조각별로 번쩍인다
    fr = lambda x: x-np.floor(x); a = TAU*fr(g*61.7+.3); k = (.010+.030*fr(g*151.3+.11))*m; sx += k*np.cos(a); sy += k*np.sin(a)
    rng = np.random.default_rng(5); L_ = float(mx.mean()*W)
    for wl, rms, sd in ((11., .0036, 1), (4.2, .0030, 2)):       # 귤껍질
        f = K.perlin(H, W, int(round(float(my.mean())*H/wl)), int(round(L_/wl)), sd).astype(np.float32)+.5*K.perlin(H, W, int(round(float(my.mean())*H/wl*2.1)), int(round(L_/wl*2.1)), sd+7).astype(np.float32); x, y = gx(f), gy(f); s = rms/np.sqrt((x*x+y*y).mean()); sx += x*s; sy += y*s
    # 실 흠집
    sf = cairo.ImageSurface(cairo.FORMAT_A8, W, H); c = cairo.Context(sf); c.set_line_cap(cairo.LINE_CAP_ROUND)
    for i in range(620):
        x, y = rng.random()*W, rng.random()*H; an = rng.random()*TAU; l = rng.uniform(6, 46); q = curl((0, 0), an, l, rng.normal(0, .02), rng.normal(0, .02), 14)/[float(mx.mean()), float(my.mean())]+[x, y]
        for o in (0, W, -W): c.new_path(); Canvas._path(c, [q+[o, 0]], False); c.set_source_rgba(0, 0, 0, rng.uniform(.12, .55)**1.4); c.set_line_width(.75); c.stroke()
    sc = np.ndarray((H, sf.get_stride()), np.uint8, sf.get_data())[:, :W].astype(np.float32)/255; sx += gx(sc)*-.004; sy += gy(sc)*-.004
    n = np.stack([-sx*NRM_K, -sy*NRM_K, np.ones_like(sx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); K.save_png(paths[0], n*.5+.5); del n
    # ORM
    sm1 = K.fbm(H, W, 3, 60, 5, seed=3).astype(np.float32); sm2 = K.fbm(H, W, 10, 180, 4, seed=8).astype(np.float32); lac = .105+.05*np.clip(sm1*.9+.25, 0, 1)+.03*np.clip(sm2, 0, 1)+.16*sc
    pr = .17+.13*fr(g*37.9+.2)+.32*e; rough = lac*(1-m)+pr*m; rough = rough*(1-w)+(.30+.14*np.clip(sm2+.3, 0, 1))*w; ao = 1-.38*np.clip(sm(w, .55)-w, 0, 1)-.10*np.clip(sm(m, .35)-m, 0, 1)
    K.save_png(paths[1], K.orm(ao, rough, w), dither=False)
    # 색: 먹빛 옻칠(붉은 갈색이 비침) + 마루에서 살짝 드러난 주칠 + 자개 대체색 + 황동
    v = 1-(np.arange(H)+.5)/H; s = (v-VF)/(1-VF)*S_LIP; crest = np.exp(-((s-26.)/4.2)**2)+.55*np.exp(-((s-39.)/5.)**2)*0; wear = crest[:, None]*np.clip(sm1*1.6+sm2*1.3-.05, 0, 1)**1.3
    base = np.array([.0175, .0112, .0088], np.float32)*(1+.35*sm1[..., None]+.12*sm2[..., None]); base = base*(1-.42*wear[..., None])+np.array([.085, .016, .0085], np.float32)*.42*wear[..., None]
    # 자개 색은 넣지 않는다(런타임이 pearl 지도로 박막 자개를 입힌다). 압축이 잘 되고 가장자리도 깨끗하다
    br = np.array([.620, .375, .118], np.float32)*(.86+.22*sm2[..., None]); wg = np.clip(sm(w, .12)*1.6, 0, 1)[..., None]; c = base*(1-wg)+br*wg; K.save_png(paths[2], K.to_srgb(c))
