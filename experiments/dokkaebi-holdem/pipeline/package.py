"""모듈 산출물 → assets/ (webp·bin·manifest.json). `python package.py [chars cards matte coin scene env] manifest`  — 부분만 다시 해도 된다.
텍스처는 두 장으로 줄인다: _col (색 × 미세 음영), _nr (법선 xy + 거칠기). 금속이 섞인 재질만 _orm 을 따로 둔다."""
import os, sys, json, glob, hashlib, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); ROOT = os.path.dirname(HERE); OUT = ROOT+'/assets/'; WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')); Image.MAX_IMAGE_PIXELS = None
PART = WORK+'/scene/parts.json'
def part(k, v): os.makedirs(os.path.dirname(PART), exist_ok=True); d = json.load(open(PART)) if os.path.exists(PART) else {}; d[k] = v; json.dump(d, open(PART, 'w'))
def webp(im, name, q=86, size=None, lossless=False, aq=90):
    if not isinstance(im, Image.Image): im = Image.open(im)
    if im.mode not in ('RGB', 'RGBA'): im = im.convert('RGB')
    if size and im.size != size: im = im.resize(size, Image.LANCZOS)
    p = OUT+name+'.webp'; im.save(p, quality=q, method=5, lossless=lossless, alpha_quality=aq, exact=True); return name, os.path.getsize(p)//1024
def pool(jobs): 
    with ThreadPoolExecutor(3) as ex: r = list(ex.map(lambda j: webp(*j[0], **j[1]), jobs))
    print(' '.join(f'{n}:{k}' for n, k in r), '| 합', sum(k for _, k in r), 'KB', flush=True)

def chars():
    import shutil; names = []; J = []
    for p in sorted(glob.glob(WORK+'/chars/tex/chr_*.png')): n = os.path.basename(p)[:-4]; im = Image.open(p); big = max(im.size) > 1024; names.append(n); J.append(((im, n), dict(q=88 if n.endswith('_nrm') else 84, size=(im.size[0], im.size[1]) if not big else im.size)))
    for k in ('yangban', 'gaksi', 'beom'):
        for m, q in (('col', 90), ('nrm', 90), ('orm', 86)): n = f'mask_{k}_{m}'; names.append(n); J.append(((WORK+f'/masks/tex/{n}.png', n), dict(q=q)))
        shutil.copy(WORK+f'/chars/char_{k}.pak', OUT+f'char_{k}.bin')
    pool(J); part('chars', names)

def cards():
    C = WORK+'/cards/'; J = []
    for s in 'shdc': J += [((C+f'sheet_{s}.webp', f'sheet_{s}'), dict(q=88)), ((C+f'sheet_{s}_foil.webp', f'sheet_{s}_foil'), dict(q=80))]
    J += [((C+'back.webp', 'back'), dict(q=90)), ((C+'back_foil.webp', 'back_foil'), dict(q=84)), ((C+'back_nrm.webp', 'back_nrm'), dict(q=88)), ((C+'coin_nrm.png', 'coin_nrm'), dict(q=92)), ((C+'coin_mask.png', 'coin_mask'), dict(q=88))]; pool(J)

def coin():
    from kit import reset, bpy; import pack
    reset(); bpy.ops.import_scene.gltf(filepath=WORK+'/cards/coin.glb'); o = [o for o in bpy.data.objects if o.type == 'MESH'][0]; d = pack.merge(pack.corner_arrays(o), 'coin'); d['mat'] = 'coin'; pack.write_pak(OUT+'coin.bin', [pack.quantize(d)])

def matte():
    M = WORK+'/matte/'; J = [((M+n+'.webp', n), dict(q=q)) for n, q in (('pano_moon', 90), ('pano_dawn', 88), ('pano_alpha', 90), ('pano_fx', 86), ('moon', 92), ('clouds', 86))]; pool(J)

def scene():
    import scene_export; scene_export.main(part, pool, OUT)
def env():
    import bake_env; bake_env.main(part, OUT)

def mini():
    """길잡이와 액수 창에 쓰는 작은 카드: 가로 13장(2..A) × 세로 네 무늬 한 장"""
    w, h = 116, 162; S = Image.new('RGBA', (13*w, 4*h))
    for j, s in enumerate('shdc'):
        im = Image.open(OUT+f'sheet_{s}.webp').convert('RGBA'); cw, ch = im.size[0]/7, im.size[1]/2
        for r in range(13): x, y = r % 7, r//7; S.paste(im.crop((round(x*cw), round(y*ch), round((x+1)*cw), round((y+1)*ch))).resize((w, h), Image.LANCZOS), (r*w, j*h))
    print(webp(S, 'cards_mini', q=88))

def half():
    """휴대폰·저사양용: 긴 변이 1024 이상인 그림을 줄여 half.bin 한 파일에 잇는다. 카드는 글자가 또렷하도록 덜 줄인다"""
    import io; J = []
    for p in sorted(glob.glob(OUT+'*.webp')):
        n = os.path.basename(p)[:-5]; im = Image.open(p)
        if max(im.size) < 1024 or n.startswith(('ui_', 'gar_ground_l')) or n in ('env', 'ink', 'ink_h', 'cards_mini'): continue
        J.append((n, p, .71 if n.startswith('sheet_') and not n.endswith('foil') else .5))
    def one(j): n, p, k = j; im = Image.open(p); b = io.BytesIO(); im.resize((round(im.size[0]*k), round(im.size[1]*k)), Image.LANCZOS).save(b, 'WEBP', quality=88 if n.endswith(('_nr', '_nrm', '_orm')) or k > .5 else 84, method=5, alpha_quality=88, exact=True); return n, b.getvalue(), k
    with ThreadPoolExecutor(3) as ex: R = list(ex.map(one, J))
    head = b'DKHALF1\0'.ljust(16, b'\0'); at, m = len(head), {}   # 머리표: 첫 그림의 표식 때문에 묶음 전체가 그림 파일로 오인되지 않게 한다
    with open(OUT+'half.bin', 'wb') as f:
        f.write(head)
        for n, b, k in R: f.write(b); m[n] = [at, len(b), k]; at += len(b)
    part('half', m); print('half', len(m), '장', round(at/1e6, 2), 'MB')

def manifest():
    d = json.load(open(PART)); lost = [k for k in ('chars', 'mats', 'scene', 'lm', 'nodes', 'spots', 'ground') if k not in d]
    if lost: raise SystemExit(f'manifest 에 빠진 조각: {lost} (package.py scene 을 다시 돌릴 것)')
    files = {os.path.basename(p): os.path.getsize(p) for p in sorted(glob.glob(OUT+'*')) if not p.endswith('manifest.json')}; skip = lambda f: f.startswith('font_') or f in ('ink.webp', 'half.bin', 'cards_mini.webp'); d['total'] = sum(v for k, v in files.items() if not skip(k)); H = d.get('half', {}); d['totalHalf'] = sum(v for k, v in files.items() if not skip(k) and k[:-5] not in H)+files.get('half.bin', 0); json.dump(d, open(OUT+'manifest.json', 'w'), separators=(',', ':'), ensure_ascii=False); print('manifest', len(files), '파일', round(sum(files.values())/1e6, 1), 'MB')

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for k in sys.argv[1:]: t = time.time(); globals()[k](); print('──', k, round(time.time()-t, 1), 's', flush=True)
