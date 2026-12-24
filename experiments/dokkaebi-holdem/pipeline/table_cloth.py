"""놀이판 비단 — 금박으로 찍은 천상열차분야지도(天象列次分野之圖)와 운문단 타일 텍스처.

별 자리: 예일 밝은 별 목록(BSC5, 퍼블릭 도메인)의 실제 좌표를 서기 1년 하늘로 세차·고유운동 보정한 뒤 북극 중심 등거리 투영.
(1395년 각석의 바깥 하늘은 고구려 때, 1세기 무렵의 하늘로 알려져 있다.)
하늘을 올려다본 모습 그대로라 적경은 위에서 볼 때 시계방향으로 늘고 북두칠성이 뒤집히지 않는다.
출력: tab_cloth_gold.png (2048², R=선과 은하수 금가루 G=별 B=글자·문양의 부호거리장, 0.5=가장자리, ±16px)
      tab_cloth_cover.png (1024², 같은 채널의 면적 피복. 저사양에서 멀리 보일 때 대신 쓸 수 있는 예비 지도)
"""
import os, sys, math, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cairo
import layout as L
from table_art import *
from table_cache import *

RC = L.CLOTH_R*1000
BSC_URL = 'https://raw.githubusercontent.com/brettonw/YaleBrightStarCatalog/master/bsc5-all.json'
YEAR = 1.                       # 하늘의 연도(서기)
PD_OUT = 143.6                  # 바깥 원(북극거리, °) — 노인성이 가장자리에 걸린다
R_OUT = 536.                    # 바깥 원 반지름(mm)
KD = R_OUT/PD_OUT               # mm/°
RA_TOP = 300.                   # 위쪽(+Y, 子 판)에 놓이는 적경: 현효(玄枵)의 한가운데


# ───────────────────────── 하늘 ─────────────────────────
def precess(T):
    a = lambda *c: math.radians(sum(k*T**(i+1) for i, k in enumerate(c))/3600)
    ze, z, th = a(2306.2181, .30188, .017998), a(2306.2181, 1.09468, .018203), a(2004.3109, -.42665, -.041833)
    Rz = lambda t: np.array([[math.cos(t), math.sin(t), 0], [-math.sin(t), math.cos(t), 0], [0, 0, 1]]); Ry = lambda t: np.array([[math.cos(t), 0, -math.sin(t)], [0, 1, 0], [math.sin(t), 0, math.cos(t)]])
    return Rz(-z)@Ry(th)@Rz(-ze)


PREC = precess((YEAR-2000)/100)
def sph(ra, de): ra, de = np.radians(ra), np.radians(de); return np.stack([np.cos(de)*np.cos(ra), np.cos(de)*np.sin(ra), np.sin(de)], -1)
def to_chart(v):
    """J2000 방향벡터 → 판 위 좌표(mm)."""
    q = v@PREC.T; ra = np.degrees(np.arctan2(q[..., 1], q[..., 0])); pd = np.degrees(np.arccos(np.clip(q[..., 2], -1, 1))); f = np.radians(ra-RA_TOP); r = KD*pd; return np.stack([r*np.sin(f), r*np.cos(f)], -1)


SUP = str.maketrans('¹²³⁴⁵⁶⁷⁸⁹', '123456789')
def stars():
    """[(HR, x, y, V)], 이름→번호 사전. 이름은 'UMa α', 'Tau 17', 'HR 4893' 꼴."""
    p = fetch(BSC_URL, DL+'bsc/bsc5-all.json', 10**6); out = {}; name = {}
    for s in json.load(open(p)):
        if 'RAh' not in s or 'Vmag' not in s: continue
        ra = (int(s['RAh'])+int(s['RAm'])/60+float(s['RAs'])/3600)*15; de = (int(s['DEd'])+int(s['DEm'])/60+int(s['DEs'])/3600)*(-1 if s['DE-'] == '-' else 1); dt = YEAR-2000
        de2 = de+float(s.get('pmDE', 0) or 0)*dt/3600; ra2 = ra+float(s.get('pmRA', 0) or 0)*dt/3600/max(.05, math.cos(math.radians(de))); hr = int(s['HR']); x, y = to_chart(sph(ra2, de2)); out[hr] = (x, y, float(s['Vmag'])); name['HR %d' % hr] = hr; c = s.get('Constellation')
        if c:
            if 'Bayer' in s:
                b = s['Bayer'].translate(SUP); name.setdefault(c+' '+b, hr)
                if b[-1:] in '1' and len(b) == 2: name.setdefault(c+' '+b[0], hr)
            if 'Flamsteed' in s: name.setdefault(c+' '+s['Flamsteed'], hr)
    return out, name


# 별자리(전통 이름 | 이음줄 …). 줄은 별자리 약자와 별 이름, 다른 약자가 나오면 그때부터 바뀐다. '*' 는 닫힌 도형
AST = '''
北斗|UMa α β γ δ ε ζ η|UMa δ α
輔|UMa ζ 80
北極|UMi γ β 5 4|UMi 4 HR 4893
勾陳|UMi ζ ε δ α
紫微左垣|Dra ι θ η ζ υ 73 Cep γ Cas 23
紫微右垣|Dra α κ λ UMa 24 Cam 43 α HR 1040
文昌|UMa 18 15 θ φ υ
三台|UMa ι κ|UMa λ μ|UMa ν ξ
天槍|Boo κ2 ι θ
天棓|Dra ξ ν2 β γ ξ|Dra γ Her ι
天廚|Dra δ σ ε ρ 64 π *
內階|UMa ο 16 6 23
太微左垣|Vir η γ δ ε Com α
太微右垣|Vir β Leo σ ι θ δ
五帝座|Leo β
靈臺|Leo χ 59 58
軒轅|Lyn 38 α Leo κ λ ε μ ζ γ1 η α ρ|Leo α ο
天市左垣|Her δ λ μ ο 112 Aql ζ Ser θ1 η Oph ν Ser ξ Oph η
天市右垣|Her κ γ β Ser γ β δ α ε Oph δ ε ζ
帝座|Her α
宗正|Oph β γ
宗人|Oph 66 67 70
女牀|Her π ρ 69
貫索|CrB π θ β α γ δ ε ι ρ *
七公|Her 42 τ φ χ Boo ν1 μ1 δ
角|Vir α ζ
平道|Vir θ 82
天田|Vir 78 τ
平|Hya γ π
庫樓|Cen ζ η θ 2|Cen ζ γ τ δ
南門|Cen α ε
亢|Vir κ ι φ λ *
大角|Boo α
攝提|Boo ο π ζ|Boo η τ υ
梗河|Boo ε σ ρ
招搖|Boo γ
氐|Lib α2 ι1 γ β *
騎官|Lup γ δ β α|Lup δ ε λ κ
房|Sco ρ π δ β1
東咸|Oph φ χ ψ ω
西咸|Lib θ η 48
心|Sco σ α τ
尾|Sco ε μ1 ζ2 η θ ι1 κ λ υ
天江|Oph 36 θ 44 45
龜|Ara ε1 γ β α
箕|Sgr γ δ ε η *
鱉|CrA γ α β δ
斗|Sgr μ1 λ φ σ τ ζ φ
建|Sgr ξ2 ο π 43 ρ1 υ
天弁|Sct α δ ε β η|Aql 12 λ
牛|Cap ξ2 α2 β1 ρ ο
河鼓|Aql β α γ
右旗|Aql δ μ σ|Aql δ ν ι
左旗|Sge α δ γ|Sge β δ
織女|Lyr α ε1 ζ1 *
漸臺|Lyr δ2 β γ ι *
天桴|Aql θ 58 η
女|Aqr ε μ 4 3
匏瓜|Del α γ2 δ β *|Del β ζ|Del β ε
天津|Cyg γ δ 30 α ν τ υ ζ ε *
奚仲|Cyg κ ι2 θ
虛|Aqr β Equ α
危|Aqr α Peg θ ε
墳墓|Aqr ζ1 γ|Aqr ζ1 η|Aqr ζ1 π
天鉤|Cep θ η α ξ ι ο
造父|Cep δ ζ λ μ ν
室|Peg α β
離宮|Peg λ μ|Peg ο η|Peg τ υ
雷電|Peg ζ ξ σ 55 66 70
壘壁陣|Cap κ ε γ δ Aqr ι σ λ φ Psc 27 29 33 30
羽林軍|Aqr δ τ2 τ1|Aqr δ 66 68|Aqr ψ1 ψ2 ψ3|Aqr 98 99 88
北落師門|PsA α
敗臼|Gru γ λ PsA γ
螣蛇|Lac α 4 5 β|Lac α 9|And λ κ ι
壁|Peg γ And α
霹靂|Psc β γ θ ι ω
雲雨|Psc κ λ
天廐|And θ ρ σ
奎|And η ζ ε δ π ν μ β Psc σ τ 91 υ φ χ ψ1 *
王良|Cas β κ η α λ
策|Cas γ
閣道|Cas ι ε δ θ ν ο
土司空|Cet β
外屛|Psc δ ε ζ μ ν ξ α
天倉|Cet ι η θ ζ τ
婁|Ari β γ α
天大將軍|And γ1 51 υ τ 56 Tri β γ δ
左更|Ari ν μ ο σ π
右更|Psc ρ η π ο
胃|Ari 35 39 41 *
大陵|Per 9 τ ι κ β ρ 16
天船|Per η γ α ψ δ 48 μ
天囷|Cet α λ μ ξ2 ν γ α|Cet γ δ
昴|Tau 17 19 21 20 η 23 17|Tau η 27
卷舌|Per ν ε ξ ζ ο
天苑|Eri γ π δ ε ζ η Cet π Eri τ1 τ3 τ4 τ5 τ6 τ8 τ9
天陰|Ari δ ζ τ1
畢|Tau ε δ3 δ1 γ θ1 α|Tau γ λ
五車|Aur ι α β θ Tau β Aur ι
諸王|Tau 136 125 118
天關|Tau ζ
參旗|Ori ο1 ο2 π1 π2 π3 π4 π5 π6
觜|Ori λ φ1 φ2 *
司怪|Ori χ1 χ2 Gem 1 Tau 139
參|Ori α ζ|Ori γ δ|Ori ζ ε δ|Ori ζ κ|Ori δ β
伐|Ori 42 θ1 ι
玉井|Eri β λ ψ
廁|Lep α β γ δ *
軍井|Lep μ κ ι λ
井|Gem μ ν γ ξ|Gem ε 36 ζ λ|Gem μ ε|Gem ξ λ
鉞|Gem η
五諸侯|Gem θ τ ι υ κ
北河|Gem ρ α β
南河|CMi ε β α
天狼|CMa α
軍市|CMa β ν2 ξ1
弧矢|CMa κ ε σ δ ω η Pup π|CMa ε ο1 ο2 η
老人|Car α
天社|Vel γ2 δ κ|Pup ζ Vel γ2
鬼|Cnc θ η γ δ *
柳|Hya δ σ η ρ ε ζ ω θ
酒旗|Leo ψ ξ ω
星|Hya α τ1 τ2 ι
張|Hya υ1 λ μ φ1|Hya λ κ
翼|Crt α γ δ ε θ|Crt α β γ ζ η|Crt δ α
軫|Crv γ ε β δ *
左轄|Crv η
靑丘|Hya β ξ ο
'''
# 28수: 이름, 거성(距星). 방사선이 이 별을 지난다
LODGE = [('角', 'Vir α'), ('亢', 'Vir κ'), ('氐', 'Lib α2'), ('房', 'Sco π'), ('心', 'Sco σ'), ('尾', 'Sco μ1'), ('箕', 'Sgr γ2'), ('斗', 'Sgr φ'), ('牛', 'Cap β1'), ('女', 'Aqr ε'), ('虛', 'Aqr β'), ('危', 'Aqr α'), ('室', 'Peg α'), ('壁', 'Peg γ'),
         ('奎', 'And ζ'), ('婁', 'Ari β'), ('胃', 'Ari 35'), ('昴', 'Tau 17'), ('畢', 'Tau ε'), ('觜', 'Ori λ'), ('參', 'Ori ζ'), ('井', 'Gem μ'), ('鬼', 'Cnc θ'), ('柳', 'Hya δ'), ('星', 'Hya α'), ('張', 'Hya υ1'), ('翼', 'Crt α'), ('軫', 'Crv γ')]
CHA = ['玄枵', '娵訾', '降婁', '大梁', '實沈', '鶉首', '鶉火', '鶉尾', '壽星', '大火', '析木', '星紀']      # 12차: 위(子)에서 시계방향 = 적경이 느는 쪽
LABEL = '北斗 三台 文昌 北極 天棓 大角 貫索 織女 河鼓 天津 王良 五車 大陵 天狼 弧矢 老人 南河 北河 軒轅 帝座 庫樓 天苑 天倉 壘壁陣 北落師門 土司空 太微 天市 參旗 天囷 天船 閣道 離宮 靑丘 天社'.split()


def all_text(): return ''.join(a for a, _ in LODGE)+''.join(CHA)+''.join(LABEL)
def find(name, key): return name.get(key) or name.get(key+'1') or name.get(key+'2') or (name.get(key[:-1]) if key[-1] in '123' else None)


def parse_ast(name, hr):
    out = []; miss = []
    for ln in AST.strip().split('\n'):
        nm, *segs = ln.split('|'); S = []
        for sg in segs:
            tk = sg.split(); closed = tk[-1] == '*'; tk = tk[:-1] if closed else tk; con = None; ids = []; i = 0
            while i < len(tk):
                t = tk[i]
                if t == 'HR': key = 'HR '+tk[i+1]; i += 1
                elif len(t) == 3 and t[0].isupper() and t[1:].isalpha() and t.isascii(): con = t; i += 1; continue
                else: key = con+' '+t
                k = find(name, key)
                if k is None: miss.append(key)
                else: ids.append(k)
                i += 1
            if closed and len(ids) > 2: ids.append(ids[0])
            S.append(ids)
        out.append((nm, S))
    if miss: print('   목록에 없는 별:', miss)
    return out


def milky(n=720):
    """은하수 두 가장자리와 갈라진 골(대균열). 은하 좌표 → 판."""
    # 은하 북극·은하 중심(J2000)
    ngp = sph(192.859, 27.128); gc = sph(266.405, -28.936); gy = np.cross(ngp, gc); G = np.stack([gc, gy, ngp])      # 행 = 은하 좌표축
    pt = lambda l, b: np.stack([np.cos(b)*np.cos(l), np.cos(b)*np.sin(l), np.sin(b)], -1)@G
    l = np.linspace(0, TAU, n+1); rng = np.random.default_rng(4); w = lambda k, s: sum(rng.normal(0, 1)/(1+j*.55)*np.cos(j*l+rng.random()*TAU) for j in range(1, k))*s
    bulge = 5.2*np.exp(-((l+math.pi) % TAU-math.pi)**2/.30); up = 8.2+w(16, .85)+bulge*.8; dn = -(8.0+w(16, .85)+bulge)
    up += -2.6*np.exp(-(((l-math.radians(200)+math.pi) % TAU-math.pi)/.7)**2); dn += 2.6*np.exp(-(((l-math.radians(210)+math.pi) % TAU-math.pi)/.7)**2)
    up[-1], dn[-1] = up[0], dn[0]; e = lambda b: to_chart(pt(l, np.radians(b)))
    lr = np.radians(np.linspace(77, -22, 160)); t = np.linspace(0, 1, 160); c = 2.2+2.0*np.sin(t*5.2+.4); h = 2.6*np.sin(np.pi*t)**.45*(1+.28*np.sin(t*17)+.18*np.sin(t*31+1)); rift = np.vstack([to_chart(pt(lr, np.radians(c+h))), to_chart(pt(lr, np.radians(c-h)))[::-1]])
    return e(up), e(dn), rift, (l, up, dn, pt)


def inside(p, poly):
    """점이 다각형 안인가(짝홀)."""
    x, y = poly[:, 0], poly[:, 1]; x2, y2 = np.roll(x, -1), np.roll(y, -1); c = (y > p[1]) != (y2 > p[1]); return bool(np.count_nonzero(p[0] < (x2[c]-x[c])*(p[1]-y[c])/(y2[c]-y[c])+x[c]) & 1)


def split_inside(p, r1, r0=0.):
    """원(r0..r1) 안에 있는 토막들만."""
    r = np.hypot(*p.T); ok = (r < r1) & (r > r0); out = []; i = 0
    while i < len(p):
        if ok[i]:
            j = i
            while j+1 < len(p) and ok[j+1]: j += 1
            if j-i > 2: out.append(p[i:j+1])
            i = j+1
        else: i += 1
    return out


# ───────────────────────── 금박 그림 ─────────────────────────
N8 = 8192; K8 = N8/(2*RC)
def star_r(v): return float(np.interp(v, [-1.5, 0, 1, 2, 3, 4, 5, 6], [5.0, 4.5, 3.9, 3.25, 2.55, 1.95, 1.45, 1.2]))


def draw_gold(fonts):
    """8192² 래스터 세 장(선·별·글자)."""
    from fontTools.ttLib import TTFont
    fA, fB, fC = (TTFont(f) for f in fonts); buf = {}; ctx = {}
    for k in 'RGB':
        b = np.zeros((N8, N8), np.uint8); c = cairo.Context(cairo.ImageSurface.create_for_data(b, cairo.FORMAT_A8, N8, N8, N8)); c.set_matrix(cairo.Matrix(K8, 0, 0, -K8, N8/2, N8/2)); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); buf[k], ctx[k] = b, c
    R, G, B = ctx['R'], ctx['G'], ctx['B']
    def line(c, p, w, close=False): c.new_path(); Canvas._path(c, [p], close); c.set_line_width(w); c.stroke()
    def circ(c, r, w, o=(0, 0)): c.new_path(); c.arc(o[0], o[1], r, 0, TAU); c.set_line_width(w); c.stroke()
    def dot(c, p, r): c.new_path(); c.arc(p[0], p[1], r, 0, TAU); c.fill()
    def wipe(c, fn): c.set_operator(cairo.OPERATOR_DEST_OUT); fn(c); c.set_operator(cairo.OPERATOR_OVER)
    def text(ch, at, size, rot, font, halo=1.7, bold=.10):
        font = next(f for f in (font, fC, fB) if ord(ch) in f.getBestCmap())
        q = [p@rotm(rot).T+at for p in glyph_polys(font, ch, size)]
        for c in (R, G):
            c.new_path(); Canvas._path(c, q); c.set_operator(cairo.OPERATOR_DEST_OUT); c.set_line_width(2*halo); c.fill_preserve(); c.stroke(); c.set_operator(cairo.OPERATOR_OVER)
        B.new_path(); Canvas._path(B, q); B.fill_preserve(); B.set_line_width(2*bold); B.stroke()

    S, NM = stars(); A = parse_ast(NM, S); pos = {h: np.array(s[:2]) for h, s in S.items()}; rin = KD*38.; req = KD*90.
    # 은하수: 가는 두 줄과 금가루
    up, dn, rift, (l, bu, bd, pt) = milky()
    for e in (up, dn): [line(R, p, .85) for p in split_inside(e, R_OUT-1)]
    [line(R, p, .85) for p in split_inside(np.vstack([rift, rift[:1]]), R_OUT-1)]
    # 28수 방사선: 안 원에서 바깥 원까지
    ra = []
    for nm, key in LODGE: p = pos[find(NM, key)]; ra.append(math.atan2(p[0], p[1]))
    for a in ra: d = np.array([math.sin(a), math.cos(a)]); line(R, np.array([d*rin, d*R_OUT]), .85)
    # 규(안 원) · 적도 · 황도
    circ(R, rin, 1.35); circ(R, req, 1.35)
    lam = np.linspace(0, TAU, 721); eps = math.radians(23.70); ecl = np.stack([np.cos(lam), np.sin(lam)*math.cos(eps), np.sin(lam)*math.sin(eps)], -1); rr = KD*np.degrees(np.arccos(ecl[:, 2])); f = np.arctan2(ecl[:, 1], ecl[:, 0])-math.radians(RA_TOP); E = np.stack([rr*np.sin(f), rr*np.cos(f)], -1); nE = normals(E); nE[0] = nE[-1] = (nE[1]+nE[-2])/2
    for s in (-1.75, 1.75): line(R, E+nE*s, .85)
    for i in range(24): q = E[i*30]; wipe(R, lambda c: dot(c, q, 3.3)); circ(R, 2.55, .9, q)                   # 24절기
    for e in (up, dn): pass
    # 바깥 원과 도수(365¼) 고리
    circ(R, R_OUT, 1.9); circ(R, R_OUT+3.3, .85); R2 = R_OUT+13.
    circ(R, R2, .85)
    for i in range(366):
        a = TAU*i/365.25; d = np.array([math.sin(a), math.cos(a)]); r0 = R2-(8.3 if i % 5 == 0 else 5.0); line(R, np.array([d*r0, d*R2]), 1.15 if i % 5 == 0 else .85)
    # 별자리 이음줄
    used = {}
    for nm, segs in A:
        for ids in segs:
            for h in ids: used[h] = min(used.get(h, 9), S[h][2])
            for a, b in zip(ids[:-1], ids[1:]):
                p, q = pos[a], pos[b]; d = q-p; n = np.linalg.norm(d); ga, gb = star_r(S[a][2])+1.25, star_r(S[b][2])+1.25
                if n > ga+gb+.8 and max(np.hypot(*p), np.hypot(*q)) < R_OUT: line(R, np.array([p+d/n*ga, q-d/n*gb]), 1.12)
    # 별: 별자리에 든 별은 모두, 나머지는 밝은 것만(가운데는 더 성기게)
    placed = []
    for h in sorted(S, key=lambda h: S[h][2]):
        p = pos[h]; v = S[h][2]; r = np.hypot(*p)
        if r > R_OUT-3.2 or v > (5.6 if h in used else (4.15 if r < rin+12 else 4.85)): continue
        s = star_r(v)
        if any(np.hypot(*(p-q)) < s+t+.9 for q, t in placed):
            if h not in used: continue
            s = min(s, 1.5)
        placed.append((p, s)); wipe(R, lambda c: dot(c, p, s+1.05)); dot(G, p, s)
    print('   별', len(placed), '· 별자리', len(A))
    return buf, ctx, dict(S=S, NM=NM, A=A, pos=pos, ra=ra, rin=rin, req=req, placed=placed, text=text, line=line, circ=circ, dot=dot, wipe=wipe, fA=fA, fB=fB, R2=R2, milky=(l, bu, bd, pt), rift=rift, ecl=E)


def finish_gold(buf, ctx, D):
    """이름 고리, 별자리 이름, 은하수 금가루, 스란(가장자리 무늬)."""
    from scipy.ndimage import uniform_filter, distance_transform_edt
    R, G, B = ctx['R'], ctx['G'], ctx['B']; text, line, circ, dot, wipe = (D[k] for k in ('text', 'line', 'circ', 'dot', 'wipe')); R2 = D['R2']; RN = R2+17.; R3 = R2+34.
    # 28수 이름 고리
    circ(R, R3, .85); ra = np.array(D['ra'])
    for a in ra: d = np.array([math.sin(a), math.cos(a)]); line(R, np.array([d*R2, d*R3]), .85)
    n = len(ra); mid = []
    for i in range(n): w = (ra[(i+1) % n]-ra[i]) % TAU; mid.append(ra[i]+w/2)
    for i, (nm, _) in enumerate(LODGE): a = mid[i]; text(nm, np.array([math.sin(a), math.cos(a)])*RN, 21.5, -a, D['fA'], 1.6, .22)
    # 별자리 이름: 가장 빈 자리를 골라 작게
    q = 4; ink = np.maximum(buf['R'], buf['G']).reshape(N8//q, q, N8//q, q).max((1, 3)) > 60; m = lambda p: ((np.array([p[0], -p[1]])*K8+N8/2)/q).astype(int); LS = 12.6
    for nm, segs in [('太微', None), ('天市', None)]+D['A']:
        if nm not in LABEL: continue
        P = np.array([D['pos'][h] for s in segs for h in s]) if segs else {'太微': np.array([D['pos'][D['NM']['Vir γ']]*.5+D['pos'][D['NM']['Leo θ']]*.5]), '天市': np.array([D['pos'][D['NM']['Her β']]*.3+D['pos'][D['NM']['Oph β']]*.7])}[nm]
        k = len(nm); best = None; c0 = P.mean(0)
        for p0 in np.vstack([P, c0[None]]):
            for d in np.linspace(0, TAU, 20, endpoint=False):
                for r in ((9, 13, 18, 24, 32) if segs else (0, 8, 16, 26)):
                    for vert in ((0, 1) if k > 1 else (0,)):
                        c = p0+unit(d)*np.array([1, 1])*(r+(k-1)*LS*.42*(abs(math.cos(d)) if not vert else abs(math.sin(d)))); hw, hh = (k*LS*.54, LS*.52) if not vert else (LS*.52, k*LS*.54)
                        if np.hypot(*c)+max(hw, hh) > R_OUT-4: continue
                        a, b = m(c+[-hw, hh]), m(c+[hw, -hh]); w = ink[a[1]:b[1], a[0]:b[0]]
                        if w.size == 0: continue
                        cost = w.mean()*150+np.min(np.hypot(*(P-c).T))*.10+(.6 if vert else 0)
                        if best is None or cost < best[0]: best = (cost, c, vert)
        c, vert = best[1:]
        for i, ch in enumerate(nm): o = (i-(k-1)/2)*LS*1.04; text(ch, c+([o, 0] if not vert else [0, -o]), LS, 0, D['fB'], 1.3, .16)
        hw, hh = (k*LS*.56, LS*.56) if not vert else (LS*.56, k*LS*.56); a, b = m(c+[-hw, hh]), m(c+[hw, -hh]); ink[a[1]:b[1], a[0]:b[0]] = True
    # 은하수 금가루: 가운데가 짙고 가장자리로 갈수록 성긴 점. 다른 금박과는 닿지 않게
    l, bu, bd, pt = D['milky']; rng = np.random.default_rng(9); occ = np.zeros((N8//q, N8//q), bool); al = np.maximum(np.maximum(buf['R'], buf['G']), buf['B']).reshape(N8//q, q, N8//q, q).max((1, 3)) > 60; dist = distance_transform_edt(~al)*q/K8; n = 0; H = N8//q
    pts = []; cell = {}
    for _ in range(90000):
        t = rng.random()*TAU; u = np.interp(t, l, bu); w = np.interp(t, l, bd); z = np.clip(rng.normal(0, .46), -1, 1); b = (u+w)/2+z*(u-w)/2*.96; p = to_chart(pt(np.array([t]), np.radians([b])))[0]; r = np.hypot(*p)
        if r > R_OUT-5 or rng.random() < .35*(r < D['rin']+6): continue
        s = rng.choice([.80, .92, 1.08, 1.32], p=[.42, .32, .18, .08])      # 2048 판에서 반지름 1.3px 밑이면 둥글게 되살아나지 않는다
        x, y = m(p)
        if not (0 <= x < H and 0 <= y < H) or dist[y, x] < s+1.2: continue
        if inside(p, D['rift']): continue
        g = 4.2+3.3*abs(z); c = (int(p[0]//8), int(p[1]//8)); near = [v for i in (-1, 0, 1) for j in (-1, 0, 1) for v in cell.get((c[0]+i, c[1]+j), ())]
        if any((p[0]-v[0])**2+(p[1]-v[1])**2 < g*g for v in near): continue
        cell.setdefault(c, []).append(p); dot(ctx['R'], p, s); n += 1      # 별 판(G)이 아니라 선 판(R)에: 실시간에서 별이 켜질 때 띠가 하얗게 뭉치지 않는다
        if n > 6500: break
    print('   금가루', n)
    srandan(ctx, D, R3)


# ───────────────────────── 스란(가장자리 금박 띠) ─────────────────────────
def gold_draw(c, pieces, fm):
    """조각을 금박 판으로 찍는다: 둘레를 비우고, 채우고, 골을 낸다."""
    for p in pieces:
        qs = [fm(q) for q in p.polys]; c.new_path(); Canvas._path(c, qs); c.set_operator(cairo.OPERATOR_DEST_OUT); c.fill_preserve(); c.set_line_width(2*p.gap); c.stroke(); c.set_operator(cairo.OPERATOR_OVER); c.new_path(); Canvas._path(c, qs); c.fill()
        c.set_operator(cairo.OPERATOR_DEST_OUT)
        for l, w in p.lines: c.new_path(); Canvas._path(c, [fm(l)], False); c.set_line_width(max(1.15, w)); c.stroke()
        c.set_operator(cairo.OPERATOR_OVER)


def gold_lotus(R, rng):
    """금박 연꽃(옆모습): 굵은 골로 나뉜 뾰족한 꽃잎."""
    out = []; b = np.array([0, -.42*R])
    def P(a, L, W, **k): return place([petal(L*R, W*R, rng, scal=0, veins=0, shard=0, gap=1.1, tip=.05, waist=.52, base=.22, **k)], b, a)
    for a, l, w in ((-1.42, .98, .24), (1.42, .98, .24), (-1.0, 1.16, .27), (1.0, 1.16, .27), (-.52, 1.30, .28), (.52, 1.30, .28), (0, 1.40, .29)): out += P(a, l, w)
    for a, l, w in ((-1.18, .74, .20), (1.18, .74, .20), (-.40, .86, .25), (.40, .86, .25), (0, .62, .21)): out += P(a, l, w)
    out.append(Piece([ellipse(b, .20*R, .13*R)], gap=1.0, shard=0)); return out


def srandan(ctx, D, R3):
    """스란단처럼 두른 띠: 12차 이름을 담은 능화 창 열둘, 그 사이 연꽃 당초와 여의구름."""
    from table_rim import Field
    c = ctx['B']; text, circ = D['text'], D['circ']; R4 = 640.5; Rm = (R3+R4)/2; circ(ctx['R'], R4+3.6, .85); circ(ctx['R'], R4, 1.5); hh = (R4-R3)/2; S2 = math.pi/12*Rm
    for k in range(12):
        a0 = TAU*k/12; rng = np.random.default_rng(50+k)
        fm = lambda P, a0=a0: (lambda a, r: np.stack([r*np.sin(a), r*np.cos(a)], -1))(a0+np.asarray(P, float)[:, 0]/Rm, Rm+np.asarray(P, float)[:, 1])
        # 능화 창
        t = np.linspace(0, TAU, 240, endpoint=False); lob = 1+.065*np.abs(np.sin(t*4+math.pi/2))**.7; E = np.stack([31.5*np.cos(t)*lob, 19.6*np.sin(t)*lob], -1); F2 = E*[1+3.9/33, 1+3.9/20.5]
        gold_draw(c, [Piece([F2], gap=1.6, shard=0)], fm); gold_draw(c, [Piece([E*[1+2.5/33, 1+2.5/20.5]], gap=0, shard=0, kind='cut')], fm)
        c.set_operator(cairo.OPERATOR_DEST_OUT); c.new_path(); Canvas._path(c, [fm(E*[1+2.6/33, 1+2.6/20.5])]); c.fill(); c.set_operator(cairo.OPERATOR_OVER)
        for i, ch in enumerate(CHA[k]): p = fm(np.array([[(i-.5)*23.5, 0]]))[0]; text(ch, p, 20.5, -(a0+(i-.5)*23.5/Rm), D['fA'], 1.2, .20)
        # 창 양옆 당초: 오른쪽을 짓고 뒤집는다. 잎 → 줄기 → 꽃 순으로 찍어 줄기가 끊기지 않게 한다
        poly = np.array([[37.0, -hh+2.8], [S2-15, -hh+2.8], [S2-15, hh-2.8], [37.0, hh-2.8]]); F = Field(poly, rng); stems = []
        def st(pts, w0, w1, tip=2.1): q = cr(np.array(pts, float), 140); pc = [stem(q, w0, w1, seg=999, rng=rng, taper_end=bool(tip), gap=.95)]+([ball(q[-1], tip, gap=.9)] if tip else []); stems.extend(pc); F.add(pc, q, grow=.45)
        st([(38, -11), (46, -19.5), (61, -23), (79, -21), (98, -22), (116, -17), (124.5, -3), (119, 11.5), (107, 16.5), (100, 9.5)], 2.5, 1.7); st([(45.5, -19), (42.5, -4), (46, 10), (56, 18), (65, 14.5)], 2.0, 1.6); st([(72, -21.8), (79.5, -16), (81, -9)], 2.3, 2.1, 0)
        fl = place(gold_lotus(20.5, rng), (81, -1.0)); F.add(fl, grow=.5); k0 = len(F.out); gold_leaves(F, rng); new = F.out[k0:]
        order = [p for p in new if p.cells is None]+[p for p in new if p.cells is not None]+stems+fl
        for m in (1, -1): gold_draw(c, [p.xf(np.diag([m, 1.]), np.zeros(2)) for p in order], fm)
        # 칸 사이 여의구름
        fc = lambda P, a0=a0: (lambda a, r: np.stack([r*np.sin(a), r*np.cos(a)], -1))(a0+(np.asarray(P, float)[:, 0]+S2)/Rm, Rm+np.asarray(P, float)[:, 1])
        gold_draw(c, place(cloud(13.2, rng, 0), (0, -1.5)), fc)
        for x, y, r in ((-13.5, 14.5, 1.5), (13.5, 14.5, 1.5), (0, -14.5, 1.5), (-8.5, -15.5, 1.0), (8.5, -15.5, 1.0)): gold_draw(c, [Piece([ellipse((x, y), r)], gap=0, shard=0)], fc)


def gold_leaves(F, rng):
    """금박용 굵은 잎: 자개보다 골이 넓고 수가 적다."""
    import table_art as T
    leaf0 = T.leaf; import table_rim as R
    def fat(sp, W, lobes=0, depth=.3, rng=None, asym=0., **k): return leaf0(sp, W*1.12, min(lobes, 2), .26, rng, asym, vein=False, shard=0, gap=1.05, half=.62)
    def thin(p, w0, w1, **k): return stem(p, 1.7, 1.45, seg=999, rng=rng, gap=.95)
    R.leaf, R.stem = fat, thin
    try: F.leaves(rmin=5.0, rmax=9.5, clear=1.35, n=26)
    finally: R.leaf, R.stem = leaf0, T.stem


# ───────────────────────── 부호거리장 ─────────────────────────
def sdf(b, out=2048, spread=16.):
    """8192² 래스터 → out² 부호거리(0.5=가장자리, ±spread px). 메모리를 아끼려 조각으로 나눠 잰다."""
    from scipy.ndimage import distance_transform_edt as edt
    f = N8//out; pad = int(spread*f)+6; T = N8//4; D = np.zeros((out, out), np.float32)
    for y in range(0, N8, T):
        for x in range(0, N8, T):
            y0, y1, x0, x1 = max(0, y-pad), min(N8, y+T+pad), max(0, x-pad), min(N8, x+T+pad); m = b[y0:y1, x0:x1] >= 128
            if m.any(): d = np.where(m, edt(m)-.5, -(edt(~m)-.5)).astype(np.float32)
            else: d = np.full(m.shape, -9999., np.float32)
            d = d[y-y0:y-y0+T, x-x0:x-x0+T]; h = f//2; c = (d[h-1::f, h-1::f]+d[h::f, h-1::f]+d[h-1::f, h::f]+d[h::f, h::f])/4; D[y//f:(y+T)//f, x//f:(x+T)//f] = c
    return np.clip(.5+D/f/(2*spread), 0, 1)


def make_gold(fonts, *paths):
    from PIL import Image
    buf, ctx, D = draw_gold(fonts); finish_gold(buf, ctx, D)
    Image.fromarray(np.stack([np.rint(buf[k].reshape(1024, N8//1024, 1024, N8//1024).mean((1, 3))).astype(np.uint8) for k in 'RGB'], -1)).save(paths[1], compress_level=6)      # 작아 보일 때(멀리·비스듬히) 쓰는 면적 피복
    Image.fromarray(np.stack([np.rint(sdf(buf[k])*255).astype(np.uint8) for k in 'RGB'], -1)).save(paths[0], compress_level=6)
