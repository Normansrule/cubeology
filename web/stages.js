/* Solving by stages, explained: the beginner's layer-by-layer method and CFOP's corner-and-edge pairs.

   Ported from the Rubik's Cube trainer this project grew from, onto Cubeology's sticker engine (cube.js). The two-phase
   solver finds short solutions; this one finds the solution a person is taught, one named stage at a time, with the
   reason for each step. Every algorithm it uses is one cube-core checks in tests/vectors/trainer-algs.json, or the
   inverse of one (the A-perm and U-perm mirrors). tests/js/engine.test.js solves 150 random cubes with each method and
   checks each stage leaves what it promises. */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./cube.js') : root.CubeEngine;

  /* The trainer's frame: directions R L U D F B, and a sticker's color is the index of the face it belongs to. */
  var DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  var FACE = ['R', 'L', 'U', 'D', 'F', 'B'];
  var FI = { R: 0, L: 1, U: 2, D: 3, F: 4, B: 5 };
  var COLNAME = ['red', 'orange', 'yellow', 'white', 'blue', 'green'];
  var MOVES = [];
  ['U', 'D', 'L', 'R', 'F', 'B'].forEach(function (f) { MOVES.push(f, f + "'", f + '2'); });

  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function veq(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }
  function vadd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function dix(v) { for (var i = 0; i < 6; i++) if (veq(DIRS[i], v)) return i; return -1; }
  function pkey(p) { return (p[0] + 1) * 9 + (p[1] + 1) * 3 + (p[2] + 1); }

  /* the whole permutation of each of the 18 face turns, and each sticker's (trainer) face */
  var PERM = {};
  MOVES.forEach(function (m) { PERM[m] = C.stickerPerm(C.parse(m)); });
  var SIDX = [];   /* SIDX[pkey*6 + d]: sticker index at position p facing direction d */
  for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) {
    for (var d = 0; d < 6; d++) SIDX[pkey([x, y, z]) * 6 + d] = C.indexOf([x, y, z], DIRS[d]);
  }
  var CUBIES = [];
  for (x = -1; x <= 1; x++) for (y = -1; y <= 1; y++) for (z = -1; z <= 1; z++) {
    if (x === 0 && y === 0 && z === 0) continue;
    var ds = [];
    for (d = 0; d < 6; d++) if (dot([x, y, z], DIRS[d]) === 1) ds.push(d);
    CUBIES.push({ p: [x, y, z], dirs: ds });
  }
  var CUBIE_AT = {};
  CUBIES.forEach(function (c) { CUBIE_AT[pkey(c.p)] = c; });

  /* A cube for the stages: s[i] is the trainer face index of sticker i's color. */
  function SCube(s) { this.s = s; }
  SCube.prototype.clone = function () { return new SCube(this.s.slice()); };
  SCube.prototype.move = function (m) {
    var p = PERM[m] || (PERM[m] = C.stickerPerm(C.parse(m))), next = this.s.slice();
    for (var i = 0; i < 54; i++) next[p[i]] = this.s[i];
    this.s = next;
    return this;
  };
  SCube.prototype.apply = function (seq) {
    if (typeof seq === 'string') { seq = seq.trim(); seq = seq.length ? seq.split(/\s+/) : []; }
    for (var i = 0; i < seq.length; i++) this.move(seq[i]);
    return this;
  };
  SCube.prototype.sticker = function (p, di) { return this.s[SIDX[pkey(p) * 6 + di]]; };
  /* the piece whose home is h: where it is now */
  SCube.prototype.home = function (h) {
    var want = CUBIE_AT[pkey(h)].dirs, self = this;
    for (var k = 0; k < CUBIES.length; k++) {
      var c = CUBIES[k];
      if (c.dirs.length !== want.length) continue;
      var cols = c.dirs.map(function (dd) { return self.sticker(c.p, dd); });
      if (want.every(function (w) { return cols.indexOf(w) >= 0; })) return { p: c.p };
    }
    return { p: h };
  };
  SCube.prototype.pieceSolved = function (h) {
    var ds2 = CUBIE_AT[pkey(h)].dirs;
    for (var k = 0; k < ds2.length; k++) if (this.sticker(h, ds2[k]) !== ds2[k]) return false;
    return true;
  };
  SCube.prototype.isSolved = function () {
    for (var k = 0; k < CUBIES.length; k++) if (!this.pieceSolved(CUBIES[k].p)) return false;
    return true;
  };

  /* A cube's stickers (any colors, any whole-cube orientation) as an SCube, read against its centers. */
  function fromState(state) {
    var t = C.relabel(state);
    if (!t) return null;
    return new SCube(t.map(function (ch) { return FI[ch]; }));
  }

  function inv(s) { var f = s.charAt(0), r = s.slice(1); return r === '2' ? s : (r === "'" ? f : f + "'"); }
  function invSeq(a) { var o = []; for (var i = a.length - 1; i >= 0; i--) o.push(inv(a[i])); return o; }

  /* ---------- edge slot tables for the cross ---------- */
  var EDGE_POS = [], EPI = {}, EDGE_DIRS = [];
  CUBIES.forEach(function (c) {
    if (c.dirs.length !== 2) return;
    EPI[pkey(c.p)] = EDGE_POS.length; EDGE_POS.push(c.p); EDGE_DIRS.push(c.dirs);
  });
  function osOf(q, w) { var i = EPI[pkey(q)]; return 2 * i + (EDGE_DIRS[i][0] === w ? 0 : 1); }
  /* oriented-slot transition table, indexed [move][0..23] */
  var OSMOVE = MOVES.map(function (m) {
    var row = new Uint8Array(24), p = PERM[m];
    for (var os = 0; os < 24; os++) {
      var i = os >> 1, q = EDGE_POS[i], w = EDGE_DIRS[i][os & 1];
      var to = C.STICKERS[p[SIDX[pkey(q) * 6 + w]]];
      row[os] = osOf(to.p, dix(to.n));
    }
    return row;
  });
  function curOS(cube, h) {
    var ref = EDGE_DIRS[EPI[pkey(h)]][0], q = cube.home(h).p, ws = EDGE_DIRS[EPI[pkey(q)]];
    var w = cube.sticker(q, ws[0]) === ref ? ws[0] : ws[1];
    return osOf(q, w);
  }
  var CROSS_HOMES = [[0, -1, 1], [1, -1, 0], [0, -1, -1], [-1, -1, 0]];   /* DF DR DB DL */
  var CROSS_TABLES = null;
  function buildCrossTables() {
    if (CROSS_TABLES) return CROSS_TABLES;
    CROSS_TABLES = [];
    for (var k = 1; k <= 4; k++) {
      var n = Math.pow(24, k), dist = new Uint8Array(n).fill(255), goal = 0, mul = 1, i;
      for (i = 0; i < k; i++) { goal += (2 * EPI[pkey(CROSS_HOMES[i])]) * mul; mul *= 24; }
      dist[goal] = 0;
      var q = new Int32Array(n), head = 0, tail = 0, codes = new Array(k);
      q[tail++] = goal;
      while (head < tail) {
        var s = q[head++], dd = dist[s], rest = s;
        for (i = 0; i < k; i++) { codes[i] = rest % 24; rest = (rest - codes[i]) / 24; }
        for (var mi = 0; mi < 18; mi++) {
          var row = OSMOVE[mi], ni = 0, m2 = 1;
          for (i = 0; i < k; i++) { ni += row[codes[i]] * m2; m2 *= 24; }
          if (dist[ni] === 255) { dist[ni] = dd + 1; q[tail++] = ni; }
        }
      }
      CROSS_TABLES.push(dist);
    }
    return CROSS_TABLES;
  }
  function crossIndex(cube, k) {
    var idx = 0, mul = 1;
    for (var i = 0; i < k; i++) { idx += curOS(cube, CROSS_HOMES[i]) * mul; mul *= 24; }
    return idx;
  }

  /* The whole cross at once, for speed.js. How far a cube is from having it (0 to 8 turns), up to cap different shortest
     ways there, and how many positions are at each distance. */
  function crossDistance(state) {
    var cube = fromState(state);
    return cube && buildCrossTables()[3][crossIndex(cube, 4)];
  }
  function crossBest(state, cap) {
    var cube = fromState(state), T = buildCrossTables()[3], out = [];
    if (!cube) return null;
    (function go(c, left, way) {
      if (out.length >= cap) return;
      if (!left) { out.push(way); return; }
      var last = way.length ? MOVES.indexOf(way[way.length - 1]) : -1, lastFace = last < 0 ? -1 : Math.floor(last / 3);
      for (var m = 0; m < 18 && out.length < cap; m++) {
        var face = Math.floor(m / 3);
        /* MOVES goes U D, L R, F B, so opposite faces are neighbors; one order of the two is enough */
        if (face === lastFace || (face === lastFace - 1 && lastFace % 2 === 1)) continue;
        var next = c.clone().move(MOVES[m]);
        if (T[crossIndex(next, 4)] === left - 1) go(next, left - 1, way.concat(MOVES[m]));
      }
    })(cube, T[crossIndex(cube, 4)], []);
    return out;
  }
  var CROSS_COUNTS = null;
  function crossCounts() {
    if (!CROSS_COUNTS) {
      CROSS_COUNTS = [];
      buildCrossTables()[3].forEach(function (d) { if (d < 255) CROSS_COUNTS[d] = (CROSS_COUNTS[d] || 0) + 1; });
    }
    return CROSS_COUNTS;
  }

  /* A cube whose cross takes exactly `turns` turns: every such cross as likely as the next, and every other piece dealt
     out at random in a way a real cube allows. random() is like Math.random. */
  function crossCube(turns, random) {
    function below(n) { return Math.min(n - 1, Math.floor(random() * n)); }
    var T = buildCrossTables()[3], n = 0, i, k;
    for (i = 0; i < T.length; i++) if (T[i] === turns) n++;
    if (!n) return null;
    for (i = 0, k = below(n); T[i] !== turns || k-- > 0; i++);
    var home = C.solved(), out = C.solved(), fixed = {}, taken = {};
    CROSS_HOMES.forEach(function (h) {
      var code = i % 24, q = EDGE_POS[code >> 1];
      i = (i - code) / 24;
      var from = SIDX[pkey(h) * 6 + EDGE_DIRS[EPI[pkey(h)]][0]], to = SIDX[pkey(q) * 6 + EDGE_DIRS[code >> 1][code & 1]], piece, slot;
      C.EDGE_FACELETS.forEach(function (f, j) { if (f.indexOf(from) >= 0) piece = j; if (f.indexOf(to) >= 0) slot = j; });
      taken[piece] = true;
      fixed[slot] = { piece: piece, turn: (C.EDGE_FACELETS[slot].indexOf(to) + 2 - C.EDGE_FACELETS[piece].indexOf(from)) % 2 };
    });
    function shuffled(list) {
      var a = list.slice();
      for (var m = a.length - 1; m > 0; m--) { var j = below(m + 1), t = a[m]; a[m] = a[j]; a[j] = t; }
      return a;
    }
    function odd(a) { return a.reduce(function (sum, x, m) { return sum + a.slice(m + 1).filter(function (y) { return y < x; }).length; }, 0) % 2; }
    var free = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter(function (p) { return !taken[p]; });
    var corners = shuffled([0, 1, 2, 3, 4, 5, 6, 7]), rest = shuffled(free);
    function edges() { var q = rest.slice(); return C.EDGE_FACELETS.map(function (_, m) { return fixed[m] ? fixed[m].piece : q.shift(); }); }
    /* corners and edges are both an even shuffle or both an odd one, so an unlucky deal swaps two edges */
    if (odd(corners) !== odd(edges())) { var t = rest[0]; rest[0] = rest[1]; rest[1] = t; }
    /* the turns of the pieces in place add up to a whole number of times round, so the last free one has no choice */
    function deal(slots, pieces, known) {
      var ways = slots[0].length, sum = 0, open = [];
      var turns = pieces.map(function (_, m) { var w = known[m] ? known[m].turn : below(ways); if (!known[m]) open.push(m); sum += w; return w; });
      var last = open[open.length - 1];
      turns[last] = (turns[last] + ways - sum % ways) % ways;
      pieces.forEach(function (piece, m) {
        for (var f = 0; f < ways; f++) out[slots[m][(f + turns[m]) % ways]] = home[slots[piece][f]];
      });
    }
    deal(C.CORNER_FACELETS, corners, {});
    deal(C.EDGE_FACELETS, edges(), fixed);
    return out;
  }

  /* ---------- helpers shared by the later stages ---------- */
  function uTurns(from, to) {
    var v = from.slice();
    for (var k = 0; k < 4; k++) { if (veq(v, to)) return k; v = C.rotate([0, 1, 0], v); }
    return -1;
  }
  function uSeq(k) { k = ((k % 4) + 4) % 4; return k === 0 ? [] : (k === 1 ? ['U'] : (k === 2 ? ['U2'] : ["U'"])); }

  var DSLOT = [
    { slot: [1, -1, 1], above: [1, 1, 1], rf: 'R' },
    { slot: [-1, -1, 1], above: [-1, 1, 1], rf: 'F' },
    { slot: [-1, -1, -1], above: [-1, 1, -1], rf: 'L' },
    { slot: [1, -1, -1], above: [1, 1, -1], rf: 'B' }
  ];
  function dslotAt(p) { for (var i = 0; i < 4; i++) if (veq(DSLOT[i].slot, p)) return DSLOT[i]; return null; }
  var ROF = { 4: 0, 0: 5, 5: 1, 1: 4 };   /* face to its right: F to R, R to B, B to L, L to F */
  var LOF = { 4: 1, 1: 5, 5: 0, 0: 4 };   /* face to its left:  F to L, L to B, B to R, R to F */
  var MIDSLOT = [{ pos: [1, 0, 1], f: 4 }, { pos: [-1, 0, 1], f: 1 }, { pos: [-1, 0, -1], f: 5 }, { pos: [1, 0, -1], f: 0 }];
  var UEDGE = [[0, 1, 1], [1, 1, 0], [0, 1, -1], [-1, 1, 0]];
  var UCORNER = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1]];
  var TOP = UEDGE.concat(UCORNER);   /* the eight pieces every last-layer step is about */
  /* the second-layer inserts, from trainer-algs.json ("U R U' R' U' F' U F" and its mirror), aimed at face f */
  function rightInsert(f) { var R = FACE[ROF[f]], F = FACE[f]; return ['U', R, "U'", R + "'", "U'", F + "'", 'U', F]; }
  function leftInsert(f) { var L = FACE[LOF[f]], F = FACE[f]; return ["U'", L + "'", 'U', L, 'U', F, "U'", F + "'"]; }

  /* The last-layer algorithms, each one cube-core checks in trainer-algs.json (or the inverse of one). */
  var ALG = {
    edgeOrient: "F R U R' U' F'",
    sune: "R U R' U R U2 R'",
    antisune: "R U2 R' U' R U' R'",
    aperm: "R' F R' B2 R F' R' B2 R2",
    uperm: "R U' R U R U R U' R' U' R2",
    upermB: "R2 U R U R' U' R' U' R' U R'"
  };
  function seqOf(s) { return s.split(' '); }
  var ALG_EDGE_ORIENT = seqOf(ALG.edgeOrient), ALG_SUNE = seqOf(ALG.sune), ALG_ANTISUNE = seqOf(ALG.antisune);
  var ALG_CPERM_A = seqOf(ALG.aperm), ALG_CPERM_B = invSeq(ALG_CPERM_A);
  var ALG_UPERM_A = seqOf(ALG.uperm), ALG_UPERM_B = seqOf(ALG.upermB);

  /* Iterative deepening over (U^a ALG)^k U^b, ALG drawn from a short list. The fewest applications wins, so the
     solution is the one a person would be taught. */
  function searchAlg(cube, algs, goal, maxAlgs) {
    var setups = [[], ['U'], ['U2'], ["U'"]], undo = [[], ["U'"], ['U2'], ['U']];
    var ualgs = algs.map(invSeq);
    function rec(c, depth, acc) {
      var i, j, r;
      if (depth === 0) {
        for (i = 0; i < 4; i++) {
          c.apply(setups[i]);
          var hit = goal(c);
          c.apply(undo[i]);
          if (hit) return acc.concat(setups[i]);
        }
        return null;
      }
      for (i = 0; i < 4; i++) for (j = 0; j < algs.length; j++) {
        c.apply(setups[i]); c.apply(algs[j]);
        r = rec(c, depth - 1, acc.concat(setups[i], algs[j]));
        c.apply(ualgs[j]); c.apply(undo[i]);
        if (r) return r;
      }
      return null;
    }
    var work = cube.clone();
    for (var dd = 0; dd <= maxAlgs; dd++) { var r = rec(work, dd, []); if (r) return r; }
    return null;
  }

  function cornerName(p) {
    var ns = [];
    for (var dd = 0; dd < 6; dd++) if (dot(p, DIRS[dd]) === 1) ns.push(COLNAME[dd]);
    return ns.join(', ');
  }
  /* "red, white and blue", for a sentence */
  function spoken(p) { return cornerName(p).replace(/, ([^,]*)$/, ' and $1'); }
  function countOrientedEdges(c) { var n = 0; for (var i = 0; i < 4; i++) if (c.sticker(UEDGE[i], 2) === 2) n++; return n; }
  function countOrientedCorners(c) { var n = 0; for (var i = 0; i < 4; i++) if (c.sticker(UCORNER[i], 2) === 2) n++; return n; }
  function isLine(c) {
    return (c.sticker(UEDGE[0], 2) === 2 && c.sticker(UEDGE[2], 2) === 2) ||
           (c.sticker(UEDGE[1], 2) === 2 && c.sticker(UEDGE[3], 2) === 2);
  }

  /* ---- stage 1: the white cross on the bottom ---- */
  var CROSS_NAMES = ['white and blue', 'white and red', 'white and green', 'white and orange'];
  function stageCross(cube, DO, flush) {
    buildCrossTables();
    for (var k = 1; k <= 4; k++) {
      var T = CROSS_TABLES[k - 1], guard = 0;
      for (;;) {
        var idx = crossIndex(cube, k), dd = T[idx];
        if (dd === 0) break;
        if (dd === 255 || ++guard > 24) return 'cross';
        var codes = [], rest = idx, i;
        for (i = 0; i < k; i++) { codes.push(rest % 24); rest = (rest - codes[i]) / 24; }
        var picked = null;
        for (var mi = 0; mi < 18; mi++) {
          var row = OSMOVE[mi], ni = 0, mul = 1;
          for (i = 0; i < k; i++) { ni += row[codes[i]] * mul; mul *= 24; }
          if (T[ni] === dd - 1) { picked = MOVES[mi]; break; }
        }
        if (picked === null) return 'cross';
        DO([picked]);
      }
      flush('Cross', 'Edge ' + k + ' of 4: ' + CROSS_NAMES[k - 1],
        'The white cross goes on the bottom. This edge belongs under the white center with its other color touching ' +
        'the matching side center. These are the fewest moves that place it' +
        (k > 1 ? ' while the ' + (k === 2 ? 'edge' : (k - 1) + ' edges') + ' already placed end up back where they belong.' : '.') +
        ' They come from a table of every position the cross edges can be in, built when you first ask for this solve.', [CROSS_HOMES[k - 1]],
        'Place the ' + CROSS_NAMES[k - 1] + ' edge',
        'It belongs under the white center, with its other color touching the matching side. These are the fewest moves ' +
        'that place it' + (k > 1 ? ' and leave the finished cross edges home.' : '.'));
    }
    return null;
  }

  /* ---- stage 2 (layer by layer): the four white corners ---- */
  function stageFirstCorners(cube, DO, flush) {
    for (var s = 0; s < 4; s++) {
      var D = DSLOT[s];
      if (cube.pieceSolved(D.slot)) continue;
      var X = D.rf, Y = FACE[LOF[FI[D.rf]]];
      var pc = cube.home(D.slot), note = '';
      if (pc.p[1] === -1) {                                    /* stuck in the bottom layer */
        var cur = dslotAt(pc.p);
        DO([cur.rf, 'U', cur.rf + "'"]);
        note = 'It was already in the bottom layer but in the wrong place or turned the wrong way, so ' + cur.rf + ' U ' +
          cur.rf + "' lifts it out first. ";
      }
      pc = cube.home(D.slot);
      if (pc.p[1] !== 1) return 'corners';
      DO(uSeq(uTurns(pc.p, D.above)));
      var w = -1;
      for (var d2 = 0; d2 < 6; d2++) {
        if (dot(D.above, DIRS[d2]) !== 1) continue;
        if (cube.sticker(D.above, d2) === 3) w = d2;
      }
      var alg, which;
      if (w === FI[X]) { alg = [X, 'U', X + "'"]; which = 'white already faces the ' + COLNAME[FI[X]] + ' side, so ' + alg.join(' ') + ' tucks it straight in'; }
      else if (w === FI[Y]) { alg = [Y + "'", "U'", Y]; which = 'white faces the ' + COLNAME[FI[Y]] + ' side, so the mirror insert ' + alg.join(' ') + ' drops it in'; }
      else { alg = [X, 'U2', X + "'", "U'", X, 'U', X + "'"]; which = 'white points straight up, the awkward case: ' + alg.join(' ') + ' takes the corner out, turns it, and puts it back the right way round'; }
      DO(alg);
      if (!cube.pieceSolved(D.slot)) {
        var reps = 0, loop = [X, 'U', X + "'", "U'"];
        while (!cube.pieceSolved(D.slot) && reps < 6) { DO(loop); reps++; }
        which = 'repeated ' + loop.join(' ') + ' until it dropped in';
      }
      if (!cube.pieceSolved(D.slot)) return 'corners';
      flush('First layer', 'Corner ' + (s + 1) + ' of 4: ' + cornerName(D.slot),
        note + 'Turn the top until the corner sits right above the gap it belongs in, then look at where its white ' +
        'sticker points. Here ' + which + '. Each of these inserts borrows the top layer and gives it back, so the ' +
        'cross stays where it is.', [D.slot],
        'Drop in the ' + spoken(D.slot) + ' corner',
        which.charAt(0).toUpperCase() + which.slice(1) + '. It borrows the top layer and gives it back, so the cross survives.');
    }
    return null;
  }

  /* ---- stage 3 (layer by layer): the middle-layer edges ---- */
  function stageMiddle(cube, DO, flush) {
    var pass = 0;
    while (pass++ < 20) {
      var allDone = true, t;
      for (t = 0; t < 4; t++) if (!cube.pieceSolved(MIDSLOT[t].pos)) allDone = false;
      if (allDone) break;
      var acted = false;
      for (var qi = 0; qi < 4 && !acted; qi++) {
        var q = UEDGE[qi], sd = -1;
        for (var dd = 0; dd < 6; dd++) if (dd !== 2 && dot(q, DIRS[dd]) === 1) sd = dd;
        var cTop = cube.sticker(q, 2), cSide = cube.sticker(q, sd);
        if (cTop === 2 || cTop === 3 || cSide === 2 || cSide === 3) continue;   /* has yellow or white */
        var f = cSide;
        DO(uSeq(uTurns(q, vadd(DIRS[2], DIRS[f]))));
        var top = cube.sticker(vadd(DIRS[2], DIRS[f]), 2);
        var goRight = (top === ROF[f]);
        var ins = goRight ? rightInsert(f) : leftInsert(f);
        DO(ins);
        flush('Second layer', 'Middle edge: ' + COLNAME[f] + ' and ' + COLNAME[top],
          'Neither color on this edge is yellow, so it belongs in the middle layer. Turn the top until the edge’s ' +
          'side color matches its center (' + COLNAME[f] + '), then send it ' + (goRight ? 'right' : 'left') + ' with ' +
          ins.join(' ') + '. The algorithm opens the slot, parks the edge in it, and closes the slot again, so the ' +
          'first layer ends up exactly as it was. The turn that lines the edge up is merged into the moves, so the ' +
          'first move shown may differ from the algorithm by a top turn.', [vadd(DIRS[f], DIRS[top])],
          'Slide in the ' + COLNAME[f] + ' and ' + COLNAME[top] + ' edge',
          'First its ' + COLNAME[f] + ' side meets the ' + COLNAME[f] + ' center. Then the slot on the ' + (goRight ? 'right' : 'left') +
          ' opens, the edge goes in, and the slot closes, so the first layer survives.');
        acted = true;
      }
      if (!acted) {
        for (var t2 = 0; t2 < 4; t2++) {
          if (cube.pieceSolved(MIDSLOT[t2].pos)) continue;
          var ff = MIDSLOT[t2].f;
          /* the piece sitting in that slot now, named by where it belongs */
          var spot = MIDSLOT[t2].pos, sides = CUBIE_AT[pkey(spot)].dirs;
          var stuck = vadd(DIRS[cube.sticker(spot, sides[0])], DIRS[cube.sticker(spot, sides[1])]);
          DO(rightInsert(ff));
          flush('Second layer', 'Take out a wrong middle edge',
            'The slot between ' + COLNAME[ff] + ' and ' + COLNAME[ROF[ff]] + ' holds the wrong edge, or the right one ' +
            'flipped. Running the insert ' + rightInsert(ff).join(' ') + ' pushes a top edge in and lifts the bad one ' +
            'to the top, where the next pass can aim it properly.', [stuck],
            'Free a stuck middle edge',
            'No edge on top belongs in the middle layer, so this one has to come out first. A later step sends it to the right slot.');
          acted = true;
          break;
        }
      }
      if (!acted) return 'middle';
    }
    for (var t3 = 0; t3 < 4; t3++) if (!cube.pieceSolved(MIDSLOT[t3].pos)) return 'middle';
    return null;
  }

  /* ---- stages 2 and 3 (CFOP): the first two layers as corner and edge pairs ---- */
  var F2L_SLOTS = [
    { corner: [1, -1, 1], edge: [1, 0, 1], faces: ['R', 'U', 'F'] },      /* front right */
    { corner: [-1, -1, 1], edge: [-1, 0, 1], faces: ['L', 'U', 'F'] },    /* front left  */
    { corner: [-1, -1, -1], edge: [-1, 0, -1], faces: ['L', 'U', 'B'] },  /* back left   */
    { corner: [1, -1, -1], edge: [1, 0, -1], faces: ['R', 'U', 'B'] }     /* back right  */
  ];
  function midslotAt(p) { for (var i = 0; i < MIDSLOT.length; i++) if (veq(MIDSLOT[i].pos, p)) return MIDSLOT[i]; return null; }
  function f2lGoal(cube, slot, prev) {
    if (!cube.pieceSolved(slot.corner) || !cube.pieceSolved(slot.edge)) return false;
    for (var i = 0; i < prev.length; i++) if (!cube.pieceSolved(prev[i].corner) || !cube.pieceSolved(prev[i].edge)) return false;
    for (var j = 0; j < CROSS_HOMES.length; j++) if (!cube.pieceSolved(CROSS_HOMES[j])) return false;
    return true;
  }
  function f2lPair(startCube, slot, prev) {
    var cube = startCube.clone(), moves = [];
    function ap(seq) { for (var i = 0; i < seq.length; i++) { cube.move(seq[i]); moves.push(seq[i]); } }
    var guard = 0;
    while (guard++ < 12) {
      if (cube.pieceSolved(slot.corner) && cube.pieceSolved(slot.edge)) break;
      var ec = cube.home(slot.edge), cc = cube.home(slot.corner);
      var edgeReady = ec.p[1] === 1, cornerReady = cc.p[1] === 1;
      if (edgeReady && cornerReady) break;
      if (!edgeReady && ec.p[1] === 0) { var ms = midslotAt(ec.p); if (ms) { ap(rightInsert(ms.f)); continue; } }
      if (!cornerReady && cc.p[1] === -1) { var dsl = dslotAt(cc.p); if (dsl) { ap([dsl.rf, 'U', dsl.rf + "'"]); continue; } }
      break;
    }
    if (f2lGoal(cube, slot, prev)) return moves;
    /* The slot's own R U R'-style triggers, with a top turn allowed before each. They touch only this slot and the
       top layer, so any sequence of them leaves earlier pairs and the cross alone; the search returns the shortest
       one that reaches the goal. */
    var X = slot.faces[0], Y = slot.faces[2];
    var trig = [
      [X, 'U', X + "'"], [X, "U'", X + "'"], [X + "'", 'U', X], [X + "'", "U'", X],
      [Y, 'U', Y + "'"], [Y, "U'", Y + "'"], [Y + "'", 'U', Y], [Y + "'", "U'", Y]
    ];
    var r = searchAlg(cube, trig, function (c) { return f2lGoal(c, slot, prev); }, 4);
    if (r === null) return null;
    return moves.concat(r);
  }
  function stageF2L(cube, DO, flush) {
    var prev = [];
    for (var si = 0; si < F2L_SLOTS.length; si++) {
      var slot = F2L_SLOTS[si];
      if (cube.pieceSolved(slot.corner) && cube.pieceSolved(slot.edge)) { prev.push(slot); continue; }
      var seq = f2lPair(cube, slot, prev);
      if (seq === null) return 'f2l';
      DO(seq);
      if (!(cube.pieceSolved(slot.corner) && cube.pieceSolved(slot.edge))) return 'f2l';
      flush('First two layers', 'Pair ' + (si + 1) + ' of 4: the ' + cornerName(slot.corner) + ' slot',
        'CFOP joins each bottom corner with the middle edge next to it and drops the two in together, instead of ' +
        'finishing every corner and then every edge. The corner and edge are brought up to the top layer, lined up, ' +
        'and inserted using only ' + slot.faces.join(', ') + ' turns, so the cross' +
        (si > 0 ? ' and the pairs already placed stay' : ' stays') + ' untouched. These are the shortest such moves a ' +
        'search over short R U R′-style triggers finds.', [slot.corner, slot.edge],
        'Pair the ' + spoken(slot.corner) + ' corner with its edge',
        'The corner and its edge meet in the top layer, then drop into their slot together. The cross' +
        (si > 0 ? ' and the finished pairs stay' : ' stays') + ' home.');
      prev.push(slot);
    }
    return null;
  }

  /* ---- the last layer, shared: yellow cross, yellow face, corners, edges ---- */
  function stageLastLayer(cube, DO, flush) {
    var before = countOrientedEdges(cube);
    var caseName = before === 4 ? 'a cross already' : (before === 0 ? 'a dot' : (isLine(cube) ? 'a line' : 'an L'));
    var r = searchAlg(cube, [ALG_EDGE_ORIENT], function (c) { return countOrientedEdges(c) === 4; }, 4);
    if (r === null) return 'oll-edges';
    DO(r);
    flush('Yellow cross', 'Face the top edges up',
      'Only which way the four top edges face matters here, not where they sit. You start from ' + caseName + '. ' +
      ALG.edgeOrient + ' flips the edges it touches: a dot becomes an L, an L held at the back left becomes a ' +
      'line, and a line held left to right becomes the yellow cross. The top turns before it only aim it.', TOP,
      'Make the yellow cross',
      'The top edges start as ' + caseName + '. ' + ALG.edgeOrient + ' flips the edges it touches until all four face up. The top turns ' +
      'before it only aim it.');

    var r2 = searchAlg(cube, [ALG_SUNE, ALG_ANTISUNE], function (c) { return countOrientedCorners(c) === 4; }, 5);
    if (r2 === null) return 'oll-corners';
    DO(r2);
    flush('Yellow face', 'Face the top corners up',
      'Sune, ' + ALG.sune + ', twists three of the four top corners and leaves the layers below as they were. Its ' +
      'mirror, Anti-Sune, ' + ALG.antisune + ', twists the same three the other way. The top turn before each one ' +
      'decides which three move. The yellow face is solid now, even though the top pieces may still be in the wrong ' +
      'places.', TOP,
      'Turn the whole top yellow',
      'Sune and its mirror each twist three top corners and leave the fourth alone. Everything below comes back as it was.');

    var r3 = searchAlg(cube, [ALG_CPERM_A, ALG_CPERM_B], function (c) {
      for (var i = 0; i < 4; i++) if (!c.pieceSolved(UCORNER[i])) return false;
      return true;
    }, 4);
    if (r3 === null) return 'pll-corners';
    DO(r3);
    flush('Top corners', 'Put the top corners in their places',
      'The A-perm, ' + ALG.aperm + ', moves three top corners around and leaves the fourth where it is, without ' +
      'disturbing the layers underneath. Its inverse, ' + ALG_CPERM_B.join(' ') + ', moves them the other way. Two ' +
      'corners swapped across a diagonal need it twice.', TOP,
      r3.length > 1 ? 'Send the top corners home' : 'Turn the top corners home',
      r3.length > 1 ? 'The A-perm carries three top corners around a circle and leaves the fourth where it is. Everything below comes back as it was.' :
        'The corners are already in the right order, so one turn of the top lines them up.');

    var r4 = searchAlg(cube, [ALG_UPERM_A, ALG_UPERM_B], function (c) { return c.isSolved(); }, 4);
    if (r4 === null) return 'pll-edges';
    DO(r4);
    flush('Top edges', 'Cycle the last edges',
      'Everything faces the right way and the corners are home, so only the top edges are left: three in a cycle, ' +
      'or two pairs swapped. The U-perm, ' + ALG.uperm + ', moves three of them around, and its inverse, ' +
      ALG.upermB + ', moves them the other way. Two pairs swapped take two U-perms. That is the cube.', TOP,
      'Cycle the last edges',
      'Everything faces the right way and the corners are home. The U-perm carries three top edges around a circle, and that is the cube.');
    return null;
  }

  /* Solves a cube (54 stickers, any colors) by stages. method: 'lbl' (beginner) or 'cfop'. */
  function solve(state, method) {
    method = method === 'cfop' ? 'cfop' : 'lbl';
    var cube = fromState(state);
    if (!cube) return { ok: false, failedAt: 'centers', steps: [], moves: [], method: method };
    var steps = [], acc = [], failed = null;
    var centers = [state[13], state[40], state[4], state[31], state[22], state[49]];   /* R L U D F B, as DIRS */
    /* a piece, named by its colors in alphabetical order: "DFR" is the white, blue, and red corner */
    function pieceName(home) { return CUBIE_AT[pkey(home)].dirs.map(function (d) { return centers[d]; }).sort().join(''); }
    function DO(ms) { for (var i = 0; i < ms.length; i++) { cube.move(ms[i]); acc.push(ms[i]); } }
    function flush(stage, title, why, homes, head, say) {
      var s = C.simplify(C.parse(acc.join(' ')));
      acc = [];
      if (s.length) steps.push({ stage: stage, title: title, why: why, moves: s.map(String), pieces: homes.map(pieceName), head: head, say: say });
    }
    var stages = method === 'cfop'
      ? [stageCross, stageF2L, stageLastLayer]
      : [stageCross, stageFirstCorners, stageMiddle, stageLastLayer];
    for (var i = 0; i < stages.length && !failed; i++) {
      try { failed = stages[i](cube, DO, flush); } catch (e) { failed = 'error'; }
    }
    var all = [];
    steps.forEach(function (s) { all = all.concat(s.moves); });
    return { ok: !failed && cube.isSolved(), failedAt: failed, steps: steps, moves: all, method: method };
  }

  var API = {
    solve: solve, ALG: ALG, inverseOf: function (s) { return invSeq(s.split(' ')).join(' '); },
    fromState: fromState, crossDistance: crossDistance, crossBest: crossBest, crossCounts: crossCounts, crossCube: crossCube, CROSS_HOMES: CROSS_HOMES, MIDSLOT: MIDSLOT, UEDGE: UEDGE, UCORNER: UCORNER
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.CubeStages = API;
})(this);
