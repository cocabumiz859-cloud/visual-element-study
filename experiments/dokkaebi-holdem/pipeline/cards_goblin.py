"""도깨비 얼굴(귀면와) — 덱 전체의 얼굴. ♠A, 카드 뒷면, 엽전 뒷면이 함께 쓴다.
좌표: 원점 = 입 한가운데, 단위 = 얼굴 반폭(볼). y 는 아래로."""
from cards_parts import *

TOOTH = '#fff4dc'


def lick(a, q, w, G=GOLD, ln=INK, o=.050, prof=((0, .9), (.45, 1), (.8, .62), (1, .06)), groove=True, sh='#8a5512'):
    """불꽃 갈기 한 갈래: 먹 테 → 금 → 그늘 → 가운데 골."""
    q = [q] if not isinstance(q, list) else q; pr = list(prof); a.ink(q, w+o*2, ln, pr, jit=0); a.ink(q, w, G, pr, jit=0)
    for p in q:
        s = ink_poly(p, w, pr)
        with a.clip(s): a.rim(s, sh, .55, w*.22, w*.10, w*.12)
    if groove: a.ink(q, w*.12, ln, [(0, .4), (.3, 1), (.8, .5), (1, 0)], .75, jit=0)


def tendril(p0, p1, c, r, sd=1, turns=1.12, step=.02, k=.20):
    """p0 → p1 을 지나 중심 c 의 소용돌이(바깥 반지름 r)에 접하며 말려 드는 덩굴. sd=+1 은 화면에서 시계방향."""
    c = np.asarray(c, float); d = np.asarray(p1[:2], float)-c; L = max(np.hypot(*d), r*1.02); a0 = math.atan2(d[1], d[0])+sd*math.acos(min(.999, r/L)); s = spiral(c[0], c[1], r, r*k, turns*sd, a0, n=60)
    return np.vstack([H([p0, p1, tuple(s[0]), tuple(s[5]), tuple(s[10])], step=step)[:-1], s[10:]])


def mane(a, G=GOLD, ln=INK, o=.05, full=True, sh='#8a5512', dots=True):
    """얼굴 둘레의 불꽃 갈기: 뾰족한 불꽃 사이로 끝이 말린 갈기가 솟는다(좌우 대칭)."""
    F = [([(.62, -1.00), (.88, -1.34), (.94, -1.82)], .25), ([(.90, -.70), (1.36, -.88), (1.66, -1.52)], .25), ([(.98, -.30), (1.56, -.36), (2.18, -.92)], .25)]; C = [((.82, -.84), (1.22, -1.06), (1.36, -1.50), .235, -1), ((.94, -.50), (1.46, -.58), (1.80, -1.00), .25, -1), ((.96, -.08), (1.52, -.02), (1.94, -.38), .25, -1)]
    if full: F += [([(.92, .12), (1.46, .24), (2.16, -.04)], .24), ([(.72, .42), (1.12, .72), (1.76, .66)], .22)]; C += [((.84, .30), (1.26, .54), (1.72, .34), .225, -1), ((.56, .54), (.84, .90), (1.24, .88), .195, -1)]
    for sd in (-1, 1):
        for pts, w in F: lick(a, H(pts, step=.02)*np.array([sd, 1]), w, G, ln, o, sh=sh)
    pr = [(0, 1.05), (.30, 1.0), (.52, .62), (.72, .48), (.94, .42), (1, .55)]
    for sd in (-1, 1):
        for p0, p1, c, r, tn in C: lick(a, tendril(p0, p1, c, r, tn)*np.array([sd, 1]), .215, G, ln, o, pr, False, sh)
        if dots: a.fill([circ(x*sd, y, q) for x, y, q in ((1.30, -1.94, .045), (1.98, -1.44, .045), (2.38, -.62, .05), (2.34, .14, .045), (2.02, .74, .045))], G)


def horn(a, G='#f3e2b4', ln=INK, o=.05, lean=0.0):
    """굵고 짧게 휜 뿔 한 쌍: 마디 테."""
    for sd in (-1, 1):
        q = H([(.30*sd, -1.20), (.50*sd, -1.52), (.55*sd, -1.84), (.40*sd+lean*sd, -2.14)], step=.02); pr = [(0, 1), (.4, .82), (.8, .42), (1, .05)]; s = ink_poly(q, .36, pr); a.ink(q, .36+o*2, ln, pr, jit=0); a.fill(s, G)
        with a.clip(s):
            c, an = along(q, np.linspace(.08, .74, 7)); a.ink([H([tuple(p-np.array([-math.sin(g), math.cos(g)])*.26), tuple(p+np.array([math.cos(g), math.sin(g)])*.045), tuple(p+np.array([-math.sin(g), math.cos(g)])*.26)], step=.02) for p, g in zip(c, an)], .026, ln, 'even', .8, jit=0); a.rim(s, '#7a4a14', .7, .08, .05*sd, .03)


def ears(a, G=GOLD, ln=INK, o=.05):
    for sd in (-1, 1):
        e = H([(.92*sd, -.74, 1), (1.14*sd, -.98), (1.44*sd, -1.02, 1), (1.40*sd, -.70), (1.20*sd, -.44), (.96*sd, -.40, 1)], True, .02); a.fill(e, G); a.rim(e, '#8a5512', .5, .08, .02, .03); a.line(e, o*1.5, ln, closed=True); i = H([(1.02*sd, -.72), (1.18*sd, -.86), (1.32*sd, -.90, 1), (1.26*sd, -.70), (1.12*sd, -.56), (1.02*sd, -.54)], True, .02); a.fill(i, '#9a2a18', foil=0); a.line(i, o*.6, ln, closed=True)


def skull(jaw=True):
    """얼굴 윤곽(위에서 오른쪽 볼을 지나 아래로). jaw=False 면 입 높이(y=0)에서 끊긴다."""
    return H([(0, -1.34), (.40, -1.32), (.80, -1.12), (1.00, -.72), (1.06, -.30), (1.02, .10), (.86, .42), (.52, .62), (0, .68)], step=.02) if jaw else H([(0, -1.34), (.40, -1.32), (.80, -1.12), (1.00, -.72), (1.09, -.32), (1.11, 0)], step=.02)


def goblin(a, G=GOLD, ln=INK, o=.05, red='#c8321f', jaw=True, skin=True, eye='#fff6e4', sh='#8a5512', iris='#c8321f'):
    """귀면 본체. skin=False 면 바탕 얼굴을 칠하지 않고, jaw=False 면 입을 그리지 않는다(두 얼굴이 입 하나를 나눠 쓰는 뒷면용)."""
    if skin:
        f = skull(); F_ = np.concatenate([f, mir(f)[1:-1]]); a.fill(F_, G)
        with a.clip(F_): a.rim(F_, sh, .55, .15, .03, .05)
        a.line(F_, o*1.6, ln, closed=True)
    a.soft(circ(0, -.98, .55, .16), '#ffe9ac', .45, .10); [a.soft(circ(.74*sd, -.18, .18, .14), '#ffe9ac', .50, .08) for sd in (-1, 1)]
    # 볼 소용돌이
    for sd in (-1, 1):
        ck = spiral(.80*sd, -.33, .150, .03, -1.35*sd, np.pi*.62 if sd > 0 else np.pi*.38); a.ink(ck, o*.9, ln, [(0, .3), (.2, 1), (1, .7)], jit=0); a.ink(H([(1.00*sd, -.62), (.90*sd, -.545), (.78*sd, -.545)], step=.02), o*.75, ln, 'both', jit=0)
    if jaw: goblin_mouth(a, G, ln, o, red)
    # 코: 콧등 주름 → 방울코 → 콧방울
    br = H([(.13, -.98), (.11, -.78), (.15, -.60), (.24, -.50)], step=.02); a.ink([br, mir(br)], o*.95, ln, [(0, .3), (.6, 1), (1, .7)], jit=0); a.ink([H([(-.085, y+.02), (0, y-.03), (.085, y+.02)], step=.02) for y in (-.88, -.78, -.68)], o*.75, ln, 'both', jit=0)
    for sd in (-1, 1):
        n = Hc([(.16*sd, -.42), (.24*sd, -.52), (.37*sd, -.48), (.42*sd, -.35), (.33*sd, -.24), (.18*sd, -.26)], .02); a.fill(n, G); a.rim(n, sh, .5, .05, .02, .03); a.edge(n, o*1.3, ln, k=.1); a.ink(spiral(.30*sd, -.36, .085, .02, 1.05*sd, np.pi*(.5)), o*.8, ln, 'both', jit=0); a.fill(circ(.19*sd, -.285, .062, .040, rot=.4*sd), ln)
    b = Hc([(0, -.60), (.15, -.55), (.20, -.41), (.13, -.27), (0, -.23), (-.13, -.27), (-.20, -.41), (-.15, -.55)], .02); a.fill(b, G); a.rim(b, sh, .55, .07, .03, .05); a.soft(circ(-.05, -.47, .06, .045), '#fff6d8', .85, .025); a.edge(b, o*1.4, ln, k=.15)
    # 눈
    for sd in (-1, 1):
        cx, cy = .46*sd, -.76; a.fill(circ(cx, cy, .305, .29), ln); a.fill(circ(cx, cy, .262, .248), G); a.fill(circ(cx, cy, .222, .210), ln); a.fill(circ(cx, cy, .188, .178), eye, foil=0); px, py = cx-.030*sd, cy+.018; a.fill(circ(px, py, .118), ln); a.fill(circ(px, py, .094), iris, foil=0); a.fill(circ(px, py, .052), '#0a0504'); a.fill(circ(px-.035, py-.042, .026), '#ffffff', foil=0)
        a.ink([circ(cx, cy+.02, r_, r_*.95, a0=np.pi*.18, a1=np.pi*.82) for r_ in (.345,)], o*.8, ln, 'both', jit=0)
    # 눈썹: 불꽃처럼 말려 오른다
    for sd in (-1, 1):
        q = np.vstack([H([(.13*sd, -.80), (.30*sd, -1.02), (.58*sd, -1.10), (.86*sd, -.98)], step=.02)[:-1], spiral(.905*sd, -1.115, .135, .03, -.95*sd, np.pi*(.62 if sd > 0 else .38))]); pr = [(0, .35), (.25, 1), (.55, 1), (.8, .62), (1, .35)]
        for x0, y0, x1, y1, x2, y2, w in ((.30, -1.05, .30, -1.18, .22, -1.33, .13), (.48, -1.11, .52, -1.25, .47, -1.42, .13), (.66, -1.10, .74, -1.24, .72, -1.40, .12)): lick(a, H([(x0*sd, y0), (x1*sd, y1), (x2*sd, y2)], step=.02), w, G, ln, o*.8, groove=False, sh=sh)
        a.ink(q, .215+o*2, ln, pr, jit=0); a.ink(q, .215, G, pr, jit=0); a.ink([q+(0, -.028), q+(0, .030)], .018, ln, [(0, .3), (.3, 1), (.7, .8), (1, 0)], .8, jit=0)
    # 이마 여의주
    fl = H([(0, -1.50, 1), (.09, -1.34), (.17, -1.20), (.12, -1.06), (0, -1.01), (-.12, -1.06), (-.17, -1.20), (-.09, -1.34)], True, .02); a.line(fl, o*2.6, ln, closed=True); a.fill(fl, G); a.fill(circ(0, -1.165, .098), ln); a.fill(circ(0, -1.165, .078), red, foil=0); a.fill(circ(-.026, -1.19, .022), '#ffe6d8', foil=0)


def goblin_mouth(a, G, ln, o, red):
    """씩 웃는 입: 윗니·아랫니, 혀, 밖으로 휜 송곳니."""
    up = H([(-.86, -.16), (-.60, -.10), (-.30, -.16), (0, -.12), (.30, -.16), (.60, -.10), (.86, -.16)], step=.02); lo = H([(.86, -.16), (.74, .18), (.40, .38), (0, .42), (-.40, .38), (-.74, .18), (-.86, -.16)], step=.02); m = np.concatenate([up[:-1], lo[:-1]])
    a.fill(m, '#3a0906', foil=0)
    with a.clip(m):
        t = Hc([(-.26, .46), (-.30, .24), (-.14, .13), (0, .17), (.14, .13), (.30, .24), (.26, .46)], .02); a.fill(t, red, foil=0); a.ink(H([(0, .17), (0, .40)], step=.02), o*.6, '#5a0c08', 'both', jit=0)
        for sd in (-1, 1):
            for x, w in ((.085, .165), (.262, .165)): p = rrect(x*sd-w/2, -.30, w, .30, .045); a.fill(p, TOOTH, foil=0); a.line(p, o*.55, ln, closed=True)      # 윗니
            for x, w in ((.31, .15), (.47, .14)): p = rrect(x*sd-w/2, .21-(.05 if x > .4 else 0), w, .30, .045); a.fill(p, TOOTH, foil=0); a.line(p, o*.55, ln, closed=True)
    a.line(m, o*1.25, ln, closed=True); a.ink(H([(-.95, -.02), (-.76, .32), (-.38, .52), (0, .555), (.38, .52), (.76, .32), (.95, -.02)], step=.02), o*.9, ln, 'both', .9, jit=0)
    for sd in (-1, 1):
        f = H([(.36*sd, -.215, 1), (.64*sd, -.165, 1), (.70*sd, .06), (.71*sd, .37, 1), (.54*sd, .20), (.42*sd, .02)], True, .02); a.fill(f, TOOTH, foil=0)
        with a.clip(f): a.rim(f, '#b98a4a', .7, .05, .03, .02); a.line(H([(.50*sd, -.18), (.57*sd, .04), (.67*sd, .26)], step=.02), .018, '#c9a87a', .8)
        a.line(f, o*1.05, ln, closed=True)


def beard(a, G=GOLD, ln=INK, o=.05, sh='#8a5512'):
    """턱수염: 아래로 모이는 불꽃 다섯."""
    for x0, x1, x2, y2, w in ((.44, .52, .40, 1.14, .20), (.24, .28, .16, 1.34, .20)):
        for sd in (-1, 1): lick(a, H([(x0*sd, .54), (x1*sd, .84), (x2*sd, y2)], step=.02), w, G, ln, o, sh=sh)
    lick(a, H([(0, .60), (.03, 1.0), (0, 1.52)], step=.02), .21, G, ln, o, sh=sh)
