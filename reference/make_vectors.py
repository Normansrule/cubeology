"""make_vectors.py: writes tests/vectors/*.json for cube-core. Needs the `kociemba` package (an independent C
implementation of Kociemba's solver), which anchors the sticker order and the face turns: every scramble's
solution must solve it under our engine. Run from the repository root: python3 reference/make_vectors.py"""
import json, os, random, sys
sys.path.insert(0, os.path.dirname(__file__))
import cube_ref as C, check_ref as K
import kociemba

OUT = os.path.join("tests", "vectors"); os.makedirs(OUT, exist_ok=True)
moves = {}
for b in ["U", "R", "F", "D", "L", "B", "M", "E", "S", "x", "y", "z", "u", "r", "f", "d", "l", "b"]:
    for suf in ["", "'", "2"]:
        moves[b + suf] = C.facelets(C.run(b + suf))
for b in "URFDLB":
    moves[b + "w"] = C.facelets(C.run(b + "w"))
r = random.Random(2026)
scrambles = []
for i in range(120):
    n = r.choice([1, 2, 5, 12, 25, 40])
    seq = " ".join(r.choice("URFDLB") + r.choice(["", "'", "2"]) for _ in range(n))
    st = C.facelets(C.run(seq))
    sol = kociemba.solve(st) if st != C.facelets(C.SOLVED) else ""
    assert C.facelets(C.run(sol, list(st))) == C.facelets(C.SOLVED), seq
    scrambles.append({"scramble": seq, "facelets": st, "kociemba": sol})
def kociemba_ok(s):
    try:
        out = kociemba.solve(s); return not out.startswith("Error")
    except Exception:
        return False
cases = []
def add(name, s):
    ok, rule, detail = K.check(s)
    # kociemba reads the letters as face names and ignores the centers, so it is a fair second opinion only for
    # patterns whose centers are where the solved cube has them
    if len(s) == 54 and "".join(s[9 * f + 4] for f in range(6)) == "URFDLB":
        assert ok == kociemba_ok(s), (name, ok)
    cases.append({"name": name, "facelets": s, "solvable": ok, "rule": rule, "detail": detail})
base = scrambles[30]["facelets"]
add("a scrambled cube", base)
add("the solved cube", C.facelets(C.SOLVED))
s = list(C.facelets(C.SOLVED)); f = K.CF[0]; s[f[0]], s[f[1]], s[f[2]] = s[f[1]], s[f[2]], s[f[0]]; add("one corner twisted", "".join(s))
s = list(base); f = K.EF[5]; s[f[0]], s[f[1]] = s[f[1]], s[f[0]]; add("one edge flipped", "".join(s))
s = list(C.facelets(C.SOLVED))
for a, b in zip(K.EF[0], K.EF[1]): s[a], s[b] = s[b], s[a]
add("two edges swapped", "".join(s))
s = list(base); s[0], s[9 + 1] = s[9 + 1], s[0]; add("two stickers swapped", "".join(s))
add("a sticker repainted", "R" + C.facelets(C.SOLVED)[1:])
s = list(C.facelets(C.SOLVED)); s[4], s[13] = s[13], s[4]; add("two centers swapped", "".join(s))
add("too short", C.facelets(C.SOLVED)[:53])
recolor = str.maketrans("URFDLB", "WRGYOB")
add("the scrambled cube in color letters", base.translate(recolor))
s = list(C.facelets(C.SOLVED)); f = K.CF[3]; s[f[1]], s[f[2]] = s[f[2]], s[f[1]]; add("a corner in mirror order", "".join(s))
json.dump(moves, open(os.path.join(OUT, "moves.json"), "w"), indent=0)
json.dump(scrambles, open(os.path.join(OUT, "scrambles.json"), "w"), indent=0)
json.dump(cases, open(os.path.join(OUT, "solvable.json"), "w"), indent=1)
json.dump({"corner_facelets": K.CF, "edge_facelets": K.EF}, open(os.path.join(OUT, "pieces.json"), "w"))
print(len(moves), "moves,", len(scrambles), "scrambles,", len(cases), "solvability cases")
for c in cases: print(f"  {c['name']}: {c['rule']} ({c['detail']})")
