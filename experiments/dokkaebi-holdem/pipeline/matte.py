"""원경(matte) 전체 재생성: 침식 지형 → 파노라마 조각 렌더(Cycles) → 안개·색보정 합성 → webp 6장 + 검수 그림 + matte.blend.
`python matte.py` 한 번이면 처음부터 끝까지 만들어진다. 이미 만든 조각은 코드가 그대로면 건너뛴다.
옵션: --s 과표본 배율(기본 2) --spp 표본수 --test(파노라마를 preview 에만) --steps sky,render,comp,check,blend"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from matte_core import *
import argparse, subprocess, json
import matte_comp as MC

HERE = os.path.dirname(os.path.abspath(__file__))


def build():
    """원경의 모든 오브젝트(지형·숲·암자·언 폭포)를 현재 씬에 만들고 목록을 돌려준다. 파노라마용보다 성긴 격자."""
    import matte_scene as MS
    return MS.build(-100., 100., MS.PX*5, trees=True, wide=False)


def render(S, spp, n=16):
    """조각마다 별도 프로세스로 렌더해 메모리를 비운다. 코드·설정이 같으면 건너뛴다."""
    import matte_scene as MS
    key = f'{MS.scene_key()}_{S}_{spp}_{n}'; files = []
    for i, c0, c1, a0, a1 in MC.slices(n):
        f = f'{EXR}/s{S}_{i:02d}.exr'; ok = f+'.key'; files.append(f)
        if os.path.exists(f) and os.path.exists(ok) and open(ok).read() == key: continue
        t = time.time(); r = subprocess.run([sys.executable, HERE+'/matte_scene.py', '--az', repr(a0), repr(a1), '--el', repr(MC.E0), repr(MC.E1), '--s', str(S), '--spp', str(spp), '--o', f's{S}_{i:02d}', '--only'], capture_output=True, text=True)
        if r.returncode: print(r.stdout[-1500:], r.stderr[-1500:]); raise SystemExit(f'조각 {i} 렌더 실패')
        open(ok, 'w').write(key); print(f'조각 {i} {a0:.1f}..{a1:.1f} {time.time()-t:.0f}s', flush=True)
    return files


def main():
    p = argparse.ArgumentParser(); p.add_argument('--s', type=int, default=2); p.add_argument('--spp', type=int, default=16); p.add_argument('--test', action='store_true'); p.add_argument('--steps', default='sky,render,comp,check,blend'); a = p.parse_args(); st = a.steps.split(','); d = PREV+'/test_' if a.test else OUT+'/'
    if 'sky' in st: import matte_sky; matte_sky.build_sky()
    if 'render' in st: files = render(a.s, a.spp)
    else: files = [f'{EXR}/s{a.s}_{i:02d}.exr' for i in range(16)]
    if 'comp' in st: C, A = MC.assemble(files, a.s); MC.write_webp(d+'pano_moon.webp', C['moon'], 93); MC.write_webp(d+'pano_dawn.webp', C['dawn'], 93, 1); MC.write_webp(d+'pano_alpha.webp', np.repeat(A[..., None], 3, 2), 95, 2)
    if 'check' in st:
        import matte_check as Q; from PIL import Image
        g = lambda n: np.asarray(Image.open(d+n).convert('RGB'), np.float32)/255; al = g('pano_alpha.webp')[..., 0]
        for m in ('moon', 'dawn'): Q.all_views(g(f'pano_{m}.webp'), al, ('test_' if a.test else 'final_')+m, m)
    if 'blend' in st and not a.test:
        import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); o = build(); print('오브젝트', [(x.name, len(x.data.polygons) if x.type == 'MESH' else x.type) for x in o]); bpy.ops.wm.save_as_mainfile(filepath=OUT+'/matte.blend', compress=True)


if __name__ == '__main__': main()
