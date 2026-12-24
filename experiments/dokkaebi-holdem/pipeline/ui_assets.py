"""화면용 에셋: 글꼴 추리기(쓰는 글자만 woff2) · 먹 붓자국 · 자개 테 · 엽전 그림. `python ui_assets.py [fonts|ink|frame|coinicon]`"""
import os, sys, glob, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = ROOT+'/assets/'; WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))
FONTS = dict(font_title='SongMyung-Regular', font_body='GowunBatang-Regular', font_bold='GowunBatang-Bold', font_heo='YeonSung-Regular', font_gaksi='NanumBrushScript-Regular', font_beom='EastSeaDokdo-Regular', font_hanja='../pavilion/fonts/YujiSyuku-Regular')

def fonts():
    from fontTools import subset
    from fontTools.ttLib import TTFont
    src = [p for p in glob.glob(ROOT+'/src/**/*.js', recursive=True)+[ROOT+'/index.html']]; text = ''.join(open(p, encoding='utf8').read() for p in src); base = set(text) | set(map(chr, range(32, 127))) | set('0123456789…·—–½¾×“”‘’→←↑↓♠♥♦♣●○△▲▼+−%')
    lines = open(ROOT+'/src/game/lines.js', encoding='utf8').read(); part = lambda a, b: set(lines[lines.index(a):lines.index(b) if b else None]); basic = set(map(chr, range(32, 127))) | set('…·—“”‘’!?~올인')
    want = dict(font_hanja=set('子丑寅卯辰巳午未申酉戌亥更時初二三四五月下亭先夜宴'), font_heo=part('  yangban: {', '  gaksi: {') | basic, font_gaksi=part('  gaksi: {', '  beom: {') | basic, font_beom=part('  beom: {', 'export const NARRATION') | basic)
    for out, name in FONTS.items():
        f = TTFont(f'{WORK}/fonts/{name}.ttf'); cm = f.getBestCmap(); ch = {c for c in want.get(out, base) if ord(c) in cm and ord(c) >= 32}; miss = {c for c in want.get(out, base) if ord(c) > 0x2000 and ord(c) not in cm}
        o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']; o.hinting = False; o.name_IDs = [0, 1, 2, 13, 14]; o.notdef_outline = True; o.desubroutinize = True; s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in ch]); s.subset(f); f.flavor = 'woff2'; f.save(OUT+out+'.woff2'); print(out, len(ch), '자', os.path.getsize(OUT+out+'.woff2')//1024, 'KB', '없는 글자:', ''.join(sorted(miss))[:40])

def _noise(rng, n, L):
    """1차원 매끈한 잡음(0..1), 길이 n 안에 마디 L 개"""
    k = rng.random(int(L)+3); t = np.linspace(0, L, n); i = t.astype(int); f = t-i; f = f*f*(3-2*f); return k[i]*(1-f)+k[i+1]*f
def _field(rng, h, w, ly, lx):
    k = rng.random((int(ly)+3, int(lx)+3)); y = np.linspace(0, ly, h); x = np.linspace(0, lx, w); iy, ix = y.astype(int), x.astype(int); fy, fx = y-iy, x-ix; fy = (fy*fy*(3-2*fy))[:, None]; fx = (fx*fx*(3-2*fx))[None]
    return (k[iy][:, ix]*(1-fx)+k[iy][:, ix+1]*fx)*(1-fy)+(k[iy+1][:, ix]*(1-fx)+k[iy+1][:, ix+1]*fx)*fy

def stroke(W, H, seed=7, load=1.2, dry=1., wob=.05, half=.36, head=.045, body=.16):
    """왼쪽에서 오른쪽으로 그은 큰 붓 한 획의 짙기(0..1). 털마다 머금은 먹이 달라 끝으로 갈수록 갈라진다(비백)."""
    rng = np.random.default_rng(seed); y, x = np.mgrid[0:H, 0:W].astype(np.float32); u = x/W; v = y/H
    c = .5+wob*(_noise(rng, W, 2.4)-.5)*2; hw = half+.05*(_noise(rng, W, 4)-.5)+.012*(_noise(rng, W, 17)-.5)+.007*(_noise(rng, W, 120)-.5); hw *= np.clip(np.linspace(0, 1, W)/head, 0, 1)**.22*(1-.22*np.clip((np.linspace(0, 1, W)-.72)/.28, 0, 1)); s = (v-c[None])/np.maximum(hw[None], 1e-3)
    B = 2048; br = .42*_noise(rng, B, 22)+.33*_noise(rng, B, 90)+.25*_noise(rng, B, 330); br = (br-br.min())/(br.max()-br.min()); sway = (.035*(_noise(rng, W, 3)-.5)+.010*(_noise(rng, W, 30)-.5))[None]; b = np.interp(((s*.5+.5+sway)*(B-1)).ravel(), np.arange(B), br).reshape(H, W)
    paper = .6*_field(rng, H, W, H/5, W/42)+.4*_field(rng, H, W, H/2.6, W/7); dep = dry*np.clip((u-.30)/.70, 0, 1)**1.25
    a = load-dep*1.18-(b*.85+paper*.55)*(body+(1.14-body)*np.clip((u-.12)/.88, 0, 1)); a = np.clip(a*4.2, 0, 1); a *= np.clip((1-np.abs(s))*np.maximum(hw[None], .01)*H*.33-(b-.5)*3.0-(paper-.5)*2.4, 0, 1)
    a *= (1-np.clip((u-(.90+.09*(b-.5)*2))/.05, 0, 1))*np.clip((u-head*(.10+.55*b+.9*s*s*s*s))/(.006+.02*paper), 0, 1)
    for _ in range(12): # 튄 먹
        px, py, r = rng.uniform(.02, .98)*W, (rng.choice([.5-half-.07, .5+half+.07])+rng.normal()*.035)*H, abs(rng.normal())*H*.0045+H*.0025; a = np.maximum(a, np.clip(r-np.hypot((x-px)*.8, y-py)+.5, 0, 1)*.8)
    return a

def _mask(a, name, q=74):
    from PIL import Image
    im = np.zeros((*a.shape, 4), np.uint8); im[..., 3] = (np.clip(a, 0, 1)*255+.5).astype(np.uint8); Image.fromarray(im).save(OUT+name+'.webp', quality=50, alpha_quality=q, method=6); print(name, os.path.getsize(OUT+name+'.webp')//1024, 'KB')
def ink():
    """세로 큰 글씨 뒤의 먹(위에서 아래로), 이름표 뒤의 가로 붓자국"""
    _mask(np.rot90(stroke(1000, 520, 11, 1.14, .92, .03, .38, .05, .55), -1), 'ink'); _mask(stroke(640, 200, 5, 1.16, .92, .05, .37, .03), 'ink_h')

def _nacre(W, S, rng, n=1500):
    """자개 조각의 빛깔: 조각마다 다르고, 틈이 가늘게 갈라진다"""
    from PIL import Image
    from scipy.spatial import cKDTree
    P = rng.random((n, 2))*W; y, x = np.mgrid[0:W:2, 0:W:2]; d, i = cKDTree(P).query(np.stack([x.ravel(), y.ravel()], 1), 2); i = i[:, 0].reshape(x.shape); gap = np.clip((d[:, 1]-d[:, 0]).reshape(x.shape)/(1.7*S), 0, 1); pal = np.array([[168, 240, 226], [246, 206, 232], [255, 238, 200], [200, 206, 255], [196, 246, 206], [250, 250, 246]], np.float32)
    h = rng.random((len(P), 2)); c0 = pal[(h[:, 0]*6).astype(int)]; c1 = pal[(h[:, 1]*6).astype(int)]; f = .5+.5*np.sin((x*np.cos(h[i, 0]*6.28)+y*np.sin(h[i, 0]*6.28))/(7.*S)+h[i, 1]*6.28); col = c0[i]*(1-f[..., None])+c1[i]*f[..., None]; col *= (.74+.30*rng.random(len(P))[i])[..., None]*(.45+.55*gap[..., None])
    return col

def plate(S=6, N=192):
    """단추의 테: 바깥 금선, 안쪽에 끊음질한 자개 줄, 모서리는 능화창처럼 오목하게 파고 매화 한 송이를 놓는다. 한 변 48px 로 아홉 조각."""
    from PIL import Image, ImageDraw
    import math; W = N*S; rng = np.random.default_rng(4); I = lambda: Image.new('L', (W, W), 0); r_ = lambda a: [round(v*S) for v in a]
    gold = I(); g = ImageDraw.Draw(gold); g.rounded_rectangle(r_((2.5, 2.5, N-2.5, N-2.5)), 11*S, outline=255, width=round(3.2*S)); pearl = I(); p = ImageDraw.Draw(pearl); shade = I(); q = ImageDraw.Draw(shade); q.rounded_rectangle(r_((0, 0, N, N)), 13*S, outline=255, width=round(2.4*S)); q.rounded_rectangle(r_((5.7, 5.7, N-5.7, N-5.7)), 9*S, outline=170, width=round(1.6*S))
    m, R, w = 13., 15., 2.9
    def dot(x, y, r, d=p, f=255): d.ellipse([(x-r)*S, (y-r)*S, (x+r)*S, (y+r)*S], fill=f)
    for k in range(4):
        def T(x, y): return [(x, y), (N-y, x), (N-x, N-y), (y, N-x)][k]
        a, b = T(m+R+2, m), T(N-m-R-2, m); p.line([(a[0]*S, a[1]*S), (b[0]*S, b[1]*S)], fill=255, width=round(w*S))
        for t in np.linspace(0, math.pi/2, 90): X, Y = T(m+R*math.cos(t), m+R*math.sin(t)); dot(X, Y, w/2)
        for j in range(5):  # 매화
            t = 2*math.pi*j/5+.3; X, Y = T(m+2.2+4.6*math.cos(t), m+2.2+4.6*math.sin(t)); dot(X, Y, 3.5)
        X, Y = T(m+2.2, m+2.2); dot(X, Y, 1.9, p, 0); dot(X, Y, 1.9, g)
    cut = ImageDraw.Draw(pearl)
    for t in np.arange(48+8, N-48, 16.):   # 끊음질 자국
        for x0, y0, x1, y1 in ((t, m-3, t+1.1, m+3), (t, N-m-3, t+1.1, N-m+3), (m-3, t, m+3, t+1.1), (N-m-3, t, N-m+3, t+1.1)): cut.rectangle([x0*S, y0*S, x1*S, y1*S], fill=0)
    dn = lambda im: np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float32)/255; col = np.asarray(Image.fromarray(np.uint8(np.clip(_nacre(W, S, rng, 900), 0, 255))).resize((N, N), Image.LANCZOS)).astype(np.float32)/255
    G_, Q, H = dn(gold), dn(pearl), dn(shade)*.75; sh = np.linspace(1.16, .74, N)[:, None]; gc = np.array([.95, .74, .42])*(sh+.10*np.sin(np.arange(N)*.21)[None])[..., None]; out = np.zeros((N, N, 3), np.float32); al = H
    out = out*(1-Q[..., None])+col*Q[..., None]; al = np.maximum(al, Q); out = out*(1-G_[..., None])+gc*G_[..., None]; al = np.maximum(al, G_)
    im = Image.fromarray(np.uint8(np.clip(np.dstack([out, al]), 0, 1)*255+.5)); im.save(OUT+'ui_plate.webp', quality=92, alpha_quality=94, method=6, exact=True); print('ui_plate', os.path.getsize(OUT+'ui_plate.webp')//1024, 'KB')

def frame(S=4, N=288):
    """창과 단추 묶음의 테: 옻칠 위에 금선 두 줄, 그 사이에 자개 번개무늬, 모서리에는 자개 연꽃. border-image 로 아홉 조각 내어 쓴다(한 변 72px)."""
    from PIL import Image, ImageDraw
    from scipy.spatial import cKDTree
    import math; W = N*S; rng = np.random.default_rng(9); I = lambda: Image.new('L', (W, W), 0); r_ = lambda a: [round(v*S) for v in a]
    base = I(); ImageDraw.Draw(base).rounded_rectangle(r_((3, 3, N-3, N-3)), 13*S, fill=255, outline=None); hole = ImageDraw.Draw(base); hole.rounded_rectangle(r_((40, 40, N-40, N-40)), 7*S, fill=0)
    gold = I(); g = ImageDraw.Draw(gold); g.rounded_rectangle(r_((4, 4, N-4, N-4)), 12*S, outline=255, width=round(2.6*S)); g.rounded_rectangle(r_((36, 36, N-36, N-36)), 8*S, outline=255, width=round(2.2*S)); g.rounded_rectangle(r_((9.5, 9.5, N-9.5, N-9.5)), 9*S, outline=190, width=round(1.0*S))
    pearl = I(); p = ImageDraw.Draw(pearl); w = round(3.3*S)
    def fret(ox, oy, rot):   # 24px 마디의 번개무늬(뇌문)
        pts = [(0, 17), (0, 0), (17, 0), (17, 12), (6, 12), (6, 6.4), (11.4, 6.4)]; c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][rot]
        q = [((x-8.5)*c-(y-8.5)*s+ox, (x-8.5)*s+(y-8.5)*c+oy) for x, y in pts]; p.line([(a*S, b*S) for a, b in q], fill=255, width=w, joint='curve'); [p.rectangle([a*S-w/2, b*S-w/2, a*S+w/2, b*S+w/2], fill=255) for a, b in q]
    for k in range(6): t = 72+12+k*24; fret(t, 23, 0); fret(N-23, t, 1); fret(t, N-23, 2); fret(23, t, 3)
    for cx, cy, sx, sy in ((0, 0, 1, 1), (N, 0, -1, 1), (0, N, 1, -1), (N, N, -1, -1)):
        X, Y = cx+sx*31, cy+sy*31
        for k in range(8):   # 여덟 잎 연꽃
            a = math.pi/4*k+math.pi/8; L = 19.; q = []; 
            for t in np.linspace(0, 1, 15): r = 5+L*t*.78; d = 5.6*math.sin(math.pi*t**.8); q.append((X+math.cos(a)*r-math.sin(a)*d, Y+math.sin(a)*r+math.cos(a)*d))
            for t in np.linspace(1, 0, 15): r = 5+L*t*.78; d = -5.6*math.sin(math.pi*t**.8); q.append((X+math.cos(a)*r-math.sin(a)*d, Y+math.sin(a)*r+math.cos(a)*d))
            p.polygon([(a_*S, b_*S) for a_, b_ in q], fill=255)
        g.ellipse([(X-4.2)*S, (Y-4.2)*S, (X+4.2)*S, (Y+4.2)*S], fill=255)
        for k in (0, 1): # 모서리에서 뻗은 넝쿨
            for t in np.linspace(0, 1, 60): a = t*4.6; r = 10*(1-t*.72); ox, oy = 56+10-r*math.cos(a), 23+r*math.sin(a)*.8; ox, oy = (ox, oy) if not k else (oy, ox); p.ellipse([(cx+sx*ox)*S-w*.42, (cy+sy*oy)*S-w*.42, (cx+sx*ox)*S+w*.42, (cy+sy*oy)*S+w*.42], fill=255)
    dn = lambda im: np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float32)/255
    # 자개 조각: 조각마다 빛깔이 다르고 틈이 가늘게 갈라진다
    P = rng.random((1500, 2))*W; y, x = np.mgrid[0:W:2, 0:W:2]; d, i = cKDTree(P).query(np.stack([x.ravel(), y.ravel()], 1), 2); i = i[:, 0].reshape(x.shape); gap = np.clip((d[:, 1]-d[:, 0]).reshape(x.shape)/(1.7*S), 0, 1); pal = np.array([[168, 240, 226], [246, 206, 232], [255, 238, 200], [200, 206, 255], [196, 246, 206], [250, 250, 246]], np.float32)
    h = rng.random((len(P), 2)); c0 = pal[(h[:, 0]*6).astype(int)]; c1 = pal[(h[:, 1]*6).astype(int)]; f = .5+.5*np.sin((x*np.cos(h[i, 0]*6.28)+y*np.sin(h[i, 0]*6.28))/(7.*S)+h[i, 1]*6.28); col = c0[i]*(1-f[..., None])+c1[i]*f[..., None]; col *= (.74+.30*rng.random(len(P))[i])[..., None]*(.45+.55*gap[..., None]); col = np.asarray(Image.fromarray(np.uint8(np.clip(col, 0, 255))).resize((N, N), Image.LANCZOS)).astype(np.float32)/255
    B, G_, Q = dn(base), dn(gold), dn(pearl); sh = np.linspace(1.12, .80, N)[:, None]; out = np.zeros((N, N, 3), np.float32)+np.array([.030, .034, .055]); out = out*(1-Q[..., None])+col*Q[..., None]*.96; gc = np.array([.93, .72, .40])*(sh+.10*np.sin(np.arange(N)*.21)[None])[..., None]; out = out*(1-G_[..., None])+gc*G_[..., None]; al = np.maximum(B, np.maximum(G_, Q))
    im = Image.fromarray(np.uint8(np.clip(np.dstack([out, al]), 0, 1)*255+.5)); im.save(OUT+'ui_frame.webp', quality=92, alpha_quality=92, method=6, exact=True); print('ui_frame', os.path.getsize(OUT+'ui_frame.webp')//1024, 'KB')

def coinicon(px=160):
    """단추와 액수 옆에 쓰는 엽전 그림(금 엽전을 실제로 렌더)"""
    from kit import reset, bpy, camera, light, render, mat_tex; from PIL import Image; from mathutils import Matrix; import math
    C = WORK+'/cards/'; T = {}; tmp = WORK+'/cards/tmp/'; os.makedirs(tmp, exist_ok=True)
    for k in ('col', 'orm'): T[k] = tmp+f'icon_{k}.png'; Image.open(C+f'coin_500_{k}.webp').convert('RGB').save(T[k])
    reset(96, px, px, 0.); bpy.ops.import_scene.gltf(filepath=C+'coin.glb'); o = [o for o in bpy.data.objects if o.type == 'MESH'][0]; bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4); o.parent = None; m = mat_tex('coin', col=T['col'], nrm=C+'coin_nrm.png', orm=T['orm']); o.data.materials.clear(); o.data.materials.append(m)
    sc = bpy.context.scene; sc.render.film_transparent = True; r = max(o.dimensions[0], o.dimensions[1])/2; w = sc.world.node_tree.nodes['Background']; w.inputs[0].default_value = (.20, .24, .34, 1); w.inputs[1].default_value = 1.2
    for p, e, c in (((-.10, -.10, .16), .55, (1, .80, .52)), ((.14, .10, .09), .28, (.62, .78, 1)), ((.02, .16, .12), .30, (1, .9, .75))): light('AREA', p, e, c, .10, target=(0, 0, 0))
    cam = camera((0, -.0001, .4), (0, 0, 0), 30, 'c'); cam.data.type = 'ORTHO'; cam.data.ortho_scale = r*2.06; render(tmp+'icon.png', cam); im = Image.open(tmp+'icon.png').convert('RGBA'); im.save(OUT+'ui_coin.webp', quality=92, alpha_quality=95, method=6); print('ui_coin', im.size, os.path.getsize(OUT+'ui_coin.webp')//1024, 'KB')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); a = sys.argv[1:] or ['fonts', 'ink', 'frame', 'plate', 'coinicon']; [globals()[k]() for k in a]
