/* Cubeology's sticker engine for cubes of any size from 2x2 to 7x7: the 2x2 for its own guides, and the 4x4 and 5x5
   for reduction and parity.

   It is derived from geometry exactly as cube.js is, only on a finer grid. Coordinates are doubled so they stay whole
   numbers: on an N x N cube a piece sits at -(N-1), -(N-3), ..., N-1 along each axis, x pointing right (R), y up (U),
   and z toward the viewer (F). A sticker is a piece's position and the outward normal of its face, and a turn rotates
   its layers a quarter clockwise as seen from its axis. Stickers are numbered face by face in the order U R F D L B,
   each face read row by row as seen from outside on the standard net (Up above Front), so at N = 3 the numbering is
   Kociemba's, the same as cube.js. tests/js/nxn.test.js checks that the two engines agree move for move at N = 3.

   Notation, for every size (the forms big-cube sources use):
     R U F D L B     the outer layer                      Rw  or  r     the outer two layers
     3Rw  or  3r     the outer three layers (any n)        2R            the second layer alone (any n: nR)
     M E S           the middle layer, on odd sizes only   x y z         the whole cube
   with ' for counterclockwise, 2 for a half turn, ( )n for repeats, and [A, B] and [A: B] as in cube.js. */
(function (root) {
  'use strict';

  var FACES = 'URFDLB';
  var NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
  /* the axis each base letter turns about, as seen from that side */
  var AXES = {
    U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1],
    M: [-1, 0, 0], E: [0, -1, 0], S: [0, 0, 1], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1]
  };
  var MAX_TURNS = 10000, MAX_DEPTH = 64, MAX_SIZE = 7;

  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  /* v turned a quarter clockwise as seen looking from the axis side (the same formula as cube.js) */
  function rotate(axis, v) {
    var c = cross(axis, v), d = dot(axis, v);
    return [-c[0] + axis[0] * d, -c[1] + axis[1] * d, -c[2] + axis[2] * d];
  }

  /* Where sticker (row, col) of a face sits on an N x N cube, in doubled coordinates. */
  function position(n, face, r, c) {
    var m = n - 1, ur = 2 * r - m, uc = 2 * c - m, p;
    switch (face) {
      case 0: p = [uc, m, ur]; break;
      case 1: p = [m, -ur, -uc]; break;
      case 2: p = [uc, -ur, m]; break;
      case 3: p = [uc, -m, -ur]; break;
      case 4: p = [-m, -ur, uc]; break;
      default: p = [-uc, -ur, -m];
    }
    return p.map(function (v) { return v + 0; });   /* no negative zeros */
  }

  function Move(base, from, to, turns) {
    this.base = base; this.from = from; this.to = to; this.turns = ((turns % 4) + 4) % 4;
  }
  Move.prototype.toString = function () {
    var b = this.base, s = this.turns === 2 ? '2' : (this.turns === 3 ? "'" : '');
    if ('URFDLB'.indexOf(b) < 0) return b + s;
    if (this.from === 1 && this.to === 1) return b + s;
    if (this.from === 1 && this.to === 2) return b + 'w' + s;
    if (this.from === 1) return this.to + b + 'w' + s;
    if (this.from === this.to) return this.from + b + s;
    return this.from + '-' + this.to + b + 'w' + s;
  };
  function inverseMove(m) { return new Move(m.base, m.from, m.to, 4 - m.turns); }
  function inverse(moves) { return moves.slice().reverse().map(inverseMove); }

  function ParseError(at, message) { this.at = at; this.message = message; }
  ParseError.prototype.toString = function () { return 'at character ' + (this.at + 1) + ': ' + this.message; };

  /* One cube size: its stickers, its quarter turns, and everything that reads or turns a state of it. */
  function Cube(n) {
    if (!(n >= 2 && n <= MAX_SIZE && Math.floor(n) === n)) throw new Error('sizes from 2 to ' + MAX_SIZE);
    var self = this, m = n - 1;
    this.n = n;
    this.m = m;
    this.count = 6 * n * n;
    this.stickers = [];
    var index = {};
    for (var f = 0; f < 6; f++) {
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          var p = position(n, f, r, c);
          index[p.join(',') + '|' + NORMALS[f].join(',')] = this.stickers.length;
          this.stickers.push({ p: p, n: NORMALS[f], face: f, row: r, col: c });
        }
      }
    }
    this.index = index;
    /* quarter[axisKey][depth]: where each sticker goes when layer `depth` (1 = outermost) turns a quarter */
    this.quarter = {};
    Object.keys(AXES).forEach(function (b) {
      if ('URFDLB'.indexOf(b) < 0) return;
      var axis = AXES[b], perLayer = [];
      for (var d = 1; d <= n; d++) {
        var level = m - 2 * (d - 1), perm = new Int16Array(self.count);
        self.stickers.forEach(function (s, i) {
          perm[i] = dot(axis, s.p) === level ? self.indexOf(rotate(axis, s.p), rotate(axis, s.n)) : i;
        });
        perLayer[d] = perm;
      }
      self.quarter[b] = perLayer;
    });
  }
  Cube.prototype.indexOf = function (p, nrm) {
    var k = this.index[p.join(',') + '|' + nrm.join(',')];
    return k === undefined ? -1 : k;
  };
  Cube.prototype.solved = function () {
    var out = [];
    for (var f = 0; f < 6; f++) for (var k = 0; k < this.n * this.n; k++) out.push(FACES[f]);
    return out;
  };
  /* M E S and x y z as layer ranges of a face axis: M turns like L, E like D, S like F; x like R, y like U, z like F. */
  Cube.prototype.faceRange = function (mv) {
    var n = this.n, mid = (n + 1) / 2;
    switch (mv.base) {
      case 'M': return ['L', mid, mid];
      case 'E': return ['D', mid, mid];
      case 'S': return ['F', mid, mid];
      case 'x': return ['R', 1, n];
      case 'y': return ['U', 1, n];
      case 'z': return ['F', 1, n];
      default: return [mv.base, mv.from, mv.to];
    }
  };
  Cube.prototype.applyMove = function (state, mv) {
    var fr = this.faceRange(mv), perms = this.quarter[fr[0]], s = state;
    for (var t = 0; t < mv.turns; t++) {
      for (var d = fr[1]; d <= fr[2]; d++) {
        var p = perms[d], next = s.slice();
        for (var k = 0; k < this.count; k++) next[p[k]] = s[k];
        s = next;
      }
    }
    return s;
  };
  Cube.prototype.apply = function (state, moves) {
    if (typeof moves === 'string') moves = this.parse(moves);
    var s = state, self = this;
    moves.forEach(function (mv) { s = self.applyMove(s, mv); });
    return s;
  };
  Cube.prototype.after = function (moves) { return this.apply(this.solved(), moves); };
  /* Solved when every face is one color, whichever way the cube is held. */
  Cube.prototype.isSolved = function (state) {
    var nn = this.n * this.n;
    for (var f = 0; f < 6; f++) for (var k = 0; k < nn; k++) if (state[f * nn + k] !== state[f * nn]) return false;
    return true;
  };
  /* The sticker index of (face, row, col). */
  Cube.prototype.at = function (face, r, c) { return face * this.n * this.n + r * this.n + c; };
  /* the layer range a move turns, as coordinates along its face axis: for drawing it turning */
  Cube.prototype.turning = function (mv) {
    var fr = this.faceRange(mv), axis = AXES[fr[0]], levels = [];
    for (var d = fr[1]; d <= fr[2]; d++) levels.push(this.m - 2 * (d - 1));
    return { axis: axis, levels: levels };
  };

  /* ---------- notation ---------- */
  Cube.prototype.parse = function (text) {
    var self = this, n = this.n, ch = Array.from(String(text)), i = 0, depth = 0;
    function fail(msg) { throw new ParseError(i, msg); }
    function skip() { while (i < ch.length && /\s/.test(ch[i])) i++; }
    function peek() { skip(); return i < ch.length ? ch[i] : null; }
    function number() {
      var v = 0, any = false;
      while (i < ch.length && /[0-9]/.test(ch[i])) { v = v * 10 + Number(ch[i]); any = true; i++; if (v > 1000) fail('that count is too large'); }
      return any ? v : null;
    }
    function suffix() {
      var v = number();
      var prime = ch[i] === "'" || ch[i] === '’';
      if (prime) i++;
      return { n: v === null ? 1 : v, prime: prime };
    }
    function tooLong() { fail('that comes to more than ' + MAX_TURNS + ' turns'); }
    function push(out, list) { for (var k = 0; k < list.length; k++) out.push(list[k]); }
    function seq(stop) {
      var out = [], c;
      while ((c = peek()) !== null) {
        if (stop.indexOf(c) >= 0) break;
        push(out, item());
        if (out.length > MAX_TURNS) tooLong();
      }
      return out;
    }
    function turn() {
      var start = i, layers = number(), c = ch[i];
      if (c === undefined) fail('a number needs a face after it');
      var upper = c.toUpperCase();
      if ('URFDLB'.indexOf(upper) >= 0) {
        i++;
        var wide = c !== upper;
        if (!wide && ch[i] === 'w') { wide = true; i++; }
        var from, to;
        if (wide) { from = 1; to = layers === null ? 2 : layers; }
        else { from = to = layers === null ? 1 : layers; }
        if (to > n || from < 1 || to < 1) { i = start; fail('a ' + n + 'x' + n + ' cube has only ' + n + ' layers'); }
        var s = suffix(), t = ((s.n % 4) * (s.prime ? 3 : 1)) % 4;
        return t === 0 ? [] : [new Move(upper, from, to, t)];
      }
      if (layers !== null) { i = start; fail('a number goes only before a face letter'); }
      if ('MES'.indexOf(c) >= 0) {
        if (n % 2 === 0) fail(c + ' turns the middle layer, and a ' + n + 'x' + n + ' cube has none');
        i++;
        var s2 = suffix(), t2 = ((s2.n % 4) * (s2.prime ? 3 : 1)) % 4;
        return t2 === 0 ? [] : [new Move(c, 0, 0, t2)];
      }
      if ('xyz'.indexOf(c) >= 0) {
        i++;
        var s3 = suffix(), t3 = ((s3.n % 4) * (s3.prime ? 3 : 1)) % 4;
        return t3 === 0 ? [] : [new Move(c, 1, n, t3)];
      }
      fail("'" + c + "' is not a move");
    }
    function item() {
      var c = peek(), group;
      if ((c === '(' || c === '[') && depth >= MAX_DEPTH) fail('groups and brackets are nested too deeply');
      if (c === '(') {
        i++; depth++;
        group = seq([')']);
        depth--;
        if (peek() !== ')') fail('a group opened with ( is never closed');
        i++;
      } else if (c === '[') {
        i++; depth++;
        var a = seq([',', ':', ']']), kind = peek();
        if (kind !== ',' && kind !== ':') fail('a bracket needs a comma (commutator) or a colon (conjugate)');
        i++;
        var b = seq([']']);
        depth--;
        if (peek() !== ']') fail('a bracket opened with [ is never closed');
        i++;
        group = a.concat(b, inverse(a));
        if (kind === ',') group = group.concat(inverse(b));
      } else {
        return turn();
      }
      var r = suffix(), unit = r.prime ? inverse(group) : group, out = [];
      if (unit.length * r.n > MAX_TURNS) tooLong();
      for (var k = 0; k < r.n; k++) push(out, unit);
      return out;
    }
    return seq([]);
  };
  Cube.prototype.tryParse = function (text) {
    try { return { moves: this.parse(text) }; } catch (e) {
      if (e instanceof ParseError) return { error: e.toString(), at: e.at };
      throw e;
    }
  };

  /* ---------- reading a state ---------- */
  /* The stickers whose color differs between two states. */
  Cube.prototype.changed = function (a, b) {
    var out = [];
    for (var k = 0; k < this.count; k++) if (a[k] !== b[k]) out.push(k);
    return out;
  };
  /* Sticker indices by kind of piece: corners, the wings and middles of edges, and centers. */
  Cube.prototype.kindOf = function (k) {
    var s = this.stickers[k], m = this.m, outer = 0;
    for (var a = 0; a < 3; a++) if (Math.abs(s.p[a]) === m) outer++;
    if (outer === 3) return 'corner';
    if (outer === 2) return 'edge';
    return 'center';
  };
  /* Is layer `depth` (1 = outermost) seen from `face` solved: every piece in it where it belongs? For the reduction
     guides' "first two layers" and "bottom layer" checks. */
  Cube.prototype.layerSolved = function (state, face, depth, solvedState) {
    var axis = AXES[face], level = this.m - 2 * (depth - 1), ref = solvedState || this.solved();
    for (var k = 0; k < this.count; k++) if (dot(axis, this.stickers[k].p) === level && state[k] !== ref[k]) return false;
    return true;
  };
  /* The name of an edge position (like UF) and, on cubes of 4 and up, which wing: stickers of a composite edge. */
  Cube.prototype.edgeStickers = function (f1, f2) {
    var a = NORMALS[FACES.indexOf(f1)], b = NORMALS[FACES.indexOf(f2)], m = this.m, out = [];
    for (var t = -m + 2; t <= m - 2; t += 2) {
      var p = [0, 0, 0];
      for (var k = 0; k < 3; k++) p[k] = a[k] * m + b[k] * m;
      var free = [0, 1, 2].filter(function (k) { return a[k] === 0 && b[k] === 0; })[0];
      p[free] = t;
      out.push([this.indexOf(p, a), this.indexOf(p, b)]);
    }
    return out;
  };

  /* How a move sequence moves the pieces of one kind ('corner', 'edge', or 'center'): the lengths of its cycles, longest
     first, counting places a piece leaves (a piece turned in place is not a cycle). On a 4x4 every edge piece is a
     wing, so this is how the guide shows that an inner slice turn rearranges the wings oddly. */
  Cube.prototype.pieceCycles = function (moves, kind) {
    var self = this, ids = [];
    for (var k = 0; k < this.count; k++) ids.push(k);
    var moved = this.apply(ids, moves), dest = {};   /* moved[j] = the sticker now at j; so sticker moved[j] went to j */
    moved.forEach(function (from, to) { dest[from] = to; });
    var key = function (p) { return p.join(','); }, pieces = {}, order = [];
    this.stickers.forEach(function (s, i) {
      if (self.kindOf(i) !== kind) return;
      var kk = key(s.p);
      if (!pieces[kk]) { pieces[kk] = i; order.push(kk); }
    });
    var next = {};
    order.forEach(function (kk) { next[kk] = key(self.stickers[dest[pieces[kk]]].p); });
    var seen = {}, out = [];
    order.forEach(function (kk) {
      if (seen[kk]) return;
      var len = 0, cur = kk;
      while (!seen[cur]) { seen[cur] = true; cur = next[cur]; len++; }
      if (len > 1) out.push(len);
    });
    return out.sort(function (a, b) { return b - a; });
  };
  /* The 3x3 a reduced cube stands for: its corners, one sticker from each edge, and one from each center, laid out in
     Kociemba's order, so cube.js and the staged solver can read it. On odd sizes the middle edge and center pieces
     are used; on even sizes the pieces nearest the middle (any choice reads the same once edges and centers are
     paired and solid). */
  Cube.prototype.asThreeByThree = function (state) {
    var n = this.n, pick = [0, Math.floor((n - 1) / 2), n - 1], out = [];
    for (var f = 0; f < 6; f++) for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) out.push(state[this.at(f, pick[r], pick[c])]);
    return out;
  };

  var cache = {};
  function cube(n) { if (!cache[n]) cache[n] = new Cube(n); return cache[n]; }

  var API = { FACES: FACES, NORMALS: NORMALS, AXES: AXES, MAX_SIZE: MAX_SIZE, MAX_TURNS: MAX_TURNS, MAX_DEPTH: MAX_DEPTH,
    Cube: Cube, cube: cube, Move: Move, ParseError: ParseError, position: position, rotate: rotate, inverse: inverse,
    inverseMove: inverseMove, format: function (moves) { return moves.map(String).join(' '); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.CubeNxN = API;
})(this);
