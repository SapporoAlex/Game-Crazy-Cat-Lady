"""Sculpt the cat's soft body + head as smooth-blended ellipsoids (SDF + marching cubes).
Writes tools/blobs.npz which build_cat.py (run inside Blender) turns into rigged meshes.
Coordinates: Blender space, metres, cat faces -Y, +Z up, standing on z=0.
"""
import numpy as np
from skimage import measure
import os

def ell(p, c, r):
    q = (p - np.array(c)) / np.array(r)
    return (np.linalg.norm(q, axis=-1) - 1.0) * min(r)

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)

def build(blobs, k, lo, hi, step):
    xs = np.arange(lo[0], hi[0], step)
    ys = np.arange(lo[1], hi[1], step)
    zs = np.arange(lo[2], hi[2], step)
    X, Y, Z = np.meshgrid(xs, ys, zs, indexing="ij")
    P = np.stack([X, Y, Z], -1)
    d = None
    for c, r in blobs:
        e = ell(P, c, r)
        d = e if d is None else smin(d, e, k)
    v, f, n, _ = measure.marching_cubes(d, 0.0, spacing=(step, step, step))
    v += np.array([lo[0], lo[1], lo[2]])
    return v.astype(np.float32), f.astype(np.int32)

# ---- body: hips, belly, ribs, shoulders, neck base
body = [
    ((0, 0.125, 0.19), (0.088, 0.115, 0.092)),
    ((0, 0.01, 0.17), (0.086, 0.14, 0.082)),
    ((0, -0.085, 0.2), (0.098, 0.12, 0.106)),
    ((0, -0.135, 0.205), (0.092, 0.09, 0.10)),
    ((0, -0.19, 0.25), (0.058, 0.06, 0.07)),
]
bv, bf = build(body, 0.035, (-0.16, -0.30, 0.04), (0.16, 0.32, 0.38), 0.0065)

# ---- head (world coords of final pose; pivot is applied in Blender)
head = [
    ((0, -0.27, 0.31), (0.074, 0.066, 0.062)),
    ((0.046, -0.296, 0.284), (0.040, 0.040, 0.035)),
    ((-0.046, -0.296, 0.284), (0.040, 0.040, 0.035)),
    ((0, -0.326, 0.282), (0.030, 0.026, 0.022)),
    ((0, -0.31, 0.262), (0.022, 0.026, 0.016)),
    ((0, -0.255, 0.335), (0.06, 0.05, 0.04)),
]
hv, hf = build(head, 0.022, (-0.14, -0.42, 0.18), (0.14, -0.14, 0.44), 0.0045)

out = os.path.join(os.path.dirname(__file__), "blobs.npz")
np.savez(out, bv=bv, bf=bf, hv=hv, hf=hf)
print("body", len(bv), len(bf), "head", len(hv), len(hf))
