/* Cubeology's sticker engine for the page.

   Every move is a permutation of the 54 stickers, derived from the cube's geometry the same way cube-core
   (crates/cube-core/src/geometry.rs) and the Python reference (reference/cube_ref.py) derive it: x points right (R),
   y up (U), z toward the viewer (F), and a turn rotates its layers a quarter clockwise as seen from its axis.
   Stickers are numbered in Kociemba's order: U1..U9, R1..R9, F1..F9, D1..D9, L1..L9, B1..B9.

   The page draws and turns the cube with this file alone, so it works before the WebAssembly is built.
   tests/js/engine.test.js checks it against tests/vectors/moves.json move for move. */
(function (root) {
  'use strict';

  var FACES = 'URFDLB';
  var NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
  var SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
  var BASES = 'URFDLBMESxyzudrlfb';

  /* Where sticker (row, col) of a face sits, reading the face as seen from outside on the standard net. */
  function position(face, r, c) {
    switch (face) {
      case 0: return [c - 1, 1, r - 1];
      case 1: return [1, 1 - r, 1 - c];
      case 2: return [c - 1, 1 - r, 1];
      case 3: return [c - 1, -1, 1 - r];
      case 4: return [-1, 1 - r, c - 1];
      default: return [1 - c, 1 - r, -1];
    }
  }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  /* v turned a quarter clockwise as seen looking from the axis side */
  function rotate(axis, v) {
    var c = cross(axis, v), d = dot(axis, v);
    return [-c[0] + axis[0] * d, -c[1] + axis[1] * d, -c[2] + axis[2] * d];
  }

  var STICKERS = [];
  for (var f = 0; f < 6; f++) {
    for (var i = 0; i < 9; i++) STICKERS.push({ p: position(f, Math.floor(i / 3), i % 3), n: NORMALS[f], face: f });
  }
  function vkey(v) { return (v[0] + 1) * 9 + (v[1] + 1) * 3 + (v[2] + 1); }
  var INDEX = new Int16Array(27 * 27).fill(-1);
  STICKERS.forEach(function (s, k) { INDEX[vkey(s.p) * 27 + vkey(s.n)] = k; });
  /* The sticker index at position p facing direction n, or -1. */
  function indexOf(p, n) { return INDEX[vkey(p) * 27 + vkey(n)]; }

  var AXIS = {
    U: [[0, 1, 0], [1]], D: [[0, -1, 0], [-1]], R: [[1, 0, 0], [1]], L: [[-1, 0, 0], [-1]],
    F: [[0, 0, 1], [1]], B: [[0, 0, -1], [-1]],
    M: [[-1, 0, 0], [0]], E: [[0, -1, 0], [0]], S: [[0, 0, 1], [0]],
    x: [[1, 0, 0], [-1, 0, 1]], y: [[0, 1, 0], [-1, 0, 1]], z: [[0, 0, 1], [-1, 0, 1]],
    u: [[0, 1, 0], [1, 0]], d: [[0, -1, 0], [-1, 0]], r: [[1, 0, 0], [1, 0]], l: [[-1, 0, 0], [-1, 0]],
    f: [[0, 0, 1], [1, 0]], b: [[0, 0, -1], [-1, 0]]
  };
  function axisIndex(axis) { return axis[0] !== 0 ? 0 : (axis[1] !== 0 ? 1 : 2); }

  /* QUARTER[base][i]: where the sticker at i goes in one quarter turn. */
  var QUARTER = {};
  BASES.split('').forEach(function (b) {
    var axis = AXIS[b][0], layers = AXIS[b][1], k = axisIndex(axis), perm = new Uint8Array(54);
    STICKERS.forEach(function (s, idx) {
      perm[idx] = layers.indexOf(s.p[k]) >= 0 ? indexOf(rotate(axis, s.p), rotate(axis, s.n)) : idx;
    });
    QUARTER[b] = perm;
  });

  function Move(base, turns) { this.base = base; this.turns = ((turns % 4) + 4) % 4; }
  Move.prototype.toString = function () {
    return this.base + (this.turns === 2 ? '2' : (this.turns === 3 ? "'" : ''));
  };
  function inverseMove(m) { return new Move(m.base, 4 - m.turns); }
  function inverse(moves) { return moves.slice().reverse().map(inverseMove); }
  function isFaceTurn(m) { return 'URFDLB'.indexOf(m.base) >= 0; }

  /* ---------- notation, the same grammar as crates/cube-core/src/notation.rs ---------- */
  function ParseError(at, message) { this.at = at; this.message = message; }
  ParseError.prototype.toString = function () { return 'at character ' + (this.at + 1) + ': ' + this.message; };

  /* As cube-core's notation::MAX_TURNS and MAX_DEPTH: repeats multiply, so a few characters could otherwise ask for
     billions of turns, and nesting could otherwise run past the stack. */
  var MAX_TURNS = 10000, MAX_DEPTH = 64;
  function push(out, list) { for (var k = 0; k < list.length; k++) out.push(list[k]); }
  function parse(text) {
    var c = Array.from(String(text)), i = 0, depth = 0;
    function fail(msg) { throw new ParseError(i, msg); }
    function tooLong() { fail('that comes to more than ' + MAX_TURNS + ' turns'); }
    function skip() { while (i < c.length && /\s/.test(c[i])) i++; }
    function peek() { skip(); return i < c.length ? c[i] : null; }
    function suffix() {
      var n = 0, any = false;
      while (i < c.length && /[0-9]/.test(c[i])) {
        n = n * 10 + Number(c[i]); any = true; i++;
        if (n > 1000) fail('that count is too large');
      }
      if (!any) n = 1;
      var prime = c[i] === "'" || c[i] === '’';
      if (prime) i++;
      return { n: n, prime: prime };
    }
    function seq(stop) {
      var out = [], ch;
      while ((ch = peek()) !== null) {
        if (stop.indexOf(ch) >= 0) break;
        push(out, item());
        if (out.length > MAX_TURNS) tooLong();
      }
      return out;
    }
    function item() {
      var ch = peek(), group;
      if ((ch === '(' || ch === '[') && depth >= MAX_DEPTH) fail('groups and brackets are nested too deeply');
      if (ch === '(') {
        i++;
        depth++;
        group = seq([')']);
        depth--;
        if (peek() !== ')') fail('a group opened with ( is never closed');
        i++;
      } else if (ch === '[') {
        i++;
        depth++;
        var a = seq([',', ':', ']']);
        var kind = peek();
        if (kind !== ',' && kind !== ':') fail('a bracket needs a comma (commutator) or a colon (conjugate)');
        i++;
        var b = seq([']']);
        depth--;
        if (peek() !== ']') fail('a bracket opened with [ is never closed');
        i++;
        group = a.concat(b, inverse(a));
        if (kind === ',') group = group.concat(inverse(b));
      } else if (BASES.indexOf(ch) >= 0) {
        i++;
        var base = ch;
        if ('URFDLB'.indexOf(ch) >= 0 && c[i] === 'w') { i++; base = ch.toLowerCase(); }
        var s = suffix();
        var t = ((s.n % 4) * (s.prime ? 3 : 1)) % 4;
        return t === 0 ? [] : [new Move(base, t)];
      } else {
        fail("'" + ch + "' is not a move");
      }
      var r = suffix();
      var unit = r.prime ? inverse(group) : group, out = [];
      if (unit.length * r.n > MAX_TURNS) tooLong();
      for (var k = 0; k < r.n; k++) push(out, unit);
      return out;
    }
    return seq([]);
  }
  /* parse() that answers {moves} or {error} instead of throwing */
  function tryParse(text) {
    try { return { moves: parse(text) }; } catch (e) {
      if (e instanceof ParseError) return { error: e.toString(), at: e.at };
      throw e;
    }
  }
  function format(moves) { return moves.map(String).join(' '); }
  function simplify(moves) {
    var out = [];
    moves.forEach(function (m) {
      var last = out[out.length - 1];
      if (last && last.base === m.base) {
        var t = (last.turns + m.turns) % 4;
        if (t === 0) out.pop(); else out[out.length - 1] = new Move(m.base, t);
      } else out.push(m);
    });
    return out;
  }
  /* turns the way cubers count them: whole-cube rotations do not count */
  function length(moves) { return moves.filter(function (m) { return 'xyz'.indexOf(m.base) < 0; }).length; }

  /* ---------- states: arrays of 54 colors (the solved cube uses the face letters) ---------- */
  function solved() { return SOLVED.split(''); }
  function applyMove(state, m) {
    var p = QUARTER[m.base], s = state;
    for (var t = 0; t < m.turns; t++) {
      var next = s.slice();
      for (var k = 0; k < 54; k++) next[p[k]] = s[k];
      s = next;
    }
    return s;
  }
  function apply(state, moves) {
    if (typeof moves === 'string') moves = parse(moves);
    var s = state;
    moves.forEach(function (m) { s = applyMove(s, m); });
    return s;
  }
  function after(moves) { return apply(solved(), moves); }
  function isSolved(state) {
    for (var face = 0; face < 6; face++) {
      for (var k = 0; k < 9; k++) if (state[face * 9 + k] !== state[face * 9 + 4]) return false;
    }
    return true;
  }
  /* perm[i]: where the sticker at place i ends up after the moves */
  function stickerPerm(moves) {
    var p = new Uint8Array(54);
    for (var k = 0; k < 54; k++) p[k] = k;
    moves.forEach(function (m) {
      var q = QUARTER[m.base];
      for (var t = 0; t < m.turns; t++) for (var j = 0; j < 54; j++) p[j] = q[p[j]];
    });
    return p;
  }
  /* Read every sticker as the face whose center has its color, so any color scheme and any orientation of the
     whole cube becomes a pattern over U R F D L B. Null if the six centers are not six different colors. */
  function relabel(state) {
    var centers = [4, 13, 22, 31, 40, 49].map(function (k) { return state[k]; });
    for (var a = 0; a < 6; a++) for (var b = a + 1; b < 6; b++) if (centers[a] === centers[b]) return null;
    var out = [];
    for (var k = 0; k < 54; k++) {
      var at = centers.indexOf(state[k]);
      if (at < 0) return null;
      out.push(FACES[at]);
    }
    return out;
  }
  /* Turn the whole cube so the U center is on top and the F center in front (as cube-core's lastlayer::upright). */
  function upright(state) {
    var firsts = ['', 'x', 'x2', "x'", 'z', "z'"], seconds = ['', 'y', 'y2', "y'"];
    for (var a = 0; a < firsts.length; a++) {
      for (var b = 0; b < seconds.length; b++) {
        var g = apply(state, firsts[a] + ' ' + seconds[b]);
        if (g[4] === 'U' && g[22] === 'F') return g;
      }
    }
    return state.slice();
  }

  /* ---------- pieces: the sticker places of each corner and edge position, numbered as in cube-core ---------- */
  var CORNER_POS = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1]];
  var EDGE_POS = [[1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1], [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1],
    [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1]];
  var CORNER_NAMES = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
  var EDGE_NAMES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
  function normalsAt(p) {
    var out = [];
    for (var k = 0; k < 3; k++) {
      if (p[k] !== 0) { var n = [0, 0, 0]; n[k] = p[k]; out.push(n); }
    }
    return out;
  }
  var CORNER_FACELETS = CORNER_POS.map(function (p) {
    var ns = normalsAt(p);
    var ud = ns.filter(function (n) { return n[1] !== 0; })[0];
    var rest = ns.filter(function (n) { return n !== ud; });
    var a = rest[0], b = rest[1];
    if (dot(cross(ud, a), b) !== -1) { var t = a; a = b; b = t; }
    return [indexOf(p, ud), indexOf(p, a), indexOf(p, b)];
  });
  var EDGE_FACELETS = EDGE_POS.map(function (p) {
    var ns = normalsAt(p);
    function rank(n) { return (n[1] === 0 ? 2 : 0) + (n[2] === 0 ? 1 : 0); }
    ns.sort(function (x, y) { return rank(x) - rank(y); });
    return [indexOf(p, ns[0]), indexOf(p, ns[1])];
  });

  /* ---------- the last layer's orientation cases ---------- */
  var TOP = [];
  STICKERS.forEach(function (st, k) { if (st.p[1] === 1) TOP.push(k); });
  /* Which top-layer stickers show the U color, read the same way whatever the turn of the top layer: two positions
     with the same key are the same orientation (OLL) case. The state should be upright. */
  function orientationKey(state) {
    var best = null, s = state, u = new Move('U', 1);
    for (var k = 0; k < 4; k++) {
      var key = TOP.map(function (j) { return s[j] === 'U' ? '1' : '0'; }).join('');
      if (best === null || key < best) best = key;
      s = applyMove(s, u);
    }
    return best;
  }
  /* Every orientation case, the solved one included, as orientationKey keys: each way to twist three top corners and
     flip three top edges (the fourth of each is then fixed), read as stickers. cube-core's lastlayer::oll_cases counts
     the same way. With edgesUp, only the cases in which every top edge already faces up. */
  function ollCases(edgesUp) {
    var keys = {};
    for (var t = 0; t < 27; t++) for (var f = 0; f < 8; f++) {
      if (edgesUp && f) continue;
      var tw = [t % 3, Math.floor(t / 3) % 3, Math.floor(t / 9)], fl = [f & 1, (f >> 1) & 1, (f >> 2) & 1];
      tw.push((6 - (tw[0] + tw[1] + tw[2]) % 3) % 3);
      fl.push((fl[0] + fl[1] + fl[2]) % 2);
      var s = solved().map(function () { return 'x'; });
      s[4] = 'U';
      tw.forEach(function (x, k) { s[CORNER_FACELETS[k][x]] = 'U'; });
      fl.forEach(function (x, k) { s[EDGE_FACELETS[k][x]] = 'U'; });
      keys[orientationKey(s)] = true;
    }
    return Object.keys(keys).sort();
  }
  /* The orientation cases in which every top edge already faces up (only corners to twist), solved left out. */
  function cornerOnlyCases() {
    var solvedKey = orientationKey(solved());
    return ollCases(true).filter(function (k) { return k !== solvedKey; });
  }
  /* The upright position an algorithm solves: the solved cube with the algorithm undone. */
  function caseOf(alg) { return upright(after(inverse(typeof alg === 'string' ? parse(alg) : alg))); }

  /* The stickers of every piece that no real cube has: a color twice, two opposite colors, a corner with its colors the
     wrong way round, or two copies of one piece. A twist, a flip, or a swap uses only real pieces, so it gives none. */
  function impossibleStickers(state) {
    var out = [];
    [CORNER_FACELETS, EDGE_FACELETS].forEach(function (slots) {
      /* a piece named so that turning it in place does not change its name, but mirroring it does */
      function name(s, slot) {
        return slot.map(function (_, k) { return slot.map(function (_, j) { return s[slot[(j + k) % slot.length]]; }).join(''); }).sort()[0];
      }
      var home = solved(), real = slots.map(function (slot) { return name(home, slot); });
      var here = slots.map(function (slot) { return name(state, slot); });
      slots.forEach(function (slot, k) {
        if (real.indexOf(here[k]) < 0 || here.indexOf(here[k]) !== here.lastIndexOf(here[k])) out = out.concat(slot);
      });
    });
    return out;
  }

  var API = {
    FACES: FACES, NORMALS: NORMALS, SOLVED: SOLVED, BASES: BASES, MAX_TURNS: MAX_TURNS, MAX_DEPTH: MAX_DEPTH, AXIS: AXIS, STICKERS: STICKERS,
    QUARTER: QUARTER, CORNER_POS: CORNER_POS, EDGE_POS: EDGE_POS, CORNER_NAMES: CORNER_NAMES, EDGE_NAMES: EDGE_NAMES,
    CORNER_FACELETS: CORNER_FACELETS, EDGE_FACELETS: EDGE_FACELETS,
    Move: Move, ParseError: ParseError, position: position, rotate: rotate, cross: cross, dot: dot,
    indexOf: indexOf, axisIndex: axisIndex, parse: parse, tryParse: tryParse, format: format, simplify: simplify,
    length: length, inverse: inverse, inverseMove: inverseMove, isFaceTurn: isFaceTurn,
    solved: solved, applyMove: applyMove, apply: apply, after: after, isSolved: isSolved, stickerPerm: stickerPerm,
    relabel: relabel, upright: upright, orientationKey: orientationKey, ollCases: ollCases, cornerOnlyCases: cornerOnlyCases, caseOf: caseOf,
    impossibleStickers: impossibleStickers
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.CubeEngine = API;
})(this);
