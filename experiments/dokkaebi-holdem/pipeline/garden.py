"""눈 덮인 뜰 전체 만들기.
 python garden.py            → 처음부터 끝까지 만들어 work/garden/garden.blend 로 저장(텍스처·지형은 캐시)
 python garden.py assemble   → 이미 만들어 둔 조각(parts/*.blend)만 모아 저장
오브젝트·머티리얼 이름은 gar_ 로 시작한다. lm: 고정물 'yard', 먼 땅·얼음·흔들리는 것·빛나는 것 'none'.
모든 오브젝트의 정점색(Color) 알파는 흔들림 가중치(0 = 고정)이고, 흔들리는 것은 UV2 'Sway'(u=가중치, v=위상)도 갖는다."""
from garden_util import *
import garden_ground as GG, garden_pond as GP, garden_plum as GM, garden_stone as GS, garden_pine as GT

# (조각 이름, 만드는 함수) — 이름은 parts/<이름>.blend 와 같다
STEPS = [('ground', GG.build_ground), ('ice', GP.build_ice), ('rocks', GP.build_rocks), ('reeds', GP.build_reeds), ('lotus', GP.build_lotus), ('stones', GP.build_stones),
         ('plum', GM.build_plum), ('lantern', GS.build_lantern), ('jang', GS.build_jang), ('wall', GS.build_wall), ('pine', GT.build_pine), ('sotdae', GT.build_sotdae), ('shrub', GT.build_shrub)]

def finish(objs):
    """마무리 점검: 이름, 변환, 정점색 알파, 태그"""
    for o in objs:
        assert o.name.startswith('gar_') and o.type == 'MESH', o.name
        if o.modifiers: apply_mods(o)
        me = o.data; me.name = o.name
        if any(abs(v) > 1e-6 for v in o.rotation_euler) or any(abs(v-1) > 1e-6 for v in o.scale): apply_xform(o)
        ca = me.color_attributes.get('Color')
        if ca is None: ca = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); ca.data.foreach_set('color', np.tile(np.array([1, 1, 1, 0], np.float32), len(ca.data)))
        elif me.uv_layers.get('Sway') is None: c = np.empty(len(ca.data)*4, np.float32); ca.data.foreach_get('color', c); c[3::4] = 0; ca.data.foreach_set('color', c)
        o['sway'] = 1 if me.uv_layers.get('Sway') else 0; me.uv_layers.active = me.uv_layers['UVMap']; me.uv_layers['UVMap'].active_render = True
        if 'lm' not in o: tag(o, 'yard')
    return objs

def build():
    """현재 씬에 뜰의 모든 오브젝트를 만들고 목록을 돌려준다."""
    r = []
    for nm, f in STEPS: t = time.time(); r += f(); print('·', nm, round(time.time()-t, 1), 's', flush=True)
    return finish(r)

def assemble():
    """저장해 둔 조각을 불러와 합친다. 조각마다 따로 저장된 같은 머티리얼(gar_x.001 …)은 하나로 모은다."""
    objs = [o for nm, _ in STEPS for o in load_part(nm)]; first = {}
    for o in objs:
        for s in o.material_slots: m = s.material; s.material = first.setdefault(m.name.split('.')[0], m)
    for nm, m in first.items():
        q = bpy.data.materials.get(nm)
        if q is not None and q != m: q.name = nm+'_old'
        m.name = nm
    return finish(objs)

def report(objs):
    tot = 0
    for o in objs: t = tris([o]); tot += t; print(f"{o.name:30s} {t:7d}  lm={o['lm']:5s} sway={o['sway']} {','.join(m.name for m in o.data.materials)}")
    print('합계 삼각형', tot, '오브젝트', len(objs), '머티리얼', len({m.name for o in objs for m in o.data.materials})); return tot

def save(objs):
    """최종 오브젝트만 남기고 저장"""
    keep = set(objs)
    for o in list(bpy.data.objects):
        if o not in keep: bpy.data.objects.remove(o, do_unlink=True)
    for _ in range(3): bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    save_blend(W+'garden.blend')

if __name__ == '__main__':
    reset(); objs = assemble() if 'assemble' in sys.argv[1:] else build(); report(objs); save(objs)
