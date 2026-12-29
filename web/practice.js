/* The rules of practice, with no page in them: which case comes next and how it is set up, what counts as done, and how a
   round is timed and averaged. Every random choice comes from a random() passed in, which is like Math.random.
   tests/js/practice.test.js checks all of it. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var C = node ? require('./cube.js') : root.CubeEngine, S = node ? require('./stages.js') : root.CubeStages, Say = node ? require('./say.js') : root.Say;

  function below(n, random) { return Math.min(n - 1, Math.floor(random() * n)); }
  function pick(list, random) { return list[below(list.length, random)]; }
  function shuffled(list, random) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = below(i + 1, random), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ---------- pieces, by the letters of their colors in alphabetical order, as in scene.js ---------- */
  var HOMES = {};
  C.CORNER_FACELETS.concat(C.EDGE_FACELETS).forEach(function (at) {
    HOMES[at.map(function (i) { return C.FACES[Math.floor(i / 9)]; }).sort().join('')] = at;
  });
  var ALL = Object.keys(HOMES);
  function touching(face, size) { return ALL.filter(function (p) { return p.length === size && p.indexOf(face) >= 0; }); }
  var CROSS = touching('D', 2), LOWER = touching('D', 3), TOP_EDGES = touching('U', 2), TOP_CORNERS = touching('U', 3);
  var MIDDLE = ALL.filter(function (p) { return p.length === 2 && !/[UD]/.test(p); }), BELOW = CROSS.concat(LOWER, MIDDLE);

  function isHome(state, piece) { return HOMES[piece].every(function (i) { return state[i] === C.FACES[Math.floor(i / 9)]; }); }
  function home(state, pieces) { return pieces.every(function (p) { return isHome(state, p); }); }
  /* the piece now sitting where `piece` belongs */
  function pieceAt(state, piece) { return HOMES[piece].map(function (i) { return state[i]; }).sort().join(''); }
  function facesUp(state, pieces) { return pieces.every(function (p) { return HOMES[p].some(function (i) { return i < 9 && state[i] === 'U'; }); }); }

  /* ---------- the last-layer cases ---------- */
  function cases(oll, pll) {
    return oll.map(function (c) { return { id: 'orient/' + c.name, set: 'orient', name: c.name, group: c.shape, alg: c.alg }; })
      .concat(pll.map(function (c) { return { id: 'permute/' + c.name, set: 'permute', name: c.name, group: c.group, alg: c.alg }; }));
  }
  var AIM = ['', 'U', 'U2', "U'"];
  function undo(state, alg) { return C.upright(C.apply(state, C.inverse(C.parse(alg)))); }
  /* A cube showing the case, with the top turned at random. An orient case is laid over a random permute case (or none), so
     the same case does not always bring the same finish with it. */
  function position(id, list, random) {
    var it = list.filter(function (c) { return c.id === id; })[0], finishes = [''].concat(list.filter(function (c) { return c.set === 'permute'; }).map(function (c) { return c.alg; }));
    var state = C.apply(C.solved(), C.parse(pick(AIM, random)));
    if (it.set === 'orient') state = C.apply(undo(state, pick(finishes, random)), C.parse(pick(AIM, random)));
    return C.apply(undo(state, it.alg), C.parse(pick(AIM, random)));
  }
  function caseDone(set, state) {
    var s = C.upright(state);
    if (set === 'orient') return home(s, BELOW) && facesUp(s, TOP_EDGES.concat(TOP_CORNERS));
    return AIM.some(function (u) { return C.isSolved(C.apply(s, C.parse(u))); });
  }

  /* Which case to practice next. history is [{id, when, ms, right}], oldest first; ids are the cases to choose from.
     This one gives every case the same chance and never the same one twice running. */
  function pickAny(history, ids, random) {
    var last = history.length ? history[history.length - 1].id : null, others = ids.filter(function (id) { return id !== last; });
    return pick(others.length ? others : ids, random);
  }
  /* "What I need most": which case to practice next, from everything the history says. Alek's to write; until then it is
     the plain choice above, and `plain` tells the page not to offer it under a name that would not be true. */
  function pickCase(history, ids, random) { return pickAny(history, ids, random); }
  pickCase.plain = true;

  /* what the history says about each case met: middle is the median time of the right answers, or null */
  function summary(history, list) {
    return list.map(function (c) {
      var mine = history.filter(function (h) { return h.id === c.id; });
      var times = mine.filter(function (h) { return h.right && h.ms !== null && h.ms !== undefined; }).map(function (h) { return h.ms; }).sort(function (a, b) { return a - b; });
      var m = times.length >> 1;
      return { id: c.id, name: c.name, set: c.set, seen: mine.length, missed: mine.filter(function (h) { return !h.right; }).length,
        middle: times.length ? (times.length % 2 ? times[m] : (times[m - 1] + times[m]) / 2) : null };
    }).filter(function (r) { return r.seen; });
  }
  function daySeed(date) { return String(date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()); }
  /* four names to choose from, the right one among them */
  function options(id, ids, random) {
    return shuffled([id].concat(shuffled(ids.filter(function (x) { return x !== id; }), random).slice(0, 3)), random);
  }

  /* ---------- your next move: when a step of a layer-by-layer solve is done ---------- */
  var STAGES = ['Cross', 'First layer', 'Second layer', 'Yellow cross', 'Yellow face', 'Top corners', 'Top edges'];
  var OF_STAGE = { Cross: CROSS, 'First layer': LOWER, 'Second layer': MIDDLE };
  /* The goal of one step, begun from `state` (upright). home: pieces that have to be home, which are the layers before this
     one, the step's own piece, and whatever else its moves leave home. top: which top pieces have to face up. more: while a
     layer is built, having more of its pieces home than at the start is progress too, whichever they are. freed: an edge
     stuck in the middle layer has to come out to the top. */
  function goalFor(step, state) {
    var n = STAGES.indexOf(step.stage), goal = { below: [], home: [], top: 'any', more: null, freed: false };
    STAGES.slice(0, Math.min(n, 3)).forEach(function (s) { goal.below = goal.below.concat(OF_STAGE[s]); });
    if (n < 3) {
      var layer = OF_STAGE[step.stage], after = C.apply(state, step.moves.join(' '));
      goal.freed = step.title === 'Take out a wrong middle edge';
      goal.home = layer.filter(function (p) { return isHome(after, p) && (isHome(state, p) || step.pieces.indexOf(p) >= 0); });
      goal.more = { pieces: layer, than: count(state, layer) };
      return goal;
    }
    goal.top = n === 3 ? 'edges' : 'all';
    if (n >= 5) goal.home = goal.home.concat(TOP_CORNERS);
    if (n === 6) goal.home = goal.home.concat(TOP_EDGES);
    return goal;
  }
  function count(state, pieces) { return pieces.filter(function (p) { return isHome(state, p); }).length; }
  function reached(state, goal) {
    var s = C.upright(state);
    if (!home(s, goal.below)) return false;
    if (goal.more && count(s, goal.more.pieces) > goal.more.than) return true;
    if (!home(s, goal.home)) return false;
    if (goal.freed) return TOP_EDGES.some(function (p) { return pieceAt(s, p).indexOf('U') < 0; });
    return goal.top === 'any' || facesUp(s, goal.top === 'edges' ? TOP_EDGES : TOP_EDGES.concat(TOP_CORNERS));
  }

  /* ---------- look ahead ---------- */
  function randomMoves(n, random) {
    var out = [], faces = 'URFDLB'.split(''), last = '';
    while (out.length < n) { var f = pick(faces.filter(function (x) { return x !== last; }), random); out.push(new C.Move(f, 1 + below(3, random))); last = f; }
    return out;
  }
  /* A scrambled cube, a piece on one of the three sides in view, and turns that move it at least once. The answer and the
     options are places in words. */
  function lookAhead(turns, random) {
    var state = C.apply(C.solved(), randomMoves(25, random));
    var seen = shuffled(ALL.filter(function (p) { return /[UFR]/.test(slotOf(state, p)); }), random), piece = seen[0], moves;
    do { moves = randomMoves(turns, random); } while (!moves.some(function (m, k) {
      var before = C.apply(state, moves.slice(0, k));
      return Say.place(before, piece) !== Say.place(C.applyMove(before, m), piece);
    }));
    var answer = Say.place(C.apply(state, moves), piece), places = ALL.filter(function (p) { return p.length === piece.length; }).map(function (p) { return Say.place(C.solved(), p); });
    return { state: state, moves: moves, piece: piece, answer: answer, options: options(answer, places, random) };
  }
  function slotOf(state, piece) { return ALL.filter(function (p) { return p.length === piece.length && pieceAt(state, p) === piece; })[0]; }

  /* ---------- a round, by the World Cube Association (WCA) Regulations of April 1, 2026 ---------- */
  /* A3b3, A3b4: calls at 8 and 12 seconds. A4d1, A4d2: from 15.00 seconds 2 are added, and from 17.00 it does not count. */
  function inspection(ms) {
    return { call: ms >= 12000 ? '12 seconds' : (ms >= 8000 ? '8 seconds' : null), penalty: ms >= 17000 ? 'DNF' : (ms >= 15000 ? 2 : 0) };
  }
  var LONG = 600000;         /* from ten minutes on, times are in whole seconds (9f2) */
  /* one solve. 9f1: cut, not rounded, to hundredths. 10e3: one turn away adds 2 seconds. 10e4: more is not a solve. */
  function result(o) {
    var late = inspection(o.inspectionMs).penalty, extra = (late === 2 ? 2 : 0) + (o.end === 'one turn' ? 2 : 0);
    if (late === 'DNF' || o.end === 'not solved') return { ms: null, dnf: true, extra: 0 };
    var ms = o.ms + extra * 1000, unit = ms < LONG ? 10 : 1000;
    return { ms: Math.floor(ms / unit) * unit, dnf: false, extra: extra };
  }
  /* 9f8: the best and the worst go, and the other three are averaged. 9f9: one solve that did not finish is the worst; two
     and the average did not finish either. 9f1, 9f2: an average is rounded to the nearest, unlike a time. */
  function averageOf5(results) {
    var order = results.map(function (r, i) { return { i: i, ms: r.dnf ? Infinity : r.ms }; }).sort(function (a, b) { return a.ms === b.ms ? a.i - b.i : a.ms - b.ms; });
    var out = { ms: null, dnf: results.filter(function (r) { return r.dnf; }).length > 1, best: order[0].i, worst: order[4].i };
    if (out.dnf) return out;
    var sum = order[1].ms + order[2].ms + order[3].ms, unit = sum / 3 < LONG ? 10 : 1000;
    out.ms = Math.round(sum / 3 / unit) * unit;
    return out;
  }

  var API = {
    cases: cases, position: position, caseDone: caseDone, pickCase: pickCase, pickAny: pickAny, summary: summary, options: options, goalFor: goalFor, reached: reached,
    stickers: function (piece) { return HOMES[piece]; }, pieceAt: pieceAt, isHome: isHome, CROSS: CROSS, stagePieces: function (stage) { return OF_STAGE[stage] || null; }, lookAhead: lookAhead,
    inspection: inspection, result: result, averageOf5: averageOf5, daySeed: daySeed
  };
  if (node) module.exports = API; else root.Practice = API;
})(typeof window !== 'undefined' ? window : this);
