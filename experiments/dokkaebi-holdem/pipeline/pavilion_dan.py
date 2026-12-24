"""월하정 — 단청(丹靑) 트림시트. 모로단청/금모로: 머리초(연화·항아리·석류동·휘), 긋기, 부리초(연화·태평화), 익공·화반·낙양.
cairo 로 2배(4096²) 크기로 긋고 줄여서 자로 댄 듯한 선을 얻은 뒤, numpy 로 나뭇결·갈라짐·박락을 입힌다."""
import math
import numpy as np
import cairo
import kit as K
import pavilion_geo as G

SIZE = 2048; SS = 2; TAU = 2*math.pi

# ── 안료 (sRGB) : 빛넣기 3단(초빛 → 이빛 → 삼빛)
BUN, MUK = '#e9e2d0', '#1a1614'
NOE, NOE_L, HAYEOP = '#3f7f6b', '#5b9a83', '#1f4d3f'
GR = ('#97cba2', '#459470', '#1a5140')      # 양록 → 녹 → 하엽
BL = ('#98c4df', '#3c79b0', '#1a376f')      # 연삼청 → 삼청 → 군청
RD = ('#ee9f7e', '#cb452a', '#74201b')      # 육색 → 주홍 → 다자
YL = ('#f1d383', '#d89c36', '#8a481d')      # 연황 → 석황 → 밀타
SG = ('#cc8a72', '#93402e', '#4c1c17')      # 석간주 3단
OR = ('#f4bd80', '#dc7331', '#92361c')      # 장단 3단
SEOK = '#6e2a1d'

# ── 구획 (x, y, w, h) — 왼쪽 위 원점, 최종 픽셀
REG = {
    'CB': (8, 8, 1180, 272), 'DB': (8, 296, 1180, 330), 'UB': (8, 642, 1180, 200),
    'DR': (1204, 8, 836, 170), 'JY': (1204, 194, 836, 116), 'CN': (1204, 326, 836, 230),
    'RAF': (1204, 572, 440, 256), 'BYS': (1660, 572, 380, 112), 'BYE': (1660, 700, 130, 150), 'CNE': (1806, 700, 234, 142),
    'MID': (0, 858, 2048, 200), 'MID2': (0, 1074, 2048, 100), 'PLANK': (0, 1190, 2048, 170),
    'IK1': (8, 1376, 640, 352), 'IK2': (8, 1744, 560, 268), 'HWB': (664, 1376, 540, 300),
    'NAK': (1220, 1376, 820, 660), 'R0': (664, 1692, 176, 176), 'R1': (850, 1692, 176, 176), 'R2': (1036, 1692, 176, 176),
    'SODO': (584, 1884, 150, 150), 'SW': (744, 1884, 468, 152),
}
SWATCH = ['SEOK', 'NOE', 'HAY', 'RED', 'WHT', 'BLU', 'YEL', 'INK']   # SW 구획을 4x2 로 나눈 단색 칩
SW_COL = dict(SEOK=SEOK, NOE=NOE, HAY=HAYEOP, RED='#b8432a', WHT='#d9d1bd', BLU='#2f5f97', YEL='#cf9a3b', INK='#221c19')


def uvr(name):
    """구획 → UV (u0, v0, u1, v1); v0 이 아래."""
    x, y, w, h = REG[name]; return x/SIZE, 1-(y+h)/SIZE, (x+w)/SIZE, 1-y/SIZE


def swuv(name, k=0.0):
    """단색 칩 한가운데 UV."""
    i = SWATCH.index(name); x, y, w, h = REG['SW']; cw, ch = w/4, h/2; return (x+(i % 4+.5)*cw)/SIZE, 1-(y+(i//4+.5)*ch)/SIZE


def swrect(name, m=.18):
    i = SWATCH.index(name); x, y, w, h = REG['SW']; cw, ch = w/4, h/2; a, b = x+(i % 4)*cw, y+(i//4)*ch
    return (a+m*cw)/SIZE, 1-(b+(1-m)*ch)/SIZE, (a+(1-m)*cw)/SIZE, 1-(b+m*ch)/SIZE


# ───────────────────────── 붓 도구 ─────────────────────────
def src(c, h, a=1.0): c.set_source_rgba(*K.hexc(h), a)
def fill(c, h): src(c, h); c.fill()
def fillp(c, h): src(c, h); c.fill_preserve()
def line(c, h, w): src(c, h); c.set_line_width(w); c.stroke()
def linep(c, h, w): src(c, h); c.set_line_width(w); c.stroke_preserve()


def poly(c, p):
    c.move_to(*p[0])
    for q in p[1:]: c.line_to(*q)
    c.close_path()


def petal_path(c, L, W, tip=.10, belly=.62):
    """뿌리가 원점, +x 로 뻗는 연꽃잎(끝이 뾰족한 파꽃형)."""
    c.move_to(0, 0); c.curve_to(L*.10, -W*.85, L*(belly-.12), -W*1.28, L*.84, -W*.62); c.curve_to(L*.91, -W*.40, L*.95, -W*.16, L*(1+tip), 0)
    c.curve_to(L*.95, W*.16, L*.91, W*.40, L*.84, W*.62); c.curve_to(L*(belly-.12), W*1.28, L*.10, W*.85, 0, 0); c.close_path()


def petal(c, x, y, a, L, W, cols, white=3.2, ink=1.8, ks=(.93, .78, .52), vein=True):
    c.save(); c.translate(x, y); c.rotate(a); petal_path(c, L, W); linep(c, MUK, ink*2); fill(c, BUN)
    for k, h in zip(ks, cols): petal_path(c, L*k-white*.4, W*k-white*.55); fill(c, h)
    if vein: c.move_to(L*.30, 0); c.line_to(L*.62, 0); c.set_line_cap(cairo.LINE_CAP_ROUND); line(c, BUN, white*.62)
    c.restore()


def disc(c, x, y, rs):
    """[(r, 색)…] 큰 것부터."""
    for r, h in rs: c.new_sub_path(); c.arc(x, y, r, 0, TAU); fill(c, h)


def rosette(c, x, y, R, n=8, front=RD, back=GR, core=YL, rot=0., wf=.36, ring=True, white=3.2, ink=1.8, seeds=6):
    """온연화: 뒷잎 n 장 + 앞잎 n 장 + 자방(씨방)."""
    if back:
        for i in range(n): petal(c, x, y, rot+(i+.5)*TAU/n, R*.985, R*wf*.92, back, white, ink, vein=False)
    for i in range(n): petal(c, x, y, rot+i*TAU/n, R*.90, R*wf*.90, front, white, ink)
    r = R*.30; disc(c, x, y, [(r+ink+white*.8, MUK), (r+white*.8, BUN), (r, core[1]), (r*.80, core[0]), (r*.58, GR[2])])
    if ring:
        for i in range(seeds): a = rot+i*TAU/seeds; disc(c, x+r*.36*math.cos(a), y+r*.36*math.sin(a), [(r*.13, BUN)])
        disc(c, x, y, [(r*.15, core[0])])


def juhwa(c, x, y, R, n=6, cols=BL, core=RD, rot=0., white=2.8, ink=1.6):
    """주화: 둥근 꽃잎의 돌림꽃(반으로 잘라 가장자리에 앉힌다)."""
    rr = R*math.sin(math.pi/n)*1.08; d = R-rr
    for h, k in ((MUK, ink*2), (BUN, 0)):
        for i in range(n): a = rot+i*TAU/n; disc(c, x+d*math.cos(a), y+d*math.sin(a), [(rr+k/2, h)])
    for f, h in ((.86, cols[0]), (.66, cols[1]), (.40, cols[2])):
        for i in range(n): a = rot+i*TAU/n; dd = d*(.94+.06*f); disc(c, x+dd*math.cos(a), y+dd*math.sin(a), [(rr*f, h)])
    r = R*.40; disc(c, x, y, [(r+ink, MUK), (r, BUN), (r-white, core[0]), (r*.70, core[1]), (r*.42, core[2]), (r*.18, BUN)])


def seokryu(c, x, y, r, cols=RD, leaf=GR, white=3.2, ink=1.8):
    """석류동: +x 로 끝이 벌어진 석류. 뿌리는 연잎 받침, 끝은 세 갈래 꼭지."""
    c.save(); c.translate(x, y); c.scale(r, r); q = 1/r
    def onion(k):
        c.move_to(-1.0*k, 0); c.curve_to(-1.0*k, -.78*k, -.18*k, -1.12*k, .42*k, -.72*k); c.curve_to(.80*k, -.46*k, .92*k, -.16*k, 1.42*k, 0)
        c.curve_to(.92*k, .16*k, .80*k, .46*k, .42*k, .72*k); c.curve_to(-.18*k, 1.12*k, -1.0*k, .78*k, -1.0*k, 0); c.close_path()
    # 꼭지 세 갈래
    for a, l in ((-.55, .62), (.55, .62), (0, .82)):
        c.save(); c.translate(1.02, 0); c.rotate(a); petal_path(c, l, .20); linep(c, MUK, ink*2*q); fill(c, BUN); petal_path(c, l*.84, .15); fill(c, YL[1]); petal_path(c, l*.5, .09); fill(c, YL[2]); c.restore()
    onion(1.0); linep(c, MUK, ink*2*q); fill(c, BUN); onion(1-white*q*1.0); fill(c, cols[0]); onion(.78); fill(c, cols[1]); onion(.56); fill(c, cols[2])
    # 씨앗 그물
    c.save(); onion(.50); c.clip()
    for i in range(-3, 4):
        for j in range(-3, 4): disc(c, (i+.5*(j % 2))*.20, j*.17, [(.058, YL[0])])
    c.restore()
    # 연잎 받침
    for a in (2.42, -2.42, math.pi):
        c.save(); c.translate(-.62, 0); c.rotate(a if a == math.pi else a*.92); petal_path(c, .78 if a != math.pi else .55, .27); linep(c, MUK, ink*2*q); fill(c, BUN)
        petal_path(c, .68 if a != math.pi else .46, .21); fill(c, leaf[0]); petal_path(c, .52 if a != math.pi else .34, .15); fill(c, leaf[1]); petal_path(c, .34 if a != math.pi else .2, .09); fill(c, leaf[2]); c.restore()
    c.restore()


def gop(c, x, y, r, a0=0., cw=1, cols=GR, white=2.8, ink=1.6, turns=1.35):
    """곱팽이: 말린 잎. 겹동그라미 빛넣기 + 먹 소용돌이."""
    disc(c, x, y, [(r+ink, MUK), (r, BUN), (r-white, cols[0]), (r*.70, cols[1]), (r*.40, cols[2])])
    t = np.linspace(0, turns*TAU, 40); rr = r*(.92-.80*t/t[-1]); c.move_to(x+rr[0]*math.cos(a0), y+rr[0]*math.sin(a0))
    for i in range(1, 40): c.line_to(x+rr[i]*math.cos(a0+cw*t[i]), y+rr[i]*math.sin(a0+cw*t[i]))
    c.set_line_cap(cairo.LINE_CAP_ROUND); line(c, BUN, white*.75)


def wave(t, edge=.80, p=1.55):
    """휘의 앞선: t -1..1 (0=가운데 뾰족 봉, ±1=가장자리 반봉), 값 0..1."""
    s = np.abs(np.asarray(t, float)); a = np.clip(1-s/.5, 0, 1)**p; b = edge*np.clip((s-.5)/.5, 0, 1)**p; return np.where(s < .5, a, b)


def scallop(t, edge=1.0):
    """인휘: 비늘처럼 둥근 봉."""
    s = np.abs(np.asarray(t, float)); u = np.where(s < .5, s/.5, (1-s)/.5); return np.sqrt(np.clip(1-u*u, 0, 1))*np.where(s < .5, 1, edge)


def left_of(c, x, h, A, f, y0=0., y1=None):
    """x 를 봉우리로 하는 물결 앞선의 왼쪽 전부."""
    y1 = h if y1 is None else y1; y = np.linspace(y0, y1, 121); t = (y-y0)/(y1-y0)*2-1; X = x-A*(1-f(t)); c.move_to(-40, y0)
    for a, b in zip(X, y): c.line_to(a, b)
    c.line_to(-40, y1); c.close_path()


def hwi(c, x1, h, A, seq, bw, f=wave, y0=0., y1=None, white=3.6, ink=2.4):
    """휘: x1(가장 바깥 봉우리)에서 왼쪽으로 색띠를 겹쳐 내린다. 색띠마다 분선·먹선·3단 빛."""
    x = x1
    left_of(c, x+white+ink, h, A, f, y0, y1); fill(c, MUK)
    for cols in seq:
        left_of(c, x+white, h, A, f, y0, y1); fill(c, BUN)
        left_of(c, x, h, A, f, y0, y1); fill(c, cols[0])
        left_of(c, x-bw*.20, h, A, f, y0, y1); fill(c, cols[1])
        left_of(c, x-bw*.52, h, A, f, y0, y1); fill(c, cols[2])
        x -= bw
        left_of(c, x+white+ink, h, A, f, y0, y1); fill(c, MUK)
    left_of(c, x+white, h, A, f, y0, y1); fill(c, BUN); return x


def sil(c, x, h, A, f, y0, y1, k=1.0, seq=None):
    """오색실: 휘 안쪽 앞선을 따라 가는 줄을 나란히 긋는다. 안쪽 x 를 돌려준다."""
    for w, col in seq or [(5, SG[2]), (3, BUN), (6, YL[1]), (3, YL[2]), (3, BUN), (7, RD[1]), (3, BUN), (6, GR[1]), (3, BUN), (2.4, MUK)]:
        left_of(c, x, h, A, f, y0, y1); fill(c, col); x -= w*k*1.35
    return x


def bars(c, x, h, seq, y0=0.):
    """직휘: 세로 색띠 [(폭, 색)…]."""
    for w, col in seq: c.rectangle(x, y0, w+.6, h); fill(c, col); x += w
    return x


def jikhwi(c, h, x=0., s=1.0):
    q = [(9, MUK), (4, BUN)]+[(8, k) for k in RD[::-1]]+[(4, BUN), (3, MUK)]+[(7, k) for k in YL]+[(3, MUK), (4, BUN)]+[(8, k) for k in GR]+[(4, BUN), (3, MUK)]
    return bars(c, x, h, [(a*s, b) for a, b in q])


def edges(c, w, h, k=1.0, top=True, bot=True, x0=-20):
    """긋기: 부재 가장자리를 따라 하엽 띠·분선·먹선, 안쪽 실선 한 줄. 줄 자리는 k/h 로 정해지므로 맞닿는 구획끼리 이 비가 같아야 이음매에서 줄이 어긋나지 않는다(넓은 띠 .0037, 장여 .0050)."""
    for on, y, s in ((top, 0, 1), (bot, h, -1)):
        if not on: continue
        def bar(a, b, col): c.rectangle(x0, min(y+s*a*k, y+s*b*k), w+60, (b-a)*k); fill(c, col)
        bar(-20, 11, HAYEOP); bar(11, 15, BUN); bar(15, 18, MUK)


def inner_rule(c, w, h, k=1.0, x0=-20):
    for y, s in ((0, 1), (h, -1)):
        for a, b, col in ((29, 31, MUK), (31, 33.6, BUN)): c.rectangle(x0, min(y+s*a*k, y+s*b*k), w+60, (b-a)*k); fill(c, col)


# ───────────────────────── 구획별 그림 ─────────────────────────
def paint_meoricho(c, w, h, big=False, k=1.0, seq=None, f=wave, front=RD, back=GR, half=BL, under=False):
    """연화머리초: 직휘 → 온연화 → (반주화) → 석류동 → 휘 5단 → 뇌록 바탕. 왼쪽이 기둥."""
    m = 16*k; H = h-2*m; C = h/2; c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); inner_rule(c, w, h, k)
    seq = seq or [GR, RD, BL, YL, SG]
    A = H*.50; bw = H*(.34 if big else .36); x1 = w-H*.30
    x = hwi(c, x1, h, A, seq, bw, f, m, h-m)
    x = sil(c, x-1, h, A, f, m, h-m, k)
    # 연화 바탕: 군청 밤빛 + 초록 넝쿨
    left_of(c, x, h, A, f, m, h-m); fill(c, BL[2]); xe = x
    x0 = jikhwi_w(k)
    R = H*.485; cx = x0+R*1.04; gap = xe-(cx+R)   # 연꽃 끝에서 실까지 남는 길이
    q = min(R*.60, gap/3.35); sx_ = cx+R*.93+q*1.05
    # 석류동을 받치는 반주화와 곱팽이: 위아래 가장자리에 물린다
    for y in (m, h-m):
        juhwa(c, cx+R*1.22+q*.55, y, R*.50, 8, half, YL, white=3.0*k, ink=1.8*k)
        s_ = 1 if y < C else -1
        gop(c, cx+R*1.22+q*.55+R*.72, y+s_*R*.17, R*.24, 0, s_, GR, 2.6*k, 1.6*k)
    for sx, sy, a in ((-1, -1, .6), (-1, 1, -.6), (1, -1, 2.5), (1, 1, -2.5)):
        gop(c, cx+sx*R*.86, C+sy*R*.90, R*.27, a, -sx*sy, GR, 2.6*k, 1.6*k)
    # 석류 끝에 달린 보주 두 알
    for i, (r_, cc) in enumerate(((.17, YL), (.115, RD))): disc(c, sx_+q*(2.10+i*.62), C, [(R*r_+2*k, MUK), (R*r_, BUN), (R*r_-3*k, cc[0]), (R*r_*.62, cc[1]), (R*r_*.30, cc[2])])
    seokryu(c, sx_, C, q, front, GR, 3.2*k, 1.8*k)
    rosette(c, cx, C, R, 8, front, back, YL, 0., .36, True, 3.4*k, 1.9*k)
    c.rectangle(-20, -20, x0+20, h+40); fill(c, NOE); jikhwi(c, h, 0, k)
    edges(c, w, h, k)


def jikhwi_w(k=1.0): return (9+4+24+4+3+21+3+4+24+4+3)*k


def paint_under(c, w, h):
    """부재 밑면: 연화 대신 주화 반쪽을 맞물린 인휘 머리초."""
    k = .74; m = 14*k; H = h-2*m; c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); inner_rule(c, w, h, k)
    A = H*.42; bw = H*.44; x = hwi(c, w-H*.34, h, A, [GR, YL, RD, BL, GR], bw, scallop, m, h-m); x = sil(c, x-1, h, A, scallop, m, h-m, .6)
    left_of(c, x, h, A, scallop, m, h-m); fill(c, SG[2]); x0 = jikhwi_w(k); R = H*.50
    for i in range(3):
        juhwa(c, x0+R*(.95+2.0*i), h/2, R*.92, 8, BL if i % 2 else RD, YL if i % 2 else GR, white=3*k, ink=1.8*k)
        for y in (m, h-m): gop(c, x0+R*(1.95+2.0*i), y+(-1 if y > h/2 else 1)*R*.24, R*.26, 0, 1, GR, 2.4*k, 1.5*k)
    c.rectangle(-20, -20, x0+20, h+40); fill(c, NOE); jikhwi(c, h, 0, k); edges(c, w, h, k)


def paint_dori(c, w, h):
    """도리: 둥근 부재. 반연화를 위아래로 물린 머리초."""
    k = .63; m = 14*k; H = h-2*m; c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); inner_rule(c, w, h, k)
    A = H*.55; bw = H*.44; x = hwi(c, w-H*.4, h, A, [BL, OR, GR, RD, YL], bw, wave, m, h-m, 3, 2); x = sil(c, x-1, h, A, wave, m, h-m, .62)
    left_of(c, x, h, A, wave, m, h-m); fill(c, HAYEOP); x0 = jikhwi_w(k); R = H*.48
    for y in (m, h-m): juhwa(c, x0+R*2.55, y, R*.52, 8, RD, YL, white=2.3, ink=1.4); gop(c, x0+R*3.32, y+(1 if y < h/2 else -1)*R*.16, R*.24, 0, 1, GR, 2, 1.3)
    seokryu(c, x0+R*2.62, h/2, R*.50, RD, BL, 2.6, 1.5); rosette(c, x0+R*1.05, h/2, R, 8, OR, BL, GR, 0, .36, True, 2.6, 1.5)
    c.rectangle(-20, -20, x0+20, h+40); fill(c, NOE); jikhwi(c, h, 0, k); edges(c, w, h, k)


def paint_jang(c, w, h):
    """장여: 낮은 부재. 휘와 반주화만."""
    k = .58; m = 11*k; H = h-2*m; c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); inner_rule(c, w, h, k)
    A = H*.60; bw = H*.56; x = hwi(c, w-H*.7, h, A, [GR, RD, YL, BL, SG], bw, scallop, m, h-m, 2.6, 1.8); x = sil(c, x-1, h, A, scallop, m, h-m, .45)
    left_of(c, x, h, A, scallop, m, h-m); fill(c, BL[2]); x0 = jikhwi_w(k); R = H*.5
    for i in range(4): juhwa(c, x0+R*(1.0+1.95*i), h/2, R*.96, 6, [RD, GR, OR, GR][i], YL, white=2.2, ink=1.4)
    c.rectangle(-20, -20, x0+20, h+40); fill(c, NOE); jikhwi(c, h, 0, k); edges(c, w, h, k)


def paint_chunyeo(c, w, h):
    """추녀 옆면: 왼쪽이 바깥 끝."""
    k = .86; m = 14*k; H = h-2*m; c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); inner_rule(c, w, h, k)
    A = H*.5; bw = H*.36; x = hwi(c, w-H*.3, h, A, [BL, YL, RD, GR], bw, wave, m, h-m); x = sil(c, x-1, h, A, wave, m, h-m, .72)
    left_of(c, x, h, A, wave, m, h-m); fill(c, RD[2]); x0 = jikhwi_w(k); R = H*.47
    for y in (m, h-m): juhwa(c, x0+R*2.4, y, R*.5, 8, GR, YL, white=2.8, ink=1.7)
    seokryu(c, x0+R*2.45, h/2, R*.44, BL, GR, 3, 1.7); rosette(c, x0+R*1.06, h/2, R, 8, BL, GR, YL, 0, .36, True, 3, 1.7)
    c.rectangle(-20, -20, x0+20, h+40); fill(c, NOE); jikhwi(c, h, 0, k); edges(c, w, h, k)


def paint_mid(c, w, h, k):
    c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); inner_rule(c, w, h, k); edges(c, w, h, k)


def paint_plank(c, w, h):
    """개판·서까래 몸통의 뇌록 바탕."""
    c.rectangle(-20, -20, w+40, h+40); fill(c, NOE)


def paint_rafter(c, w, h):
    """서까래 머리초: u=길이(왼쪽이 마구리), v=둘레. 둘레로 네 번 되풀이."""
    c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); n = 3; q = h/n
    A = 34; bw = 34
    for i in range(n):
        c.save(); c.rectangle(-20, i*q-.5, w+40, q+1); c.clip(); c.translate(0, i*q); x = hwi(c, w-70, q, A, [GR, YL, RD, BL], bw, wave, 0, q, 2.8, 2.0)
        left_of(c, x, q, A, wave, 0, q); fill(c, HAYEOP); c.restore()
    for i in range(n):
        juhwa(c, 62+42, (i+.5)*q, 36, 6, RD, YL, white=2.4, ink=1.5); seokryu(c, 62+42+58, (i+.5)*q, 17, OR, GR, 2.2, 1.4)
    for i in range(n+1): gop(c, 62+50, i*q, 13, 0, 1, GR, 2, 1.3)
    x = bars(c, 0, h, [(8, MUK), (3.5, BUN), (7, OR[2]), (7, OR[1]), (7, OR[0]), (3, BUN), (2.4, MUK), (6, GR[0]), (6, GR[1]), (6, GR[2]), (3, BUN), (2.4, MUK)])


def paint_bu_side(c, w, h):
    """부연 옆면: 왼쪽이 끝."""
    c.rectangle(-20, -20, w+40, h+40); fill(c, NOE); A = h*.42; bw = 30
    x = hwi(c, w-70, h, A, [BL, OR, GR], bw, scallop, 6, h-6, 2.8, 2.0); left_of(c, x, h, A, scallop, 6, h-6); fill(c, RD[2])
    juhwa(c, 60+h*.34, h/2, h*.38, 6, GR, YL, white=2.4, ink=1.5)
    bars(c, 0, h, [(7, MUK), (3.5, BUN), (6, RD[2]), (6, RD[1]), (6, RD[0]), (3, BUN), (2.4, MUK), (6, YL[1]), (3, BUN), (2.4, MUK)])
    for y, s in ((0, 1), (h, -1)):
        for a, b, col in ((-20, 6, HAYEOP), (6, 9, BUN), (9, 11, MUK)): c.rectangle(-20, min(y+s*a, y+s*b), w+60, b-a); fill(c, col)


def paint_bu_end(c, w, h):
    """부연 부리초: 네모 테 안의 소슬매화점."""
    c.rectangle(-20, -20, w+40, h+40); fill(c, HAYEOP)
    for d, col in ((7, BUN), (11, MUK), (14, GR[1]), (22, GR[0]), (26, MUK), (28, SG[1])): c.rectangle(d, d, w-2*d, h-2*d); fill(c, col)
    cx, cy = w/2, h/2
    for sx in (-1, 1):
        for sy in (-1, 1): disc(c, cx+sx*(w/2-30), cy+sy*(h/2-30), [(17, MUK), (15.4, BUN), (12, BL[1]), (7, BL[2])])
    for i in range(4): petal(c, cx, cy, i*TAU/4, 40, 17, YL if i % 2 else RD, 2.6, 1.6, vein=False)
    disc(c, cx, cy, [(12.5, MUK), (11, BUN), (7.6, RD[1]), (3.4, YL[0])])


def paint_round(c, w, h, kind):
    """서까래 부리초(마구리 둥근 그림). 0 연화, 1 태평화, 2 여섯잎 연화."""
    cx, cy, R = w/2, h/2, w/2; c.rectangle(-20, -20, w+40, h+40); fill(c, HAYEOP)
    disc(c, cx, cy, [(R, MUK), (R-4, HAYEOP), (R-10, BUN), (R-15, MUK), (R-17.5, (BL, RD, GR)[kind][1]), (R-26, (BL, RD, GR)[kind][0] if kind != 1 else OR[0]), (R-29, MUK), (R-31, (GR[2], BL[2], RD[2])[kind])])
    r = R-33
    if kind == 0: rosette(c, cx, cy, r, 8, RD, None, YL, TAU/16, .37, True, 3, 1.7, 6)
    elif kind == 1:
        # 태평화: 네 갈래로 마주 도는 꽃 — 겹동그라미 네 개와 가운데 꽃
        for i in range(4): a = (i+.5)*TAU/4; d = r*.52; disc(c, cx+d*math.cos(a), cy+d*math.sin(a), [(r*.47, MUK), (r*.445, BUN), (r*.38, GR[0]), (r*.29, GR[1]), (r*.17, GR[2]), (r*.07, BUN)])
        for i in range(4): petal(c, cx, cy, i*TAU/4, r*.92, r*.20, OR, 2.6, 1.5, vein=False)
        disc(c, cx, cy, [(r*.23, MUK), (r*.21, BUN), (r*.15, RD[1]), (r*.07, YL[0])])
    else: rosette(c, cx, cy, r, 6, YL, RD, BL, TAU/12, .46, True, 3, 1.7, 5)


def paint_chu_end(c, w, h):
    """추녀·사래 끝면: 귀면 대신 큰 태평화 하나와 곱팽이."""
    c.rectangle(-20, -20, w+40, h+40); fill(c, HAYEOP)
    for d, col in ((6, BUN), (10, MUK), (13, YL[1]), (20, YL[0]), (24, MUK), (26, BL[2])): c.rectangle(d, d, w-2*d, h-2*d); fill(c, col)
    for sx in (-1, 1):
        for sy in (-1, 1): gop(c, w/2+sx*(w/2-44), h/2+sy*(h/2-42), 16, 0, sx*sy, GR, 2.4, 1.5)
    rosette(c, w/2, h/2, h*.36, 8, RD, YL, GR, 0, .36, True, 2.8, 1.6)


def shape_map(name, w, h, pts_bb):
    """조각 윤곽(m) → 구획 픽셀 변환. 비율 유지, 가운데 맞춤. (배율 px/m, ox, oy)"""
    x0, y0, x1, y1 = pts_bb; s = min((w-12)/(x1-x0), (h-12)/(y1-y0)); return s, w/2-(x0+x1)/2*s, h/2+(y0+y1)/2*s


SHAPES = {'IK1': G.IKG1, 'IK2': G.IKG2, 'HWB': G.HWABAN, 'NAK': G.NAKYANG}


def shape_uv(name, P):
    """조각 윤곽 좌표(m) → UV."""
    x, y, w, h = REG[name]; s, ox, oy = shape_map(name, w, h, G.bbox(SHAPES[name])); P = np.asarray(P)
    return np.stack([(x+ox+P[:, 0]*s)/SIZE, 1-(y+oy-P[:, 1]*s)/SIZE], -1)


def contour(c, pts, bands, holes=(), base=NOE):
    """윤곽을 따라 안쪽으로 겹겹이 색띠(빛넣기)를 두른다. bands: [(가장자리에서의 깊이 px, 색)…] 깊은 것부터 그린다."""
    c.save(); c.set_fill_rule(cairo.FILL_RULE_EVEN_ODD); poly(c, pts)
    for q in holes: poly(c, q)
    c.set_line_join(cairo.LINE_JOIN_ROUND); fillp(c, base); linep(c, bands[-1][1], 14); p = c.copy_path(); c.clip()
    for d, h in sorted(bands, key=lambda b: -b[0]): c.append_path(p); line(c, h, 2*d)
    return c


def paint_ikgong(c, w, h, name, front=RD):
    P = SHAPES[name]; s, ox, oy = shape_map(name, w, h, G.bbox(P)); Q = np.stack([ox+P[:, 0]*s, oy-P[:, 1]*s], -1); c.rectangle(-20, -20, w+40, h+40); fill(c, HAYEOP)
    contour(c, Q, [(30, MUK), (28.4, GR[2]), (22, GR[1]), (14, GR[0]), (8, MUK), (6, BUN)], base=NOE)
    X = lambda x: ox+x/100*s; Y = lambda y: oy-y/100*s
    if name == 'IK1':
        # 쇠서를 따라 뻗는 주홍 불꽃 줄기
        for col, lw in ((MUK, 25), (BUN, 21.5), (RD[0], 15), (RD[1], 9.5), (RD[2], 4)):
            c.move_to(X(22), Y(14.2)); c.curve_to(X(29), Y(12.5), X(35), Y(15.8), X(43.5), Y(22.2)); c.set_line_cap(cairo.LINE_CAP_ROUND); line(c, col, lw)
        gop(c, X(23.6), Y(5.4), s*.036, 1.2, 1, BL, 3, 1.8); rosette(c, X(12.6), Y(11.0), s*.082, 8, RD, BL, YL, 0, .36, True, 3, 1.8)
        for yy in (2.6, 19.4): gop(c, X(3.0), Y(yy), s*.020, 0, 1, YL, 2.4, 1.5)
        gop(c, X(22.0), Y(18.4), s*.021, 0, -1, YL, 2.6, 1.6)
    else:
        for col, lw in ((MUK, 22), (BUN, 19), (BL[0], 13), (BL[1], 8), (BL[2], 3.4)):
            c.move_to(X(17), Y(10.4)); c.curve_to(X(24), Y(9.0), X(29), Y(11.4), X(36.5), Y(15.8)); c.set_line_cap(cairo.LINE_CAP_ROUND); line(c, col, lw)
        gop(c, X(18.6), Y(4.4), s*.029, 1.2, 1, RD, 2.8, 1.7); juhwa(c, X(9.0), Y(8.5), s*.062, 8, RD, YL, white=2.8, ink=1.7); gop(c, X(18.0), Y(14.2), s*.017, 0, -1, YL, 2.2, 1.4)
    c.restore()


def paint_hwaban(c, w, h):
    P = SHAPES['HWB']; s, ox, oy = shape_map('HWB', w, h, G.bbox(P)); Q = np.stack([ox+P[:, 0]*s, oy-P[:, 1]*s], -1); c.rectangle(-20, -20, w+40, h+40); fill(c, HAYEOP)
    contour(c, Q, [(29, MUK), (27, BL[2]), (21, BL[1]), (13.5, BL[0]), (8, MUK), (6, BUN)], base=SG[2]); X = lambda x: ox+x/100*s; Y = lambda y: oy-y/100*s
    for sx in (-1, 1):
        gop(c, X(sx*13.4), Y(8.6), s*.034, 0 if sx > 0 else math.pi, sx, GR, 3, 1.8); gop(c, X(sx*9.6), Y(15.3), s*.019, 0, -sx, YL, 2.4, 1.5)
    for a, l in ((-math.pi/2, .098), (-math.pi/2-.78, .080), (-math.pi/2+.78, .080), (-math.pi/2-1.42, .070), (-math.pi/2+1.42, .070)): petal(c, X(0), Y(6.6), a, s*l, s*.026, RD, 3.2, 1.8)
    disc(c, X(0), Y(6.0), [(s*.024+2, MUK), (s*.024, BUN), (s*.019, YL[1]), (s*.011, YL[2])]); c.restore()


def paint_nakyang(c, w, h):
    P = SHAPES['NAK']; s, ox, oy = shape_map('NAK', w, h, G.bbox(P)); f = lambda p: np.stack([ox+p[:, 0]*s, oy-p[:, 1]*s], -1); c.rectangle(-20, -20, w+40, h+40); fill(c, HAYEOP)
    contour(c, f(P), [(17, MUK), (15.5, GR[1]), (10, GR[0]), (6.5, MUK), (5, BUN)], [f(q) for q in G.NAKYANG_H], base=GR[2]); X = lambda x: ox+x/100*s; Y = lambda y: oy-y/100*s
    # 넝쿨이 말리는 자리마다 꽃
    for x, y, r, col in ((9.9, -17.0, 2.4, RD), (24.2, -9.1, 1.5, YL), (5.9, -33.6, 1.5, YL), (2.1, -47.6, 1.5, RD), (40.4, -5.2, 1.7, RD), (10.6, -3.6, 1.5, YL), (2.4, -10.4, 1.4, RD)): juhwa(c, X(x), Y(y), r/100*s, 6, col, BL, white=2.2, ink=1.5)
    c.restore()


def paint_soro(c, w, h):
    """소로·주두 옆면."""
    c.rectangle(-20, -20, w+40, h+40); fill(c, NOE)
    for d, col in ((0, HAYEOP), (9, BUN), (13, MUK), (16, GR[1]), (25, GR[0]), (29, MUK), (31, RD[2])): c.rectangle(d, d, w-2*d, h-2*d); fill(c, col)
    juhwa(c, w/2, h/2, w*.26, 6, OR, YL, white=2.8, ink=1.7)


PAINT = {
    'CB': lambda c, w, h: paint_meoricho(c, w, h), 'DB': lambda c, w, h: paint_meoricho(c, w, h, True, 1.22, [YL, BL, RD, GR], wave, OR, BL, RD),
    'UB': paint_under, 'DR': paint_dori, 'JY': paint_jang, 'CN': paint_chunyeo, 'RAF': paint_rafter, 'BYS': paint_bu_side, 'BYE': paint_bu_end, 'CNE': paint_chu_end,
    'MID': lambda c, w, h: paint_mid(c, w, h, .74), 'MID2': lambda c, w, h: paint_mid(c, w, h, .50), 'PLANK': paint_plank,
    'IK1': lambda c, w, h: paint_ikgong(c, w, h, 'IK1'), 'IK2': lambda c, w, h: paint_ikgong(c, w, h, 'IK2'), 'HWB': paint_hwaban, 'NAK': paint_nakyang,
    'R0': lambda c, w, h: paint_round(c, w, h, 0), 'R1': lambda c, w, h: paint_round(c, w, h, 1), 'R2': lambda c, w, h: paint_round(c, w, h, 2), 'SODO': paint_soro,
}


def paint_sheet(only=None):
    """트림시트 원화(깨끗한 상태) → HxWx3 sRGB."""
    n = SIZE*SS; s = cairo.ImageSurface(cairo.FORMAT_RGB24, n, n); c = cairo.Context(s); c.scale(SS, SS); src(c, NOE); c.paint(); g = 7
    for k, (x, y, w, h) in REG.items():
        if k == 'SW' or (only and k not in only): continue
        c.save(); c.rectangle(x-(0 if w == SIZE else g), y-g, w+(0 if w == SIZE else 2*g), h+2*g); c.clip(); c.translate(x, y); PAINT[k](c, w, h); c.restore()
    x, y, w, h = REG['SW']
    for i, k in enumerate(SWATCH): c.rectangle(x+(i % 4)*w/4, y+(i//4)*h/2, w/4, h/2); fill(c, SW_COL[k])
    a = np.ndarray((n, n, 4), np.uint8, s.get_data())[..., 2::-1].astype(np.float32)/255
    return a.reshape(SIZE, SS, SIZE, SS, 3).mean((1, 3))


# ───────────────────────── 세월 입히기 ─────────────────────────
def age(col, seed=5, amount=1.0):
    """나뭇결 방향(가로) 갈라짐·박락·얼룩. (col, nrm, orm) 를 돌려준다."""
    h, w = col.shape[:2]
    grain = K.fbm(h, w, 220, 6, 4, .6, seed=seed); grain2 = K.fbm(h, w, 420, 14, 3, .6, seed=seed+1); big = K.fbm(h, w, 5, 5, 5, .55, seed=seed+2); mid = K.fbm(h, w, 34, 16, 5, .6, seed=seed+3)
    # 갈라짐: 가로로 길게 뻗은 능선 노이즈의 얇은 골
    cr = 1-np.abs(K.fbm(h, w, 60, 3, 4, .55, seed=seed+4)); crack = K.smooth(.985, .999, cr)*K.smooth(-.05, .35, K.fbm(h, w, 12, 5, 3, seed=seed+5))
    fine = (1-np.abs(K.fbm(h, w, 160, 7, 3, .6, seed=seed+6))); fine = K.smooth(.982, .999, fine)*K.smooth(0, .4, K.fbm(h, w, 9, 7, 3, seed=seed+7))*.6; crack = np.clip(crack+fine, 0, 1)
    # 박락: 결을 따라 떨어진 작은 조각 → 바랜 바탕(정분)과 나무가 드러난다
    fl = K.fbm(h, w, 90, 22, 5, .62, seed=seed+8)+.45*big; flake = K.smooth(.50, .60, fl)*amount; deep = K.smooth(.60, .70, fl)*amount
    lin = K.to_lin(col).astype(np.float64)
    # 바램: 채도를 살짝 낮추고 따뜻한 때를 입힌다
    lum = (lin@np.array([.2126, .7152, .0722]))[..., None]; lin = K.lerp(lin, lum*np.array([1.02, 1.0, .93]), (.10+.08*K.norm01(big))[..., None])
    lin *= (1+.16*big+.07*mid+.09*grain+.05*grain2)[..., None]
    lin *= K.lerp(np.ones(3), np.array([.80, .70, .56]), (.38*K.smooth(.05, .7, K.fbm(h, w, 7, 9, 5, seed=seed+9)))[..., None])
    ground = K.to_lin(np.array(K.hexc('#9c8f78')))*(1+.25*grain)[..., None]; wood = K.to_lin(np.array(K.hexc('#5a3d27')))*(1+.35*grain)[..., None]
    lin = K.lerp(lin, ground, (.72*flake)[..., None]); lin = K.lerp(lin, wood, (.85*deep)[..., None]); lin = lin*(1-.72*crack)[..., None]
    height = .55*grain+.30*grain2-1.6*flake-1.0*deep-3.2*crack+.25*mid
    lumd = K.blur((K.to_srgb(lum[..., 0])), .8); height += .55*lumd   # 두껍게 올린 분선이 살짝 도드라진다
    # 아교에 갠 석채는 무광이다. 번들거리면 비껴 볼 때 뇌록이 회벽처럼 허옇게 뜬다
    rough = np.clip(.80+.05*mid+.04*big-.05*grain+.08*flake+.06*deep+.08*crack, .60, .97); ao = 1-.55*crack-.12*flake
    return K.to_srgb(lin), K.normal_map(height, .55), K.orm(ao, rough, 0)


def build_textures(texdir, force=False):
    col = paint_sheet(); c, n, o = age(col)
    K.save_png(f'{texdir}/pav_dancheong_col.png', c); K.save_png(f'{texdir}/pav_dancheong_nrm.png', n); K.save_png(f'{texdir}/pav_dancheong_orm.png', o)


if __name__ == '__main__':
    import sys
    out = sys.argv[1] if len(sys.argv) > 1 else '.'
    a = paint_sheet(); K.save_png(f'{out}/dan_clean.png', a)
    if len(sys.argv) > 2: c, n, o = age(a); K.save_png(f'{out}/dan_aged.png', c); K.save_png(f'{out}/dan_nrm.png', n); K.save_png(f'{out}/dan_orm.png', o)
