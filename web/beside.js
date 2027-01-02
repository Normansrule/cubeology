/* Solving beside the computer: the rules, with no page in sight. Which turn did you get wrong? Where in the solve is
   your cube? What is in a link to one moment? Where did the turns in your own solve go? tests/js/beside.test.js checks
   each on many cubes, and the last one on solves that were published with their stages marked. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var C = node ? require('./cube.js') : root.CubeEngine, S = node ? require('./stages.js') : root.CubeStages, SP = node ? require('./speed.js') : root.Speed;
  var FACES = C.FACES.split(''), CENTERS = [4, 13, 22, 31, 40, 49], SLOTS = C.CORNER_FACELETS.concat(C.EDGE_FACELETS);

  /* ---------- find my slip ---------- */
  function carry(state, perm) { var out = []; for (var i = 0; i < 54; i++) out[perm[i]] = state[i]; return out; }
  /* C.upright for many cubes: the turn of the whole cube it takes depends only on where the centers are */
  var TURNED = {};
  function upright(state) {
    var key = CENTERS.map(function (i) { return state[i]; }).join('');
    if (!TURNED[key]) {
      var up = C.upright(state.map(function (l, i) { return CENTERS.indexOf(i) >= 0 ? l : i; }));
      TURNED[key] = { up: up, from: up.map(function (v) { return typeof v === 'number' ? v : null; }) };
    }
    var t = TURNED[key];
    return t.from.map(function (i, at) { return i === null ? t.up[at] : state[i]; });
  }
  function same(a, b) { for (var i = 0; i < 54; i++) if (a[i] !== b[i]) return false; return true; }

  var FACE_TURNS = [];
  FACES.forEach(function (f) { [1, 2, 3].forEach(function (n) { FACE_TURNS.push(new C.Move(f, n)); }); });
  /* everything a hand might do when asked for `move`, the right thing left out; null is nothing at all */
  function instead(move) {
    var all = C.isFaceTurn(move) ? FACE_TURNS : FACE_TURNS.concat([1, 2, 3].map(function (n) { return new C.Move(move.base, n); }));
    return [null].concat(all.filter(function (m) { return m.base !== move.base || m.turns !== move.turns; }));
  }
  function kindOf(asked, did) {
    if (!did) return 'left out';
    if (did.base !== asked.base) return 'another side';
    if (did.turns === 2) return 'too far';
    return asked.turns === 2 ? 'not far enough' : 'other way';
  }

  /* When more than one mistake explains the cube, which to show first: the lower number. */
  function rankSlip(slip) { return slip.at; }

  /* Every single wrong turn that explains a cube. start: the state the solve began from; moves: the Moves asked for;
     done: how many the person thinks they have made; cube: what they are holding, yellow up and blue in front.
     [{at, asked, did, kind}], empty when no one wrong turn gives this cube. */
  function slips(start, moves, done, cube) {
    var rest = [], k, out = [], state = start, want = upright(cube);
    rest[done] = C.stickerPerm([]);
    for (k = done - 1; k >= 0; k--) { var q = C.stickerPerm([moves[k]]), after = rest[k + 1]; rest[k] = q.map(function (to) { return after[to]; }); }
    for (k = 0; k < done; k++) {
      instead(moves[k]).forEach(function (did) {
        var end = carry(did ? C.applyMove(state, did) : state, rest[k + 1]);
        if (same(upright(end), want)) out.push({ at: k, asked: moves[k], did: did, kind: kindOf(moves[k], did) });
      });
      state = C.applyMove(state, moves[k]);
    }
    return out.sort(function (a, b) { return API.rankSlip(a) - API.rankSlip(b) || a.at - b.at; });
  }

  /* The turn of the solve this cube is at, the nearest to `done` if there are several; -1 when it is nowhere on the way. */
  function placeOf(start, moves, done, cube) {
    var state = start, best = -1, want = upright(cube);
    for (var k = 0; k <= moves.length; k++) {
      if (same(upright(state), want) && (best < 0 || Math.abs(k - done) < Math.abs(best - done))) best = k;
      if (k < moves.length) state = C.applyMove(state, moves[k]);
    }
    return best;
  }

  /* ---------- a link to one moment ---------- */
  /* #watch/METHOD/TURN/START/SCRAMBLE and then AT.METHOD.TURNS for each time the person turned the cube themselves, with
     the method they interrupted. START is _
     for a solved cube or the 54 stickers. A prime is written - because ' does not survive every chat program. */
  var METHODS = ['lbl', 'speed', 'cfop', 'short'], MOST = 400, FORKS = 20;
  function pack(moves) { return moves.map(function (m) { return String(m).replace("'", '-'); }).join('') || '_'; }
  function unpack(text) {
    if (text === '_') return [];
    if (text.length > MOST * 2 || !/^([URFDLBMESxyzurfdlb][2-]?)+$/.test(text)) return null;
    var moves = C.parse(text.replace(/-/g, "'"));
    return moves.length <= MOST ? moves : null;
  }
  function link(o) {
    return '#' + ['watch', o.method, o.pos, C.isSolved(o.start) ? '_' : o.start.join(''), pack(o.scramble || [])]
      .concat((o.turned || []).map(function (t) { return t.at + '.' + t.method + '.' + pack(t.moves); })).join('/');
  }
  /* null for anything link() could not have written */
  function readLink(hash) {
    var p = String(hash).replace(/^#/, '').split('/');
    if (p[0] !== 'watch' || p.length < 5 || p.length > 5 + FORKS || METHODS.indexOf(p[1]) < 0 || !/^\d{1,4}$/.test(p[2])) return null;
    var start = p[3] === '_' ? C.solved() : p[3].split(''), scramble = unpack(p[4]), turned = [];
    if (p[3] !== '_' && (!/^[URFDLB]{54}$/.test(p[3]) || FACES.some(function (f) { return start.filter(function (s) { return s === f; }).length !== 9; }) ||
      CENTERS.map(function (i) { return start[i]; }).sort().join('') !== 'BDFLRU' || C.impossibleStickers(start).length)) return null;
    if (!scramble) return null;
    for (var k = 5; k < p.length; k++) {
      var m = /^(\d{1,4})\.([a-z]+)\.(.+)$/.exec(p[k]), moves = m && METHODS.indexOf(m[2]) >= 0 && unpack(m[3]);
      if (!moves || !moves.length) return null;
      turned.push({ at: Number(m[1]), method: m[2], moves: moves });
    }
    return { method: p[1], pos: Number(p[2]), start: start, scramble: scramble, turned: turned };
  }

  /* ---------- the stages of a solve, read from its turns ---------- */
  var OPPOSITE = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
  /* a piece is home when each of its stickers matches the center beside it */
  function homes(state) {
    return SLOTS.filter(function (slot) { return slot.every(function (i) { return state[i] === state[Math.floor(i / 9) * 9 + 4]; }); })
      .map(function (slot) { return slot.map(function (i) { return state[i]; }).join(''); });
  }
  function has(pieces, letters) { return pieces.some(function (p) { return p.length === letters.length && letters.split('').every(function (l) { return p.indexOf(l) >= 0; }); }); }
  /* how far a cube is with its cross on color c: 1 the cross, 2 to 5 that many pairs less one, 6 the last layer turned, 7 solved */
  function level(state, c) {
    var at = homes(state), sides = FACES.filter(function (f) { return f !== c && f !== OPPOSITE[c]; }), pairs = 0;
    if (!sides.every(function (s) { return has(at, c + s); })) return 0;
    sides.forEach(function (a, i) { sides.slice(i + 1).forEach(function (b) { if (OPPOSITE[a] !== b && has(at, a + b) && has(at, c + a + b)) pairs++; }); });
    if (pairs < 4) return 1 + pairs;
    if (C.isSolved(state)) return 7;
    for (var f = 0; f < 54; f += 9) if (state[f + 4] === OPPOSITE[c]) for (var k = f; k < f + 9; k++) if (state[k] !== OPPOSITE[c]) return 5;
    return 6;
  }
  var STAGES = ['', 'Cross', 'Pair 1', 'Pair 2', 'Pair 3', 'Pair 4', 'Orient the last layer', 'Permute the last layer'];
  /* turn the whole cube until color c is underneath */
  function under(state, c) {
    for (var k = 0, ways = ['', 'x2', 'x', "x'", 'z', "z'"]; k < 6; k++) { var s = C.apply(state, ways[k]); if (s[31] === c) return s; }
    return state;
  }

  /* turns for the Library's best way through a last layer, with turns that meet merged */
  function quickestEnd(state, lib) {
    var p = SP.lastLayer(state, lib);
    return p && C.length(C.simplify(C.parse((p.oll ? p.oll.moves : []).concat(p.pll ? p.pll.moves : [], p.end).join(' '))));
  }

  /* start: the scrambled cube; moves: the solve. lib: Speed.library(), for the last layer's comparison, or null.
     {solved, known, color, turns, stages: [{name, from, to, moves, turns, best, note}]}. `known` is false when the turns do
     not build a cross first, and then there are no stages to speak of. best is null where there is nothing fair to compare. */
  function doctor(start, moves, lib) {
    var states = [start], out = { solved: false, known: false, color: null, turns: C.length(moves), stages: [] };
    moves.forEach(function (m) { states.push(C.applyMove(states[states.length - 1], m)); });
    out.solved = C.isSolved(states[states.length - 1]);
    var best = null;
    FACES.forEach(function (c) {
      var first = [0], top = 0;
      states.forEach(function (s, k) { var l = level(s, c); while (top < l) first[++top] = k; });
      if (top >= 5 && (!best || first[5] < best.first[5] || first[5] === best.first[5] && first[1] < best.first[1])) best = { color: c, first: first };
    });
    if (!best || best.first[1] * 2 > moves.length) return out;
    out.known = true; out.color = best.color;
    var at = 0;
    for (var l = 1; l < best.first.length; l++) {
      var to = best.first[l], group = [l];
      while (l + 1 < best.first.length && best.first[l + 1] === to) group.push(++l);
      if (to === at) { group.forEach(function (g) { out.stages.push(stage([g], at, at)); }); continue; }
      out.stages.push(stage(group, at, to));
      at = to;
    }
    /* one turn of the top at the very end only lines it up, so the algorithm before it did the whole last layer */
    var n = out.stages.length, end = out.stages[n - 1], algorithm = out.stages[n - 2];
    if (n > 1 && end.levels.join() === '7' && algorithm.levels.join() === '6' && algorithm.turns && C.simplify(end.moves).length === 1 && end.turns === 1) {
      out.stages.splice(n - 2, 2, stage([6, 7], algorithm.from, end.to));
    }
    /* turns after the last stage that was reached: an unfinished solve */
    if (at < moves.length) out.stages.push({ name: 'After that', levels: [], from: at, to: moves.length, moves: moves.slice(at), turns: C.length(moves.slice(at)), best: null });
    return out;

    function stage(levels, from, to) {
      var did = moves.slice(from, to), now = under(states[from], best.color), b = null, first = levels[0], last = levels[levels.length - 1];
      if (levels.length === 1 && first === 1 && from === 0) b = S.crossDistance(now);
      else if (levels.length === 1 && first >= 2 && first <= 5 && to > from) { var can = SP.pairOptions(now); b = can.length ? can[0].turns : null; }
      else if (first === 6 && last === 7 && lib) b = quickestEnd(now, lib);
      return { name: names(levels), levels: levels, from: from, to: to, moves: did, turns: C.length(did), best: b };
    }
    function names(levels) {
      if (levels[0] === 1 && levels.length > 1) return 'Cross and ' + (levels.length === 2 ? 'the first pair' : levels.length - 1 + ' pairs');
      if (levels.length > 1 && levels[levels.length - 1] <= 5) return 'Pairs ' + (levels[0] - 1) + ' and ' + (levels[levels.length - 1] - 1);
      if (levels[0] === 6 && levels.length > 1) return 'Last layer, all at once';
      if (levels.length > 1) return levels[levels.length - 1] === 7 ? STAGES[levels[0]] + ', and the rest with it' : STAGES[levels[0]] + ', with the last layer turned';
      return STAGES[levels[0]];
    }
  }
  /* the best last layer there is in the Library, for the whole of it: {yours, best}, or null */
  function lastLayer(start, moves, result, lib) {
    var ll = result.stages.filter(function (s) { return s.levels.some(function (l) { return l >= 6; }); });
    if (!lib || !result.solved || !ll.length) return null;
    var from = Math.min.apply(null, ll.map(function (s) { return s.from; })), best = quickestEnd(under(C.apply(start, moves.slice(0, from)), result.color), lib);
    return best === null ? null : { yours: C.length(moves.slice(from)), best: best };
  }

  /* ---------- words for a voice ---------- */
  var WAY = { "'": ' prime', '′': ' prime', '’': ' prime', 2: ' two' };
  function speakable(text) {
    return String(text).replace(/(^|[\s(\[“])([URFDLBMESxyzurfdlb])([2'′’])(?=$|[\s,.:;)\]”])/g, function (_, before, face, way) { return before + face + WAY[way]; })
      .replace(/\b2[x×]2\b/g, 'two by two').replace(/\bCFOP\b/g, 'C F O P').replace(/\s+/g, ' ').trim();
  }

  var API = {
    slips: slips, rankSlip: rankSlip, placeOf: placeOf, upright: upright, link: link, readLink: readLink, doctor: doctor, lastLayer: lastLayer, level: level, under: under, speakable: speakable
  };
  if (node) module.exports = API; else root.Beside = API;
})(typeof window !== 'undefined' ? window : this);
