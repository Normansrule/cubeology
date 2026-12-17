"""cube_ref.py: a plain Python reference for Cubeology's 3x3 sticker engine, derived from geometry, not from tables.

Coordinates: x points right (R), y up (U), z toward the viewer (F). A sticker is a position in {-1,0,1}^3 and the
outward normal of its face. A face turn rotates its layer 90 degrees clockwise as seen from that face; slices and
whole-cube rotations follow the usual conventions (M like L, E like D, S like F; x like R, y like U, z like F).

The 54 stickers are numbered in Kociemba's order: U1..U9, R1..R9, F1..F9, D1..D9, L1..L9, B1..B9, each face read
row by row as seen from outside with the standard net (U above F, D below F, L R B to the right of F).
"""
FACES = "URFDLB"
NORMAL = {"U": (0, 1, 0), "R": (1, 0, 0), "F": (0, 0, 1), "D": (0, -1, 0), "L": (-1, 0, 0), "B": (0, 0, -1)}

def pos(face, r, c):
    return {"U": (c - 1, 1, r - 1), "F": (c - 1, 1 - r, 1), "R": (1, 1 - r, 1 - c),
            "D": (c - 1, -1, 1 - r), "L": (-1, 1 - r, c - 1), "B": (1 - c, 1 - r, -1)}[face]

STICKERS = [(pos(f, i // 3, i % 3), NORMAL[f]) for f in FACES for i in range(9)]
INDEX = {s: k for k, s in enumerate(STICKERS)}

def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def rot(axis, v):
    """v turned 90 degrees clockwise as seen looking at the cube from the +axis side."""
    c = cross(axis, v); d = dot(axis, v)
    return tuple(-c[i] + axis[i] * d for i in range(3))

AXIS = {"U": ((0, 1, 0), [1]), "D": ((0, -1, 0), [-1]), "R": ((1, 0, 0), [1]), "L": ((-1, 0, 0), [-1]),
        "F": ((0, 0, 1), [1]), "B": ((0, 0, -1), [-1]),
        "M": ((-1, 0, 0), [0]), "E": ((0, -1, 0), [0]), "S": ((0, 0, 1), [0]),
        "x": ((1, 0, 0), [-1, 0, 1]), "y": ((0, 1, 0), [-1, 0, 1]), "z": ((0, 0, 1), [-1, 0, 1]),
        "u": ((0, 1, 0), [1, 0]), "d": ((0, -1, 0), [-1, 0]), "r": ((1, 0, 0), [1, 0]), "l": ((-1, 0, 0), [-1, 0]),
        "f": ((0, 0, 1), [1, 0]), "b": ((0, 0, -1), [-1, 0])}

def layer_coord(axis, p):
    """The coordinate along the axis, measured on the axis's own sign (so U's layer is 1 and D's is -1 in its frame)."""
    k = [i for i in range(3) if axis[i] != 0][0]
    return p[k]

def perm_of(name):
    """perm[i] = the index the sticker at i moves to, for one quarter turn."""
    axis, layers = AXIS[name]
    k = [i for i in range(3) if axis[i] != 0][0]
    out = []
    for (p, n) in STICKERS:
        if p[k] in layers:
            out.append(INDEX[(rot(axis, p), rot(axis, n))])
        else:
            out.append(INDEX[(p, n)])
    return out

PERM = {m: perm_of(m) for m in AXIS}

def apply(state, move):
    """state: list of 54 colors. move: like R, R', R2, Rw, r, M2, x'."""
    base = move.rstrip("'2")
    if base.endswith("w"):
        base = base[0].lower()
    times = 2 if move.endswith("2") else (3 if move.endswith("'") else 1)
    for _ in range(times):
        p = PERM[base]; new = [None] * 54
        for i in range(54):
            new[p[i]] = state[i]
        state = new
    return state

SOLVED = [f for f in FACES for _ in range(9)]
def run(seq, state=None):
    s = list(SOLVED if state is None else state)
    for m in seq.split():
        s = apply(s, m)
    return s
def facelets(state): return "".join(state)
