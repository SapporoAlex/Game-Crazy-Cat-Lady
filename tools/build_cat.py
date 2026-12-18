"""Run: blender -b -P tools/build_cat.py
Builds the rigged-by-hierarchy cat (separate parts with pivots at joints) and exports public/models/cat.glb
Cat faces -Y in Blender (== +Z in glTF / three.js). Meshes whose material is named 'Fur' get fur shells in the game.
"""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "models", "cat.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------------------------------------------------------------- materials
def mk(name, color, rough=0.7, metal=0.0, emit=None, clearcoat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = 1.0
    return m

M = {
    "Fur": mk("Fur", (0.8, 0.8, 0.8), 0.95),
    "Pink": mk("Pink", (0.95, 0.55, 0.6), 0.55),
    "Iris": mk("Iris", (0.35, 0.65, 0.2), 0.15),
    "Pupil": mk("Pupil", (0.01, 0.01, 0.01), 0.1),
    "Glint": mk("Glint", (1, 1, 1), 0.1, emit=(1, 1, 1)),
    "Whisker": mk("Whisker", (0.95, 0.95, 0.95), 0.4),
    "Mouth": mk("Mouth", (0.12, 0.05, 0.06), 0.6),
}

# ---------------------------------------------------------------- helpers
nodes = {}
pivots = {}

def new_bm():
    return bmesh.new()

def ellipsoid(bm, c, r, rot=(0, 0, 0), u=20, v=12):
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1.0)
    verts = ret["verts"]
    rm = Euler(rot).to_matrix()
    for vt in verts:
        co = Vector((vt.co.x * r[0], vt.co.y * r[1], vt.co.z * r[2]))
        vt.co = rm @ co + Vector(c)
    return verts

def cone(bm, c, r1, r2, depth, sy=1.0, rot=(0, 0, 0), seg=24):
    ret = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth)
    rm = Euler(rot).to_matrix()
    for vt in ret["verts"]:
        co = Vector((vt.co.x, vt.co.y * sy, vt.co.z))
        vt.co = rm @ co + Vector(c)
    return ret["verts"]

def make_obj(name, bm, mat, pivot, parent=None, smooth=True, subsurf=0, outward=None):
    pv = Vector(pivot)
    bmesh.ops.translate(bm, verts=bm.verts, vec=-pv)
    if outward is None:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        bm.faces.ensure_lookup_table()
        o = Vector(outward) - pv
        for f in bm.faces:
            f.normal_update()
            if f.normal.dot(f.calc_center_median() - o) < 0:
                f.normal_flip()
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    me.materials.append(M[mat] if isinstance(mat, str) else mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if subsurf:
        md = ob.modifiers.new("ss", "SUBSURF")
        md.levels = subsurf
        md.render_levels = subsurf
    pivots[name] = pv
    if parent:
        ob.parent = parent
        ob.location = pv - pivots[parent.name]
    else:
        ob.location = pv
    nodes[name] = ob
    return ob

def empty(name, pivot, parent=None):
    ob = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(ob)
    pv = Vector(pivot)
    pivots[name] = pv
    if parent:
        ob.parent = parent
        ob.location = pv - pivots[parent.name]
    else:
        ob.location = pv
    nodes[name] = ob
    return ob

def from_blob(name, v, f, mat, pivot, parent, decimate=0.5):
    me = bpy.data.meshes.new(name + "_raw")
    me.from_pydata([tuple(x) for x in v], [], [tuple(x) for x in f])
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    pv = Vector(pivot)
    bmesh.ops.translate(bm, verts=bm.verts, vec=-pv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me2 = bpy.data.meshes.new(name)
    bm.to_mesh(me2)
    bm.free()
    for p in me2.polygons:
        p.use_smooth = True
    me2.materials.append(M[mat])
    ob = bpy.data.objects.new(name, me2)
    bpy.context.scene.collection.objects.link(ob)
    dm = ob.modifiers.new("dec", "DECIMATE")
    dm.ratio = decimate
    sm = ob.modifiers.new("smooth", "SMOOTH")
    sm.factor = 0.5
    sm.iterations = 2
    pivots[name] = pv
    if parent:
        ob.parent = parent
        ob.location = pv - pivots[parent.name]
    else:
        ob.location = pv
    nodes[name] = ob
    return ob

# ---------------------------------------------------------------- build
blobs = np.load(os.path.join(HERE, "blobs.npz"))

root = empty("CatRoot", (0, 0, 0))
body = from_blob("Body", blobs["bv"], blobs["bf"], "Fur", (0, 0.0, 0.17), root, 0.38)

NECK = (0, -0.19, 0.26)
head = from_blob("Head", blobs["hv"], blobs["hf"], "Fur", NECK, body, 0.55)

# --- ears
for s, side in ((1, "L"), (-1, "R")):
    piv = (0.05 * s, -0.245, 0.35)
    earn = empty("Ear" + side, piv, head)
    bm = new_bm()
    cone(bm, (piv[0] + 0.004 * s, piv[1], piv[2] + 0.025), 0.036, 0.006, 0.058, sy=0.42, rot=(0, math.radians(14) * s, 0))
    make_obj("EarOut" + side, bm, "Fur", piv, earn, subsurf=1)
    bm = new_bm()
    cone(bm, (piv[0] + 0.004 * s, piv[1] - 0.0075, piv[2] + 0.021), 0.025, 0.003, 0.043, sy=0.25, rot=(0, math.radians(14) * s, 0))
    make_obj("EarIn" + side, bm, "Pink", piv, earn, subsurf=1)

# --- eyes
for s, side in ((1, "L"), (-1, "R")):
    ec = (0.034 * s, -0.326, 0.322)
    eye = empty("Eye" + side, ec, head)
    bm = new_bm()
    ellipsoid(bm, ec, (0.0195, 0.0195, 0.0195), u=24, v=16)
    make_obj("Iris" + side, bm, "Iris", ec, eye)
    bm = new_bm()
    pc = (ec[0], ec[1] - 0.0165, ec[2])
    ellipsoid(bm, pc, (0.0052, 0.0045, 0.0135), u=16, v=12)
    make_obj("Pupil" + side, bm, "Pupil", pc, eye)
    bm = new_bm()
    ellipsoid(bm, (ec[0] + 0.0075, ec[1] - 0.0172, ec[2] + 0.0085), (0.0042, 0.003, 0.0042), u=10, v=8)
    ellipsoid(bm, (ec[0] - 0.0055, ec[1] - 0.0178, ec[2] - 0.0075), (0.0021, 0.0016, 0.0021), u=8, v=6)
    make_obj("Glint" + side, bm, "Glint", ec, eye)
    # lid: front half-shell, rotates up (-90deg about X) to open
    bm = new_bm()
    ret = ellipsoid(bm, ec, (0.0215, 0.0215, 0.0215), u=24, v=16)
    kill = [vt for vt in bm.verts if vt.co.y > ec[1] + 0.0004]
    bmesh.ops.delete(bm, geom=kill, context="VERTS")
    make_obj("Lid" + side, bm, "Fur", ec, eye, outward=ec)

# --- nose + mouth
bm = new_bm()
ellipsoid(bm, (0, -0.3515, 0.2935), (0.0078, 0.0055, 0.0058), u=14, v=10)
make_obj("Nose", bm, "Pink", (0, -0.3515, 0.2935), head)

bm = new_bm()
def line(bm, a, b, r=0.0009):
    a = Vector(a); b = Vector(b)
    d = b - a
    mid = (a + b) / 2
    rot = d.to_track_quat("Z", "Y").to_euler()
    cone(bm, tuple(mid), r, r, d.length, rot=tuple(rot), seg=6)
line(bm, (0, -0.3555, 0.2895), (0, -0.3565, 0.279))
line(bm, (0, -0.3565, 0.279), (0.0105, -0.350, 0.2735))
line(bm, (0, -0.3565, 0.279), (-0.0105, -0.350, 0.2735))
make_obj("Mouth", bm, "Mouth", (0, -0.34, 0.28), head)

# --- whiskers
bm = new_bm()
for s in (1, -1):
    for i, (dz, dy) in enumerate(((0.012, 0.35), (0.0, 0.1), (-0.011, -0.15))):
        a = Vector((0.019 * s, -0.343, 0.285 + dz * 0.4))
        d = Vector((s * 1.0, -0.15, dz * 9 + 0.05 * (1 if i == 0 else -1) * 0)).normalized()
        d = Vector((s * 1.0, -0.2 + dy * 0.2, dz * 6)).normalized()
        b = a + d * 0.085
        line(bm, tuple(a), tuple(b), r=0.0005)
make_obj("Whiskers", bm, "Whisker", (0, -0.34, 0.285), head)

# --- tail (5 segments, each rotates about X to curl)
tp = Vector((0, 0.232, 0.2))
parent = body
seglen = 0.062
for i in range(5):
    piv = tuple(tp + Vector((0, seglen * i, 0)))
    r = 0.0235 - i * 0.0012
    t = empty("TailP%d" % (i + 1), piv, parent)
    bm = new_bm()
    ellipsoid(bm, (piv[0], piv[1] + seglen * 0.5, piv[2]), (r, seglen * 0.62, r), u=16, v=10)
    if i == 4:
        ellipsoid(bm, (piv[0], piv[1] + seglen * 1.0, piv[2]), (r * 0.95, r * 1.1, r * 0.95), u=16, v=10)
    make_obj("Tail%d" % (i + 1), bm, "Fur", piv, t)
    parent = t

# --- legs
def leg(side, fore):
    s = 1 if side == "L" else -1
    name = ("F" if fore else "H") + side
    if fore:
        sh = (0.055 * s, -0.125, 0.185)
        wr = (0.052 * s, -0.125, 0.07)
    else:
        sh = (0.066 * s, 0.13, 0.2)
        wr = (0.058 * s, 0.158, 0.085)
    up = empty("Leg%s1" % name, sh, body)
    bm = new_bm()
    if fore:
        ellipsoid(bm, (sh[0], sh[1], (sh[2] + wr[2]) / 2 + 0.005), (0.03, 0.034, 0.075), u=16, v=10)
    else:
        ellipsoid(bm, (sh[0] + 0.006 * s, sh[1] - 0.005, sh[2] - 0.045), (0.043, 0.07, 0.085), rot=(math.radians(-12), 0, 0), u=18, v=12)
    make_obj("LegUp" + name, bm, "Fur", sh, up)
    lo = empty("Leg%s2" % name, wr, up)
    bm = new_bm()
    ellipsoid(bm, (wr[0], wr[1], wr[2] * 0.5 + 0.012), (0.021, 0.022, 0.048), u=14, v=10)
    # paw
    ellipsoid(bm, (wr[0], wr[1] - 0.018, 0.016), (0.03, 0.044, 0.02), u=16, v=10)
    make_obj("LegLow" + name, bm, "Fur", wr, lo)
    bm = new_bm()
    ellipsoid(bm, (wr[0], wr[1] - 0.026, 0.004), (0.018, 0.026, 0.006), u=10, v=8)
    make_obj("Pad" + name, bm, "Pink", wr, lo)

for sd in "LR":
    leg(sd, True)
    leg(sd, False)

# ---------------------------------------------------------------- export
bpy.ops.object.select_all(action="DESELECT")
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_yup=True,
                          export_materials="EXPORT", export_cameras=False, export_lights=False)
print("EXPORTED", OUT, len(nodes), "nodes")
