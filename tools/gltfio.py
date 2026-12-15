import json, struct, numpy as np, os

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class GLTF:
    def __init__(self, d):
        self.d = d
        self.g = json.load(open(os.path.join(d, 'scene.gltf')))
        self.buf = open(os.path.join(d, 'scene.bin'), 'rb').read()

    def acc(self, i):
        a = self.g['accessors'][i]
        bv = self.g['bufferViews'][a['bufferView']]
        dt = np.dtype(CT[a['componentType']])
        n = NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', 0) or dt.itemsize * n
        if stride == dt.itemsize * n:
            arr = np.frombuffer(self.buf, dtype=dt, count=a['count'] * n, offset=off).reshape(a['count'], n)
        else:
            arr = np.zeros((a['count'], n), dtype=dt)
            for k in range(a['count']):
                arr[k] = np.frombuffer(self.buf, dtype=dt, count=n, offset=off + k * stride)
        return arr.copy()

    @staticmethod
    def local(n):
        if 'matrix' in n:
            return np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T
        T = np.eye(4)
        S = np.eye(4)
        R = np.eye(4)
        if 'translation' in n:
            T[:3, 3] = n['translation']
        if 'scale' in n:
            S[0, 0], S[1, 1], S[2, 2] = n['scale']
        if 'rotation' in n:
            x, y, z, w = n['rotation']
            R[:3, :3] = np.array([
                [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        return T @ R @ S

    def prims(self):
        """全プリミティブを (node名, mesh名, material index, pos, nrm, uv, idx) にして返す。ワールド変換済み"""
        out = []
        g = self.g

        def walk(i, M, path):
            n = g['nodes'][i]
            W = M @ self.local(n)
            p = path + [n.get('name', str(i))]
            if 'mesh' in n:
                m = g['meshes'][n['mesh']]
                for pi, pr in enumerate(m['primitives']):
                    pos = self.acc(pr['attributes']['POSITION']).astype(np.float64)
                    nrm = self.acc(pr['attributes']['NORMAL']).astype(np.float64) if 'NORMAL' in pr['attributes'] else None
                    uv = self.acc(pr['attributes']['TEXCOORD_0']).astype(np.float32) if 'TEXCOORD_0' in pr['attributes'] else None
                    idx = self.acc(pr['indices']).astype(np.uint32).reshape(-1) if 'indices' in pr else np.arange(len(pos), dtype=np.uint32)
                    P = (W[:3, :3] @ pos.T).T + W[:3, 3]
                    N = None
                    if nrm is not None:
                        Nm = np.linalg.inv(W[:3, :3]).T
                        N = (Nm @ nrm.T).T
                        l = np.linalg.norm(N, axis=1, keepdims=True)
                        N = N / np.maximum(l, 1e-12)
                    # 反転(負スケール)なら巻き順を直す
                    if np.linalg.det(W[:3, :3]) < 0:
                        idx = idx.reshape(-1, 3)[:, [0, 2, 1]].reshape(-1)
                    out.append(dict(node='/'.join(p), name=n.get('name', str(i)), mesh=m.get('name'), prim=pi,
                                    mat=pr.get('material'), pos=P, nrm=N, uv=uv, idx=idx))
            for c in n.get('children', []):
                walk(c, W, p)

        for r in g['scenes'][0]['nodes']:
            walk(r, np.eye(4), [])
        return out
