/* The speedcuber's solve: the whole cross at once, then whichever pair is quickest to place, four times, then one
   algorithm to turn the top one color and one to put its pieces home. A good cuber takes 55 to 60 turns this way
   (speedsolving.com wiki, CFOP method). The steps have the shape stages.js gives, so everything that plays or explains a
   solve takes both. The algorithms come from the Library's files (tests/vectors/oll.json and pll.json).
   tests/js/speed.test.js checks the solves and that every reason given is true of the cube in question. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var C = node ? require('./cube.js') : root.CubeEngine, S = node ? require('./stages.js') : root.CubeStages;

  var SLOTS = [
    { name: 'front right', corner: [1, -1, 1], edge: [1, 0, 1] },
    { name: 'front left', corner: [-1, -1, 1], edge: [-1, 0, 1] },
    { name: 'back left', corner: [-1, -1, -1], edge: [-1, 0, -1] },
    { name: 'back right', corner: [1, -1, -1], edge: [1, 0, -1] }
  ];
  var TOP = S.UEDGE.concat(S.UCORNER);
  var COLOR = { U: 'yellow', R: 'red', F: 'blue', D: 'white', L: 'orange', B: 'green' };
  var NUMBER = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

  function num(n) { return NUMBER[n] || String(n); }
  function turnsIn(n) { return n + (n === 1 ? ' turn' : ' turns'); }
  function list(words) { return words.length < 3 ? words.join(' and ') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }
  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function permOf(moves) { return C.stickerPerm(C.parse(moves.join(' '))); }
  /* the places of a piece's stickers when it is home */
  function stickers(p) {
    return C.STICKERS.reduce(function (out, s, i) { if (s.p[0] === p[0] && s.p[1] === p[1] && s.p[2] === p[2]) out.push(i); return out; }, []);
  }
  SLOTS.forEach(function (s) { s.at = stickers(s.corner).concat(stickers(s.edge)); });
  var CROSS_AT = S.CROSS_HOMES.map(stickers);
  function still(perm, at) { return at.every(function (i) { return perm[i] === i; }); }
  function home(cube, places) { return places.every(function (p) { return cube.pieceSolved(p); }); }
  function slotDone(cube, s) { return cube.pieceSolved(s.corner) && cube.pieceSolved(s.edge); }

  /* ---------- the pairs ---------- */
  /* A block is one to three turns that leave the cross as it was: a turn of the top, or a slot opened, the top turned,
     and the slot closed. They are found by trying every sequence. slots has a bit for each slot a block disturbs. */
  var BLOCKS = null;
  function blocks() {
    if (BLOCKS) return BLOCKS;
    var turns = [];
    'URFDLB'.split('').forEach(function (f) { ['', '2', "'"].forEach(function (t) { turns.push({ face: f, name: f + t, perm: permOf([f + t]) }); }); });
    BLOCKS = [];
    var seen = {};
    (function grow(moves, perm, last) {
      if (moves.length && CROSS_AT.every(function (at) { return still(perm, at); })) {
        /* D U D′ is only U the long way */
        if (seen[perm.join()]) return;
        seen[perm.join()] = true;
        BLOCKS.push({ moves: moves, perm: perm, slots: SLOTS.reduce(function (m, s, k) { return still(perm, s.at) ? m : m | 1 << k; }, 0) });
        return;
      }
      if (moves.length === 3) return;
      turns.forEach(function (t) {
        if (t.face !== last) grow(moves.concat(t.name), perm.map(function (i) { return t.perm[i]; }), t.face);
      });
    })([], C.STICKERS.map(function (_, i) { return i; }), '');
    return BLOCKS;
  }

  /* where the corner's and the edge's first stickers are now */
  function find(cube, places) {
    var at = stickers(places), want = at.map(function (i) { return Math.floor(i / 9); }), sizes = at.length === 3 ? C.CORNER_FACELETS : C.EDGE_FACELETS;
    var colors = want.map(function (f) { return cube.colorOf(f); });
    for (var k = 0; k < sizes.length; k++) {
      var slot = sizes[k], cols = slot.map(function (i) { return cube.s[i]; });
      if (colors.every(function (c) { return cols.indexOf(c) >= 0; })) return slot[cols.indexOf(colors[0])];
    }
    return -1;
  }

  /* The shortest way to place one pair from blocks that leave the finished slots alone. The corner's place and the edge's
     are all that matter, so every position is looked at, nearest first. The blocks used, in order, or null. */
  function place(cube, slot, open) {
    var corner = stickers(slot.corner)[0], edge = stickers(slot.edge)[0], goal = corner * 54 + edge;
    var c0 = find(cube, slot.corner), e0 = find(cube, slot.edge);
    if (c0 < 0 || e0 < 0) return null;
    var usable = blocks().filter(function (b) { return !(b.slots & ~open); }), cost = {}, from = {}, rows = [];
    /* a place, and whether the top has just been turned: turning it again would only merge */
    function reach(key, n, before, block) {
      if (cost[key] <= n) return;
      cost[key] = n; from[key] = block && { key: before, block: block };
      (rows[n] = rows[n] || []).push(key);
    }
    reach((c0 * 54 + e0) * 2, 0);
    for (var n = 0; n < rows.length; n++) {
      for (var r = 0; rows[n] && r < rows[n].length; r++) {
        var key = rows[n][r], at = key >> 1, c = Math.floor(at / 54), e = at % 54;
        if (cost[key] !== n) continue;
        if (at === goal) {
          var way = [];
          for (var k = key; from[k]; k = from[k].key) way.unshift(from[k].block);
          return way;
        }
        usable.forEach(function (b) {
          var top = b.moves.length === 1;
          if (top && key & 1) return;
          reach((b.perm[c] * 54 + b.perm[e]) * 2 + (top ? 1 : 0), n + b.moves.length, key, b);
        });
      }
    }
    return null;
  }
  function tidy(moves) { return C.simplify(C.parse(moves.join(' '))).map(String); }
  function movesOf(way) { return tidy(way.reduce(function (a, b) { return a.concat(b.moves); }, [])); }

  /* What makes one pair a better choice than another: the lower, the sooner it is placed. */
  function pairCost(moves) { return moves.length; }

  function cubeOf(state) {
    var cube = S.fromState(state);
    if (cube) cube.colorOf = function (face) { return cube.s[face * 9 + 4]; };
    return cube;
  }
  function options(cube) {
    var open = SLOTS.reduce(function (m, s, k) { return slotDone(cube, s) ? m : m | 1 << k; }, 0), out = [];
    SLOTS.forEach(function (s, k) {
      if (!(open >> k & 1)) return;
      var way = place(cube, s, open);
      if (!way) return;
      var moves = movesOf(way);
      out.push({ slot: s, moves: moves, turns: moves.length, way: way, order: k });
    });
    out.missing = SLOTS.filter(function (s, k) { return open >> k & 1; }).length - out.length;
    return out.sort(function (a, b) { return API.pairCost(a.moves) - API.pairCost(b.moves) || a.order - b.order; });
  }
  /* one for each pair still to place, the best first */
  function pairOptions(state) { return options(cubeOf(state)); }

  /* ---------- the last layer ---------- */
  function library(oll, pll) {
    function read(c) {
      /* a first turn of the whole cube, or of the top, only aims the algorithm, and the solver aims it itself */
      var m = C.parse(c.alg);
      while (m.length && (m[0].base === 'y' || m[0].base === 'U')) m.shift();
      return { name: c.name, number: c.number || null, moves: m.map(String), perm: C.stickerPerm(m), turns: C.length(m) };
    }
    return { oll: oll.map(read), pll: pll.map(read) };
  }
  function moved(s, perm) { var out = []; for (var i = 0; i < 54; i++) out[perm[i]] = s[i]; return out; }
  function oneColorTop(s) { for (var i = 0; i < 9; i++) if (s[i] !== s[4]) return false; return true; }
  function allHome(s) { for (var i = 0; i < 54; i++) if (s[i] !== s[Math.floor(i / 9) * 9 + 4]) return false; return true; }
  var AIMS = [[], ['U'], ['U2'], ["U'"]].map(function (m) { return { moves: m, perm: permOf(m) }; });
  function lastLayer(state, lib) {
    var cube = cubeOf(state);
    if (!cube || !home(cube, S.CROSS_HOMES) || !SLOTS.every(function (s) { return slotDone(cube, s); })) return null;
    var best = null;
    function finish(s, oll, spent) {
      AIMS.forEach(function (z) {
        if (allHome(moved(s, z.perm))) keep(spent + z.moves.length, { oll: oll, pll: null, end: z.moves });
      });
      AIMS.forEach(function (a) {
        var aimed = moved(s, a.perm);
        lib.pll.forEach(function (p) {
          var done = moved(aimed, p.perm), cost = spent + a.moves.length + p.turns;
          AIMS.forEach(function (z) {
            if (allHome(moved(done, z.perm))) keep(cost + z.moves.length, { oll: oll, pll: used(a, p), end: z.moves });
          });
        });
      });
    }
    function used(a, c) { return { name: c.name, number: c.number, moves: a.moves.concat(c.moves), aim: a.moves, alg: c }; }
    function keep(cost, plan) { if (!best || cost < best.cost) { best = plan; best.cost = cost; } }
    if (oneColorTop(cube.s)) finish(cube.s, null, 0);
    else AIMS.forEach(function (a) {
      var aimed = moved(cube.s, a.perm);
      lib.oll.forEach(function (o) {
        var s = moved(aimed, o.perm);
        if (oneColorTop(s)) finish(s, used(a, o), a.moves.length + o.turns);
      });
    });
    return best;
  }

  /* ---------- the whole solve, with a reason for every step ---------- */
  /* what one block does to the pair, read off the cube before and after it */
  function blockSays(before, after, slot, block) {
    var name = block.moves.join(' '), up = [];
    if (slotDone(after, slot)) return name + ' drops the pair into its slot';
    ['corner', 'edge'].forEach(function (what) { if (before.home(slot[what]).p[1] < 1 && after.home(slot[what]).p[1] === 1) up.push(what); });
    return name + (up.length ? ' lifts the ' + up.join(' and the ') + ' out to the top' : ' moves the two closer to lining up');
  }

  function solve(state, lib) {
    var out = { ok: false, failedAt: null, steps: [], moves: [], method: 'speed' }, cube = cubeOf(state);
    if (!cube) { out.failedAt = 'centers'; return out; }
    if (!lib) { out.failedAt = 'library'; return out; }
    var centers = [4, 13, 22, 31, 40, 49].map(function (i) { return state[i]; }), usual = centers.slice().sort().join('') === 'BDFLRU';
    function letters(p) { return stickers(p).map(function (i) { return centers[Math.floor(i / 9)]; }); }
    function pieceName(p) { return letters(p).sort().join(''); }
    /* "red, white and blue"; on a cube with other colors, the place it belongs instead */
    function colors(p) { return list(letters(p).sort(function (a, b) { return 'UDRLFB'.indexOf(a) - 'UDRLFB'.indexOf(b); }).map(function (l) { return COLOR[l]; })); }
    var bottom = usual ? COLOR[centers[3]] : 'bottom', top = usual ? COLOR[centers[0]] : 'one color';
    function step(stage, title, head, say, why, moves, places, extra) {
      moves = tidy(moves);
      if (!moves.length) return;
      cube.apply(moves);
      state = C.apply(state, moves.join(' '));
      var s = { stage: stage, title: title, why: why, moves: moves, pieces: places.map(pieceName), head: head, say: say };
      Object.keys(extra || {}).forEach(function (k) { s[k] = extra[k]; });
      out.steps.push(s);
      out.moves = out.moves.concat(moves);
    }

    var cross = S.crossBest(state, 1)[0], counts = S.crossCounts(), far = 0, all = 0;
    if (!cross) { out.failedAt = 'Cross'; return out; }
    counts.forEach(function (n, d) { all += n; if (d >= cross.length) far += n; });
    step('Cross', 'The whole cross', 'Solve the whole ' + bottom + ' cross at once',
      'All four ' + bottom + ' edges at once, in ' + turnsIn(cross.length) + '. No shorter way exists.',
      'A speedcuber plans the whole cross before the first turn instead of placing its edges one at a time. The four edges can be in ' +
      group(all) + ' positions, and ' + group(far) + ' of them are this far from a cross or farther. None needs more than ' + (counts.length - 1) +
      ' turns. An edge often moves away on the way to placing another, so watch where each one ends up.', cross, S.CROSS_HOMES);

    for (var n = 1; ; n++) {
      var can = options(cube);
      if (can.missing) { out.failedAt = 'First two layers'; return out; }
      if (!can.length) break;
      var pick = can[0], slot = pick.slot, rest = can.slice(1).map(function (o) { return o.turns; });
      var up = [cube.home(slot.corner).p[1] === 1, cube.home(slot.edge).p[1] === 1], work = cubeOf(state), told = [];
      pick.way.forEach(function (b) {
        var before = work.clone();
        work.apply(b.moves);
        if (b.moves.length > 1) told.push(blockSays(before, work, slot, b));
      });
      var which = usual ? 'the ' + colors(slot.corner) + ' pair' : 'the ' + slot.name + ' pair';
      step('First two layers', 'Pair ' + n + ': the ' + slot.name + ' slot', 'Place ' + which,
        (!rest.length ? 'Only ' + which + ' is left' : (Math.min.apply(null, rest) > pick.turns ? which.charAt(0).toUpperCase() + which.slice(1) + ' is the quickest to place' : 'No pair is quicker to place than ' + which)) + ': ' + turnsIn(pick.turns) + '. ' +
        (told.length > 1 ? 'The last three join the corner to its edge and close the slot over both.' : 'The corner and its edge go into their slot together.'),
        (rest.length > 1 ? 'The others would take ' + list(rest) + ' turns now. ' : (rest.length ? 'The other one would take ' + turnsIn(rest[0]) + ' now. ' : '')) +
        (up[0] && up[1] ? 'Both the corner and the edge are on top. ' : (up[0] ? 'The corner is on top and the edge is down in a slot. ' :
          (up[1] ? 'The edge is on top and the corner is down in a slot. ' : 'The corner and the edge are both down in slots. '))) +
        told.join('. Then ') + '. A turn of the top in between only aims the next part, and turns that meet are merged. Each part opens a slot and closes ' +
        'it again, so the cross and the finished pairs come back every time.', pick.moves, [slot.corner, slot.edge], { others: rest });
      if (!slotDone(cube, slot)) { out.failedAt = 'First two layers'; return out; }
    }

    var last = lastLayer(state, lib);
    if (!last) { out.failedAt = 'Last layer'; return out; }
    if (last.oll) {
      var facing = TOP.filter(function (p) { return cube.sticker(p, 2) === 2; }).length;
      step('Orient the last layer', 'Orient the last layer (OLL): ' + last.oll.name, usual ? 'Turn the whole top ' + top : 'Turn the top one color',
        'This is the case called ' + last.oll.name + '. One algorithm turns the whole top ' + top + '.',
        'Orienting the last layer (OLL) turns every top piece the right way up and does not mind where the pieces sit. Of the eight pieces round the ' +
        'top, ' + num(facing) + (facing === 1 ? ' faces' : ' face') + ' up now. A cuber knows the case by that pattern: number ' + last.oll.number + ' of ' + lib.oll.length + ', ' + last.oll.name + ', ' +
        last.oll.alg.moves.join(' ') + '. ' + (last.oll.aim.length ? last.oll.aim[0] + ' first aims it. ' : '') + 'It is in the Library to practice.', last.oll.moves, TOP, { oll: last.oll.name });
    }
    if (last.pll) {
      var a = last.pll.alg;
      var change = function (places) { return places.filter(function (p) { var at = stickers(p); return at.indexOf(a.perm[at[0]]) < 0; }).length; };
      var cn = change(S.UCORNER), en = change(S.UEDGE), what = [cn ? num(cn) + ' corners' : '', en ? num(en) + ' edges' : ''].filter(Boolean).join(' and ');
      step('Permute the last layer', 'Permute the last layer (PLL): the ' + a.name + '-perm', 'Send every top piece home',
        'This is the ' + a.name + ' case. One algorithm moves ' + what + ' and puts every top piece home.',
        'Permuting the last layer (PLL) moves the top pieces to their places and keeps them the right way up. A cuber knows the ' + lib.pll.length + ' cases by the colors ' +
        'round the sides of the top. The ' + a.name + '-perm, ' + a.moves.join(' ') + ', makes ' + what + ' change places and nothing else. ' +
        (last.pll.aim.length ? last.pll.aim[0] + ' first aims it. ' : '') + (last.end.length ? last.end[0] + ' at the end lines the top up with the sides. ' : '') +
        'It is in the Library to practice.', last.pll.moves.concat(last.end), TOP, { pll: a.name });
    } else {
      step('Permute the last layer', 'Turn the top home', 'Turn the top home',
        'Every top piece is already in the right order, so one turn of the top finishes the cube.',
        'Cubers call this a skip: there is a case to look for here, and this time there is nothing to do but line the top up.', last.end, TOP);
    }
    out.ok = cube.isSolved();
    if (!out.ok) out.failedAt = 'Last layer';
    return out;
  }

  var API = { SLOTS: SLOTS, blocks: blocks, pairOptions: pairOptions, pairCost: pairCost, library: library, lastLayer: lastLayer, solve: solve };
  if (node) module.exports = API; else root.Speed = API;
})(typeof window !== 'undefined' ? window : this);
