"""반사·간접광용 환경: 상 위에서 본 360° 파노라마 두 장(따뜻한 빛 / 찬 빛)을 굽고, 거칠기 6단으로 미리 흐려 한 장의 아틀라스로 묶는다. 구면조화 9계수도 함께."""
from kit import *
import layout as L
from PIL import Image
WORK = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work')); W, H = 512, 256; POS = (0, -.05, .80)
SKY = np.array([.030, .055, .125])*.75; MOON = np.array([.56, .72, 1.])

def shoot(kind, spp):
    import bake; p = WORK+f'/scene/env_{kind}.exr'; sc = bpy.context.scene; bake.clear_lights()
    if kind == 'warm': bake.world((0, 0, 0), 0); bake.warm_lights()
    else: bake.world(tuple(SKY/SKY.max()), float(SKY.max())); bake.sun(*L.MOON_LIGHT_AZEL, tuple(MOON), 1.25, .03)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.get('lm', 'none') == 'none': o.hide_render = not (kind == 'warm' and 'eave' in o.name)
    c = bpy.data.objects.get('envcam') or bpy.data.objects.new('envcam', bpy.data.cameras.new('envcam')); 
    if c.name not in bpy.context.scene.collection.all_objects: bpy.context.scene.collection.objects.link(c)
    c.location = POS; c.rotation_euler = (math.pi/2, 0, 0); c.data.type = 'PANO'; c.data.panorama_type = 'EQUIRECTANGULAR'; c.data.clip_start = .02; sc.camera = c; r = sc.render; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = p; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Raw' if 'Raw' in [v.name for v in type(sc.view_settings).bl_rna.properties['view_transform'].enum_items] else sc.view_settings.view_transform
    bpy.ops.render.render(write_still=True); im = bpy.data.images.load(p, check_existing=False); a = np.empty(W*H*4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H, W, 4)[::-1, :, :3]; return a

def dirs(w, h): u = (np.arange(w)+.5)/w; v = (np.arange(h)+.5)/h; az = (u-.5)*2*np.pi; th = v*np.pi; s = np.sin(th)[:, None]; return np.stack([np.sin(az)[None]*s, np.repeat(np.cos(th)[:, None], w, 1), -np.cos(az)[None]*s], -1), (2*np.pi/w)*(np.pi/h)*np.repeat(np.sin(th)[:, None], w, 1)
def sample(img, d): h, w = img.shape[:2]; u = (np.arctan2(d[..., 0], -d[..., 2])/(2*np.pi)+.5)*w-.5; v = np.arccos(np.clip(d[..., 1], -1, 1))/np.pi*h-.5; x0 = np.floor(u).astype(int); y0 = np.floor(v).astype(int); fx = (u-x0)[..., None]; fy = (v-y0)[..., None]; g = lambda y, x: img[np.clip(y, 0, h-1), x % w]; return (g(y0, x0)*(1-fx)+g(y0, x0+1)*fx)*(1-fy)+(g(y0+1, x0)*(1-fx)+g(y0+1, x0+1)*fx)*fy

def prefilter(img):
    """거칠기 (l/5)² 여섯 단. GGX 중요도 표본 + 넓은 로브는 미리 줄인 그림에서 읽어 잡음을 없앤다."""
    mips = [img]; 
    while mips[-1].shape[0] > 8: m = mips[-1]; w = dirs(m.shape[1], m.shape[0])[1][..., None]+1e-9; q = m*w; q = q[0::2, 0::2]+q[1::2, 0::2]+q[0::2, 1::2]+q[1::2, 1::2]; s = w[0::2, 0::2]+w[1::2, 0::2]+w[0::2, 1::2]+w[1::2, 1::2]; mips.append(q/s)
    out = []; k = np.arange(96); hx = (k+.5)/96; hy = (k*0.61803398875) % 1
    for l in range(6):
        r = (l/5)**2; hh, ww = (H, W) if l < 3 else (H//2, W//2) if l < 5 else (H//4, W//4); N, _ = dirs(ww, hh); a = max(r*r, 1e-3)
        if l == 0: o = img.copy()
        else:
            up = np.where(np.abs(N[..., 1:2]) < .99, np.array([0, 1., 0]), np.array([1., 0, 0])); X = np.cross(up, N); X /= np.linalg.norm(X, axis=-1, keepdims=True); Y = np.cross(N, X); o = np.zeros((hh, ww, 3)); tw = np.zeros((hh, ww, 1))
            for i in range(96):
                ct = math.sqrt((1-hx[i])/(1+(a*a-1)*hx[i])); st = math.sqrt(max(0, 1-ct*ct)); ph = 2*math.pi*hy[i]; Hv = X*(st*math.cos(ph))+Y*(st*math.sin(ph))+N*ct; Lv = 2*ct*Hv-N; nl = np.clip((Lv*N).sum(-1, keepdims=True), 0, 1); D = a*a/(math.pi*((ct*ct*(a*a-1)+1)**2)); pdf = D/4+1e-6; om = 1/(96*pdf); lod = max(0., .5*math.log2(om/(4*math.pi/(mips[0].shape[0]*mips[0].shape[1])))+.6); j = min(len(mips)-1, int(round(lod))); o += sample(mips[j], Lv)*nl; tw += nl
            o /= np.maximum(tw, 1e-6)
        if hh != H: im = [np.asarray(Image.fromarray(np.pad(o[..., c], ((0, 0), (4, 4)), mode='wrap').astype(np.float32)).resize((W+8*W//ww, H), Image.BICUBIC))[:, 4*W//ww:W+4*W//ww] for c in range(3)]; o = np.stack(im, -1)
        out.append(np.maximum(o, 0))
    return out

def sh9(img):
    m = img; D, w = dirs(m.shape[1], m.shape[0]); x, y, z = D[..., 0], D[..., 1], D[..., 2]; I = lambda b: ((m*b[..., None]*w[..., None]).sum((0, 1))); k0, k1, k2, k3, k4 = .282095**2, .488603**2*2/3, 1.092548**2/4, .315392**2/4, .546274**2/4; o = np.ones_like(x)
    return [[round(float(v), 5) for v in c] for c in (I(o)*k0, I(y)*k1, I(z)*k1, I(x)*k1, I(x*y)*k2, I(y*z)*k2, I(3*z*z-1)*k3, I(x*z)*k2, I(x*x-y*y)*k4)]

def main(part, OUT, spp=96):
    bpy.ops.wm.open_mainfile(filepath=WORK+'/scene/baked.blend'); import bake; bake.desaturate(False); sc = bpy.context.scene; sc.cycles.max_bounces = 5; rows, sh = [], []
    for k in ('warm', 'cool'):
        t = time.time(); im = shoot(k, spp); lim = 30. if k == 'warm' else 6.; im = np.minimum(im, lim); print(k, '평균', im.mean((0, 1)).round(4), '최대', im.max().round(2), round(time.time()-t, 1), 's', flush=True); sh.append(sh9(im)); rows += prefilter(im)
    A = np.concatenate(rows, 0); scale = float(A.max()); E = np.clip((A/scale)**.25, 0, 1); rng = np.random.default_rng(1); u8 = np.uint8(np.clip(E*255+rng.random(E.shape[:2])[..., None], 0, 255)); Image.fromarray(u8).save(OUT+'env.webp', quality=94, method=6); print('env', os.path.getsize(OUT+'env.webp')//1024, 'KB scale', round(scale, 3)); part('env', dict(scale=round(scale, 5), w=sh[0], c=sh[1]))
    Image.fromarray(np.uint8(np.clip(to_srgb(np.concatenate([rows[0], rows[6]*6], 0)*1.2), 0, 1)*255)).save(WORK+'/scene/env_preview.png')
