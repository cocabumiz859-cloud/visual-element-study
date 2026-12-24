"""텍스처 캐시: 그림을 만드는 코드가 바뀌지 않았고 PNG 가 있으면 다시 만들지 않는다."""
import os, json, hashlib, inspect, time

OUT = os.environ.get('HOLDEM_WORK', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'work'))+'/table/'
TEX = OUT+'tex/'; PRE = OUT+'preview/'; DL = OUT+'dl/'
for d in (TEX, PRE, DL): os.makedirs(d, exist_ok=True)
_J = TEX+'.cache.json'


def _load():
    try: return json.load(open(_J))
    except Exception: return {}


def cached(key, files, deps, fn, force=False):
    """files: 만들어질 파일들(TEX 기준). deps: 코드가 바뀌면 다시 만들어야 할 함수·모듈·값."""
    src = ''.join(inspect.getsource(d) if (inspect.isfunction(d) or inspect.ismodule(d) or inspect.isclass(d)) else repr(d) for d in deps)
    h = hashlib.sha1(src.encode()).hexdigest()[:16]; J = _load(); paths = [TEX+f for f in files]
    if not force and J.get(key) == h and all(os.path.exists(p) for p in paths): return paths
    t = time.time(); print('텍스처 생성', key, '...', flush=True); fn(*paths); J = _load(); J[key] = h; json.dump(J, open(_J, 'w'), indent=1); print('   ', key, round(time.time()-t, 1), 's', flush=True); return paths


def fetch(url, path, minsize=500, headers=None):
    """내려받기(있으면 그대로)."""
    if os.path.exists(path) and os.path.getsize(path) >= minsize: return path
    import requests
    os.makedirs(os.path.dirname(path), exist_ok=True); r = requests.get(url, timeout=60, headers=headers or {}); r.raise_for_status(); open(path, 'wb').write(r.content); return path


def google_font(family, text, name):
    """Google Fonts(OFL)에서 필요한 글자만 담은 TTF."""
    import re, requests, urllib.parse
    path = DL+'fonts/'+name+'.ttf'
    if os.path.exists(path) and os.path.getsize(path) > 1500: return path
    css = requests.get('https://fonts.googleapis.com/css2?family='+family+'&text='+urllib.parse.quote(text), headers={'User-Agent': 'Mozilla/4.0'}, timeout=30).text
    u = re.search(r'https://[^)]*', css).group(0); return fetch(u, path)
