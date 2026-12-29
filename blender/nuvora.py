"""Modela en Blender el conejo y el mundo de la landing.

    blender --background --python blender/nuvora.py

Deja `blender/nuvora.blend`, para abrirlo y editarlo, y los modelos que carga la página en
`public/models`. El camino va por +X; la cámara de la página mira desde -Y.
"""

import math
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "models"
random.seed(7)

# ---------------------------------------------------------------- colores


def rgb(code):
    """De un color de CSS al espacio lineal de Blender."""
    values = [int(code[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return Vector([v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in values])


def smooth(low, high, value):
    part = min(max((value - low) / (high - low), 0), 1)
    return part * part * (3 - 2 * part)


def material(name, emission=0.0):
    mat = bpy.data.materials.new(name)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = 0.85
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Color"
    links.new(color.outputs["Color"], shader.inputs["Base Color"])
    if emission:
        links.new(color.outputs["Color"], shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value = emission
    return mat


# ---------------------------------------------------------------- piezas


class Model:
    """Una malla hecha de piezas simples. El color va en los vértices: un solo material para todo."""

    def __init__(self, name, mat=None):
        self.name = name
        self.mat = mat or PAINT
        self.bm = bmesh.new()
        self.layer = self.bm.loops.layers.float_color.new("Color")

    def _finish(self, verts, color, matrix, smooth, jitter):
        faces = {face for vert in verts for face in vert.link_faces}
        if jitter:
            for vert in verts:
                vert.co += noise.noise_vector(vert.co * 2.3 + Vector((jitter * 90, 3, 7))) * jitter
        bmesh.ops.transform(self.bm, matrix=matrix, verts=list(verts))
        for face in faces:
            face.smooth = smooth
            for loop in face.loops:
                value = color(loop.vert.co) if callable(color) else color
                loop[self.layer] = (*value, 1)
        return self

    @staticmethod
    def _place(at, scale, turn):
        scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
        return Matrix.LocRotScale(Vector(at), Euler([math.radians(a) for a in turn]), Vector(scale))

    def ball(self, at, scale, color, turn=(0, 0, 0), detail=2, smooth=True, jitter=0):
        made = bmesh.ops.create_icosphere(self.bm, subdivisions=detail, radius=1)
        return self._finish(made["verts"], color, self._place(at, scale, turn), smooth, jitter)

    def cone(self, at, low, high, height, color, turn=(0, 0, 0), sides=8, smooth=False, jitter=0):
        """Se apoya en `at`, y crece hacia arriba."""
        made = bmesh.ops.create_cone(
            self.bm, cap_ends=True, segments=sides, radius1=low, radius2=high, depth=height
        )
        bmesh.ops.translate(self.bm, verts=made["verts"], vec=(0, 0, height / 2))
        return self._finish(made["verts"], color, self._place(at, 1, turn), smooth, jitter)

    def box(self, at, size, color, turn=(0, 0, 0), bevel=0.0):
        made = bmesh.ops.create_cube(self.bm, size=1)
        verts = made["verts"]
        bmesh.ops.scale(self.bm, verts=verts, vec=size)
        if bevel:
            edges = list({edge for vert in verts for edge in vert.link_edges})
            result = bmesh.ops.bevel(
                self.bm, geom=edges, offset=bevel, segments=2, affect="EDGES", profile=0.5
            )
            verts = list({v for face in result["faces"] for v in face.verts} | {v for v in verts if v.is_valid})
        return self._finish(verts, color, self._place(at, 1, turn), False, 0)

    def ring(self, at, reach, thick, color, turn=(0, 0, 0), around=40, sides=12):
        """Un aro. `reach` y `thick` son su radio y su grosor, a lo ancho y a lo alto."""
        loops = []
        for i in range(around):
            a = i / around * math.tau
            loops.append([])
            for j in range(sides):
                b = j / sides * math.tau
                out = 1 + thick[0] * math.cos(b)
                loops[-1].append(self.bm.verts.new((reach[0] * out * math.cos(a), reach[1] * out * math.sin(a), thick[1] * math.sin(b))))
        for i in range(around):
            for j in range(sides):
                k, m = (i + 1) % around, (j + 1) % sides
                self.bm.faces.new((loops[i][j], loops[k][j], loops[k][m], loops[i][m]))
        return self._finish([v for loop in loops for v in loop], color, self._place(at, 1, turn), True, 0)

    def flat(self, corners, color):
        """Una cara, visible por los dos lados gracias al material."""
        verts = [self.bm.verts.new(corner) for corner in corners]
        self.bm.faces.new(verts)
        return self._finish(verts, color, Matrix(), False, 0)

    def melt(self, lumps, color, grain=0.03, soften=6, keep=1.0, shape=None, smooth=True, rough=0.0):
        """Funde varias bolas en una sola piel, sin uniones. Cada bola es (lugar, tamaño, giro)."""
        soft = bmesh.new()
        for at, scale, *turn in lumps:
            made = bmesh.ops.create_icosphere(soft, subdivisions=3, radius=1)
            bmesh.ops.transform(soft, matrix=self._place(at, scale, turn[0] if turn else (0, 0, 0)), verts=made["verts"])
        mesh = bpy.data.meshes.new("Melt")
        soft.to_mesh(mesh)
        soft.free()
        thing = bpy.data.objects.new("Melt", mesh)
        bpy.context.scene.collection.objects.link(thing)
        remesh = thing.modifiers.new("Remesh", "REMESH")
        remesh.mode, remesh.voxel_size = "VOXEL", grain
        relax = thing.modifiers.new("Smooth", "SMOOTH")
        relax.factor, relax.iterations = 0.5, soften
        if keep < 1:
            thing.modifiers.new("Decimate", "DECIMATE").ratio = keep
        graph = bpy.context.evaluated_depsgraph_get()
        done = thing.evaluated_get(graph).to_mesh()
        spots = [vert.co.copy() for vert in done.vertices]
        if shape:
            spots = [shape(co, done.vertices[index].normal) for index, co in enumerate(spots)]
        if rough:
            spots = [co + noise.noise_vector(co * 2.3) * rough for co in spots]
        verts = [self.bm.verts.new(co) for co in spots]
        for face in done.polygons:
            self.bm.faces.new([verts[index] for index in face.vertices])
        bpy.data.objects.remove(thing)
        return self._finish(verts, color, Matrix(), smooth, 0)

    def carve(self, at, scale, color, seed, cuts=22, turn=(0, 0, 0), floor=None):
        """Un trozo tallado: pocas caras planas, claras arriba y oscuras abajo, sin degradados."""
        dice = random.Random(seed)
        spots = []
        for index in range(cuts):
            up = 1 - 2 * (index + 0.5) / cuts
            flat, angle = math.sqrt(1 - up * up), index * 2.4 + dice.uniform(-0.35, 0.35)
            spots.append(Vector((flat * math.cos(angle), flat * math.sin(angle), up)) * dice.uniform(0.86, 1.08))
        chunk = bmesh.new()
        for spot in spots:
            chunk.verts.new(spot)
        bmesh.ops.convex_hull(chunk, input=chunk.verts)
        bmesh.ops.delete(chunk, geom=[vert for vert in chunk.verts if not vert.link_faces], context="VERTS")
        place = self._place(at, scale, turn)
        verts = {vert: self.bm.verts.new(place @ vert.co) for vert in chunk.verts}
        if floor is not None:
            for vert in verts.values():
                vert.co.z = max(vert.co.z, floor)
        for face in chunk.faces:
            made = self.bm.faces.new([verts[vert] for vert in face.verts])
            made.normal_update()
            up = made.normal.z
            tone = 1.13 if up > 0.62 else 1.0 if up > -0.15 else 0.76
            value = [min(channel * tone, 1) for channel in color]
            for loop in made.loops:
                loop[self.layer] = (*value, 1)
        chunk.free()
        return self

    def mesh(self):
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.materials.append(self.mat)
        mesh.color_attributes.active_color = mesh.color_attributes["Color"]
        mesh.color_attributes.render_color_index = 0
        return mesh


def put(mesh, at=(0, 0, 0), turn=0.0, scale=1.0, name=None, parent=None, into=None):
    thing = bpy.data.objects.new(name or mesh.name, mesh)
    thing.location = at
    thing.rotation_euler.z = turn
    thing.scale = (scale,) * 3
    (into or bpy.context.scene.collection).objects.link(thing)
    thing.parent = parent
    return thing


def empty(name, into, at=(0, 0, 0), parent=None):
    thing = bpy.data.objects.new(name, None)
    thing.location = at
    thing.empty_display_size = 0.3
    into.objects.link(thing)
    thing.parent = parent
    return thing


def collection(name):
    made = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(made)
    return made


bpy.ops.wm.read_factory_settings(use_empty=True)
PAINT = material("Paint")
GLOW = material("Glow", emission=2.5)

# ---------------------------------------------------------------- el conejo

FUR, DARK, CREAM = rgb("#BC8C68"), rgb("#9A6B4F"), rgb("#F8E6D2")
PINK, INK, WHITE = rgb("#F0A39D"), rgb("#241620"), rgb("#FFFFFF")
VIOLET, LILAC = rgb("#6538CF"), rgb("#8B62F0")


def rabbit():
    """El del logo, mirando a +X. Cada parte gira en su articulación: la página las mueve al saltar."""
    into = collection("Conejo")
    root = empty("Rabbit", into)

    body = Model("Body")
    body.ball((-0.12, 0, 0.02), (0.6, 0.45, 0.47), FUR, detail=4)
    body.ball((0.2, 0, 0.2), (0.36, 0.35, 0.4), FUR, (0, -20, 0), detail=3)
    body.ball((0.33, 0, 0.07), (0.27, 0.27, 0.35), CREAM, (0, -14, 0), detail=3)
    body.ball((-0.72, 0, 0.12), 0.19, CREAM, detail=3, jitter=0.07)
    # La bufanda, con el violeta de Nuvora.
    body.ring((0.27, 0, 0.45), (0.33, 0.36), (0.36, 0.12), VIOLET, (0, 14, 0))
    body.ring((0.275, 0, 0.36), (0.35, 0.375), (0.3, 0.07), LILAC, (0, 14, 0))
    body.box((0.42, -0.37, 0.2), (0.17, 0.07, 0.46), VIOLET, (12, 6, 0), bevel=0.03)
    body.box((0.4, -0.42, 0.01), (0.18, 0.075, 0.07), LILAC, (12, 6, 0), bevel=0.02)
    torso = put(body.mesh(), (0, 0, 0.6), parent=root, into=into)

    face = Model("Head")
    face.ball((0.12, 0, 0.36), (0.5, 0.52, 0.45), FUR, detail=4)
    face.ball((0.47, 0, 0.23), (0.21, 0.29, 0.2), CREAM, detail=3)
    face.ball((0.665, 0, 0.32), (0.055, 0.085, 0.055), INK, detail=2)
    for side in (-1, 1):
        face.ball((0.42, side * 0.37, 0.2), (0.09, 0.045, 0.07), PINK, (0, 0, side * -38), detail=3)
        # La boca: dos arcos que salen de la nariz.
        for step in range(15):
            angle = math.pi * step / 14
            y, z = 0.062 - 0.062 * math.cos(angle), 0.235 - 0.055 * math.sin(angle)
            deep = math.sqrt(1 - (y / 0.29) ** 2 - ((z - 0.23) / 0.2) ** 2)
            face.ball((0.47 + 0.21 * deep, side * y, z), 0.017, INK, detail=1)
    head = put(face.mesh(), (0.3, 0, 0.5), parent=torso, into=into)

    eyes = Model("Eyes")
    for side in (-1, 1):
        eyes.ball((0, side * 0.27, 0), (0.07, 0.1, 0.12), INK, (0, 0, side * 28), detail=3)
        eyes.ball((0.058, side * 0.262, 0.045), 0.034, WHITE, detail=2)
    put(eyes.mesh(), (0.5, 0, 0.45), parent=head, into=into)

    for name, side in (("EarL", 1), ("EarR", -1)):
        ear = Model(name)

        def bend(co, side=side):
            return FUR.lerp(DARK, min(max(co.z - 0.35, 0), 1) * 0.6)

        ear.ball((0, 0, 0.5), (0.1, 0.19, 0.56), bend, detail=3)
        ear.ball((0.055, 0, 0.48), (0.07, 0.115, 0.42), PINK, detail=3)
        thing = put(ear.mesh(), (0.02, side * 0.23, 0.7), parent=head, into=into)
        thing.rotation_euler = (math.radians(-side * 11), math.radians(-8), 0)

    for name, side in (("LegBackL", 1), ("LegBackR", -1)):
        leg = Model(name)
        leg.ball((0.02, side * 0.03, -0.06), (0.32, 0.17, 0.31), DARK, detail=3)
        leg.ball((0.16, side * 0.05, -0.33), (0.3, 0.12, 0.09), FUR, detail=3)
        put(leg.mesh(), (-0.32, side * 0.34, -0.18), parent=torso, into=into)
    for name, side in (("LegFrontL", 1), ("LegFrontR", -1)):
        leg = Model(name)
        leg.ball((0, 0, -0.22), (0.1, 0.1, 0.27), FUR, detail=3)
        leg.ball((0.06, 0, -0.45), (0.14, 0.1, 0.075), CREAM, detail=3)
        put(leg.mesh(), (0.3, side * 0.17, -0.08), parent=torso, into=into)
    return into


# ---------------------------------------------------------------- el terreno

WEST, EAST, FRONT, BACK = -34, 152, -16, 34
SUMMIT = 118

# Dónde manda cada estación, y el color de su suelo.
SEASONS = [
    (-99, "spring", "#7FC48D", "#69B482"),
    (32, "summer", "#5DAA67", "#4C9A62"),
    (56, "autumn", "#D9C19A", "#C9AC80"),
    (80, "winter", "#F1F3FC", "#DDE3F7"),
    (106, "spring", "#86CB92", "#6DB985"),
]
PATHS = {"spring": "#F5E4BE", "summer": "#F0D9A6", "autumn": "#F1D5A2", "winter": "#C9D0EC"}


def path_y(x):
    return 1.3 * math.sin(x * 0.11)


def height(x, y):
    away = abs(y - path_y(x))
    base = 0.7 * math.sin(x * 0.09) + 0.35 * math.sin(x * 0.23 + 1)
    base += 4.2 * math.exp(-(((x - SUMMIT) / 9) ** 2) - ((y / 9) ** 2))
    wild = noise.noise(Vector((x * 0.13, y * 0.13, 2))) * 1.5
    hills = smooth(9, 30, y) * (3.2 + 2.4 * noise.noise(Vector((x * 0.06, y * 0.06, 9))))
    return base + wild * smooth(1.6, 7, away) + hills - smooth(5, 16, -y) * 1.6


def season_at(x, y=0.0):
    x += noise.noise(Vector((x * 0.2, y * 0.25, 5))) * 3.5
    return next(season for season in reversed(SEASONS) if x >= season[0])


def ground_color(co):
    x, y = co.x, co.y
    border = x + noise.noise(Vector((x * 0.2, y * 0.25, 5))) * 3.5
    shade = smooth(-0.35, 0.35, noise.noise(Vector((x * 0.3, y * 0.3, 1))))
    color = rgb(SEASONS[0][2]).lerp(rgb(SEASONS[0][3]), shade)
    trail = rgb(PATHS["spring"])
    for start, name, light, dark in SEASONS[1:]:
        mix = smooth(start - 2.5, start + 2.5, border)
        color = color.lerp(rgb(light).lerp(rgb(dark), shade), mix)
        trail = trail.lerp(rgb(PATHS[name]), mix)
    away = abs(y - path_y(x)) + noise.noise(Vector((x * 0.9, y * 0.9, 4))) * 0.25
    return trail.lerp(color, smooth(0.85, 1.25, away))


def terrain(into):
    model = Model("Ground")
    columns, rows = 232, 56
    grid = []
    for row in range(rows + 1):
        # Más fino cerca del camino.
        part = row / rows
        y = FRONT + (BACK - FRONT) * (0.55 * part + 0.45 * part**2.2)
        grid.append(
            [
                model.bm.verts.new((x, y, height(x, y)))
                for x in (WEST + (EAST - WEST) * col / columns for col in range(columns + 1))
            ]
        )
    for row in range(rows):
        for col in range(columns):
            model.bm.faces.new((grid[row][col], grid[row][col + 1], grid[row + 1][col + 1], grid[row + 1][col]))
    model._finish(list(model.bm.verts), ground_color, Matrix(), True, 0)
    thing = put(model.mesh(), into=into)
    # Por dónde salta el conejo: x, y, z de cada punto.
    thing["path"] = [round(v, 3) for i in range(0, 296) for x in (-6 + i / 2,) for v in (x, path_y(x), height(x, path_y(x)))]


# ---------------------------------------------------------------- lo que crece

BARK, BARK_DARK = rgb("#8A5F48"), rgb("#6B4630")
SNOW, SNOW_BLUE = rgb("#FFFFFF"), rgb("#D9E0F8")


def crown_tree(name, colors, seed):
    dice = random.Random(seed)
    tree = Model(name)
    bark = lambda co: BARK_DARK.lerp(BARK, smooth(-0.2, 1.4, co.z))
    # El tronco se abre en raíces abajo y en ramas arriba.
    tree.cone((0, 0, -0.3), 0.25, 0.15, 1.9, bark, (0, dice.uniform(-5, 5), 0), sides=8)
    for index in range(4):
        tree.cone((0, 0, 0.32), 0.13, 0.03, 0.62, bark, (0, 128, index * 90 + dice.uniform(-20, 20)), sides=5)
    for index in range(3):
        tree.cone((0, 0, 1.25), 0.1, 0.05, 1.2, bark, (0, dice.uniform(30, 44), index * 120 + dice.uniform(-20, 20)), sides=6)
    # Varias matas talladas, nunca iguales, y una que se sale del montón.
    tones = [rgb(color) for color in colors]
    lean = dice.uniform(0, math.tau)
    tree.carve((0.1 * math.cos(lean), 0.1 * math.sin(lean), 2.75), (1.2, 1.12, 1.0), tones[0], seed * 10 + 1, cuts=46)
    for index, (reach, z, size) in enumerate(((0.98, 2.1, 0.74), (0.95, 2.35, 0.66), (0.5, 3.45, 0.66), (0.9, 2.95, 0.58), (0.85, 1.95, 0.5))):
        angle = lean + index * 2.3 + dice.uniform(-0.3, 0.3)
        tree.carve((reach * math.cos(angle), reach * math.sin(angle), z), (size, size, size * 0.86), tones[(index + 1) % len(tones)], seed * 10 + 2 + index, cuts=28)
    return tree.mesh()


def pine(name, lit, shade, snowy=False):
    tree = Model(name)
    tree.cone((0, 0, -0.3), 0.2, 0.13, 1.2, BARK_DARK, sides=7)
    for index in range(3):
        tree.cone((0, 0, 0.2), 0.1, 0.02, 0.42, BARK_DARK, (0, 125, index * 120), sides=4)
    points = 9
    for level, (radius, tall, z) in enumerate(((1.18, 1.25, 0.6), (1.0, 1.2, 1.12), (0.8, 1.15, 1.66), (0.58, 1.1, 2.22), (0.36, 0.95, 2.8))):
        def color(co, z=z, tall=tall):
            mixed = rgb(shade).lerp(rgb(lit), smooth(z - 0.1, z + tall * 0.75, co.z))
            return mixed.lerp(SNOW, smooth(z + tall * 0.12, z + tall * 0.3, co.z)) if snowy else mixed

        # Cada piso es una falda con puntas caídas.
        rim, waist = [], []
        for step in range(points * 2):
            angle = step / (points * 2) * math.tau + level * 0.6
            tip = step % 2 == 0
            wave = 1 + 0.07 * math.sin(step * 2.3 + level * 1.7)
            reach = radius * (1 if tip else 0.8) * wave
            rim.append(tree.bm.verts.new((reach * math.cos(angle), reach * math.sin(angle), z - (0.14 if tip else 0))))
            middle = radius * (0.6 if tip else 0.54)
            waist.append(tree.bm.verts.new((middle * math.cos(angle), middle * math.sin(angle), z + tall * 0.34)))
        top = tree.bm.verts.new((0, 0, z + tall))
        under = tree.bm.verts.new((0, 0, z + 0.12))
        for step in range(points * 2):
            after = (step + 1) % (points * 2)
            tree.bm.faces.new((rim[step], rim[after], waist[after], waist[step]))
            tree.bm.faces.new((waist[step], waist[after], top))
            tree.bm.faces.new((rim[after], rim[step], under))
        tree._finish([*rim, *waist, top, under], color, Matrix(), False, 0)
    return tree.mesh()


def bare_tree():
    tree = Model("TreeBare")
    tree.cone((0, 0, -0.3), 0.22, 0.1, 2.6, BARK_DARK, (0, 4, 0), sides=6)
    dice = random.Random(3)
    for index in range(7):
        turn = (0, dice.uniform(28, 58), index * 137)
        z = 0.9 + index * 0.2
        long = 1.35 - index * 0.09
        tree.cone((0.02 * index, 0, z), 0.075, 0.02, long, BARK_DARK, turn, sides=5)
        tip = Euler([math.radians(a) for a in turn]).to_matrix() @ Vector((0, 0, long * 0.7))
        tree.ball(Vector((0.02 * index, 0, z)) + tip + Vector((0, 0, 0.06)), (0.24, 0.13, 0.08), SNOW, detail=1)
    return tree.mesh()


def flower(name, petals, heart="#F6CB72"):
    bloom = Model(name)
    bloom.cone((0, 0, -0.05), 0.025, 0.02, 0.42, rgb("#4C9080"), sides=4)
    bloom.ball((0.09, 0, 0.13), (0.11, 0.04, 0.03), rgb("#4C9080"), (0, -30, 0), detail=1)
    for index in range(5):
        angle = index / 5 * math.tau
        bloom.ball((0.1 * math.cos(angle), 0.1 * math.sin(angle), 0.4), (0.085, 0.065, 0.03), rgb(petals), (0, -18, math.degrees(angle)), detail=1)
    bloom.ball((0, 0, 0.42), 0.055, rgb(heart), detail=1)
    return bloom.mesh()


def tuft(name, color):
    grass = Model(name)
    dice = random.Random(5)
    for index in range(6):
        grass.cone((dice.uniform(-0.13, 0.13), dice.uniform(-0.1, 0.1), -0.05), 0.045, 0.004, dice.uniform(0.25, 0.48), rgb(color), (dice.uniform(-20, 20), dice.uniform(-20, 20), 0), sides=3)
    return grass.mesh()


def rock(name, snowy=False):
    stone = Model(name)

    gray = rgb("#8E8AA6")
    stone.carve((0, 0, 0.12), (0.64, 0.5, 0.42), gray, 51, cuts=18)
    stone.carve((0.52, -0.18, 0.02), (0.26, 0.24, 0.2), gray, 52, cuts=12)
    if snowy:
        stone.carve((0, 0.02, 0.42), (0.44, 0.34, 0.15), SNOW, 53, cuts=14)
    return stone.mesh()


def bush(name, colors, berries=None):
    shrub = Model(name)
    for index, (x, y, size) in enumerate(((0, 0, 0.55), (0.46, 0.06, 0.38), (-0.42, -0.06, 0.42))):
        shrub.carve((x, y, size * 0.55), (size, size * 0.9, size * 0.85), rgb(colors[index % len(colors)]), 40 + index, cuts=18)
    if berries:
        dice = random.Random(2)
        for _ in range(11):
            shrub.ball((dice.uniform(-0.6, 0.6), -0.42 + dice.uniform(-0.04, 0.08), dice.uniform(0.2, 0.55)), 0.055, rgb(berries), detail=1, smooth=False)
    return shrub.mesh()


def mushroom():
    cap = Model("Mushroom")
    cap.cone((0, 0, -0.05), 0.085, 0.065, 0.28, CREAM, sides=8, smooth=True)
    cap.ball((0, 0, 0.24), (0.22, 0.22, 0.15), rgb("#C4523B"), detail=2)
    for angle in (0, 1.9, 4.1, 5.2):
        cap.ball((0.14 * math.cos(angle), 0.14 * math.sin(angle), 0.33), 0.034, WHITE, detail=1)
    return cap.mesh()


def pumpkin():
    gourd = Model("Pumpkin")
    for index in range(7):
        angle = index / 7 * math.tau
        gourd.ball((0.17 * math.cos(angle), 0.17 * math.sin(angle), 0.24), (0.2, 0.15, 0.26), rgb("#E57F35" if index % 2 else "#D96F2A"), (0, 0, math.degrees(angle)), detail=2)
    gourd.cone((0, 0, 0.44), 0.05, 0.03, 0.16, rgb("#5E7A3A"), (0, 15, 0), sides=5)
    return gourd.mesh()


def peak(name, seed, lit, shade):
    top = Model(name)

    def color(co):
        edge = 0.6 + noise.noise(co * 0.9 + Vector((seed, 0, 0))) * 0.16
        rock_color = rgb(shade).lerp(rgb(lit), smooth(-0.4, 0.4, -co.x * 0.7 - co.y * 0.4 + 0.1))
        return SNOW.lerp(SNOW_BLUE, smooth(-0.1, 0.25, co.x)) if co.z > edge else rock_color

    top.cone((0, 0, 0), 0.95, 0.03, 1, color, sides=11)
    # Más vueltas, para que la nieve y las aristas se vean.
    bmesh.ops.subdivide_edges(top.bm, edges=list(top.bm.edges), cuts=3, use_grid_fill=True)
    for vert in top.bm.verts:
        if 0.02 < vert.co.z < 0.97:
            vert.co += noise.noise_vector(vert.co * 2.6 + Vector((seed * 5, 0, 0))) * 0.13
    for face in top.bm.faces:
        middle = face.calc_center_median()
        value = color(middle)
        for loop in face.loops:
            loop[top.layer] = (*value, 1)
    return top.mesh()


# ---------------------------------------------------------------- lo que cuenta la historia

WOOD, WOOD_DARK = rgb("#A8714C"), rgb("#7C4F36")


def signpost():
    sign = Model("Sign")
    sign.cone((0, 0, -0.2), 0.1, 0.075, 1.95, WOOD_DARK, sides=8)
    sign.cone((0, 0, 1.74), 0.11, 0.04, 0.09, WOOD, sides=8)
    # Una flecha de una pieza, con su borde claro.
    for grow, thick, color in ((0.05, 0.1, LILAC), (0, 0.15, VIOLET)):
        low, high, left, right, tip = 1.1 - grow, 1.6 + grow, -0.46 - grow, 0.68 + grow * 0.4, 1.0 + grow * 1.4
        outline = ((left, low), (right, low), (tip, 1.35), (right, high), (left, high))
        near_side = [sign.bm.verts.new((x, -0.1 - thick / 2, z)) for x, z in outline]
        far_side = [sign.bm.verts.new((x, -0.1 + thick / 2, z)) for x, z in outline]
        sign.bm.faces.new(near_side)
        sign.bm.faces.new(far_side[::-1])
        for i in range(5):
            k = (i + 1) % 5
            sign.bm.faces.new((near_side[k], near_side[i], far_side[i], far_side[k]))
        sign._finish(near_side + far_side, color, Matrix(), False, 0)
    sign.box((-0.13, -0.19, 1.29), (0.08, 0.05, 0.22), WHITE, (0, -45, 0), bevel=0.015)
    sign.box((0.07, -0.19, 1.36), (0.08, 0.05, 0.4), WHITE, (0, 42, 0), bevel=0.015)
    for angle in range(5):
        spot = (0.17 * math.cos(angle * 1.26), 0.17 * math.sin(angle * 1.26), -0.02)
        sign.ball(spot, (0.11, 0.09, 0.08), rgb("#8E8AA6"), detail=1, smooth=False)
    return sign.mesh()


def crate(into, index, at, color, closed):
    """Una cajita. La página sube lo de adentro y mueve la tapa."""
    root = empty(f"Crate{index}", into, at)
    box = Model("CrateBox")
    pale = rgb("#F6F0FF")
    for x, y, sx, sy in ((0, 0.56, 1.24, 0.1), (0, -0.56, 1.24, 0.1), (0.57, 0, 0.1, 1.12), (-0.57, 0, 0.1, 1.12)):
        box.box((x, y, 0.5), (sx, sy, 1.0), pale, bevel=0.03)
    box.box((0, 0, 0.05), (1.1, 1.1, 0.1), pale)
    # Esquinas, un borde del color de lo que guarda y un asa a cada lado.
    trim = color.lerp(WHITE, 0.45)
    for x in (-0.6, 0.6):
        for y in (-0.59, 0.59):
            box.box((x, y, 0.5), (0.13, 0.13, 1.03), trim, bevel=0.03)
        box.ring((x * 1.06, 0, 0.66), (0.13, 0.13), (0.2, 0.026), trim, (0, 90, 0), around=16, sides=6)
    for z in (0.09, 0.97):
        box.box((0, 0.6, z), (1.1, 0.09, 0.09), trim, bevel=0.02)
    box.box((0, -0.6, 0.06), (1.1, 0.09, 0.09), trim, bevel=0.02)
    put(box.mesh(), into=into, parent=root, name=f"Crate{index}Box")
    level = Model(f"Crate{index}Fill")
    # Asoma un poco por delante, para ver desde el camino cuánto hay.
    level.box((0, -0.06, 0.5), (0.9, 1.18, 1.0), color, bevel=0.03)
    fill = put(level.mesh(), (0, 0, 0.09), into=into, parent=root)
    fill["full"] = {1: 0.6, 2: 0.28, 3: 0.82}[index]
    lid = Model(f"Crate{index}Lid")
    lid.box((0.66, 0, 0.05), (1.4, 1.4, 0.13), color if closed else rgb("#DCD1F5"), bevel=0.04)
    if closed:
        lid.box((0.55, -0.1, 0.13), (0.1, 0.34, 0.04), WHITE, (0, 0, 45))
        lid.box((0.78, 0.03, 0.13), (0.1, 0.62, 0.04), WHITE, (0, 0, -42))
    top = put(lid.mesh(), (-0.66, 0, 1.03), into=into, parent=root)
    top["closed"] = closed



def coin():
    piece = Model("Coin")
    piece.cone((0, 0, -0.045), 0.27, 0.27, 0.09, rgb("#D99A3A"), sides=20)
    piece.cone((0, 0, -0.055), 0.21, 0.21, 0.11, rgb("#F6CB72"), sides=20)
    return piece.mesh()


def tent():
    camp = Model("Tent")
    lit, shade, inside = rgb("#E98B4E"), rgb("#B9543A"), rgb("#7A3B33")
    top, wide, deep = 2.5, 1.75, 1.5
    front, back = -deep, deep
    left_f, right_f, top_f = (-wide, front, 0), (wide, front, 0), (0, front, top)
    left_b, right_b, top_b = (-wide, back, 0), (wide, back, 0), (0, back, top * 0.94)
    camp.flat((left_f, top_f, top_b, left_b), lit)
    camp.flat((right_f, right_b, top_b, top_f), shade)
    camp.flat((left_b, top_b, right_b), inside)
    # La entrada, abierta a los lados.
    camp.flat((left_f, (-0.55, front - 0.02, 0), top_f), rgb("#F2A064"))
    camp.flat(((0.55, front - 0.02, 0), right_f, top_f), rgb("#D5703F"))
    for y in (front, back):
        camp.cone((0, y, 0), 0.045, 0.045, top + 0.25, CREAM, sides=6)
        camp.ball((0, y, top + 0.27), 0.07, VIOLET, detail=1)
        # Las cuerdas y sus estacas.
        for side in (-1, 1):
            peg = Vector((side * 2.35, y * 1.12, 0.05))
            rope = Vector((side * 0.62, y, top * 0.66)) - peg
            camp.cone(peg, 0.014, 0.014, rope.length, CREAM, [math.degrees(a) for a in rope.to_track_quat("Z", "Y").to_euler()], sides=4)
            camp.cone(peg - Vector((0, 0, 0.15)), 0.02, 0.045, 0.32, WOOD, (0, side * 16, 0), sides=5)
    # La lona doblada a los lados de la entrada, una franja y el tapete.
    for side in (-1, 1):
        fold = Vector((side * 0.05, front - 0.05, 2.0)) - Vector((side * 0.57, front - 0.05, 0))
        camp.cone((side * 0.57, front - 0.05, 0), 0.06, 0.03, fold.length, CREAM, [math.degrees(a) for a in fold.to_track_quat("Z", "Y").to_euler()], sides=5)
    for side, tone in ((-1, "#F6CB72"), (1, "#E9973F")):
        a, b = 0.3, 0.42
        edge = lambda part, y, high: (side * wide * (1 - part) * 1.008, y, high * part + 0.012)
        strip = (edge(a, front, top), edge(b, front, top), edge(b, back, top * 0.94), edge(a, back, top * 0.94))
        camp.flat(strip if side < 0 else strip[::-1], rgb(tone))
    camp.box((0, front - 0.45, 0.02), (1.0, 0.75, 0.05), LILAC, bevel=0.015)
    return camp.mesh()


def tent_light():
    light = Model("TentLight", GLOW)
    light.flat(((-0.95, 0.2, 0.02), (0.95, 0.2, 0.02), (0, 0.2, 2.1)), rgb("#FFC765"))
    return light.mesh()


def lantern():
    lamp = Model("Lantern")
    iron, shine = rgb("#3A2F55"), rgb("#6A5A92")
    lamp.cone((0, 0, 0), 0.2, 0.17, 0.09, iron, sides=10)
    lamp.cone((0, 0, 0.09), 0.13, 0.11, 0.04, shine, sides=10)
    lamp.cone((0, 0, 0.46), 0.19, 0.08, 0.12, iron, sides=10)
    lamp.cone((0, 0, 0.58), 0.06, 0.075, 0.06, shine, sides=8)
    for angle in range(6):
        turn = angle * math.tau / 6
        lamp.cone((0.145 * math.cos(turn), 0.145 * math.sin(turn), 0.08), 0.013, 0.013, 0.4, iron, sides=5)
    lamp.ring((0, 0, 0.28), (0.15, 0.15), (0.08, 0.012), iron, around=18, sides=5)
    lamp.ring((0, 0, 0.72), (0.1, 0.1), (0.13, 0.013), shine, (90, 0, 0), around=18, sides=6)
    return lamp.mesh()


def flame():
    fire = Model("LanternLight", GLOW)
    fire.melt([((0, 0, 0.21 + step * 0.03), (0.085 - step * 0.011, 0.085 - step * 0.011, 0.05)) for step in range(7)], lambda co: rgb("#FFB347").lerp(rgb("#FFF0B8"), smooth(0.34, 0.16, co.z)), grain=0.02, soften=3)
    return fire.mesh()


def snowman():
    friend = Model("Snowman")
    for index, (z, size) in enumerate(((0.42, 0.57), (1.12, 0.41), (1.68, 0.3))):
        friend.ball((0, 0, z), (size, size, size * 0.92), SNOW, (0, 0, index * 25), detail=2, smooth=False, jitter=0.03)
    friend.cone((0, -0.25, 1.68), 0.055, 0.008, 0.36, rgb("#E57F35"), (94, 0, 6), sides=6)
    for x in (-0.11, 0.11):
        friend.ball((x, -0.27, 1.77), 0.036, INK, detail=1)
    for z, y in ((0.7, -0.52), (1.02, -0.4), (1.2, -0.39)):
        friend.ball((0, y, z), 0.042, INK, detail=1)
    friend.ring((0, 0, 1.41), (0.27, 0.27), (0.3, 0.085), VIOLET, (0, 4, 0), around=14, sides=6)
    friend.box((0.2, -0.34, 1.18), (0.15, 0.06, 0.4), VIOLET, (-6, 5, 0), bevel=0.015)
    # Los brazos, de ramas.
    for side in (-1, 1):
        friend.cone((side * 0.32, 0, 1.16), 0.032, 0.018, 0.72, BARK_DARK, (0, side * 60, 0), sides=6)
        tip = Vector((side * (0.32 + 0.5 * math.sin(math.radians(60)) * 1.1), 0, 1.16 + 0.5 * math.cos(math.radians(60)) * 1.1))
        for lean in (22, 98):
            friend.cone(tip, 0.018, 0.008, 0.2, BARK_DARK, (0, side * lean, 0), sides=5)
    friend.cone((0.02, 0, 1.91), 0.34, 0.34, 0.045, INK, (0, 6, 0), sides=20)
    friend.cone((0.02, 0, 1.94), 0.21, 0.23, 0.36, INK, (0, 6, 0), sides=20)
    friend.cone((0.024, 0, 1.95), 0.218, 0.222, 0.08, VIOLET, (0, 6, 0), sides=20)
    return friend.mesh()


def flag(into, at):
    pole = Model("FlagPole")
    pole.cone((0, 0, -0.2), 0.06, 0.045, 4.2, CREAM, sides=8, smooth=True)
    pole.ball((0, 0, 4.05), 0.1, rgb("#F6CB72"), detail=2)
    root = put(pole.mesh(), at, into=into)
    cloth = Model("FlagCloth")
    columns, rows = 16, 6
    grid = [[cloth.bm.verts.new((0.04 + 2.1 * c / columns, 0, 3.9 - 1.25 * r / rows)) for c in range(columns + 1)] for r in range(rows + 1)]
    for r in range(rows):
        for c in range(columns):
            cloth.bm.faces.new((grid[r + 1][c], grid[r + 1][c + 1], grid[r][c + 1], grid[r][c]))
    cloth._finish(list(cloth.bm.verts), lambda co: VIOLET.lerp(LILAC, smooth(0.9, 1.2, co.x)), Matrix(), True, 0)
    put(cloth.mesh(), into=into, parent=root)


def balloon():
    air = Model("Balloon")
    stripes = [rgb(c) for c in ("#8B62F0", "#FFE1AE", "#6538CF", "#F0925E")]

    made = bmesh.ops.create_uvsphere(air.bm, u_segments=32, v_segments=18, radius=1)
    air._finish(made["verts"], WHITE, air._place((0, 0, 3.4), (1.7, 1.7, 1.95), (0, 0, 0)), True, 0)
    # Cada gajo de un solo color, con el borde limpio.
    for face in {face for vert in made["verts"] for face in vert.link_faces}:
        middle = face.calc_center_median()
        tone = stripes[int((math.atan2(middle.y, middle.x) / math.tau + 0.5) * 16) % 4]
        for loop in face.loops:
            loop[air.layer] = (*tone * (0.8 + 0.25 * smooth(1.6, 4.6, loop.vert.co.z)), 1)
    for angle in range(4):
        spot = (0.28 * math.cos(angle * math.pi / 2 + 0.78), 0.28 * math.sin(angle * math.pi / 2 + 0.78), 0.5)
        air.cone(spot, 0.018, 0.018, 1.2, CREAM, sides=4)
    air.cone((0, 0, 1.38), 0.34, 0.62, 0.3, VIOLET, sides=20)
    air.box((0, 0, 0.28), (0.66, 0.66, 0.5), WOOD, bevel=0.06)
    for z in (0.12, 0.3):
        air.box((0, 0, z), (0.69, 0.69, 0.05), WOOD_DARK, bevel=0.01)
    air.box((0, 0, 0.53), (0.76, 0.76, 0.09), CREAM, bevel=0.03)
    for side in (-1, 1):
        air.ball((side * 0.39, -0.12, 0.3), (0.08, 0.1, 0.14), CREAM, detail=2)
    return air.mesh()


def cloud():
    puff = Model("Cloud")
    lumps = [((x, y, z), (size, size * 0.8, size * 0.74)) for x, y, z, size in (
        (0, 0, 0.32, 0.95), (0.62, -0.1, 0.5, 0.6), (-0.58, 0.05, 0.35, 0.72), (1.12, 0.05, 0.05, 0.68), (-1.2, 0, 0.0, 0.66), (1.82, 0, -0.14, 0.4), (-1.9, 0.1, -0.13, 0.42))]
    # De una sola pieza y plana por debajo.
    puff.melt(lumps, lambda co: rgb("#E4DDF6").lerp(WHITE, smooth(-0.35, 0.35, co.z)), grain=0.1, soften=3, keep=0.3, shape=lambda co, _: Vector((co.x, co.y, max(co.z, -0.3 + (co.z + 0.3) * 0.12))))
    return puff.mesh()


# ---------------------------------------------------------------- el mundo


def world():
    into = collection("Mundo")
    terrain(into)

    trees = {
        "spring": [
            crown_tree("TreeBlossomA", ("#F6B9D3", "#EF9FC3", "#FAD0E0"), 1),
            crown_tree("TreeBlossomB", ("#F9CADC", "#F2A9C9", "#EF9FC3"), 2),
            pine("TreePineSpring", "#74BE95", "#3F8578"),
        ],
        "summer": [
            crown_tree("TreeGreenA", ("#6DB56A", "#4C9A62", "#86C46E"), 3),
            crown_tree("TreeGreenB", ("#4C9A62", "#5DAA67", "#3F8B5C"), 4),
            pine("TreePine", "#4FA07E", "#2F6B63"),
        ],
        "autumn": [
            crown_tree("TreeGold", ("#F0B24A", "#E9973F", "#F6CB72"), 5),
            crown_tree("TreeRust", ("#D9643A", "#C4523B", "#E98B4E"), 6),
            crown_tree("TreeAmber", ("#E98B4E", "#D9643A", "#F0B24A"), 7),
        ],
        "winter": [pine("TreePineSnow", "#6F8FA8", "#3E5F7E", snowy=True), bare_tree()],
    }
    small = {
        "spring": [flower("FlowerViolet", "#9B74F2"), flower("FlowerPink", "#F28DB5"), flower("FlowerWhite", "#FFFFFF"), tuft("GrassSpring", "#5DAA72")],
        "summer": [flower("FlowerYellow", "#FFD24D", "#8A5F48"), flower("FlowerRed", "#EE6A4D"), tuft("GrassSummer", "#3F8B5C"), bush("BushBerry", ("#4C9A62", "#5DAA67"), "#EE5A5A")],
        "autumn": [mushroom(), pumpkin(), tuft("GrassAutumn", "#B9743C"), bush("BushAutumn", ("#D9643A", "#E9973F"))],
        "winter": [rock("RockSnow", True), tuft("GrassWinter", "#A9B6DA")],
    }
    small["spring"].append(rock("Rock"))
    small["summer"].append(small["spring"][-1])

    # Los lugares de la historia quedan despejados.
    clear = [(-7, 7, 8), (21, 3.4, 3), (45, 3, 4), (69, 2.8, 5), (92, 3.6, 6.5), (SUMMIT + 1.5, 1, 5)]
    # Y también el frente de cada parada, para que nada tape al conejo.
    clear += [(x, path_y(x) - 4.5, 4.2) for x in (0, 21, 44, 65, 70, 90, 94, SUMMIT)]

    def free(x, y, margin):
        return abs(y - path_y(x)) > margin and all(math.hypot(x - a, y - b) > r for a, b, r in clear)

    def scatter(kinds, count, ys, margin, sizes, apart):
        taken = []
        for _ in range(count * 12):
            if len(taken) == count:
                break
            x, y = random.uniform(WEST + 3, EAST - 3), random.uniform(*ys)
            if not free(x, y, margin) or any(math.hypot(x - a, y - b) < apart for a, b in taken):
                continue
            taken.append((x, y))
            mesh = random.choice(kinds[season_at(x, y)[1]])
            put(mesh, (x, y, height(x, y) - 0.04), random.uniform(0, math.tau), random.uniform(*sizes), into=into)

    scatter(trees, 140, (5.5, 27), 4.8, (0.7, 1.2), 2.7)
    scatter(small, 330, (-9, 10), 1.7, (0.8, 1.45), 0.85)

    ranges = [
        peak("PeakA", 1, "#A79BE4", "#6C5FBD"),
        peak("PeakB", 2, "#9789DC", "#5B4EAE"),
        peak("PeakC", 3, "#B4ABE6", "#7D70CB"),
    ]
    for index in range(17):
        x = WEST - 14 + index * 13.2 + random.uniform(-3, 3)
        thing = put(ranges[index % 3], (x, 46 + (index % 2) * 11 + random.uniform(-3, 3), -3), random.uniform(-0.5, 0.5), into=into)
        wide = random.uniform(13, 19)
        thing.scale = (wide, wide * 0.8, random.uniform(12, 21))

    def on_ground(x, y, up=0.0):
        return (x, y, height(x, y) + up)

    sign = signpost()
    for x, y, size in ((40.2, 2.6, 0.95), (46.4, 2.9, 1.25), (52.5, 2.4, 0.9)):
        put(sign, on_ground(x, y), random.uniform(-0.15, 0.1), size, into=into)
    for index, (x, color, closed) in enumerate(((67.2, "#8B62F0", False), (69.4, "#F0925E", False), (71.6, "#3E9C8B", True)), 1):
        crate(into, index, on_ground(x, 2.7 - abs(index - 2) * 0.25, 0.02), rgb(color), closed)
    money = coin()
    for index, x in enumerate((67.2, 69.4, 71.6), 1):
        put(money, on_ground(x, 2.6, 3.0), into=into, name=f"Coin{index}")

    camp = put(tent(), on_ground(94.2, 3.9), -0.18, 1.12, into=into)
    put(tent_light(), into=into, parent=camp)
    lamp = put(lantern(), on_ground(91.75, 1.9), 0, 1.5, into=into)
    put(flame(), into=into, parent=lamp)
    put(snowman(), on_ground(87.7, 4.3), 0.2, 1.05, into=into)
    flag(into, on_ground(SUMMIT + 2.2, 0.9))
    put(balloon(), (50, 17, 11), into=into)
    puff = cloud()
    for index in range(16):
        thing = put(puff, (WEST + 6 + index * 11.6, random.uniform(20, 40), random.uniform(12.5, 19)), into=into, scale=random.uniform(1.1, 2.3), name=f"Cloud{index:02}")
        thing.scale.y *= 0.7


# ---------------------------------------------------------------- guardar


def export(name, objects):
    for thing in bpy.context.scene.objects:
        thing.select_set(thing.name in objects)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / f"{name}.glb"),
        export_format="GLB",
        use_selection=True,
        export_extras=True,
        export_animations=False,
        export_texcoords=False,
        export_vertex_color="ACTIVE",
        export_gpu_instances=True,
    )


def portrait():
    """El conejo en el prado, para la parte de los recordatorios."""
    scene = bpy.context.scene
    root = bpy.data.objects["Rabbit"]
    spot = Vector((8, path_y(8), height(8, path_y(8))))
    root.location, root.rotation_euler.z = spot, math.radians(-58)
    sky = bpy.data.worlds.new("Sky")
    sky.node_tree.nodes["Background"].inputs["Color"].default_value = (*rgb("#A9CDF7"), 1)
    scene.world = sky
    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy, sun.data.color, sun.data.angle = 3.2, rgb("#FFE9CC"), 0.05
    sun.rotation_euler = (math.radians(48), 0, math.radians(-35))
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    camera.data.lens, camera.data.clip_end = 46, 400
    camera.location = spot + Vector((1.2, -8.2, 1.7))
    aim = spot + Vector((0, 0, 1.95))
    camera.rotation_euler = (aim - camera.location).to_track_quat("-Z", "Y").to_euler()
    for thing in (sun, camera):
        scene.collection.objects.link(thing)
    scene.camera = camera
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x, scene.render.resolution_y = 1200, 840
    scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    scene.render.filepath = str(ROOT / "src" / "_pages" / "home" / "ui" / "images" / "rabbit" / "reminder.jpg")
    bpy.ops.render.render(write_still=True)


rabbit()
world()
OUT.mkdir(parents=True, exist_ok=True)
for title, file in (("Conejo", "rabbit"), ("Mundo", "world")):
    export(file, {thing.name for thing in bpy.data.collections[title].objects})
portrait()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "blender" / "nuvora.blend"), compress=True)
print("LISTO", len(bpy.data.objects), "objetos")
