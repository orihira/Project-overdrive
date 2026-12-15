import numpy as np, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection

AX = {'side': (2, 1, 0), 'top': (0, 2, 1), 'front': (0, 1, 2)}  # (横軸, 縦軸, 奥行き軸)


def render(prims, colors, path, views=('side', 'top', 'front'), maxtri=120000, title=''):
    """prims: list of dict(pos,nrm,idx), colors: list of rgb(0-1) or callable(tri_centroid_uv)->rgb"""
    fig, axs = plt.subplots(1, len(views), figsize=(7 * len(views), 5.2), dpi=80)
    if len(views) == 1:
        axs = [axs]
    L = np.array([-.4, .8, .45]);
    L /= np.linalg.norm(L)
    for ax, v in zip(axs, views):
        hx, vy, dz = AX[v]
        polys = [];
        cols = [];
        depth = []
        for p, c in zip(prims, colors):
            P = p['pos']
            I = p['idx'].reshape(-1, 3)
            if len(I) > maxtri // len(prims) * 3:
                step = max(1, len(I) // (maxtri // max(1, len(prims)) * 3))
                I = I[::step]
            tri = P[I]
            n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
            sh = 0.35 + 0.65 * np.abs(n @ L)
            base = np.array(c(p, I)) if callable(c) else np.tile(np.array(c), (len(I), 1))
            polys.append(tri[:, :, [hx, vy]])
            cols.append(np.clip(base * sh[:, None], 0, 1))
            depth.append(tri[:, :, dz].mean(1))
        polys = np.concatenate(polys);
        cols = np.concatenate(cols);
        depth = np.concatenate(depth)
        o = np.argsort(depth)  # 小さい=奥…視点側が+になるよう逆の場合は反転
        pc = PolyCollection(polys[o], facecolors=cols[o], edgecolors='none', linewidths=0)
        ax.add_collection(pc)
        ax.set_aspect('equal');
        ax.autoscale_view()
        ax.set_title(f'{title} {v}  (横={"xyz"[hx]} 縦={"xyz"[vy]})', fontsize=9)
        ax.set_facecolor('#dfe6ee');
        ax.grid(True, alpha=.3)
    fig.tight_layout();
    fig.savefig(path);
    plt.close(fig)
