"""원경(matte) 전체 재생성: 침식 지형 → 파노라마 조각 렌더(Cycles) → 안개·색보정 합성 → webp 6장(pano_moon·dawn·alpha·fx, moon, clouds) + 검수 그림 + matte.blend.
`python matte.py` 한 번이면 처음부터 끝까지 만들어진다. 이미 만든 조각은 코드가 그대로면 건너뛴다.
옵션: --s 과표본 배율(기본 3) --spp 표본수 --test(파노라마를 preview 에만) --steps sky,render,comp,check,blend"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from matte_core import *
import argparse, subprocess, json
import matte_comp as MC

HERE = os.path.dirname(os.path.abspath(__file__))


def build():
    """원경의 모든 오브젝트(지형·숲·암자·언 폭포)를 현재 씬에 만들고 목록을 돌려준다. 파노라마용보다 성긴 격자."""
    import matte_scene as MS
    return MS.build(-100., 100., MS.PX*5, trees=True, wide=False)


def plan(S, spp, n=16):
    """조각별 (과표본, 표본수). 화면에 거의 나오지 않는 바깥(|방위| > 50도)은 2배 과표본으로 줄인다."""
    return [(S, spp) if S < 3 or -52 < a0+6 < 58 else (2, spp) for i, c0, c1, a0, a1 in MC.slices(n)]


def paths(S, spp): return [f'{EXR}/s{s}_{i:02d}.exr' for i, (s, q) in enumerate(plan(S, spp))]


def render(S, spp, n=16):
    """조각마다 별도 프로세스로 렌더해 메모리를 비운다. 코드·설정이 같으면 건너뛰고, 화면 한가운데 조각부터 굽는다."""
    import matte_scene as MS
    sl, pl, fs = MC.slices(n), plan(S, spp, n), paths(S, spp)
    for i in sorted(range(n), key=lambda i: abs(sl[i][3]+6-10)):
        (s, q), f, (_, c0, c1, a0, a1) = pl[i], fs[i], sl[i]; ok = f+'.key'; key = f'{MS.scene_key()}_{s}_{q}_{n}'
        if os.path.exists(f) and os.path.exists(ok) and open(ok).read() == key: continue
        for k in range(4):                     # 메모리가 모자라 죽으면 잠시 쉬었다 다시 한다
            t = time.time(); r = subprocess.run([sys.executable, HERE+'/matte_scene.py', '--az', repr(a0), repr(a1), '--el', repr(MC.E0), repr(MC.E1), '--s', str(s), '--spp', str(q), '--o', f's{s}_{i:02d}', '--only'], capture_output=True, text=True)
            if not r.returncode and os.path.exists(f) and os.path.getmtime(f) > t: break
            print(f'조각 {i} 실패({r.returncode})', r.stderr[-300:], flush=True); time.sleep(25)
        else: raise SystemExit(f'조각 {i} 렌더 실패')
        open(ok, 'w').write(key); print(f'조각 {i} {a0:.1f}..{a1:.1f} x{s} {time.time()-t:.0f}s', flush=True)


def main():
    p = argparse.ArgumentParser(); p.add_argument('--s', type=int, default=3); p.add_argument('--spp', type=int, default=8); p.add_argument('--test', action='store_true'); p.add_argument('--steps', default='sky,render,comp,check,blend'); a = p.parse_args(); st = a.steps.split(','); d = PREV+'/test_' if a.test else OUT+'/'
    if 'sky' in st: import matte_sky; matte_sky.build_sky()
    if 'render' in st: render(a.s, a.spp)
    if 'comp' in st: C, A = MC.assemble(paths(a.s, a.spp), [s for s, q in plan(a.s, a.spp)], fx=True); MC.write_webp(d+'pano_fx.webp', MC.box(C['fx'], 2), 88, 3); MC.write_webp(d+'pano_moon.webp', C['moon'], 93); MC.write_webp(d+'pano_dawn.webp', C['dawn'], 93, 1); MC.write_webp(d+'pano_alpha.webp', np.repeat(A[..., None], 3, 2), 95, 2)
    if 'check' in st:
        import matte_check as Q; from PIL import Image
        g = lambda n: np.asarray(Image.open(d+n).convert('RGB'), np.float32)/255; al = g('pano_alpha.webp')[..., 0]
        for m in ('moon', 'dawn'): Q.all_views(g(f'pano_{m}.webp'), al, ('test_' if a.test else 'final_')+m, m)
    if 'blend' in st and not a.test:
        import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); o = build()
        for x in [x for x in bpy.data.objects if x.type in ('LIGHT', 'CAMERA')]: bpy.data.objects.remove(x)   # 최종 물체만 남긴다
        o = list(bpy.data.objects); print('오브젝트', [(x.name, len(x.data.polygons) if x.type == 'MESH' else x.type) for x in o]); bpy.ops.wm.save_as_mainfile(filepath=OUT+'/matte.blend', compress=True)


if __name__ == '__main__': main()
