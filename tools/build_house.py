"""Run: blender -b -P tools/build_house.py
Builds the house (rooms, walls, furniture) and exports public/models/house.glb + public/models/house.json
Authoring is in game coordinates: x east, y up, z south.  Blender (X,Y,Z) = (x, -z, y).
"""
import bpy, bmesh, math, os, json
from mathutils import Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "models", "house")

bpy.ops.wm.read_factory_settings(use_empty=True)

# ------------------------------------------------------------------ materials
MATS = {}
def mat(name, color, rough=0.7, metal=0.0, emit=None, emit_strength=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    MATS[name] = m
    return m

def srgb(h):
    r, g, b = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    f = lambda c: ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92
    return (f(r), f(g), f(b))

def M(name, hexcol, rough=0.7, metal=0.0, emit=None, es=1.0):
    return mat(name, srgb(hexcol), rough, metal, srgb(emit) if emit is not None else None, es)

M("Wall", 0xf4efe6, 0.95)
M("WallTrim", 0xffffff, 0.6)
M("FloorWood", 0xc99a62, 0.55)
M("FloorTile", 0xffffff, 0.35)
M("Ceiling", 0xfffaf2, 0.95)
M("Glass", 0xbfe6ff, 0.05)
M("Frame", 0xffffff, 0.5)
M("Wood", 0x8a5a36, 0.6)
M("WoodDark", 0x5b3523, 0.55)
M("WoodLight", 0xd9b384, 0.6)
M("White", 0xf6f6f2, 0.5)
M("Metal", 0xc9ced6, 0.3, 0.8)
M("Black", 0x1d1d22, 0.5)
M("SofaGreen", 0x7fb23a, 0.9)
M("SofaGreenDark", 0x679329, 0.9)
M("Cushion1", 0xf28b82, 0.9)
M("Cushion2", 0xfbd46b, 0.9)
M("Blue", 0x5a96dc, 0.95)
M("BlueDark", 0x3a6fb5, 0.95)
M("Rose", 0xe9a0b4, 0.95)
M("Teal", 0x4fb0aa, 0.9)
M("Orange", 0xe8883a, 0.9)
M("Red", 0xc4453b, 0.7)
M("Purple", 0x9b52a8, 0.8)
M("Plant", 0x3f9a4b, 0.8)
M("Pot", 0xb4694a, 0.8)
M("Soil", 0x3a2a1e, 1.0)
M("Rope", 0xd8c08a, 1.0)
M("Carpet", 0xe7dcc9, 1.0)
M("Pink", 0xf3a6b8, 0.9)
M("Yellow", 0xf6d35c, 0.8)
M("Bowl", 0xf2b84b, 0.4)
M("Water", 0x8fd3ff, 0.1)
M("LampShade", 0xfff0c8, 0.8, emit=0xffe2a8, es=2.0)
M("Light", 0xfff6e0, 0.5, emit=0xfff2d0, es=3.0)
M("Screen", 0x0a1220, 0.15, emit=0x274a7a, es=0.6)
M("Book1", 0xb23a48, 0.7)
M("Book2", 0x3b6ea5, 0.7)
M("Book3", 0xe0b13c, 0.7)
M("Book4", 0x5c9a5b, 0.7)
M("Stone", 0x8a8f98, 0.8)
M("Fridge", 0xe9edf2, 0.35, 0.2)
M("Counter", 0xf1eee8, 0.4)
M("Cabinet", 0xe9dfd0, 0.55)
M("Door", 0x7a4a30, 0.55)
M("Mat", 0xf49ac1, 0.95)

H = 2.75          # wall height
T = 0.16          # wall thickness

colliders = []
perches = []
lights = []
extra = {}

def B(x, y, z):   # game -> blender coords
    return Vector((x, -z, y))

def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob

def mesh_from_bm(name, bm, m):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(MATS[m] if isinstance(m, str) else m)
    return me

def add_box(name, x, z, w, d, y0, h, m, rot=0.0, bevel=0.012, smooth=False, segs=2):
    """Axis box centred (x,z), footprint w (x) by d (z), from y0 height h."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= w; v.co.y *= d; v.co.z *= h
    me = mesh_from_bm(name, bm, m)
    ob = bpy.data.objects.new(name, me)
    ob.location = B(x, y0 + h / 2, z)
    ob.rotation_euler = Euler((0, 0, rot))
    link(ob)
    if bevel > 0:
        md = ob.modifiers.new("bev", "BEVEL")
        md.width = min(bevel, min(w, d, h) * 0.45)
        md.segments = segs
        md.limit_method = "ANGLE"
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return ob

def add_cyl(name, x, z, r, y0, h, m, r2=None, seg=24, rot_axis=None, rot=0.0, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=(r if r2 is None else r2), depth=h)
    me = mesh_from_bm(name, bm, m)
    ob = bpy.data.objects.new(name, me)
    ob.location = B(x, y0 + h / 2, z)
    link(ob)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return ob

def add_ell(name, x, y, z, rx, ry, rz, m, seg=20, ring=12):
    bm = bmesh.new()
    ret = bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1.0)
    for v in ret["verts"]:
        v.co.x *= rx; v.co.y *= rz; v.co.z *= ry
    me = mesh_from_bm(name, bm, m)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    ob.location = B(x, y, z)
    link(ob)
    return ob

def add_quad(name, x0, z0, x1, z1, y, m, uvscale=1.0):
    bm = bmesh.new()
    v = [bm.verts.new(B(x0, y, z0)), bm.verts.new(B(x1, y, z0)), bm.verts.new(B(x1, y, z1)), bm.verts.new(B(x0, y, z1))]
    f = bm.faces.new(v)
    uv = bm.loops.layers.uv.new("UVMap")
    for loop, (px, pz) in zip(f.loops, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]):
        loop[uv].uv = (px * uvscale, -pz * uvscale)
    f.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
    me = mesh_from_bm(name, bm, m)
    ob = bpy.data.objects.new(name, me)
    link(ob)
    return ob

def solid(x, z, w, d, rot=0.0, cat=False, top=1.0, name=""):
    c, s = abs(math.cos(rot)), abs(math.sin(rot))
    ew, ed = w * c + d * s, w * s + d * c
    colliders.append({"n": name, "x0": x - ew / 2, "x1": x + ew / 2, "z0": z - ed / 2, "z1": z + ed / 2, "cat": cat, "top": top})

def furn(name, x, z, w, d, y0, h, m, rot=0.0, collide=True, cat=False, **kw):
    ob = add_box(name, x, z, w, d, y0, h, m, rot, **kw)
    if collide:
        solid(x, z, w, d, rot, cat, y0 + h, name)
    return ob

# ------------------------------------------------------------------ rooms & walls
XMIN, XMAX, ZMIN, ZMAX = -7.0, 7.0, -6.0, 6.0
ZW = -0.5     # horizontal divider
XW = 0.0      # bedroom|kitchen divider

add_quad("Floor_bedroom", XMIN, ZMIN, XW, ZW, 0.0, "FloorWood", 0.5)
add_quad("Floor_kitchen", XW, ZMIN, XMAX, ZW, 0.0, "FloorTile", 1.0)
add_quad("Floor_living", XMIN, ZW, XMAX, ZMAX, 0.0, "FloorWood", 0.5)
cq = add_quad("Ceiling", XMIN, ZMIN, XMAX, ZMAX, H, "Ceiling", 1.0)
# flip ceiling to face down
bm = bmesh.new(); bm.from_mesh(cq.data)
for f in bm.faces: f.normal_flip()
bm.to_mesh(cq.data); bm.free()

def wall(axis, fixed, a0, a1, openings=(), name="Wall"):
    """axis 'x': runs along x at z=fixed. openings: (centre, width, bottom, top, kind)"""
    ops = sorted(openings, key=lambda o: o[0])
    cursor = a0
    n = 0
    def seg(lo, hi, y0, y1, nm):
        if hi - lo < 0.001 or y1 - y0 < 0.001:
            return
        c = (lo + hi) / 2
        if axis == "x":
            add_box(nm, c, fixed, hi - lo, T, y0, y1 - y0, "Wall", bevel=0)
        else:
            add_box(nm, fixed, c, T, hi - lo, y0, y1 - y0, "Wall", bevel=0)
    for (c, w, bot, top, kind) in ops:
        lo, hi = c - w / 2, c + w / 2
        seg(cursor, lo, 0, H, f"{name}_s{n}"); n += 1
        if bot > 0:
            seg(lo, hi, 0, bot, f"{name}_sill{n}")
        if top < H:
            seg(lo, hi, top, H, f"{name}_head{n}")
        n += 1
        # frame trim + glass
        ft = 0.06
        if kind == "window":
            if axis == "x":
                add_box(name + "_glass", c, fixed, w, 0.02, bot, top - bot, "Glass", bevel=0)
                add_box(name + "_fT", c, fixed, w + 0.04, T + 0.04, top - 0.03, 0.06, "Frame", bevel=0.005)
                add_box(name + "_fB", c, fixed, w + 0.08, T + 0.1, bot - 0.03, 0.06, "Frame", bevel=0.005)
                add_box(name + "_fM", c, fixed, 0.04, 0.05, bot, top - bot, "Frame", bevel=0.003)
                add_box(name + "_fL", lo, fixed, 0.05, T + 0.04, bot, top - bot, "Frame", bevel=0.003)
                add_box(name + "_fR", hi, fixed, 0.05, T + 0.04, bot, top - bot, "Frame", bevel=0.003)
            else:
                add_box(name + "_glass", fixed, c, 0.02, w, bot, top - bot, "Glass", bevel=0)
                add_box(name + "_fT", fixed, c, T + 0.04, w + 0.04, top - 0.03, 0.06, "Frame", bevel=0.005)
                add_box(name + "_fB", fixed, c, T + 0.1, w + 0.08, bot - 0.03, 0.06, "Frame", bevel=0.005)
                add_box(name + "_fM", fixed, c, 0.05, 0.04, bot, top - bot, "Frame", bevel=0.003)
                add_box(name + "_fL", fixed, lo, T + 0.04, 0.05, bot, top - bot, "Frame", bevel=0.003)
                add_box(name + "_fR", fixed, hi, T + 0.04, 0.05, bot, top - bot, "Frame", bevel=0.003)
        elif kind in ("door", "arch"):
            # door frame
            if axis == "x":
                add_box(name + "_dfL", lo, fixed, ft, T + 0.04, 0, top, "WallTrim", bevel=0.004)
                add_box(name + "_dfR", hi, fixed, ft, T + 0.04, 0, top, "WallTrim", bevel=0.004)
                add_box(name + "_dfT", c, fixed, w + ft, T + 0.04, top - ft, ft, "WallTrim", bevel=0.004)
            else:
                add_box(name + "_dfL", fixed, lo, T + 0.04, ft, 0, top, "WallTrim", bevel=0.004)
                add_box(name + "_dfR", fixed, hi, T + 0.04, ft, 0, top, "WallTrim", bevel=0.004)
                add_box(name + "_dfT", fixed, c, T + 0.04, w + ft, top - ft, ft, "WallTrim", bevel=0.004)
        cursor = hi
    seg(cursor, a1, 0, H, f"{name}_s{n}")

def wcol(axis, fixed, a0, a1, openings):
    cur = a0
    for (c, w, bot, top, kind) in sorted(openings, key=lambda o: o[0]):
        lo, hi = c - w / 2, c + w / 2
        if lo > cur:
            solid(*( ((cur + lo) / 2, fixed, lo - cur, T) if axis == "x" else (fixed, (cur + lo) / 2, T, lo - cur)), name="wall")
        if kind == "window":
            solid(*(((lo + hi) / 2, fixed, hi - lo, T) if axis == "x" else (fixed, (lo + hi) / 2, T, hi - lo)), name="wall")
        cur = hi
    if a1 > cur:
        solid(*( ((cur + a1) / 2, fixed, a1 - cur, T) if axis == "x" else (fixed, (cur + a1) / 2, T, a1 - cur)), name="wall")

W_N = [(-3.5, 1.7, 0.95, 2.05, "window"), (3.5, 1.5, 1.05, 2.05, "window")]
W_S = [(-4.0, 2.0, 0.8, 2.05, "window"), (3.2, 2.4, 0.8, 2.05, "window")]
W_W = [(-1.9, 0.0001, 0, 0, "window")] if False else [(3.2, 1.1, 0.0, 2.15, "door"), (0.9, 1.6, 0.9, 2.05, "window")]
W_E = [(2.3, 2.4, 0.5, 2.1, "window"), (-3.2, 1.2, 1.0, 2.05, "window")]
D_H = [(-3.5, 1.3, 0.0, 2.1, "door"), (3.5, 2.4, 0.0, 2.15, "arch")]   # z = -0.5
D_V = [(-3.0, 1.2, 0.0, 2.1, "door")]                                    # x = 0

wall("x", ZMIN, XMIN, XMAX, W_N, "WallN"); wcol("x", ZMIN, XMIN, XMAX, W_N)
wall("x", ZMAX, XMIN, XMAX, W_S, "WallS"); wcol("x", ZMAX, XMIN, XMAX, W_S)
wall("z", XMIN, ZMIN, ZMAX, W_W, "WallW"); wcol("z", XMIN, ZMIN, ZMAX, W_W)
wall("z", XMAX, ZMIN, ZMAX, W_E, "WallE"); wcol("z", XMAX, ZMIN, ZMAX, W_E)
wall("x", ZW, XMIN, XMAX, D_H, "WallH"); wcol("x", ZW, XMIN, XMAX, D_H)
wall("z", XW, ZMIN, ZW, D_V, "WallV"); wcol("z", XW, ZMIN, ZW, D_V)
# front door leaf
add_box("FrontDoor", XMIN, 3.2, 0.06, 1.0, 0.02, 2.1, "Door", bevel=0.01)
add_box("FrontDoorKnob", XMIN + 0.07, 2.8, 0.05, 0.05, 1.0, 0.05, "Metal", bevel=0.01)
solid(XMIN, 3.2, 0.2, 1.1, name="door")

# ------------------------------------------------------------------ BEDROOM
# bed
bx, bz = -5.0, -4.85
furn("BedFrame", bx, bz, 1.7, 2.2, 0.12, 0.28, "WoodDark", cat=False, bevel=0.03)
for i, (dx, dz) in enumerate(((-0.78, -1.0), (0.78, -1.0), (-0.78, 1.0), (0.78, 1.0))):
    add_box(f"BedLeg{i}", bx + dx, bz + dz, 0.08, 0.08, 0, 0.14, "WoodDark")
furn("BedHead", bx, -5.9, 1.8, 0.12, 0.1, 1.0, "WoodDark", collide=False, bevel=0.03)
furn("Mattress", bx, bz + 0.02, 1.58, 2.08, 0.38, 0.22, "White", collide=False, bevel=0.07, segs=3)
furn("Blanket", bx, bz + 0.62, 1.64, 1.25, 0.46, 0.17, "Teal", collide=False, bevel=0.07, segs=3)
furn("BlanketFold", bx, bz + 0.0, 1.64, 0.2, 0.58, 0.1, "Rose", collide=False, bevel=0.04, segs=3)
furn("Pillow1", bx - 0.42, -5.5, 0.62, 0.38, 0.6, 0.14, "Cushion2", collide=False, bevel=0.06, segs=3)
furn("Pillow2", bx + 0.42, -5.5, 0.62, 0.38, 0.6, 0.14, "White", collide=False, bevel=0.06, segs=3)
perches.append({"n": "bed", "x": bx + 0.2, "y": 0.62, "z": bz + 0.5, "r": 0.55, "kind": "sleep", "yaw": 0.4})
perches.append({"n": "bedPillow", "x": bx - 0.45, "y": 0.72, "z": -5.4, "r": 0.2, "kind": "sleep", "yaw": 1.4})
# nightstand + lamp
furn("Nightstand", -3.55, -5.7, 0.5, 0.45, 0, 0.52, "Wood", bevel=0.02)
add_box("NSDrawer", -3.55, -5.47, 0.4, 0.02, 0.28, 0.16, "WoodDark", bevel=0.005)
add_cyl("LampBase", -3.55, -5.7, 0.07, 0.52, 0.04, "Metal")
add_cyl("LampStem", -3.55, -5.7, 0.012, 0.56, 0.2, "Metal")
add_cyl("LampShade1", -3.55, -5.7, 0.14, 0.74, 0.2, "LampShade", r2=0.09)
lights.append({"x": -3.55, "y": 1.0, "z": -5.6, "color": 0xffd9a0, "i": 1.6, "d": 5.5})
# wardrobe
furn("Wardrobe", -6.62, -1.9, 0.7, 1.7, 0, 2.15, "Cabinet", bevel=0.02)
add_box("WardDoorSeam", -6.26, -1.9, 0.02, 0.02, 0.05, 2.0, "Wood", bevel=0)
add_box("WardKnob1", -6.25, -2.0, 0.04, 0.03, 1.0, 0.1, "Metal")
add_box("WardKnob2", -6.25, -1.8, 0.04, 0.03, 1.0, 0.1, "Metal")
# bookshelf north wall
furn("Bookshelf", -1.7, -5.8, 1.3, 0.34, 0, 1.9, "Wood", bevel=0.015)
for i, y in enumerate((0.38, 0.78, 1.18, 1.58)):
    add_box(f"Shelf{i}", -1.7, -5.8, 1.26, 0.32, y, 0.03, "WoodDark", bevel=0)
bk = ["Book1", "Book2", "Book3", "Book4"]
for r, y in enumerate((0.41, 0.81, 1.21)):
    xx = -2.25
    for k in range(7):
        w = 0.05 + (k * 7 + r * 3) % 4 * 0.012
        h = 0.2 + ((k * 5 + r) % 3) * 0.04
        add_box(f"Book{r}_{k}", xx + w / 2, -5.8, w, 0.22, y, h, bk[(k + r) % 4], bevel=0.004)
        xx += w + 0.006
# dresser against dividing wall + mirror
furn("Dresser", -0.5, -4.0, 0.5, 1.5, 0, 0.9, "WoodLight", bevel=0.02)
for i in range(3):
    add_box(f"DrKnob{i}", -0.23, -4.0 + (i - 1) * 0.45, 0.03, 0.12, 0.6 - 0.0, 0.03, "Metal")
add_box("Mirror", -0.06, -4.0, 0.03, 0.8, 1.15, 0.8, "Glass", bevel=0.01)
# round rug
add_cyl("RugRound", -3.0, -2.5, 1.35, 0.0, 0.015, "Rose", seg=48)
add_cyl("RugRound2", -3.0, -2.5, 0.95, 0.015, 0.006, "Pink", seg=48)
# desk
furn("Desk", -5.2, -0.95, 1.5, 0.65, 0.72, 0.05, "WoodLight", collide=False, bevel=0.01)
for i, (dx, dz) in enumerate(((-0.7, -0.28), (0.7, -0.28), (-0.7, 0.28), (0.7, 0.28))):
    add_box(f"DeskLeg{i}", -5.2 + dx, -0.95 + dz, 0.05, 0.05, 0, 0.72, "Metal", bevel=0.005)
solid(-5.2, -0.95, 1.5, 0.65, cat=True, top=0.77, name="desk")
add_box("Laptop", -5.2, -0.95, 0.34, 0.24, 0.77, 0.015, "Metal", bevel=0.004)
add_box("LaptopScreen", -5.2, -1.07, 0.34, 0.012, 0.78, 0.22, "Screen", bevel=0.004)
add_cyl("ChairSeat", -5.2, -0.15, 0.22, 0.44, 0.05, "Teal")
add_cyl("ChairStem", -5.2, -0.15, 0.03, 0.0, 0.44, "Metal")
solid(-5.2, -0.15, 0.4, 0.4, cat=True, top=0.5, name="chair")
# cat bed (basket) - spot
add_cyl("CatBedRim", -1.3, -1.4, 0.38, 0, 0.16, "Rope", seg=32)
add_cyl("CatBedIn", -1.3, -1.4, 0.3, 0.05, 0.14, "Rose", seg=32)
perches.append({"n": "catbed", "x": -1.3, "y": 0.12, "z": -1.4, "r": 0.15, "kind": "sleep", "yaw": 2.0})
# wall art
add_box("Art1", -4.9, -5.92, 0.6, 0.03, 1.55, 0.45, "Yellow", bevel=0.01)
add_box("Art1b", -4.9, -5.905, 0.5, 0.02, 1.6, 0.35, "Blue", bevel=0.005)
lights.append({"x": -3.0, "y": 2.4, "z": -3.0, "color": 0xfff0d8, "i": 1.4, "d": 9})
add_cyl("CeilLightB", -3.0, -3.0, 0.22, H - 0.04, 0.04, "Light")

# ------------------------------------------------------------------ KITCHEN
# north counter run
furn("CounterA", 1.55, -5.65, 2.5, 0.62, 0, 0.9, "Cabinet", bevel=0.015)       # stove side
add_box("CounterTopA", 1.55, -5.65, 2.56, 0.66, 0.9, 0.04, "Counter", bevel=0.01)
furn("CounterB", 4.5, -5.65, 2.1, 0.62, 0, 0.9, "Cabinet", bevel=0.015)        # sink side
add_box("CounterTopB", 4.5, -5.65, 2.16, 0.66, 0.9, 0.04, "Counter", bevel=0.01)
for i in range(6):
    xx = 0.55 + i * 0.5 if i < 5 else 3.95
for xx in (0.6, 1.1, 1.6, 2.1, 3.7, 4.2, 4.7, 5.2):
    add_box(f"CDoor{xx}", xx, -5.33, 0.46, 0.02, 0.08, 0.74, "White", bevel=0.01)
    add_box(f"CKnob{xx}", xx + 0.16, -5.31, 0.02, 0.02, 0.7, 0.1, "Metal", bevel=0)
# stove
add_box("Stove", 1.7, -5.65, 0.64, 0.62, 0.9, 0.03, "Black", bevel=0.005)
for (dx, dz) in ((-0.15, -0.14), (0.15, -0.14), (-0.15, 0.14), (0.15, 0.14)):
    add_cyl(f"Burner{dx}{dz}", 1.7 + dx, -5.65 + dz, 0.075, 0.93, 0.012, "Metal")
# sink
add_box("SinkBasin", 3.5, -5.65, 0.7, 0.4, 0.88, 0.04, "Metal", bevel=0.01)
add_cyl("FaucetStem", 3.5, -5.88, 0.018, 0.94, 0.28, "Metal")
add_box("FaucetSpout", 3.5, -5.78, 0.025, 0.2, 1.2, 0.025, "Metal", bevel=0)
# upper cabinets
furn("UpperA", 1.3, -5.82, 2.0, 0.34, 1.55, 0.8, "Cabinet", collide=False, bevel=0.015)
furn("UpperB", 5.2, -5.82, 1.2, 0.34, 1.55, 0.8, "Cabinet", collide=False, bevel=0.015)
add_box("Hood", 1.7, -5.8, 0.7, 0.4, 1.3, 0.18, "Metal", bevel=0.01)
# fridge
furn("Fridge", 6.45, -5.5, 0.8, 0.78, 0, 1.95, "Fridge", bevel=0.03)
add_box("FridgeLine", 6.45, -5.1, 0.78, 0.015, 1.3, 0.02, "Black", bevel=0)
add_box("FridgeH1", 6.1, -5.1, 0.03, 0.04, 1.4, 0.4, "Metal", bevel=0.005)
add_box("FridgeH2", 6.1, -5.1, 0.03, 0.04, 0.8, 0.4, "Metal", bevel=0.005)
# east counter
furn("CounterE", 6.65, -3.0, 0.62, 2.1, 0, 0.9, "Cabinet", bevel=0.015)
add_box("CounterTopE", 6.65, -3.0, 0.66, 2.16, 0.9, 0.04, "Counter", bevel=0.01)
# dining table + chairs
tx, tz = 2.7, -2.7
add_box("TableTop", tx, tz, 1.5, 0.9, 0.72, 0.05, "WoodLight", bevel=0.015)
for i, (dx, dz) in enumerate(((-0.68, -0.38), (0.68, -0.38), (-0.68, 0.38), (0.68, 0.38))):
    add_box(f"TableLeg{i}", tx + dx, tz + dz, 0.06, 0.06, 0, 0.72, "Wood", bevel=0.005)
solid(tx, tz, 1.5, 0.9, cat=True, top=0.77, name="table")
perches.append({"n": "table", "x": tx, "y": 0.77, "z": tz, "r": 0.45, "kind": "sit", "yaw": 0.0})
for i, (cx, cz, rr) in enumerate(((tx - 0.4, tz - 0.78, 0), (tx + 0.4, tz - 0.78, 0), (tx - 0.4, tz + 0.78, math.pi), (tx + 0.4, tz + 0.78, math.pi))):
    add_box(f"ChairS{i}", cx, cz, 0.42, 0.42, 0.42, 0.05, "Orange", bevel=0.015)
    add_box(f"ChairB{i}", cx, cz + (-0.19 if rr == 0 else 0.19), 0.42, 0.04, 0.45, 0.42, "Orange", bevel=0.015)
    for (dx, dz) in ((-0.18, -0.18), (0.18, -0.18), (-0.18, 0.18), (0.18, 0.18)):
        add_box(f"ChairL{i}{dx}{dz}", cx + dx, cz + dz, 0.04, 0.04, 0, 0.42, "Metal", bevel=0.003)
    solid(cx, cz, 0.44, 0.44, cat=True, top=0.5, name="kchair")
# fruit bowl on table
add_cyl("FruitBowl", tx, tz, 0.16, 0.77, 0.07, "Yellow", r2=0.2)
add_ell("Apple1", tx - 0.04, 0.86, tz, 0.05, 0.05, 0.05, "Red")
add_ell("Apple2", tx + 0.06, 0.86, tz + 0.03, 0.05, 0.05, 0.05, "Plant")
# runner rug
add_box("KRug", 3.4, -1.7, 2.2, 0.9, 0.0, 0.012, "Purple", bevel=0.004)
# feeding station
add_box("FeedMat", 5.45, -3.8, 0.9, 0.55, 0.0, 0.015, "Mat", bevel=0.006)
add_cyl("BowlFood", 5.28, -3.8, 0.13, 0.015, 0.06, "Bowl", r2=0.16)
add_cyl("BowlWater", 5.65, -3.8, 0.12, 0.015, 0.06, "White", r2=0.15)
add_cyl("WaterSurf", 5.65, -3.8, 0.11, 0.065, 0.005, "Water")
extra["bowl"] = {"x": 5.28, "y": 0.075, "z": -3.8}
# trash bin, plant
add_cyl("Bin", 0.5, -1.0, 0.2, 0, 0.5, "Metal", r2=0.17)
add_cyl("Pot1", 6.45, -0.95, 0.24, 0, 0.4, "Pot", r2=0.18)
add_cyl("Soil1", 6.45, -0.95, 0.22, 0.38, 0.03, "Soil")
for i in range(7):
    a = i / 7 * math.tau
    add_ell(f"Leaf1_{i}", 6.45 + math.cos(a) * 0.2, 0.75 + (i % 3) * 0.2, -0.95 + math.sin(a) * 0.2, 0.15, 0.3, 0.1, "Plant")
solid(6.45, -0.95, 0.5, 0.5, name="plant")
lights.append({"x": 3.5, "y": 2.4, "z": -3.0, "color": 0xfff6e8, "i": 1.6, "d": 9})
add_cyl("CeilLightK", 3.5, -3.0, 0.22, H - 0.04, 0.04, "Light")
add_box("KClock", 3.5, -5.92, 0.04, 0.3, 2.0, 0.3, "White", bevel=0.01)

# ------------------------------------------------------------------ LIVING ROOM
# big rug
add_box("RugBlue", -0.3, 2.3, 3.8, 2.8, 0.0, 0.015, "Blue", bevel=0.005)
add_box("RugBlueEdge", -0.3, 2.3, 3.5, 2.5, 0.015, 0.006, "BlueDark", bevel=0.002)
# TV unit
furn("TVUnit", -0.3, -0.22, 1.9, 0.4, 0, 0.5, "WoodDark", bevel=0.015)
add_box("TVScreen", -0.3, -0.22, 1.3, 0.05, 0.62, 0.74, "Screen", bevel=0.01)
add_box("TVStand", -0.3, -0.22, 0.3, 0.12, 0.5, 0.12, "Black", bevel=0.01)
# sofa (green) facing north
sx, sz = -0.3, 3.9
furn("SofaBase", sx, sz, 2.5, 0.95, 0.12, 0.3, "SofaGreenDark", bevel=0.05, segs=3, cat=False)
furn("SofaBack", sx, sz + 0.36, 2.5, 0.28, 0.12, 0.85, "SofaGreen", collide=False, bevel=0.08, segs=3)
furn("SofaArmL", sx - 1.2, sz, 0.26, 0.95, 0.12, 0.55, "SofaGreen", collide=False, bevel=0.08, segs=3)
furn("SofaArmR", sx + 1.2, sz, 0.26, 0.95, 0.12, 0.55, "SofaGreen", collide=False, bevel=0.08, segs=3)
for i in range(3):
    furn(f"SofaCush{i}", sx - 0.76 + i * 0.76, sz - 0.08, 0.72, 0.7, 0.42, 0.14, "SofaGreen", collide=False, bevel=0.05, segs=3)
furn("SofaPillow1", sx - 0.9, sz + 0.15, 0.4, 0.14, 0.58, 0.38, "Cushion1", collide=False, bevel=0.05, rot=0.25, segs=3)
furn("SofaPillow2", sx + 0.9, sz + 0.15, 0.4, 0.14, 0.58, 0.38, "Cushion2", collide=False, bevel=0.05, rot=-0.25, segs=3)
perches.append({"n": "sofaL", "x": sx - 0.7, "y": 0.58, "z": sz - 0.05, "r": 0.3, "kind": "sleep", "yaw": 3.14})
perches.append({"n": "sofaR", "x": sx + 0.7, "y": 0.58, "z": sz - 0.05, "r": 0.3, "kind": "sit", "yaw": 3.14})
# coffee table (white)
furn("CoffeeTable", -0.3, 1.8, 1.15, 0.65, 0.34, 0.05, "White", collide=False, bevel=0.015)
for i, (dx, dz) in enumerate(((-0.5, -0.27), (0.5, -0.27), (-0.5, 0.27), (0.5, 0.27))):
    add_box(f"CTLeg{i}", -0.3 + dx, 1.8 + dz, 0.05, 0.05, 0, 0.34, "Metal", bevel=0.003)
solid(-0.3, 1.8, 1.15, 0.65, cat=True, top=0.4, name="coffee")
perches.append({"n": "coffee", "x": -0.3, "y": 0.4, "z": 1.8, "r": 0.3, "kind": "sit", "yaw": 0})
add_box("Mag1", -0.5, 1.8, 0.28, 0.2, 0.39, 0.012, "Red", bevel=0.002, rot=0.3)
add_cyl("Mug", -0.05, 1.75, 0.04, 0.39, 0.09, "Cushion2")
# armchair (orange)
ax, az = -3.6, 2.7
furn("ArmBase", ax, az, 0.95, 0.9, 0.1, 0.32, "Orange", rot=-0.5, bevel=0.05, segs=3)
furn("ArmBack", ax - 0.32, az - 0.18, 0.28, 0.9, 0.1, 0.85, "Orange", rot=-0.5, collide=False, bevel=0.07, segs=3)
furn("ArmCush", ax, az, 0.68, 0.62, 0.42, 0.12, "Cushion2", rot=-0.5, collide=False, bevel=0.05, segs=3)
perches.append({"n": "armchair", "x": ax + 0.05, "y": 0.55, "z": az + 0.03, "r": 0.25, "kind": "sleep", "yaw": -0.5})
# cat tree
cx, cz = -6.2, 0.9
add_cyl("TreeBase", cx, cz, 0.4, 0, 0.1, "Carpet")
add_cyl("TreePost1", cx, cz, 0.09, 0.1, 1.5, "Rope")
add_cyl("TreePlat1", cx, cz, 0.36, 0.55, 0.07, "Carpet")
add_cyl("TreePlat2", cx, cz, 0.3, 1.2, 0.07, "Carpet")
add_cyl("TreePlat3", cx, cz, 0.34, 1.62, 0.07, "Carpet")
add_box("TreeHouse", cx + 0.0, cz + 0.0, 0.48, 0.48, 0.62, 0.55, "Wood", bevel=0.02)
add_cyl("TreeHole", cx + 0.25, cz, 0.12, 0.7, 0.03, "Black", seg=16)
add_ell("TreeBall", cx + 0.38, 1.35, cz + 0.2, 0.05, 0.05, 0.05, "Red")
solid(cx, cz, 0.8, 0.8, name="catTree")
perches.append({"n": "treeTop", "x": cx, "y": 1.7, "z": cz, "r": 0.26, "kind": "sleep", "yaw": 1.2})
perches.append({"n": "treeMid", "x": cx, "y": 1.27, "z": cz, "r": 0.22, "kind": "sit", "yaw": 0.2})
# window seat on east wall
furn("WinSeat", 6.55, 2.3, 0.7, 2.5, 0, 0.45, "WoodLight", bevel=0.02)
furn("WinSeatCush", 6.55, 2.3, 0.64, 2.4, 0.45, 0.1, "Teal", collide=False, bevel=0.04, segs=3)
perches.append({"n": "winseat1", "x": 6.5, "y": 0.58, "z": 1.5, "r": 0.3, "kind": "sleep", "yaw": 1.6})
perches.append({"n": "winseat2", "x": 6.5, "y": 0.58, "z": 3.0, "r": 0.3, "kind": "sit", "yaw": 1.6})
# sideboard south wall + plant
furn("Sideboard", 4.4, 5.65, 2.2, 0.45, 0, 0.8, "WoodDark", bevel=0.02)
for i in range(4):
    add_box(f"SbDoor{i}", 3.6 + i * 0.55, 5.41, 0.5, 0.02, 0.08, 0.64, "Wood", bevel=0.008)
add_cyl("Pot2", 5.2, 5.65, 0.17, 0.8, 0.24, "Pot", r2=0.13)
for i in range(6):
    a = i / 6 * math.tau
    add_ell(f"Leaf2_{i}", 5.2 + math.cos(a) * 0.1, 1.2 + (i % 3) * 0.12, 5.65 + math.sin(a) * 0.1, 0.1, 0.22, 0.07, "Plant")
add_box("Frame2", 4.4, 5.92, 1.0, 0.03, 1.4, 0.65, "Frame", bevel=0.01)
add_box("Frame2i", 4.4, 5.9, 0.85, 0.02, 1.47, 0.5, "Purple", bevel=0.005)
perches.append({"n": "sideboard", "x": 3.8, "y": 0.8, "z": 5.65, "r": 0.25, "kind": "sit", "yaw": 3.14})
# floor lamp
add_cyl("FLBase", 1.9, 4.9, 0.18, 0, 0.03, "Metal")
add_cyl("FLStem", 1.9, 4.9, 0.015, 0.03, 1.5, "Metal")
add_cyl("FLShade", 1.9, 4.9, 0.25, 1.5, 0.3, "LampShade", r2=0.15)
solid(1.9, 4.9, 0.4, 0.4, name="floorlamp")
lights.append({"x": 1.9, "y": 1.7, "z": 4.9, "color": 0xffd8a0, "i": 1.8, "d": 8})
# big plant
add_cyl("Pot3", -6.35, 5.4, 0.28, 0, 0.5, "Pot", r2=0.22)
for i in range(9):
    a = i / 9 * math.tau
    add_ell(f"Leaf3_{i}", -6.35 + math.cos(a) * 0.2, 0.9 + (i % 3) * 0.3, 5.4 + math.sin(a) * 0.2, 0.14, 0.4, 0.09, "Plant")
solid(-6.35, 5.4, 0.6, 0.6, name="plant3")
# scratch post
add_box("ScratchBase", -4.2, 5.45, 0.5, 0.5, 0, 0.06, "Carpet", bevel=0.01)
add_cyl("ScratchPost", -4.2, 5.45, 0.07, 0.06, 0.7, "Rope")
add_box("ScratchTop", -4.2, 5.45, 0.4, 0.4, 0.76, 0.05, "Carpet", bevel=0.01)
solid(-4.2, 5.45, 0.5, 0.5, name="scratch")
# adopt carrier near front door
add_box("CarrierBase", -6.0, 4.1, 0.55, 0.8, 0.0, 0.32, "Blue", bevel=0.04)
add_box("CarrierTop", -6.0, 4.1, 0.58, 0.83, 0.32, 0.05, "White", bevel=0.02)
add_box("CarrierGrill", -5.71, 4.1, 0.02, 0.5, 0.06, 0.22, "Black", bevel=0)
add_box("CarrierHandle", -6.0, 4.1, 0.3, 0.05, 0.37, 0.06, "Metal", bevel=0.01)
solid(-6.0, 4.1, 0.6, 0.85, name="carrier")
extra["carrier"] = {"x": -5.4, "y": 0.0, "z": 4.1}
add_box("Doormat", -5.9, 3.2, 0.9, 1.2, 0.0, 0.012, "Red", bevel=0.004)
# wall art in living
add_box("Art2", -6.92, 4.6, 0.03, 0.8, 1.5, 0.55, "Frame", bevel=0.01)
add_box("Art2i", -6.9, 4.6, 0.02, 0.68, 1.56, 0.43, "Orange", bevel=0.004)
add_box("Art3", 1.9, -0.42, 0.7, 0.03, 1.5, 0.5, "Frame", bevel=0.01)
add_box("Art3i", 1.9, -0.4, 0.6, 0.02, 1.55, 0.4, "Teal", bevel=0.004)
lights.append({"x": -0.5, "y": 2.4, "z": 2.5, "color": 0xfff3e0, "i": 1.8, "d": 10})
lights.append({"x": -4.5, "y": 2.4, "z": 3.5, "color": 0xfff3e0, "i": 1.2, "d": 8})
lights.append({"x": 4.5, "y": 2.4, "z": 3.0, "color": 0xfff3e0, "i": 1.2, "d": 8})
for (lx, lz) in ((-0.5, 2.5), (-4.5, 3.5), (4.5, 3.0)):
    add_cyl(f"CeilLightL{lx}", lx, lz, 0.22, H - 0.04, 0.04, "Light")

extra["spawn"] = {"x": 1.0, "z": 4.6, "yaw": 3.14}

# ------------------------------------------------------------------ export
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.export_scene.gltf(filepath=OUT + ".glb", export_format="GLB", export_apply=True, export_yup=True,
                          export_materials="EXPORT", export_cameras=False, export_lights=False)
json.dump({"colliders": colliders, "perches": perches, "lights": lights, **extra, "bounds": [XMIN, ZMIN, XMAX, ZMAX], "wallH": H},
          open(OUT + ".json", "w"), indent=1)
print("EXPORTED house", len(bpy.data.objects), "objects")
