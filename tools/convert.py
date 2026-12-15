"""3モデル(ポルシェ/スーパーカー/戦車)をゲーム用の軽量GLBに変換する。
 - ワールド変換を焼き込み、座標を正規化: Y上 / 前=+Z / 左=+X / 地面 y=0 / 車軸中心 z=0
 - タイヤを4輪に分離(wheel_FL/FR/RL/RR)。戦車は転輪(spin_*)とターレット(turret/cannon)を分離
 - 同じマテリアルのメッシュは結合して描画コールを減らす
 - テクスチャは縮小しJPEG化(iPadのGPUメモリ対策)
 - ポルシェは頂点クラスタリングで軽量版(LOD)も出力
"""
import json, struct, io, os, sys
import numpy as np
from PIL import Image
from gltfio import GLTF

Image.MAX_IMAGE_PIXELS = None
SRC = os.environ.get('SRC', '../models_src/')
OUT = sys.argv[1] if len(sys.argv) > 1 else '../models'
os.makedirs(OUT, exist_ok=True)


# ---------------------------------------------------------------- 幾何ユーティリティ
def sub(prim, mask_tri):
    """三角形マスクで切り出し(未使用頂点は詰める)"""
    I = prim['idx'].reshape(-1, 3)[mask_tri]
    used, inv = np.unique(I.reshape(-1), return_inverse=True)
    q = dict(prim)
    q['pos'] = prim['pos'][used]
    q['nrm'] = prim['nrm'][used] if prim['nrm'] is not None else None
    q['uv'] = prim['uv'][used] if prim['uv'] is not None else None
    q['idx'] = inv.astype(np.uint32)
    return q


def xform(prim, f):
    q = dict(prim)
    q['pos'] = f(prim['pos'])
    return q


def merge(prims):
    P, N, U, I = [], [], [], []
    off = 0
    for p in prims:
        n = len(p['pos'])
        P.append(p['pos'])
        N.append(p['nrm'] if p['nrm'] is not None else np.zeros((n, 3)))
        U.append(p['uv'] if p['uv'] is not None else np.zeros((n, 2), np.float32))
        I.append(p['idx'].astype(np.uint32) + off)
        off += n
    return dict(pos=np.concatenate(P), nrm=np.concatenate(N), uv=np.concatenate(U).astype(np.float32),
                idx=np.concatenate(I), mat=prims[0]['mat'])


def bbox(prims):
    a = np.concatenate([p['pos'] for p in prims])
    return a.min(0), a.max(0)


def decimate(p, cell, uvq=48):
    """頂点クラスタリングによる簡易ポリゴン削減。UVが大きく違う頂点は同じセルでも混ぜない"""
    P = p['pos']
    key = np.floor(P / cell).astype(np.int64)
    if p['uv'] is not None:
        key = np.concatenate([key, np.floor(p['uv'] * uvq).astype(np.int64)], axis=1)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    n = inv.max() + 1
    cnt = np.bincount(inv, minlength=n).astype(np.float64)

    def avg(A):
        out = np.zeros((n, A.shape[1]))
        for k in range(A.shape[1]):
            out[:, k] = np.bincount(inv, weights=A[:, k], minlength=n)
        return out / cnt[:, None]

    I = inv[p['idx'].reshape(-1, 3)]
    ok = (I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])
    I = I[ok]
    q = dict(p)
    q['pos'] = avg(P)
    if p['nrm'] is not None:
        nn = avg(p['nrm'])
        q['nrm'] = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    if p['uv'] is not None:
        q['uv'] = avg(p['uv'].astype(np.float64)).astype(np.float32)
    # 使われている頂点だけ残す
    used, rein = np.unique(I.reshape(-1), return_inverse=True)
    q['pos'] = q['pos'][used]
    q['nrm'] = q['nrm'][used] if q['nrm'] is not None else None
    q['uv'] = q['uv'][used] if q['uv'] is not None else None
    q['idx'] = rein.astype(np.uint32)
    return q


# ---------------------------------------------------------------- テクスチャ
class Tex:
    def __init__(self, G, maxdim_for):
        self.G = G
        self.maxdim_for = maxdim_for  # (画像ファイル名stem, kind) -> 最大辺
        self.cache = {}
        self.images = []  # (bytes, mime)

    def get(self, orig_tex_index, kind):
        g = self.G.g
        t = g['textures'][orig_tex_index]
        src = t['source']
        key = (src, 'png' if kind == 'alpha' else 'j')
        if key in self.cache:
            return self.cache[key]
        uri = g['images'][src]['uri']
        path = os.path.join(self.G.d, uri)
        im = Image.open(path)
        stem = os.path.splitext(os.path.basename(uri))[0]
        md = self.maxdim_for(stem)
        if im.mode in ('P', 'PA'):
            im = im.convert('RGBA')
        if im.mode == 'LA':
            im = im.convert('RGBA')
        has_a = im.mode == 'RGBA' and np.asarray(im)[..., 3].min() < 250
        if max(im.size) > md:
            s = md / max(im.size)
            im = im.resize((max(1, int(im.size[0] * s)), max(1, int(im.size[1] * s))), Image.LANCZOS)
        buf = io.BytesIO()
        if has_a:
            im.convert('RGBA').save(buf, 'PNG', optimize=True)
            mime = 'image/png'
        else:
            q = 90 if kind in ('normal', 'mr') else 86
            im.convert('RGB').save(buf, 'JPEG', quality=q, optimize=True)
            mime = 'image/jpeg'
        self.images.append((buf.getvalue(), mime))
        self.cache[key] = len(self.images) - 1
        return self.cache[key]


def conv_material(G, T, mi, tex_map, force=None):
    m = G.g['materials'][mi]
    out = {'name': m.get('name', f'mat{mi}')}
    pbr = m.get('pbrMetallicRoughness', {})
    npbr = {}
    for k in ('baseColorFactor', 'metallicFactor', 'roughnessFactor'):
        if k in pbr:
            npbr[k] = pbr[k]
    if 'baseColorTexture' in pbr:
        kind = 'alpha' if m.get('alphaMode') in ('BLEND', 'MASK') else 'base'
        npbr['baseColorTexture'] = {'index': tex_map(T.get(pbr['baseColorTexture']['index'], kind))}
    if 'metallicRoughnessTexture' in pbr:
        npbr['metallicRoughnessTexture'] = {'index': tex_map(T.get(pbr['metallicRoughnessTexture']['index'], 'mr'))}
    out['pbrMetallicRoughness'] = npbr
    if 'normalTexture' in m:
        out['normalTexture'] = {'index': tex_map(T.get(m['normalTexture']['index'], 'normal')),
                                'scale': m['normalTexture'].get('scale', 1)}
    if 'occlusionTexture' in m:
        out['occlusionTexture'] = {'index': tex_map(T.get(m['occlusionTexture']['index'], 'mr'))}
    if 'emissiveTexture' in m:
        out['emissiveTexture'] = {'index': tex_map(T.get(m['emissiveTexture']['index'], 'base'))}
    for k in ('emissiveFactor', 'alphaMode', 'alphaCutoff', 'doubleSided'):
        if k in m:
            out[k] = m[k]
    if force:
        out.update(force)
    return out


# ---------------------------------------------------------------- GLBライター
class GLB:
    def __init__(self):
        self.bin = bytearray()
        self.bv = []
        self.acc = []
        self.meshes = []
        self.nodes = []
        self.materials = []
        self.images = []
        self.textures = []
        self.matkey = {}

    def _bv(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        off = len(self.bin)
        self.bin += data
        v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target:
            v['target'] = target
        self.bv.append(v)
        return len(self.bv) - 1

    def _acc(self, arr, ctype, atype, target, mm=False):
        bvi = self._bv(arr.tobytes(), target)
        a = {'bufferView': bvi, 'componentType': ctype, 'count': int(len(arr)), 'type': atype}
        if mm:
            a['min'] = [float(x) for x in arr.min(0)]
            a['max'] = [float(x) for x in arr.max(0)]
        self.acc.append(a)
        return len(self.acc) - 1

    def add_image(self, data, mime):
        self.images.append({'bufferView': self._bv(data), 'mimeType': mime})
        return len(self.images) - 1

    def add_texture(self, img):
        self.textures.append({'source': img, 'sampler': 0})
        return len(self.textures) - 1

    def add_prim(self, p, material):
        attrs = {'POSITION': self._acc(p['pos'].astype(np.float32), 5126, 'VEC3', 34962, True),
                 'NORMAL': self._acc(p['nrm'].astype(np.float32), 5126, 'VEC3', 34962),
                 'TEXCOORD_0': self._acc(p['uv'].astype(np.float32), 5126, 'VEC2', 34962)}
        idx = p['idx']
        if len(p['pos']) < 65536:
            ia = self._acc(idx.astype(np.uint16), 5123, 'SCALAR', 34963)
        else:
            ia = self._acc(idx.astype(np.uint32), 5125, 'SCALAR', 34963)
        return {'attributes': attrs, 'indices': ia, 'material': material, 'mode': 4}

    def add_mesh(self, prims_mats):
        self.meshes.append({'primitives': [self.add_prim(p, m) for p, m in prims_mats]})
        return len(self.meshes) - 1

    def add_node(self, name, mesh=None, t=None, children=None, extras=None):
        n = {'name': name}
        if mesh is not None:
            n['mesh'] = mesh
        if t is not None and any(abs(x) > 1e-9 for x in t):
            n['translation'] = [float(x) for x in t]
        if children:
            n['children'] = children
        if extras:
            n['extras'] = extras
        self.nodes.append(n)
        return len(self.nodes) - 1

    def save(self, path, roots, extras=None):
        j = {'asset': {'version': '2.0', 'generator': 'overdrive-convert'},
             'scene': 0, 'scenes': [{'nodes': roots}],
             'nodes': self.nodes, 'meshes': self.meshes, 'materials': self.materials,
             'accessors': self.acc, 'bufferViews': self.bv,
             'buffers': [{'byteLength': len(self.bin)}]}
        if self.images:
            j['images'] = self.images
            j['textures'] = self.textures
            j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
        if extras:
            j['scenes'][0]['extras'] = extras
        js = json.dumps(j, separators=(',', ':')).encode()
        js += b' ' * ((4 - len(js) % 4) % 4)
        b = bytes(self.bin) + b'\0' * ((4 - len(self.bin) % 4) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(b)))
            f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            f.write(struct.pack('<II', len(b), 0x004E4942) + b)
        return os.path.getsize(path)


# ---------------------------------------------------------------- 共通: 描画グループ作成
def build_glb(G, T, groups, out_path, extras, mat_force=None, post=None):
    """groups: [dict(name, t(world pivot), prims, parent=None, extras)]  prims は world座標(正規化後)。
       ノード原点=pivotになるよう頂点を相対化する。"""
    w = GLB()
    # 画像・テクスチャ・マテリアル
    tex_ids = {}

    def tex_map(img_i):
        if img_i not in tex_ids:
            im = T.images[img_i]
            tex_ids[img_i] = w.add_texture(w.add_image(*im))
        return tex_ids[img_i]

    mat_ids = {}

    def mat_id(mi):
        if mi not in mat_ids:
            force = (mat_force or {}).get(G.g['materials'][mi].get('name'))
            w.materials.append(conv_material(G, T, mi, tex_map, force))
            mat_ids[mi] = len(w.materials) - 1
        return mat_ids[mi]

    # 親ごとにノードを作る
    by_name = {}
    order = []
    for gr in groups:
        pv = np.array(gr['t'], float)
        # 同じ素材をまとめる
        mats = {}
        for p in gr['prims']:
            mats.setdefault(p['mat'], []).append(p)
        pm = []
        for mi, ps in mats.items():
            m = merge(ps)
            m['pos'] = m['pos'] - pv
            pm.append((m, mat_id(mi)))
        mesh = w.add_mesh(pm) if pm else None
        by_name[gr['name']] = dict(gr=gr, mesh=mesh, pv=pv)
        order.append(gr['name'])
    # ノード生成(子→親の順で)
    idx = {}
    for name in order:
        b = by_name[name]
        b['kids'] = [c for c in order if by_name[c]['gr'].get('parent') == name]

    def make(name):
        b = by_name[name]
        kids = [make(c) for c in b['kids']]
        par = b['gr'].get('parent')
        t = b['pv'] - (by_name[par]['pv'] if par else 0)
        return w.add_node(name, b['mesh'], t, kids, b['gr'].get('extras'))

    roots = [make(n) for n in order if not by_name[n]['gr'].get('parent')]
    size = w.save(out_path, roots, extras)
    return size


def lin(c):
    return c


# ---------------------------------------------------------------- PORSCHE
def porsche(lod=False):
    G = GLTF(SRC+'porsche')
    P = G.prims()
    mats = G.g['materials']
    name = lambda p: mats[p['mat']]['name']
    P = [p for p in P if name(p) not in ('coat', 'Material')]  # 半透明の外殻(重い)と影用ポリゴンを除去
    wheels = [p for p in P if p['name'].startswith('Cylinder')]
    body = [p for p in P if not p['name'].startswith('Cylinder')]
    # 4輪に分離: Cylinder.001=前, Cylinder.000=後, x>0=左
    wp = {'FL': [], 'FR': [], 'RL': [], 'RR': []}
    for p in wheels:
        front = p['name'].startswith('Cylinder.001')
        C = p['pos'][p['idx'].reshape(-1, 3)].mean(1)
        for left in (True, False):
            m = (C[:, 0] > 0) if left else (C[:, 0] <= 0)
            if m.sum():
                wp[('F' if front else 'R') + ('L' if left else 'R')].append(sub(p, m))
    # 正規化: 地面=タイヤ下端, z=前後車軸の中点。中心(y,z)と半径はタイヤ(rubber)だけで決める
    isr = lambda p: mats[p['mat']]['name'] == 'rubber'

    # 前輪はモデル上で約20°切れた展示ポーズ → 車軸を+Xに揃え直し、左右の中心zを対称にする
    def unsteer(ps):
        V = [p for p in ps if isr(p)][0]['pos']
        c = V.mean(0)
        ax = np.linalg.svd(V - c, full_matrices=False)[2][-1]
        if ax[0] < 0:
            ax = -ax
        phi = np.arctan2(ax[2], ax[0])
        cs, sn = np.cos(phi), np.sin(phi)

        def rot(A, vec=False):
            d = A - (0 if vec else c)
            B = np.empty_like(A)
            B[:, 0] = d[:, 0] * cs + d[:, 2] * sn + (0 if vec else c[0])
            B[:, 1] = d[:, 1] + (0 if vec else c[1])
            B[:, 2] = -d[:, 0] * sn + d[:, 2] * cs + (0 if vec else c[2])
            return B

        out = [dict(p, pos=rot(p['pos']), nrm=rot(p['nrm'], True) if p['nrm'] is not None else None) for p in ps]
        return out, float(np.degrees(phi)), c[2]

    fz = {}
    for k in ('FL', 'FR'):
        wp[k], deg, fz[k] = unsteer(wp[k])
        print(f'  [porsche] 前輪{k}: {deg:.1f}°のステア角を除去')
    zf = (fz['FL'] + fz['FR']) / 2
    for k in ('FL', 'FR'):
        wp[k] = [xform(p, lambda a, d=zf - fz[k]: a + np.array([0, 0, d])) for p in wp[k]]
    ground = min(p['pos'][:, 1].min() for p in sum(wp.values(), []) if isr(p))
    cen = {}
    for k, ps in wp.items():
        lo, hi = bbox([p for p in ps if isr(p)])
        cen[k] = (lo + hi) / 2
    zc = (cen['FL'][2] + cen['RL'][2]) / 2
    sh = np.array([0, -ground, -zc])
    f = lambda a: a + sh
    body = [xform(p, f) for p in body]
    groups = [dict(name='body', t=(0, 0, 0), prims=body)]
    info = {}
    for k, ps in wp.items():
        ps = [xform(p, f) for p in ps]
        rl, rh = bbox([p for p in ps if isr(p)])
        al, ah = bbox(ps)
        c = np.array([(al[0] + ah[0]) / 2, (rl[1] + rh[1]) / 2, (rl[2] + rh[2]) / 2])
        r = float((rh[1] - rl[1]) / 2)
        info[k] = dict(c=c.tolist(), r=r, w=float(ah[0] - al[0]))
        groups.append(dict(name='wheel_' + k, t=c, prims=ps, extras={'r': r}))
    if lod:
        for gr in groups:
            cell = 0.03 if gr['name'].startswith('wheel') else 0.04
            gr['prims'] = [decimate(p, cell) for p in gr['prims']]
    allp = sum([g['prims'] for g in groups], [])
    lo, hi = bbox(allp)
    T = Tex(G, lambda stem: 1024)
    ex = {'model': 'porsche', 'lod': lod, 'bbox': [lo.tolist(), hi.tolist()], 'wheels': info}
    size = build_glb(G, T, groups, f"{OUT}/porsche{'_lo' if lod else ''}.glb", ex)
    tris = sum(len(p['idx']) // 3 for p in allp)
    print(f"porsche{' LOD' if lod else ''}: {size / 1e6:.1f}MB  tris={tris}  bbox={lo.round(2)}..{hi.round(2)}")
    for k, v in info.items():
        print('  wheel', k, 'c=', np.round(v['c'], 3), 'r=', round(v['r'], 3), 'w=', round(v['w'], 3))
    return groups


# ---------------------------------------------------------------- SUPER CAR
def supercar():
    G = GLTF(SRC+'super_car')
    p = G.prims()[0]
    S = 4.0
    P = p['pos']
    I = p['idx'].reshape(-1, 3)
    C = P[I].mean(1)
    wc = {'RL': (-.31, -.063), 'FL': (.262, -.063)}
    R = .088
    sel = {}
    for nm, (cz, cy) in wc.items():
        d = np.hypot(C[:, 1] - cy, C[:, 2] - cz)
        base = (d < R * 1.02) & (np.abs(C[:, 0]) > .13)
        sel[nm + '_L'] = base & (C[:, 0] > 0)
        sel[nm[0] + 'R'] = base & (C[:, 0] <= 0)
    keep = ~np.any(list(sel.values()), axis=0)
    ground = P[:, 1].min()
    sh = np.array([0, -ground, 0])
    f = lambda a: (a + sh) * S
    # 名前を FL/FR/RL/RR に直す
    nm_map = {'FL_L': 'FL', 'FR': 'FR', 'RL_L': 'RL', 'RR': 'RR'}
    groups = [dict(name='body', t=(0, 0, 0), prims=[xform(sub(p, keep), f)])]
    info = {}
    for k, m in sel.items():
        q = xform(sub(p, m), f)
        lo, hi = bbox([q])
        c = (lo + hi) / 2
        r = (hi[1] - lo[1]) / 2
        nm = nm_map[k]
        info[nm] = dict(c=c.tolist(), r=float(r), w=float(hi[0] - lo[0]))
        groups.append(dict(name='wheel_' + nm, t=c, prims=[q], extras={'r': float(r)}))
    allp = sum([g['prims'] for g in groups], [])
    lo, hi = bbox(allp)
    T = Tex(G, lambda stem: 1024)
    ex = {'model': 'supercar', 'bbox': [lo.tolist(), hi.tolist()], 'wheels': info}
    size = build_glb(G, T, groups, f'{OUT}/supercar.glb', ex)
    print(f"supercar: {size / 1e6:.1f}MB tris={sum(len(p['idx']) // 3 for p in allp)} bbox={lo.round(2)}..{hi.round(2)}")
    for k, v in info.items():
        print('  wheel', k, 'c=', np.round(v['c'], 3), 'r=', round(v['r'], 3), 'w=', round(v['w'], 3))


# ---------------------------------------------------------------- TANK
def tank():
    G = GLTF(SRC+'car_1')
    P = G.prims()
    S = 0.62
    lo, hi = bbox(P)
    ground = lo[1]
    # 車体(ハル)の前後中心
    hull = [P[0]]
    hl, hh = bbox(hull)
    zc = (hl[2] + hh[2]) / 2
    sh = np.array([0, -ground, -zc])
    f = lambda a: (a + sh) * S
    N = [xform(p, f) for p in P]
    # 分類(プリミティブ番号はプレビュー確認済み)
    TURRET = list(range(10, 28))  # Object_24..Object_53 (ターレット一式: 武装・ハッチ含む)
    CANNON = [26, 27]  # 防盾(Mantle)と砲身
    TURRET = [i for i in TURRET if i not in CANNON]
    SPIN = [28, 33, 34, 35, 36, 37, 29, 30, 38]  # 転輪6 + 起動輪 + 上部転輪2
    hullp = [i for i in range(len(N)) if i not in TURRET + CANNON + SPIN]
    groups = [dict(name='body', t=(0, 0, 0), prims=[N[i] for i in hullp])]
    # ターレット中心(ハル上面中央付近)
    tl, th = bbox([N[i] for i in TURRET])
    tpiv = np.array([0, (N[0]['pos'][:, 1].max()), (tl[2] + th[2]) / 2 + .0])
    groups.append(dict(name='turret', t=tpiv, prims=[N[i] for i in TURRET]))
    cl, ch = bbox([N[i] for i in CANNON])
    cpiv = np.array([0, (cl[1] + ch[1]) / 2, cl[2] + .55])
    groups.append(dict(name='cannon', t=cpiv, prims=[N[i] for i in CANNON], parent='turret'))
    spin_info = []
    for n, i in enumerate(SPIN):
        a, b = bbox([N[i]])
        c = np.array([0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
        r = float((b[1] - a[1]) / 2)
        groups.append(dict(name=f'spin_{n}', t=c, prims=[N[i]], extras={'r': r}))
        spin_info.append(dict(n=n, c=c.tolist(), r=r))

    def maxdim(stem):
        s = stem.lower()
        if s.endswith('basecolor') and (s.startswith('hull') or s.startswith('turret')):
            return 2048
        return 1024

    T = Tex(G, maxdim)
    allp = sum([g['prims'] for g in groups], [])
    lo, hi = bbox(allp)
    ex = {'model': 'tank', 'bbox': [lo.tolist(), hi.tolist()], 'spin': spin_info,
          'turret': tpiv.tolist(), 'cannon': cpiv.tolist()}
    size = build_glb(G, T, groups, f'{OUT}/tank.glb', ex)
    print(f"tank: {size / 1e6:.1f}MB tris={sum(len(p['idx']) // 3 for p in allp)} bbox={lo.round(2)}..{hi.round(2)}")
    print('  turret pivot', tpiv.round(2), 'cannon pivot', cpiv.round(2))
    for s in spin_info:
        print('  spin', s['n'], np.round(s['c'], 2), 'r=', round(s['r'], 2))


if __name__ == '__main__':
    porsche(False)
    porsche(True)
    supercar()
    tank()
