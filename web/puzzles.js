/* The Other sizes tab: a 2x2, 4x4, or 5x5 to turn and scramble, and the guides for them (the 2x2's beginner method
   and Ortega; reduction and parity for the 4x4 and 5x5). Every algorithm comes from tests/vectors/cube2.json,
   cube4.json, or trainer-algs.json, by reference, and tests/js/cube2.test.js and cube4.test.js check each one on
   nxn.js against what its card says. */
(function () {
  'use strict';
  var X = window.CubeNxN, BV = window.CubeBigViews, APP = window.CubeologyApp;
  if (!X || !BV || !APP) return;

  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var size = 2, undoList = [], turns = 0, player = null, playing = false;
  var view = new BV.NView($('big-canvas'), size, { onMoveDone: moveDone, onIdle: idle });
  view.reduced = reduced;
  function bodyColor() {
    var v = getComputedStyle(document.documentElement).getPropertyValue('--cube-body').trim();
    view.body = v || '#1d2127';
  }
  bodyColor();
  if (window.matchMedia) {
    var dark = window.matchMedia('(prefers-color-scheme: dark)');
    if (dark.addEventListener) dark.addEventListener('change', function () { bodyColor(); view.draw(); });
  }
  /* turn speed: Instant when the system asks for reduced motion, as on the 3x3 */
  if (reduced) $('big-speed').value = '0';
  function syncSpeed() { var v = Number($('big-speed').value); view.speed = v; view.reduced = v === 0; }
  $('big-speed').addEventListener('change', syncSpeed);
  syncSpeed();

  function setStatus(t) { $('big-status').textContent = t || ''; }
  function showSolved(solved) { $('big-solved').classList.toggle('on', solved); }
  function moveDone(m, tag) {
    showSolved(view.cube.isSolved(view.state));
    if (tag && tag.source === 'user') { turns++; $('big-count').textContent = String(turns); }
  }
  function idle() {
    var solved = view.cube.isSolved(view.state);
    showSolved(solved);
    $('big-state').textContent = 'The ' + size + 'x' + size + ' is ' + (solved ? 'solved.' : 'not solved.');
    if (playing) { if (player && player.pos < player.moves.length) stepForward(); else stopPlaying(); }
  }

  /* ---------- sizes and controls ---------- */
  var SIZES = [2, 4, 5];
  function padButton(container, move) {
    var m = /^(\d*)([URFDLBMESxyz])(w?)(.*)$/.exec(move), layers = m[1], base = m[2], wide = m[3] === 'w', suffix = m[4];
    var names = { U: 'top', D: 'bottom', R: 'right', L: 'left', F: 'front', B: 'back' };
    var what;
    if ('xyz'.indexOf(base) >= 0) what = 'the whole cube on ' + base;
    else if ('MES'.indexOf(base) >= 0) what = 'the middle slice ' + base;
    else if (wide) what = 'the ' + names[base] + ' ' + (layers || '2') + ' layers';
    else if (layers) what = 'layer ' + layers + ' from the ' + names[base];
    else what = 'the ' + names[base] + ' face';
    var how = suffix === "'" ? 'counterclockwise' : (suffix === '2' ? 'twice' : 'clockwise');
    var face = 'URFDLB'.indexOf(base) >= 0 ? base : 'other';
    var btn = h('button', { 'class': 'chip pad-btn f-' + face + (wide ? ' wide' : ''), type: 'button', 'aria-label': 'Turn ' + what + ' ' + how + ' (' + move + ')', text: move });
    btn.addEventListener('click', function () { userMoves(view.cube.parse(move)); });
    container.appendChild(btn);
  }
  function buildPads() {
    var pad = $('big-pad'), more = $('big-pad-more');
    clear(pad); clear(more);
    ['U', 'D', 'R', 'L', 'F', 'B'].forEach(function (f) { [f, f + "'", f + '2'].forEach(function (mv) { padButton(pad, mv); }); });
    var extra = [];
    if (size > 2) {
      ['Rw', 'Lw', 'Uw', 'Dw', 'Fw', 'Bw'].forEach(function (b) { extra.push(b); });
      ['2R', '2L', '2U', '2D', '2F', '2B'].forEach(function (b) { extra.push(b); });
    }
    if (size % 2 === 1 && size > 2) ['M', 'E', 'S'].forEach(function (b) { extra.push(b); });
    ['x', 'y', 'z'].forEach(function (b) { extra.push(b); });
    extra.forEach(function (b) { [b, b + "'", b + '2'].forEach(function (mv) { padButton(more, mv); }); });
    $('big-more-summary').textContent = size > 2 ? 'Wide turns, inner slices, and rotations' : 'Whole-cube rotations';
  }
  function setSize(n) {
    size = n;
    closePlayer();
    view.flush();
    view.setSize(n);
    undoList = []; turns = 0; $('big-count').textContent = '0';
    $('big-canvas').setAttribute('aria-label', 'A ' + n + 'x' + n + ' cube. Drag it, or focus it and use the arrow keys, to look around it.');
    buildPads();
    renderSets();
    renderGuide();
    view.draw();
    idle();
    setStatus('');
  }
  function renderSets() {
    var sets = $('size-sets');
    clear(sets);
    SIZES.forEach(function (n) {
      var b = h('button', { type: 'button', 'aria-pressed': n === size ? 'true' : 'false', text: n + 'x' + n });
      b.addEventListener('click', function () { setSize(n); });
      sets.appendChild(b);
    });
  }
  function userMoves(moves) {
    if (!moves.length) return;
    if (player) closePlayer('You turned the cube, so the algorithm was put away.');
    moves.forEach(function (m) { undoList.push(m); });
    view.play(moves, { source: 'user' });
  }
  function undo() {
    var m = undoList.pop();
    if (!m) { setStatus('Nothing to undo.'); return; }
    closePlayer();
    view.play([X.inverseMove(m)], { source: 'undo' });
  }
  function randomTurns(n) {
    var bases = ['U', 'D', 'R', 'L', 'F', 'B'];
    if (size > 2) bases = bases.concat(['Uw', 'Dw', 'Rw', 'Lw', 'Fw', 'Bw']);
    if (size === 5) bases = bases.concat(['2U', '2D', '2R', '2L', '2F', '2B']);
    var buf = new Uint32Array(n * 2), out = [], prevAxis = null;
    crypto.getRandomValues(buf);
    for (var i = 0; out.length < n; i++) {
      if (i >= buf.length) { crypto.getRandomValues(buf); i = 0; }
      var b = bases[buf[i] % bases.length], axis = 'UDRLFB'.indexOf(b.replace(/\d|w/g, '')) >> 1;
      if (axis === prevAxis) continue;
      prevAxis = axis;
      out.push(b + ['', "'", '2'][buf[(i + 1) % buf.length] % 3]);
    }
    return out.join(' ');
  }
  var SCRAMBLE_TURNS = { 2: 20, 4: 40, 5: 60 };
  $('big-scramble').addEventListener('click', function () {
    closePlayer();
    view.flush();
    var text = randomTurns(SCRAMBLE_TURNS[size]);
    undoList = []; turns = 0; $('big-count').textContent = '0';
    view.play(view.cube.parse(text), { source: 'scramble', fast: true });
    setStatus('Scrambled with ' + SCRAMBLE_TURNS[size] + ' random turns: ' + text + '.');
  });
  $('big-reset').addEventListener('click', function () {
    closePlayer(); view.flush(); view.setState(view.cube.solved());
    undoList = []; turns = 0; $('big-count').textContent = '0';
    setStatus('Back to solved.');
    idle();
  });
  $('big-undo').addEventListener('click', undo);
  $('big-view').addEventListener('click', function () { view.resetView(); });
  $('big-notation-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var r = view.cube.tryParse($('big-notation').value);
    if (r.error) { $('big-notation-error').textContent = 'Could not read that ' + r.error + '.'; return; }
    $('big-notation-error').textContent = '';
    if (!r.moves.length) { setStatus('Type some moves first, for example Rw U2 2R.'); return; }
    userMoves(r.moves);
    setStatus('Doing ' + plural(r.moves.length, 'turn', 'turns') + ': ' + X.format(r.moves) + '.');
  });
  function currentTab() { var t = document.querySelector('[role="tab"][aria-selected="true"]'); return t ? t.id.replace('tab-', '') : ''; }
  document.addEventListener('keydown', function (e) {
    if (currentTab() !== 'sizes' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    var letters = { u: 'U', r: 'R', f: 'F', d: 'D', l: 'L', b: 'B', x: 'x', y: 'y', z: 'z' };
    var base = letters[e.key.toLowerCase()];
    if (base && e.key.length === 1) { e.preventDefault(); userMoves(view.cube.parse(base + (e.shiftKey ? "'" : ''))); return; }
    if (e.key === 'Backspace') { e.preventDefault(); undo(); return; }
    if (e.key === ' ' && player && tag !== 'BUTTON' && tag !== 'SUMMARY') { e.preventDefault(); stopPlaying(); stepForward(); return; }
    if (t === $('big-canvas')) {
      var d = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
      if (d) { e.preventDefault(); view.spin(d[0], d[1]); }
    }
  });

  /* ---------- playing an algorithm on the cube ---------- */
  function showCase(alg, label) {
    var r = view.cube.tryParse(alg);
    if (r.error) return;
    view.flush(); view.queue.length = 0;
    view.setState(view.cube.after(X.inverse(r.moves)));
    undoList = []; turns = 0; $('big-count').textContent = '0';
    player = { moves: r.moves, pos: 0, label: label, alg: alg };
    $('big-player-title').textContent = label;
    var a = $('big-player-alg');
    clear(a);
    a.appendChild(APP.chips(alg));
    $('big-player').hidden = false;
    paintPlayer();
    setStatus('Set up: ' + label + '. Press Play or Next.');
    idle();
    $('big-canvas').focus();
    if ($('big-canvas').scrollIntoView && !reduced) $('big-canvas').scrollIntoView({ block: 'nearest' });
  }
  function paintPlayer() {
    if (!player) return;
    var n = player.moves.length;
    $('big-progress').textContent = player.pos + ' of ' + plural(n, 'move', 'moves') + ' done' + (player.pos < n ? ', next ' + String(player.moves[player.pos]) : '');
    $('big-back').disabled = player.pos === 0;
    $('big-next').disabled = player.pos >= n;
    $('big-play').disabled = player.pos >= n;
    $('big-play').textContent = playing ? 'Pause' : 'Play';
    $('big-play').setAttribute('aria-label', playing ? 'Pause' : 'Play the rest');
  }
  function stepForward() {
    if (!player || player.pos >= player.moves.length) { stopPlaying(); return; }
    var m = player.moves[player.pos++];
    view.play([m], { source: 'player' });
    paintPlayer();
  }
  function stepBack() {
    if (!player || player.pos === 0) return;
    stopPlaying();
    player.pos--;
    view.play([X.inverseMove(player.moves[player.pos])], { source: 'player' });
    paintPlayer();
  }
  function stopPlaying() { playing = false; paintPlayer(); }
  function closePlayer(message) { playing = false; player = null; $('big-player').hidden = true; if (message) setStatus(message); }
  $('big-next').addEventListener('click', function () { stopPlaying(); stepForward(); });
  $('big-back').addEventListener('click', stepBack);
  $('big-play').addEventListener('click', function () {
    if (playing) { stopPlaying(); return; }
    playing = true; paintPlayer();
    if (!view.busy()) stepForward();
  });
  $('big-close').addEventListener('click', function () { closePlayer(); });

  /* ---------- the guides ---------- */
  var vectors = null;
  function resolve(ref) {
    if (!vectors) return null;
    if (ref.trainer) {
      var t = vectors.trainer.algs.filter(function (a) { return a.alg === ref.trainer; })[0];
      return t ? { alg: t.alg, label: 'The trigger', note: 'From the trainer Cubeology grew from.' } : null;
    }
    if (ref.oll2) {
      var o = vectors.cube2.oll.filter(function (c) { return c.name === ref.oll2; })[0];
      return o ? { alg: o.alg, label: 'OLL: ' + o.name, mode: 'oll' } : null;
    }
    if (ref.pbl) {
      var p = vectors.cube2.pbl.filter(function (c) { return c.code === ref.pbl; })[0];
      if (!p) return null;
      /* a 2x2 has no centers to fix its colors; say so when an algorithm's case comes out upside down */
      var flipped = BV.caseState(2, p.alg)[X.cube(2).at(3, 0, 0)] !== 'D';
      return { alg: p.alg, label: p.name + ' (' + p.code + ')', mode: 'pbl', note: flipped ? 'This algorithm ends by turning the cube over, so its case is drawn with white on top; only each layer\u2019s pattern matters.' : '' };
    }
    if (ref.top) {
      var q = vectors.cube2.top_only.filter(function (c) { return c.name === ref.top; })[0];
      return q ? { alg: q.alg, label: q.name, mode: 'full', note: q.code === '1+4' ? 'One side of the top matches: two neighboring corners swap.' : 'No side of the top matches: two diagonal corners swap.' } : null;
    }
    if (ref.four) {
      var f = vectors.cube4.algs.filter(function (a) { return a.id === ref.four; })[0];
      return f ? { alg: f.alg, label: f.name, mode: 'full', note: ref.note } : null;
    }
    return null;
  }
  function card(r) {
    var c = h('article', { 'class': 'card' }), head = h('div', { 'class': 'card-head' });
    var st = BV.caseState(size, r.alg);
    if (st) {
      if (r.mode === 'pbl') {
        var pair = h('div', { 'class': 'diagram-pair' });
        pair.appendChild(BV.diagram(size, st, 'full', 'The case seen from above: the top layer', 'U'));
        pair.appendChild(BV.diagram(size, st, 'full', 'The case seen from below, front at the top: the bottom layer', 'D'));
        head.appendChild(pair);
      } else head.appendChild(BV.diagram(size, st, r.mode === 'oll' ? 'oll' : 'full', 'The case ' + r.label + ' solves, seen from above', 'U'));
    }
    var t = h('div', { 'class': 'card-title' }, [h('h3', { text: r.label })]);
    if (r.note) t.appendChild(h('p', { 'class': 'card-note', text: r.note }));
    head.appendChild(t);
    c.appendChild(head);
    c.appendChild(APP.chips(r.alg));
    var b = h('button', { 'class': 'show', type: 'button', text: 'Show on the ' + size + 'x' + size, 'aria-label': 'Show ' + r.label + ' on the ' + size + 'x' + size });
    b.addEventListener('click', function () { showCase(r.alg, r.label); });
    c.appendChild(b);
    return c;
  }
  function source(text, url, date) {
    var p = h('p', { 'class': 'hint' });
    p.appendChild(document.createTextNode(text + ' '));
    p.appendChild(h('code', { text: url }));
    p.appendChild(document.createTextNode(', retrieved ' + date + '.'));
    return p;
  }
  /* The 4x4 facts the guide states, computed by the engine as the page draws them. */
  function wingFacts() {
    var four = X.cube(4);
    return { slice: four.pieceCycles('2R', 'edge'), outer: four.pieceCycles('R', 'edge') };
  }
  /* "4 of the 24 edge pieces, in one cycle of 4, an odd rearrangement", from the cycle lengths the engine counts */
  function cycles(list) {
    var moved = list.reduce(function (a, b) { return a + b; }, 0), swaps = list.reduce(function (a, b) { return a + b - 1; }, 0);
    var words = ['no', 'one', 'two', 'three', 'four', 'five', 'six'], same = list.every(function (x) { return x === list[0]; });
    var how = same ? (words[list.length] || list.length) + ' cycle' + (list.length === 1 ? '' : 's') + ' of ' + list[0] : 'cycles of ' + list.join(', ');
    return moved + ' of the 24 edge pieces, in ' + how + ', ' + (swaps % 2 ? 'an odd' : 'an even') + ' rearrangement';
  }

  var GUIDE = {
    2: function () {
      var c2 = vectors.cube2;
      return {
        title: 'The 2x2: beginner and Ortega',
        intro: 'A 2x2 is a 3x3 with only its corners. Cubeology’s 2x2 engine moves exactly the 3x3 engine’s corner stickers, which its tests check turn by turn, and every algorithm below is checked on that engine against what its card says. With no centers, the pieces themselves decide which color goes where.',
        parts: [
          { head: 'Beginner, layer by layer', sections: [
            { title: 'The first layer', text: 'Pick a color for the bottom. Turn the top until a corner of that color sits above its place at the front right, then repeat the trigger until the corner drops in with its color facing down. Cubeology checks that this takes at most five tries from any twist and leaves the rest of the bottom layer in place. Place each new corner next to the ones already in, with matching side colors.', algs: [{ trainer: "R U R' U'" }] },
            { title: 'The top face', text: 'Make the top one color with Sune or Anti-Sune: turn the top, do one, and look again. From each of the seven top patterns it takes at most three tries.', algs: [{ oll2: 'Sune' }, { oll2: 'Anti-Sune' }] },
            { title: 'The top corners', text: 'Count the sides where the top layer’s two stickers match. One side: the T-perm. No side: the Y-perm. All four: turn the top and you are done. Turn the top so it matches the diagram before you start, and once more at the end. The PBL page notes that these change only the top layer.', algs: [{ top: 'T-perm' }, { top: 'Y-perm' }] }
          ] },
          { head: 'Ortega: one face, OLL, PBL', sections: [
            { title: 'One face', text: 'Make one face a single color, say white on the bottom. Unlike the beginner method, the side colors of that layer do not have to match yet. The Ortega page describes this step as done by sight, with no algorithm.' },
            { title: 'Orient the top (OLL)', text: 'Make the top face one color in one algorithm. There are seven top patterns, the same seven as a 3x3 whose edges already face up, and one algorithm each. Each of these also keeps the bottom layer, as the page says of the algorithms it leaves unmarked, so they serve the beginner method too.', algs: c2.oll.map(function (o) { return { oll2: o.name }; }) },
            { title: 'Permute both layers (PBL)', text: 'With both faces done, each layer is solved, has two neighboring corners to swap (one side matches), or two diagonal corners to swap (no side matches); Cubeology checks that nothing else can happen. That makes eight cases besides solved. Each card shows the top layer from above and the bottom layer from below, and carries the page’s code: how many sides match on the top layer, then on the bottom. Finish with a turn of the top or the bottom.', algs: c2.pbl.map(function (p) { return { pbl: p.code }; }) },
            { title: 'CLL (planned)', text: 'CLL solves the whole last layer of a 2x2 in one algorithm once the first layer is done. Its cases are planned: none is shown until each has an algorithm from a page Cubeology can open and check.' }
          ] }
        ],
        sources: [['OLL algorithms:', c2.sources.oll], ['PBL algorithms:', c2.sources.pbl], ['The Ortega method:', c2.sources.ortega]]
      };
    },
    4: function () {
      var f = wingFacts(), c4 = vectors.cube4;
      return {
        title: 'The 4x4: reduction and parity',
        intro: 'Reduction turns a 4x4 into a 3x3: build each center into one block of four, pair the edge pieces two by two, and then solve it with outer turns like a 3x3. The steps follow J Perm’s 4x4 tutorial (the Yau method); each algorithm is checked on Cubeology’s 4x4 engine against what the page says it does, and its card also says everything else it moves.',
        parts: [{ head: '', sections: [
          { title: 'Two opposite centers', text: 'Make one center first, say white: pair two of its pieces into a bar, make a second bar, and join them. Then make the center opposite it, fixing the first whenever a turn breaks it.' },
          { title: 'Three cross edges', text: 'Hold the first center on the left. Pair two matching edge pieces from the two middle slices and set the pair next to that center. Do this for three of its four edges, in the same color order as on a solved cube, without breaking either center.' },
          { title: 'The other four centers', text: 'Make the last four centers from bars as before, keeping the two finished centers and the three edges.' },
          { title: 'Pair the edges', text: 'Hold the three edges on the bottom with the gap at the front. Bring two matching edge pieces to the front left and front right. If they sit in different middle slices, join them, swap in an unpaired edge, and put the centers back. If they sit in the same slice, slice one toward the other, flip it with this algorithm, and put the centers back. Then finish the bottom edges and pair the rest the same way.', algs: [{ four: 'edge-flip', note: 'Flips the front-right edge pair in place, as the page says. It keeps every center, the bottom edges, and the other middle edges; it also moves top-layer pieces and the bottom front-right corner, none of them solved yet at this point.' }] },
          { title: 'Solve it like a 3x3', text: 'Turning only the outer layers, a reduced 4x4 acts exactly like a 3x3: Cubeology checks 500 random sequences against its 3x3 engine. Two things a 3x3 never shows can still turn up, because the inner slices were turned while pairing.' },
          { title: 'OLL parity', text: 'A single flipped edge pair, which no 3x3 can have. Do this once, then carry on with the last layer.', algs: [{ four: 'oll-parity', note: 'Flips the front top edge pair, as the page says, and leaves everything below the top layer and every center as it was. It also swaps the two front top corners (twisting them) and the left and right top edge pairs, which the last layer solves as usual.' }] },
          { title: 'PLL parity', text: 'Two pieces swapped in a way no 3x3 allows. Do this once; the result may still need an ordinary PLL, but it is now one a 3x3 can have.', algs: [{ four: 'pll-parity', note: 'Followed by U2, it swaps the front and back top edge pairs and nothing else.' }] },
          { title: 'Why parity happens', text: 'Cubeology\u2019s 4x4 engine counts the cycles: a quarter turn of an inner slice (2R) moves ' + cycles(f.slice) + ', while an outer quarter turn (R) moves ' + cycles(f.outer) + '. Only the inner slices can rearrange the edge pieces oddly, so after pairing, the edges read as a 3x3 can have a swap or a flip that no 3x3 turn makes. Those are the parity cases.' }
        ] }],
        sources: [['The method and its algorithms:', { url: c4.source, retrieved: c4.retrieved }]]
      };
    },
    5: function () {
      var c4 = vectors.cube4;
      return {
        title: 'The 5x5: reduction',
        intro: 'The 5x5 reduces the same way as the 4x4: centers of nine, edges of three pieces (two wings around a middle piece), then a 3x3. Its middle centers and middle edges move exactly as a 3x3’s do, which keeps the 3x3 stage free of parity.',
        parts: [{ head: '', sections: [
          { title: 'Centers', text: 'Each center has a middle piece, and the six middle pieces never change places relative to one another, as on a 3x3, so each center’s color is set from the start. Build each center of nine around its middle piece, a bar of three at a time, starting with two opposite centers as on the 4x4.' },
          { title: 'Edges', text: 'Pair the two wings of each edge with its middle piece, as on the 4x4. The flipping algorithm works the same way here: Cubeology checks on its 5x5 that it flips the front-right edge in place and keeps the centers, the bottom edges, and the other middle edges.', algs: [{ four: 'edge-flip', note: 'Checked on the 5x5 as on the 4x4: it flips the front-right edge in place and moves only top-layer pieces and the bottom front-right corner otherwise.' }] },
          { title: 'Solve it like a 3x3', text: 'Outer turns, and the middle slices M, E, and S, act on a reduced 5x5 exactly like a 3x3’s (500 random sequences checked). Its corners, middle edges, and middle centers always read as a 3x3 that a 3x3 can solve: Cubeology’s layer-by-layer solver finishes the 3x3 read from 120 random 5x5s. So once the edges are paired, the 3x3 stage never meets OLL or PLL parity.' },
          { title: 'The last two edges (planned)', text: c4.planned + ' Until then, the 4x4’s parity algorithms are not shown for the 5x5, since they were checked on the 4x4 only.' }
        ] }],
        sources: [['Edge pairing and the flipping algorithm:', { url: c4.source, retrieved: c4.retrieved }]]
      };
    }
  };
  function renderGuide() {
    var art = $('size-guide');
    clear(art);
    if (!vectors) { art.appendChild(h('p', { 'class': 'notice', text: 'The algorithm files (vectors/*.json) did not load. Open Cubeology from the website or with cubeology serve.' })); return; }
    var g = GUIDE[size]();
    art.appendChild(h('h2', { text: g.title }));
    art.appendChild(h('p', { 'class': 'lede', text: g.intro }));
    g.parts.forEach(function (part) {
      if (part.head) art.appendChild(h('h3', { 'class': 'group-head', text: part.head }));
      var ol = h('ol', { 'class': 'guide-steps' });
      part.sections.forEach(function (s) {
        var li = h('li', {}, [h('h3', { text: s.title }), h('p', { text: s.text })]);
        if (s.algs) {
          var grid = h('div', { 'class': 'grid' });
          s.algs.forEach(function (ref) { var r = resolve(ref); if (r) grid.appendChild(card(r)); });
          li.appendChild(grid);
        }
        ol.appendChild(li);
      });
      art.appendChild(ol);
    });
    g.sources.forEach(function (s) { art.appendChild(source(s[0], s[1].url, s[1].retrieved)); });
  }

  APP.vectorsReady.then(function (v) {
    vectors = v && v.cube2 && v.cube4 ? v : null;
    renderGuide();
  });
  document.addEventListener('cubeology:tab', function (e) { if (e.detail === 'sizes') { view.draw(); idle(); } });
  setSize(2);

  window.CubeologySizes = { view: view, setSize: setSize, showCase: showCase, resolve: resolve, guide: function () { return GUIDE[size](); } };
})();
