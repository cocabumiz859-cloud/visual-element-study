"""화면용 에셋: 글꼴 추리기(쓰는 글자만 woff2) + 먹 붓자국 마스크. `python ui_assets.py [fonts|ink]`"""
import os, sys, glob, re
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = ROOT+'/assets/'; WORK = os.environ.get('HOLDEM_WORK', '/tmp/claude-0/s/291361299020/scratchpad/work')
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

def ink():
    from PIL import Image
    H, W = 900, 460; rng = np.random.default_rng(7); y, x = np.mgrid[0:H, 0:W].astype(np.float32); u, v = x/W, y/H
    def smooth(n, L):   # 1차원 매끈한 잡음
        k = rng.random(L+3); t = np.linspace(0, L, n); i = t.astype(int); f = t-i; f = f*f*(3-2*f); return k[i]*(1-f)+k[i+1]*f
    left = .15+.055*smooth(H, 5)+.018*smooth(H, 60); right = .86+.05*smooth(H, 6)-.02*smooth(H, 70); streak = sum(a*smooth(W, L) for a, L in ((.55, 40), (.3, 130), (.15, 400)))[None]
    drift = (smooth(H, 4)[:, None]-.5)*24; xi = np.clip(x+drift, 0, W-1).astype(int); st = np.broadcast_to(streak, (H, W))[np.arange(H)[:, None], xi]; grain = np.stack([smooth(H, 26) for _ in range(46)], 1); gi = np.clip(xi/W*45, 0, 44.99); g = grain[np.arange(H)[:, None], gi.astype(int)]*(1-gi % 1)+grain[np.arange(H)[:, None], np.minimum(gi.astype(int)+1, 45)]*(gi % 1)
    ink_ = 1.25-1.15*np.clip((v-.45)/.55, 0, 1)**1.6-.35*np.clip((.10-v)/.10, 0, 1); body = np.clip((ink_*1.0-.62*st*(.35+v)-.32*g*(.2+v)+.10)*3., 0, 1); e = np.minimum(u-left[:, None], right[:, None]-u); body *= np.clip(e*26-(st-.5)*1.3, 0, 1); top = .035+.03*smooth(W, 7)+.025*smooth(W, 70); bot = .93-.16*smooth(W, 60)-.05*smooth(W, 9); body *= np.clip((v-top[None])*30, 0, 1)*np.clip((bot[None]-v)*18, 0, 1)
    a = np.clip(body, 0, 1); im = np.zeros((H, W, 4), np.uint8); im[..., 3] = (a*255).astype(np.uint8); Image.fromarray(im).save(OUT+'ink.webp', quality=60, alpha_quality=70, method=6); print('ink', os.path.getsize(OUT+'ink.webp')//1024, 'KB')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); a = sys.argv[1:] or ['fonts', 'ink']; [globals()[k]() for k in a]
