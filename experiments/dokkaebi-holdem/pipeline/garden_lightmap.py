"""눈밭과 얼음에 쓸 또렷한 빛 그림(선택 사항).
정점 조명은 0.3 m 간격이라 매화 가지·솟대·처마·난간의 그림자가 눈 위에서 뭉개진다. 위에서 내려다본 정사영으로 같은 빛을 촘촘히 구워
 tex/gar_ground_la.png (따뜻한 빛 RGB) · gar_ground_lb.png (R 달, G 하늘, B 새벽해) 로 남긴다. 값 = 정점 조명과 같은 물리량(복사조도/π), sqrt(L/scale) 로 저장.
담기는 것: gar_ground_near · gar_ice · gar_shrub_mound (= 재질 gar_snow 와 gar_ice). 범위 밖의 먼 눈밭은 정점 조명을 그대로 쓴다.
UV: u = (x-x0)/(x1-x0), v(이미지 위쪽 0) = (y1-y)/(y1-y0)  (Blender 좌표). 범위·배율은 tex/gar_ground_lm.json.
빛 설정은 bake.py 의 것을 그대로 불러 쓰므로 정점 조명과 밝기가 맞는다. 정자(pavilion.blend)가 바뀌면 다시 돌린다.
사용: python garden_lightmap.py [표본수=32] [세로 해상도=2048] [묶음=AB]"""
from garden_util import *

def ground_mat():
    """카메라에는 흰 확산면(반환 휘도 = 복사조도/π), 다른 물체에는 눈의 반사율 0.8"""
    m = bpy.data.materials.new('_lm'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; o = N('ShaderNodeOutputMaterial'); d = N('ShaderNodeBsdfDiffuse'); p = N('ShaderNodeLightPath'); x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value = (.8, .8, .8, 1); x.inputs[7].default_value = (1, 1, 1, 1)
    nt.links.new(p.outputs['Is Camera Ray'], x.inputs[0]); nt.links.new(x.outputs[2], d.inputs['Color']); nt.links.new(d.outputs[0], o.inputs['Surface']); return m

def fill(a, ok):
    """기단 밑 빈 네모를 둘레 값으로 메운다(밉맵 번짐 방지)"""
    from scipy.ndimage import distance_transform_edt
    if ok.all(): return a
    i = distance_transform_edt(~ok, return_distances=False, return_indices=True); return a[tuple(i)]

def main(spp=32, H=2048, groups='AB'):
    import bake
    x0, x1, y0, y1 = NEAR; w = int(round(H*(x1-x0)/(y1-y0)/8))*8; reset(spp, w, H); sc = bpy.context.scene; objs = [o for o in bake.gather(('pavilion', 'garden')) if o.type == 'MESH']; g = bpy.data.objects['gar_stonelantern_glow']; bpy.context.view_layer.update(); t = g.matrix_world.translation; bake.L.STONE_LANTERN = (t.x, t.y, t.z-1.05); m = ground_mat(); moving = getattr(bake, 'MOVING', ('gar_stonelantern_glow',))
    for o in objs+bake.blockers():
        if o.name in ('gar_ground_near', 'gar_ice', 'gar_shrub_mound'): o.data.materials.clear(); o.data.materials.append(m); continue
        o.visible_camera = False
        if o.name.startswith(moving): o.hide_render = True
    c = camera(((x0+x1)/2, (y0+y1)/2, 40), ((x0+x1)/2, (y0+y1)/2, 0), 30, 'top'); c.data.type = 'ORTHO'; c.rotation_euler = (0, 0, 0); c.data.sensor_fit = 'VERTICAL'; c.data.ortho_scale = y1-y0; sc.camera = c; sc.render.film_transparent = True; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.glossy_bounces = 1; sc.cycles.sample_clamp_indirect = 4; sc.view_settings.view_transform = 'Raw'; sc.view_settings.look = 'None'; sc.view_settings.exposure = 0
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '32'; jp = TEX+'gar_ground_lm.json'; meta = json.load(open(jp)) if os.path.exists(jp) else {}; meta.update(rect=list(NEAR), size=[w, H])
    for k in groups:
        bake.group_lights(k); bake.desaturate(k != 'A'); t = time.time(); p = f'{W}lm_{k}.exr'; sc.render.filepath = p; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(p, check_existing=False); a = np.empty(im.size[0]*im.size[1]*4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[::-1]; ok = a[..., 3] > .98; a = fill(np.clip(a[..., :3], 0, None), ok); s = float(np.percentile(a, 99.95)); meta[k] = round(s, 6); save_png(f'{TEX}gar_ground_l{k.lower()}.png', np.sqrt(np.clip(a/s, 0, 1))); json.dump(meta, open(jp, 'w')); print('LM', k, a.shape, '배율', round(s, 4), '평균', a.mean((0, 1)).round(4), round(time.time()-t, 1), 's', flush=True)

if __name__ == '__main__':
    a = sys.argv[1:]; main(int(a[0]) if a else 32, int(a[1]) if len(a) > 1 else 2048, a[2] if len(a) > 2 else 'AB')
