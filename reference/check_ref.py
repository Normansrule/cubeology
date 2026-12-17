"""check_ref.py: the solvability rules, in plain Python, with the reason a pattern breaks them.

A sticker pattern is a real cube's position exactly when: each color appears 9 times; the six centers differ;
every corner and edge, read against the centers, is a piece that exists (a mirror-image corner does not), each once;
the corner twists sum to a multiple of 3; the edge flips sum to an even number; and the corner and edge
permutations are both even or both odd. Cubie order and facelet order follow Kociemba (see cube_ref.py).
"""
import itertools
import cube_ref as C

CORNER_POS = [(1, 1, 1), (-1, 1, 1), (-1, 1, -1), (1, 1, -1), (1, -1, 1), (-1, -1, 1), (-1, -1, -1), (1, -1, -1)]
EDGE_POS = [(1, 1, 0), (0, 1, 1), (-1, 1, 0), (0, 1, -1), (1, -1, 0), (0, -1, 1), (-1, -1, 0), (0, -1, -1),
            (1, 0, 1), (-1, 0, 1), (-1, 0, -1), (1, 0, -1)]

def normals_at(p):
    return [tuple(p[i] if j == i else 0 for j in range(3)) for i in range(3) if p[i] != 0]

def corner_facelets(p):
    """U/D sticker first, then the other two clockwise as seen from outside the corner."""
    ns = normals_at(p); ud = [n for n in ns if n[1] != 0][0]; rest = [n for n in ns if n != ud]
    a, b = rest
    if C.dot(C.cross(ud, a), b) != -1:
        a, b = b, a
    return [C.INDEX[(p, n)] for n in (ud, a, b)]

def edge_facelets(p):
    """U/D sticker first; for the middle-layer edges, the F/B sticker first."""
    ns = normals_at(p)
    ns.sort(key=lambda n: (n[1] == 0, n[2] == 0))
    return [C.INDEX[(p, n)] for n in ns]

CF = [corner_facelets(p) for p in CORNER_POS]
EF = [edge_facelets(p) for p in EDGE_POS]
SOLVED = C.SOLVED

def parity(perm):
    seen = [False] * len(perm); par = 0
    for i in range(len(perm)):
        if not seen[i]:
            j = i; n = 0
            while not seen[j]:
                seen[j] = True; j = perm[j]; n += 1
            par ^= (n - 1) & 1
    return par

def check(s):
    """Returns (ok, rule, detail). rule is one of: counts, centers, pieces, twist, flip, parity, ok."""
    if len(s) != 54:
        return (False, "counts", "a pattern has 54 stickers")
    cols = sorted(set(s))
    if len(cols) != 6 or any(s.count(c) != 9 for c in cols):
        return (False, "counts", "each of six colors must appear exactly 9 times")
    centers = [s[9 * f + 4] for f in range(6)]
    if len(set(centers)) != 6:
        return (False, "centers", "the six centers must all differ")
    face_of = {centers[f]: C.FACES[f] for f in range(6)}
    t = [face_of[c] for c in s]  # recolor by center: now a pattern over URFDLB
    cp, co, ep, eo = [None] * 8, [0] * 8, [None] * 12, [0] * 12
    corner_sets = [frozenset(SOLVED[i] for i in f) for f in CF]
    for i, f in enumerate(CF):
        cols3 = [t[k] for k in f]
        ori = [k for k in range(3) if cols3[k] in "UD"]
        if len(ori) != 1 or frozenset(cols3) not in corner_sets:
            return (False, "pieces", f"the corner at position {i} has colors {''.join(cols3)}, which no corner has")
        o = ori[0]; piece = corner_sets.index(frozenset(cols3))
        # the same piece read from its U/D sticker clockwise must match the solved piece's order
        want = [SOLVED[k] for k in CF[piece]]
        if [cols3[(o + j) % 3] for j in range(3)] != want:
            return (False, "pieces", f"the corner at position {i} has its colors in mirror order, which no corner has")
        cp[i], co[i] = piece, o
    edge_sets = [frozenset(SOLVED[i] for i in f) for f in EF]
    for i, f in enumerate(EF):
        cols2 = [t[k] for k in f]
        if frozenset(cols2) not in edge_sets or cols2[0] == cols2[1]:
            return (False, "pieces", f"the edge at position {i} has colors {''.join(cols2)}, which no edge has")
        piece = edge_sets.index(frozenset(cols2)); want = [SOLVED[k] for k in EF[piece]]
        ep[i], eo[i] = piece, (0 if cols2 == want else 1)
    if sorted(cp) != list(range(8)):
        return (False, "pieces", "some corner appears twice")
    if sorted(ep) != list(range(12)):
        return (False, "pieces", "some edge appears twice")
    if sum(co) % 3:
        return (False, "twist", f"the corner twists add up to {sum(co)}, not a multiple of 3: one corner is twisted in place")
    if sum(eo) % 2:
        return (False, "flip", f"the edge flips add up to {sum(eo)}, an odd number: one edge is flipped in place")
    if parity(cp) != parity(ep):
        return (False, "parity", "the corners and the edges are not both in even or both in odd order: two pieces are swapped")
    return (True, "ok", "a real cube can reach this pattern")
