/* Blindfolded solving: the Speffz letters, tracing a cube into the letters you memorize, and turning those letters
   into the moves that solve it, by Old Pochmann (edges and corners) or by M2 (edges) with Old Pochmann corners.

   The algorithms and setups come from tests/vectors/blind.json, which names the page each came from; this file only
   reads a cube and puts them in order. tests/js/bld.test.js checks that the moves it writes solve random cubes, odd
   ones included, and J Perm's two worked examples. */
(function (root) {
  'use strict';
  var C = (typeof module !== 'undefined' && module.exports) ? require('./cube.js') : root.CubeEngine;

  /* ---------- the letters, from the Speffz page's rules ---------- */
  /* Faces in the order U L F R B D (as cube.js face numbers); on each face, from the upper-left corner clockwise as
     seen from outside. cube.js reads every face from outside with Up above Front, and the D face with Front at its
     top, which is what the page's x2 rule gives. */
  var ORDER = [0, 4, 2, 1, 5, 3];
  var CORNER_CELLS = [[0, 0], [0, 2], [2, 2], [2, 0]], EDGE_CELLS = [[0, 1], [1, 2], [2, 1], [1, 0]];
  var LETTERS = { corner: {}, edge: {} }, AT = { corner: {}, edge: {} };
  ORDER.forEach(function (f, i) {
    [['corner', CORNER_CELLS], ['edge', EDGE_CELLS]].forEach(function (kc) {
      kc[1].forEach(function (rc, k) {
        var idx = f * 9 + rc[0] * 3 + rc[1], L = String.fromCharCode(65 + 4 * i + k);
        LETTERS[kc[0]][idx] = L;
        AT[kc[0]][L] = idx;
      });
    });
  });
  function letterOf(kind, idx) { return LETTERS[kind][idx]; }
  function stickerOf(kind, letter) { return AT[kind][letter]; }

  /* A place's name: the sticker's face first, then the piece's other faces (clockwise around a corner), so the
     L sticker of the up-back-left corner is LBU and the D sticker of the down-front-right corner is DFR. */
  var FACE = 'URFDLB';
  function pieceOf(kind, idx) {
    var list = kind === 'corner' ? C.CORNER_FACELETS : C.EDGE_FACELETS;
    for (var p = 0; p < list.length; p++) { var j = list[p].indexOf(idx); if (j >= 0) return { piece: p, slot: j, facelets: list[p] }; }
    return null;
  }
  function placeName(kind, idx) {
    var pc = pieceOf(kind, idx), f = pc.facelets, n = f.length, out = '';
    for (var k = 0; k < n; k++) out += FACE[C.STICKERS[f[(pc.slot + k) % n]].face];
    return out;
  }

  /* ---------- reading a cube ---------- */
  /* Where the sticker now at idx belongs on the solved cube, or -1 if its piece cannot exist. */
  function home(state, kind, idx) {
    var pc = pieceOf(kind, idx), f = pc.facelets, n = f.length, cols = [];
    for (var k = 0; k < n; k++) cols.push(state[f[(pc.slot + k) % n]]);
    var list = kind === 'corner' ? C.CORNER_FACELETS : C.EDGE_FACELETS;
    for (var p = 0; p < list.length; p++) {
      for (var r = 0; r < n; r++) {
        var ok = true;
        for (var j = 0; j < n && ok; j++) ok = C.SOLVED[list[p][(r + j) % n]] === cols[j];
        if (ok) return list[p][r];
      }
    }
    return -1;
  }

  /* The letters to memorize for one kind of piece, as J Perm's page describes: follow the buffer's sticker to where it
     belongs, and that place's sticker to where it belongs, until the buffer piece comes back; then start a new cycle
     at an unsolved piece not yet visited (here always the one with the earliest letter, from its earliest sticker)
     and follow it until that piece comes back; a piece twisted or flipped in place is such a cycle of two letters. */
  function trace(state, kind, bufferLetter) {
    var list = kind === 'corner' ? C.CORNER_FACELETS : C.EDGE_FACELETS;
    var buffer = stickerOf(kind, bufferLetter), bp = pieceOf(kind, buffer).piece;
    var visited = {}, out = [], guard = 0;
    visited[bp] = true;
    for (var x = 0; x < 54; x++) if (letterOf(kind, x) && home(state, kind, x) < 0) return { error: 'a ' + kind + ' with colors no real ' + kind + ' has' };
    function follow(t, startPiece) {
      while (pieceOf(kind, t).piece !== startPiece) {
        if (++guard > 200) return false;
        out.push(letterOf(kind, t));
        visited[pieceOf(kind, t).piece] = true;
        t = home(state, kind, t);
      }
      return t;
    }
    if (follow(home(state, kind, buffer), bp) === false) return { error: 'the ' + kind + 's do not close into cycles' };
    for (;;) {
      var next = null;
      for (var p = 0; p < list.length && next === null; p++) {
        if (visited[p]) continue;
        var solvedHere = list[p].every(function (s) { return home(state, kind, s) === s; });
        if (!solvedHere) next = p;
      }
      if (next === null) break;
      var start = list[next].slice().sort(function (a, b) { return letterOf(kind, a) < letterOf(kind, b) ? -1 : 1; })[0];
      out.push(letterOf(kind, start));
      visited[next] = true;
      var end = follow(home(state, kind, start), next);
      if (end === false) return { error: 'the ' + kind + 's do not close into cycles' };
      out.push(letterOf(kind, end));
    }
    return { letters: out };
  }

  /* ---------- the moves ---------- */
  function invert(text) { return text ? C.format(C.inverse(C.parse(text))) : ''; }
  function conjugate(setup, alg) { return setup ? setup + ' ' + alg + ' ' + invert(setup) : alg; }
  function setupFor(op, kind, letter) {
    var page = kind === 'edge' ? op.edge_setups_from_page : op.corner_setups_from_page;
    var found = kind === 'edge' ? op.found_by_search.edge_setups : op.found_by_search.corner_setups;
    if (Object.prototype.hasOwnProperty.call(page, letter)) return { setup: page[letter], source: 'page' };
    if (Object.prototype.hasOwnProperty.call(found, letter)) return { setup: found[letter], source: 'search' };
    return null;
  }
  function opSteps(op, kind, letters) {
    var swap = kind === 'edge' ? op.edge_swap : op.corner_swap;
    return letters.map(function (L) {
      var s = setupFor(op, kind, L);
      return { kind: kind, letter: L, place: placeName(kind, stickerOf(kind, L)), setup: s.setup, source: s.source, alg: swap,
        moves: conjugate(s.setup, swap) };
    });
  }
  /* The M2 table's algorithm for a target letter at position k of the edge letters. After an odd number of targets
     the M slice is half turned, so UF and DB trade algorithms, and so do FU and BD. */
  var M2_PARTNER = { UF: 'DB', DB: 'UF', FU: 'BD', BD: 'FU' };
  function m2Alg(m2, letter, k) {
    var place = placeName('edge', stickerOf('edge', letter));
    if (k % 2 === 1 && M2_PARTNER[place]) place = M2_PARTNER[place];
    return { place: placeName('edge', stickerOf('edge', letter)), uses: place, alg: m2.targets[place] };
  }

  function prepared(colors) {
    var st = C.relabel(colors);
    if (!st) return { error: 'the six centers are not six different colors' };
    return { state: st };
  }
  function pairs(letters) {
    var out = [];
    for (var k = 0; k < letters.length; k += 2) out.push(letters.slice(k, k + 2).join(''));
    return out.join(' ');
  }

  /* Old Pochmann, as J Perm's page does it: edges, then the parity algorithm when the edge letters are odd, then
     corners. Returns the letters, the steps, and whether the steps solve the cube (they always should). */
  function solveOP(colors, data) {
    var p = prepared(colors);
    if (p.error) return { ok: false, error: p.error };
    var op = data.op, st = p.state;
    var e = trace(st, 'edge', op.edge_buffer), c = trace(st, 'corner', op.corner_buffer);
    if (e.error || c.error) return { ok: false, error: e.error || c.error };
    var steps = opSteps(op, 'edge', e.letters);
    var parity = e.letters.length % 2 === 1;
    if (parity) steps.push({ kind: 'parity', letter: '', place: '', setup: '', source: 'page', alg: op.parity, moves: op.parity });
    steps = steps.concat(opSteps(op, 'corner', c.letters));
    return finish({ method: 'op', edges: e.letters, corners: c.letters, parity: parity, steps: steps }, st);
  }

  /* M2 edges with Old Pochmann corners. The corners go first; when their letters are odd, each corner swap has also
     swapped UB and UL an odd number of times, so the edges are traced on the cube as it is after the corners (as if
     UB and UL had traded stickers) and come out even, and no parity step is needed. */
  function solveM2(colors, data) {
    var p = prepared(colors);
    if (p.error) return { ok: false, error: p.error };
    var op = data.op, m2 = data.m2, st = p.state;
    var c = trace(st, 'corner', op.corner_buffer);
    if (c.error) return { ok: false, error: c.error };
    var steps = opSteps(op, 'corner', c.letters);
    var mid = st;
    steps.forEach(function (s) { mid = C.apply(mid, s.moves); });
    var e = trace(mid, 'edge', 'U');
    if (e.error) return { ok: false, error: e.error };
    e.letters.forEach(function (L, k) {
      var a = m2Alg(m2, L, k);
      steps.push({ kind: 'edge', letter: L, place: a.place, uses: a.uses, setup: '', source: 'page', alg: a.alg, moves: a.alg });
    });
    return finish({ method: 'm2', edges: e.letters, corners: c.letters, parity: false, oddCorners: c.letters.length % 2 === 1, steps: steps }, st);
  }

  function finish(r, st) {
    var s = st;
    r.steps.forEach(function (step) { s = C.apply(s, step.moves); });
    r.ok = C.isSolved(s);
    if (!r.ok) r.error = 'these letters do not solve this cube, so it breaks a rule no real cube breaks';
    r.edgePairs = pairs(r.edges);
    r.cornerPairs = pairs(r.corners);
    r.moves = r.steps.map(function (x) { return x.moves; }).join(' ');
    return r;
  }

  var API = { ORDER: ORDER, LETTERS: LETTERS, letterOf: letterOf, stickerOf: stickerOf, placeName: placeName, home: home,
    trace: trace, invert: invert, conjugate: conjugate, setupFor: setupFor, m2Alg: m2Alg, solveOP: solveOP, solveM2: solveM2, pairs: pairs };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.CubeBlind = API;
})(this);
