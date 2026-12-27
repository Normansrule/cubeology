/* The permutations lesson, made interactive (docs/lessons/permutations.md is its plan). Every number shown comes from
   cube-core through the engine; the page only arranges and draws. The counting you can watch (repeating a sequence on
   the net, sliding the 15 puzzle, shuffling a deck) uses the page's own sticker engine and the engine's permutations,
   and the engine's computed answer is shown beside it. */
(function () {
  'use strict';
  var C = window.CubeEngine, V = window.CubeViews, B = window.CubeBackend;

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
  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function needEngine(out) {
    clear(out);
    out.appendChild(h('p', { 'class': 'needs', text: 'This number comes from Cubeology’s engine, which is not loaded in this copy of the site.' }));
  }
  function ask(question, input, out, then) {
    B.ready.then(function () {
      if (B.state.mode === 'none') { needEngine(out); return; }
      B.ask(question, input).then(function (a) {
        if (!a.ok) { clear(out); out.appendChild(h('p', { 'class': 'error', text: a.error })); return; }
        then(a);
      });
    });
  }
  function section(id, title, paragraphs) {
    var s = h('section', { 'class': 'lesson-part', id: 'part-' + id, 'aria-labelledby': 'part-' + id + '-h' });
    s.appendChild(h('h2', { id: 'part-' + id + '-h', text: title }));
    paragraphs.forEach(function (p) { s.appendChild(h('p', { text: p })); });
    $('lesson').appendChild(s);
    return s;
  }
  function field(label, id, value, attrs) {
    var wrap = h('div', { 'class': 'field' });
    wrap.appendChild(h('label', { 'for': id, text: label }));
    var input = h('input', Object.assign({ id: id, value: value, spellcheck: 'false', autocomplete: 'off' }, attrs || {}));
    wrap.appendChild(input);
    return { wrap: wrap, input: input };
  }
  function button(text, onClick, attrs) {
    var b = h('button', Object.assign({ type: 'button', text: text }, attrs || {}));
    b.addEventListener('click', onClick);
    return b;
  }

  /* ---------- 1 and 2: a sequence as cycles, and its order ---------- */
  var cyc = section('cycles', 'A move is a rearrangement, and it moves things in loops', [
    'Type a sequence and Cubeology draws where it sends each piece. However long the sequence, what it does breaks into ' +
    'separate loops, called cycles. Arrows show each loop; a ring marks a piece that stays in place but comes back ' +
    'twisted or flipped.'
  ]);
  var seqField = field('Sequence', 'lesson-seq', 'R U');
  cyc.appendChild(seqField.wrap);
  var presets = h('div', { 'class': 'presets', role: 'group', 'aria-label': 'Examples' });
  ['R', "R U R' U'", 'R U', "R U2 D' B D'", "[R' D' R, U]"].forEach(function (p) {
    presets.appendChild(button(p, function () { seqField.input.value = p; showCycles(); }));
  });
  cyc.appendChild(presets);
  var drawChoice = h('div', { 'class': 'radios', role: 'radiogroup', 'aria-label': 'Draw the cycles of' });
  [['pieces', 'Pieces (corners and edges)'], ['stickers', 'Every sticker']].forEach(function (o, i) {
    var id = 'draw-' + o[0];
    var r = h('input', { type: 'radio', name: 'draw-kind', id: id, value: o[0] });
    if (i === 0) r.checked = true;
    r.addEventListener('change', showCycles);
    drawChoice.appendChild(h('span', {}, [r, h('label', { 'for': id, text: o[1] })]));
  });
  cyc.appendChild(drawChoice);
  var cycFigure = h('div', { 'class': 'lesson-figure' });
  var cycSvg = V.svgEl('svg', { id: 'lesson-net', 'class': 'net', role: 'img', 'aria-label': 'The cube unfolded, with the cycles drawn as arrows' });
  cycFigure.appendChild(cycSvg);
  cyc.appendChild(cycFigure);
  var lessonNet = new V.Net(cycSvg, { size: 22 });
  /* the same loops one piece at a time, on the player the lessons use */
  var hops = null;
  var hopBack = button('Back', function () { hops.player.back(); }, { 'aria-label': 'Back one piece' });
  var hopPlay = button('Step round the loops', function () {
    if (hops.player.playing) hops.player.pause();
    else if (hops.player.pos >= hops.timeline.length) hops.player.start();
    else hops.player.play();
  }, { 'class': 'primary' });
  var hopNext = button('Next', function () { hops.player.next(); }, { 'aria-label': 'Next piece' });
  var hopRow = h('div', { 'class': 'cycle-player', role: 'group', 'aria-label': 'Step round the loops' }, [hopBack, hopPlay, hopNext]);
  var hopSay = h('p', { 'class': 'cycle-say', id: 'cycle-say', 'aria-live': 'polite' });
  hopRow.hidden = true;
  cyc.appendChild(hopRow);
  cyc.appendChild(hopSay);
  /* loops: [{cycle, names, what, change}], in the engine's order; change is how a piece comes home, or '' */
  function setHops(loops) {
    if (hops) hops.player.dispose();
    hops = null;
    hopSay.textContent = '';
    hopRow.hidden = !loops.length;
    if (!loops.length) return;
    var segments = [];
    loops.forEach(function (l, i) {
      l.names.forEach(function (name, k) {
        var next = l.names[(k + 1) % l.names.length], first = k === l.names.length - 1;
        segments.push({
          id: i + '-' + k, kind: 'line', moves: [], ms: 1500, cycle: l.cycle, hop: k,
          why: 'Loop ' + (i + 1) + ' of ' + loops.length + ', piece ' + (k + 1) + ' of ' + l.names.length + '. The ' + l.what + ' at ' + name +
            (l.names.length === 1 ? ' stays there and comes back ' + l.change + '.' : ' goes to ' + next + (first ? ', which closes the loop' + (l.change ? ', and once round it has come back ' + l.change : '') : '') + '.')
        });
      });
    });
    var timeline = window.Timeline.build(C.solved(), [{ id: 'all', kind: 'line', moves: [], ms: 200, why: '' }].concat(segments));
    hops = { timeline: timeline, player: null };
    hops.player = window.Timeline.player(timeline, { view: { hold: function () {}, crossfade: function () {} }, onChange: function (p) {
      var end = p.pos >= timeline.length, seg = timeline.segmentAt(p.pos);
      hopPlay.textContent = p.playing ? 'Pause' : (p.pos === 0 ? 'Step round the loops' : (end ? 'Start again' : 'Play'));
      hopBack.disabled = p.pos === 0; hopNext.disabled = end;
      if (hopSay.textContent !== (end ? 'That is every loop.' : seg.why)) hopSay.textContent = end ? 'That is every loop.' : seg.why;
      lessonNet.pointAt(end ? null : seg.cycle || null, seg.hop);
      lessonNet.light(end || !seg.cycle ? null : [seg.cycle.stickers[seg.hop]]);
    } });
    hopBack.disabled = true; hopNext.disabled = false; hopPlay.textContent = 'Step round the loops';
    lessonNet.light(null);
  }
  document.addEventListener('cubeology:tab', function () { if (hops && hops.player.playing) hops.player.pause(); });
  var cycOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  cyc.appendChild(cycOut);

  var orderPart = section('order', 'Order: why repeating always comes home', [
    'Repeat any sequence enough times and the cube is solved again. The number of repeats is the sequence’s order: ' +
    'the least common multiple of its cycle lengths, since every loop has to come round at the same moment. Guess ' +
    'first, then count the repeats on the net above.'
  ]);
  var guess = field('Your guess', 'lesson-guess', '', { inputmode: 'numeric' });
  orderPart.appendChild(guess.wrap);
  var repeats = 0, repState = C.solved();
  var counter = h('p', { 'class': 'counter', 'aria-live': 'polite', text: 'Repeats so far: 0' });
  var orderOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  orderPart.appendChild(h('div', { 'class': 'row' }, [
    button('Do it once', function () { repeat(1); }),
    button('Repeat until it comes home', function () { repeat(100000); }),
    button('Start over', function () { repeats = 0; repState = C.solved(); lessonNet.update(repState); counter.textContent = 'Repeats so far: 0'; })
  ]));
  orderPart.appendChild(counter);
  orderPart.appendChild(orderOut);
  var lastOrder = null;

  function seqMoves() {
    var r = C.tryParse(seqField.input.value);
    return r.error ? null : r.moves;
  }
  function repeat(limit) {
    var m = seqMoves();
    if (!m || !m.length) { counter.textContent = 'Type a sequence first.'; return; }
    var n = 0;
    do { repState = C.apply(repState, m); repeats++; n++; } while (n < limit && !C.isSolved(repState));
    lessonNet.update(repState);
    var home = C.isSolved(repState);
    counter.textContent = 'Repeats so far: ' + group(repeats) + (home ? '. The cube is home.' : '.');
    clear(orderOut);
    if (home && lastOrder !== null) {
      var g = parseInt(guess.input.value, 10);
      var verdict = isNaN(g) ? '' : (g === lastOrder ? ' Your guess was right.' : ' You guessed ' + group(g) + '.');
      orderOut.appendChild(h('p', { text: 'The engine computed the order as ' + group(lastOrder) + ', and counting the repeats here ' +
        (repeats % lastOrder === 0 ? 'agrees.' : 'came home at ' + group(repeats) + '.') + verdict }));
    }
  }

  function showCycles() {
    var m = seqMoves();
    repeats = 0; repState = C.solved(); lessonNet.update(repState); counter.textContent = 'Repeats so far: 0';
    clear(orderOut);
    setHops([]);
    if (!m || !m.length) lessonNet.showCycles([]);
    if (m && !m.length) {
      clear(cycOut);
      cycOut.appendChild(h('p', { 'class': 'error', text: seqField.input.value.trim() ? 'That sequence does nothing: its turns cancel out.' : 'Type a sequence first, for example R U.' }));
      return;
    }
    if (!m) { clear(cycOut); cycOut.appendChild(h('p', { 'class': 'error', text: 'Could not read that sequence ' + C.tryParse(seqField.input.value).error + '.' })); return; }
    var kind = document.querySelector('input[name="draw-kind"]:checked').value;
    ask('analyze', { moves: seqField.input.value }, cycOut, function (a) {
      lastOrder = a.order;
      clear(cycOut);
      var cycles = [];
      var lines = [], loops = [];
      if (kind === 'pieces' && a.pieces) {
        a.pieces.corners.forEach(function (c) {
          cycles.push({ kind: 'corner', stickers: c.positions.map(function (p) { return C.CORNER_FACELETS[p][0]; }) });
          loops.push({ cycle: cycles[cycles.length - 1], names: c.names, what: 'corner', change: c.turn ? 'twisted' : '' });
        });
        a.pieces.edges.forEach(function (c) {
          cycles.push({ kind: 'edge', stickers: c.positions.map(function (p) { return C.EDGE_FACELETS[p][0]; }) });
          loops.push({ cycle: cycles[cycles.length - 1], names: c.names, what: 'edge', change: c.turn ? 'flipped' : '' });
        });
        function describe(list, what, change) {
          list.forEach(function (c) {
            lines.push(c.positions.length === 1 ? 'The ' + c.names[0] + ' ' + what + ' stays put but comes back ' + change + '.' :
              'A ' + c.positions.length + '-cycle of ' + what + 's: ' + c.names.join(' → ') + ' → ' + c.names[0] +
              (c.turn ? ', coming back ' + change : '') + '.');
          });
        }
        describe(a.pieces.corners, 'corner', 'twisted');
        describe(a.pieces.edges, 'edge', 'flipped');
        if (!lines.length) lines.push('No corner or edge moves.');
      } else {
        a.sticker_cycles.forEach(function (c) { cycles.push({ kind: 'sticker', stickers: c }); });
        var moved = a.sticker_cycles.reduce(function (s, c) { return s + c.length; }, 0);
        var lens = {};
        a.sticker_cycles.forEach(function (c) { lens[c.length] = (lens[c.length] || 0) + 1; });
        lines.push(moved + ' of the 54 stickers move, in ' + Object.keys(lens).map(function (L) { return lens[L] + ' loop' + (lens[L] === 1 ? '' : 's') + ' of ' + L; }).join(', ') + '.');
        if (kind === 'pieces') lines.push('Slices, wide turns, and rotations move centers, so this sequence is drawn as stickers.');
      }
      lessonNet.showCycles(cycles);
      setHops(loops);
      cycOut.appendChild(h('p', { 'class': 'big-number', text: 'Order ' + group(a.order) }));
      lines.forEach(function (l) { cycOut.appendChild(h('p', { text: l })); });
    });
  }
  seqField.input.addEventListener('change', showCycles);
  cyc.appendChild(button('Show the cycles', showCycles, { 'class': 'primary' }));

  /* ---------- 3: parity ---------- */
  var par = section('parity', 'Parity: why some cubes cannot be solved', [
    'Every rearrangement is even or odd: it can be built from an even or an odd number of swaps, never both. A quarter ' +
    'turn moves one loop of four corners and one loop of four edges, three swaps each, so it changes the parity of the ' +
    'corners and of the edges together. On a real cube the two always match. A cube with exactly two edges swapped ' +
    'breaks that, and no sequence of turns can fix it.'
  ]);
  var parOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  par.appendChild(button('Swap two edges and ask the engine', function () {
    var s = C.solved(), e0 = C.EDGE_FACELETS[0], e1 = C.EDGE_FACELETS[1];
    var a0 = s[e0[0]], a1 = s[e0[1]];
    s[e0[0]] = s[e1[0]]; s[e0[1]] = s[e1[1]]; s[e1[0]] = a0; s[e1[1]] = a1;
    ask('check', { facelets: s.join('') }, parOut, function (a) {
      clear(parOut);
      parOut.appendChild(h('p', { 'class': 'big-number', text: a.solvable ? 'Solvable' : 'Not solvable (' + a.rule + ')' }));
      parOut.appendChild(h('p', { text: a.reason }));
    });
  }));
  par.appendChild(parOut);
  par.appendChild(h('p', { text: 'Try it on a cube of your own in Enter your cube: the checker names the rule a pattern breaks.' }));

  /* ---------- 4: commutators ---------- */
  var com = section('commutators', 'Commutators: how cubers invent algorithms', [
    'If A and B are sequences, the commutator [A, B] does A, then B, then A undone, then B undone. When A and B ' +
    'overlap in only a piece or two, nearly everything cancels, and what is left is a small, useful change.'
  ]);
  var fa = field('A', 'lesson-a', "R' D' R"), fb = field('B', 'lesson-b', 'U');
  com.appendChild(h('div', { 'class': 'row' }, [fa.wrap, fb.wrap]));
  var comOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  com.appendChild(button('Build [A, B]', function () {
    var text = '[' + fa.input.value + ', ' + fb.input.value + ']';
    var r = C.tryParse(text);
    clear(comOut);
    if (r.error) { comOut.appendChild(h('p', { 'class': 'error', text: 'Could not read that ' + r.error + '.' })); return; }
    comOut.appendChild(h('p', {}, ['[A, B] = ', h('code', { text: C.format(r.moves) })]));
    ask('analyze', { moves: text }, comOut, function (a) {
      if (!a.pieces) { comOut.appendChild(h('p', { text: 'With slices or rotations in it, the engine counts stickers: ' + a.sticker_cycles.reduce(function (s, c) { return s + c.length; }, 0) + ' move.' })); return; }
      var corners = a.pieces.corners.reduce(function (s, c) { return s + c.positions.length; }, 0);
      var edges = a.pieces.edges.reduce(function (s, c) { return s + c.positions.length; }, 0);
      comOut.appendChild(h('p', { 'class': 'big-number', text: corners + ' corners and ' + edges + ' edges move' }));
      comOut.appendChild(h('p', { text: 'Order ' + group(a.order) + '. Everything else on the cube ends where it began.' }));
      seqField.input.value = text;
      showCycles();
    });
  }, { 'class': 'primary' }));
  com.appendChild(comOut);

  /* ---------- 5: counting ---------- */
  var cnt = section('counting', 'Counting arrangements', [
    'The number of ways to arrange n things in order is n! (n factorial): n choices for the first, n − 1 for the ' +
    'next, and so on. It grows fast, which is why route planners and schedulers cannot try every order.'
  ]);
  var nField = field('Things to arrange (n)', 'lesson-n', '10', { type: 'number', min: '1', max: '40' });
  cnt.appendChild(nField.wrap);
  var cntOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  function showFactorial() {
    var n = parseInt(nField.input.value, 10);
    ask('perm', { demo: 'factorial', n: isNaN(n) ? 10 : n }, cntOut, function (a) {
      clear(cntOut);
      cntOut.appendChild(h('p', { 'class': 'big-number', text: a.factorial === null ? 'Too large to count here' : group(a.factorial) }));
      cntOut.appendChild(h('p', { text: a.factorial === null ? 'n! for n = ' + a.n + ' does not fit in 128 bits, the engine’s limit.' :
        a.n + ' stops can be visited in ' + group(a.factorial) + ' different orders.' }));
    });
  }
  nField.input.addEventListener('change', showFactorial);
  cnt.appendChild(button('Count', showFactorial));
  cnt.appendChild(cntOut);
  var posOut = h('div', { 'class': 'lesson-out' });
  cnt.appendChild(h('p', { text: 'The cube’s own count multiplies its corner and edge arrangements by their twists and flips, then ' +
    'divides out what twist, flip, and parity rule out:' }));
  cnt.appendChild(posOut);

  /* ---------- 6: shuffles ---------- */
  var shf = section('shuffles', 'Perfect shuffles', [
    'A perfect riffle cuts a deck exactly in half and interleaves the halves one card at a time. An out-shuffle keeps ' +
    'the top card on top; an in-shuffle puts the bottom half’s first card on top. Each is a fixed permutation, so ' +
    'repeating it must bring the deck back.'
  ]);
  var deckField = field('Cards (even)', 'lesson-deck', '52', { type: 'number', min: '2', max: '1000', step: '2' });
  var outIn = h('select', { id: 'lesson-shuffle-kind' }, [h('option', { value: 'out', text: 'Out-shuffle' }), h('option', { value: 'in', text: 'In-shuffle' })]);
  shf.appendChild(h('div', { 'class': 'row' }, [deckField.wrap, h('div', { 'class': 'field' }, [h('label', { 'for': 'lesson-shuffle-kind', text: 'Shuffle' }), outIn])]));
  var deck = [], deckPerm = null, shuffles = 0;
  var deckView = h('div', { 'class': 'deck', role: 'img', 'aria-label': 'The deck, top card first' });
  var shfOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  function newDeck() {
    var n = parseInt(deckField.input.value, 10);
    ask('perm', { demo: 'riffle', cards: isNaN(n) ? 52 : n, out: outIn.value === 'out' }, shfOut, function (a) {
      deckPerm = a.perm; shuffles = 0;
      deck = []; for (var i = 0; i < a.cards; i++) deck.push(i + 1);
      drawDeck();
      clear(shfOut);
      shfOut.appendChild(h('p', { 'class': 'big-number', text: 'Order ' + group(a.order) }));
      shfOut.appendChild(h('p', { text: a.order + ' perfect ' + (a.out ? 'out' : 'in') + '-shuffles put ' + a.cards + ' cards back in order. Shuffle and watch.' }));
    });
  }
  function drawDeck() {
    clear(deckView);
    deck.forEach(function (c) { deckView.appendChild(h('span', { 'class': 'card-mini' + (c === 1 ? ' first' : ''), text: String(c) })); });
  }
  function shuffleOnce() {
    if (!deckPerm) { newDeck(); return; }
    var next = deck.slice();
    for (var i = 0; i < deck.length; i++) next[deckPerm[i]] = deck[i];
    deck = next; shuffles++;
    drawDeck();
    var home = deck.every(function (c, i) { return c === i + 1; });
    shfOut.lastChild.textContent = 'Shuffles: ' + shuffles + (home ? '. The deck is back in order.' : '.');
  }
  deckField.input.addEventListener('change', newDeck);
  outIn.addEventListener('change', newDeck);
  shf.appendChild(h('div', { 'class': 'row' }, [button('New deck', newDeck), button('Shuffle once', shuffleOnce, { 'class': 'primary' })]));
  shf.appendChild(deckView);
  shf.appendChild(shfOut);

  /* ---------- 7: gift exchanges ---------- */
  var gift = section('gifts', 'Gift exchanges', [
    'In a gift exchange, the draw fails when someone draws their own name. Draws where nobody does are called ' +
    'derangements. Pick a group size to see how many draws work.'
  ]);
  var peopleField = field('People', 'lesson-people', '10', { type: 'number', min: '1', max: '30' });
  gift.appendChild(peopleField.wrap);
  var giftOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  function showGifts() {
    var n = parseInt(peopleField.input.value, 10);
    ask('perm', { demo: 'derangements', n: isNaN(n) ? 10 : n }, giftOut, function (a) {
      clear(giftOut);
      giftOut.appendChild(h('p', { 'class': 'big-number', text: (100 * a.share).toFixed(1) + '% of draws work' }));
      giftOut.appendChild(h('p', { text: 'With ' + a.n + ' people, ' + group(a.derangements) + ' of the ' + group(a.arrangements) +
        ' possible draws give nobody their own name. For comparison, 1/e is ' + a.one_over_e.toFixed(4) + '.' }));
    });
  }
  peopleField.input.addEventListener('change', showGifts);
  var drawOut = h('ul', { 'class': 'draw', 'aria-live': 'polite' });
  function drawNames() {
    var n = Math.max(1, Math.min(30, parseInt(peopleField.input.value, 10) || 10)), p = [], r = new Uint32Array(n), i;
    for (i = 0; i < n; i++) p.push(i);
    crypto.getRandomValues(r);
    for (i = n - 1; i > 0; i--) { var j = r[i] % (i + 1), t = p[i]; p[i] = p[j]; p[j] = t; }
    clear(drawOut);
    var own = 0;
    p.forEach(function (to, from) {
      var self = to === from;
      if (self) own++;
      drawOut.appendChild(h('li', { 'class': self ? 'self' : '', text: 'Person ' + (from + 1) + ' draws ' + (self ? 'their own name' : 'person ' + (to + 1)) }));
    });
    drawOut.appendChild(h('li', { 'class': 'summary', text: own === 0 ? 'This draw works.' : 'Redraw: ' + own + ' drew their own name.' }));
  }
  gift.appendChild(h('div', { 'class': 'row' }, [button('Count the draws', showGifts), button('Draw names once', drawNames)]));
  gift.appendChild(giftOut);
  gift.appendChild(drawOut);

  /* ---------- 8: the 15 puzzle ---------- */
  var fif = section('fifteen', 'The 15 puzzle', [
    'Every slide swaps the blank with a neighbor, so it flips the parity of the arrangement and moves the blank one ' +
    'square. A position can be slid home exactly when those two parities agree. Slide tiles, then swap two by hand and ' +
    'ask again.'
  ]);
  var tiles = [];
  for (var t = 1; t <= 15; t++) tiles.push(t);
  tiles.push(0);
  var board = h('div', { 'class': 'board', role: 'group', 'aria-label': 'The 15 puzzle: press a tile next to the blank to slide it' });
  var fifOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  function drawBoard() {
    clear(board);
    for (var r = 0; r < 4; r++) {
      var row = h('div', { 'class': 'board-row' });
      for (var c = 0; c < 4; c++) {
        var i = r * 4 + c, v = tiles[i];
        var cell = h('button', { 'class': 'tile' + (v === 0 ? ' blank' : ''), type: 'button',
          'aria-label': v === 0 ? 'blank, row ' + (r + 1) + ', column ' + (c + 1) : 'tile ' + v + ', row ' + (r + 1) + ', column ' + (c + 1),
          text: v === 0 ? '' : String(v) });
        (function (i) { cell.addEventListener('click', function () { slide(i); }); })(i);
        row.appendChild(cell);
      }
      board.appendChild(row);
    }
  }
  function slide(i) {
    var b = tiles.indexOf(0), br = Math.floor(b / 4), bc = b % 4, r = Math.floor(i / 4), c = i % 4;
    if (Math.abs(br - r) + Math.abs(bc - c) !== 1) return;
    tiles[b] = tiles[i]; tiles[i] = 0;
    drawBoard();
    var target = board.querySelectorAll('.tile')[b];
    if (target) target.focus();
  }
  function checkBoard() {
    ask('perm', { demo: 'fifteen', tiles: tiles }, fifOut, function (a) {
      clear(fifOut);
      fifOut.appendChild(h('p', { 'class': 'big-number', text: a.solvable ? 'Can be slid home' : 'Cannot be slid home' }));
      fifOut.appendChild(h('p', { text: 'The arrangement is ' + (a.arrangement_even ? 'even' : 'odd') + ', and the blank is ' +
        a.blank_distance + ' step' + (a.blank_distance === 1 ? '' : 's') + ' from its home corner (' + (a.blank_distance % 2 === 0 ? 'even' : 'odd') +
        '). ' + (a.solvable ? 'They agree.' : 'They disagree.') }));
    });
  }
  fif.appendChild(board);
  fif.appendChild(h('div', { 'class': 'row' }, [
    button('Slide at random', function () {
      var r = new Uint32Array(200); crypto.getRandomValues(r);
      for (var k = 0; k < 200; k++) {
        var b = tiles.indexOf(0), nb = [];
        if (b >= 4) nb.push(b - 4); if (b < 12) nb.push(b + 4); if (b % 4) nb.push(b - 1); if (b % 4 < 3) nb.push(b + 1);
        var j = nb[r[k] % nb.length]; tiles[b] = tiles[j]; tiles[j] = 0;
      }
      drawBoard(); clear(fifOut);
    }),
    button('Swap two tiles', function () {
      var a = tiles.indexOf(14), b = tiles.indexOf(15), x = tiles[a]; tiles[a] = tiles[b]; tiles[b] = x;
      drawBoard(); clear(fifOut);
    }),
    button('Can it be solved?', checkBoard, { 'class': 'primary' }),
    button('Reset', function () { tiles = []; for (var k = 1; k <= 15; k++) tiles.push(k); tiles.push(0); drawBoard(); clear(fifOut); })
  ]));
  fif.appendChild(fifOut);
  drawBoard();

  /* ---------- 9: check digits ---------- */
  var isb = section('isbn', 'Catching typos with check digits', [
    'The most common typing slip is swapping two neighboring digits. ISBN-10 weights its digits 10 down to 1 and needs ' +
    'the total to be a multiple of 11, a prime, so every swap of two different neighbors breaks it. ISBN-13 weights ' +
    'them 1, 3, 1, 3 and needs a multiple of 10, so a swap of neighbors that differ by 5 slips through.'
  ]);
  var isbnField = field('ISBN', 'lesson-isbn', '', { placeholder: 'ten or thirteen digits' });
  var posField = field('Swap the digits at position', 'lesson-swap', '4', { type: 'number', min: '1', max: '12' });
  isb.appendChild(h('div', { 'class': 'row' }, [isbnField.wrap, posField.wrap]));
  var isbOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  function checkIsbn() {
    ask('perm', { demo: 'isbn', isbn: isbnField.input.value }, isbOut, function (a) {
      clear(isbOut);
      var d = a.isbn.replace(/[^0-9Xx]/g, '').length;
      var ok = d === 10 ? a.isbn10 : (d === 13 ? a.isbn13 : false);
      isbOut.appendChild(h('p', { 'class': 'big-number', text: ok ? 'Valid' : 'Not valid' }));
      isbOut.appendChild(h('p', { text: d === 10 ? 'Read as ISBN-10.' : (d === 13 ? 'Read as ISBN-13.' : 'An ISBN has 10 or 13 digits; this has ' + d + '.') }));
    });
  }
  function swapDigits() {
    var raw = isbnField.input.value.replace(/[^0-9Xx]/g, ''), p = parseInt(posField.input.value, 10) - 1;
    if (isNaN(p) || p < 0 || p >= raw.length - 1) { clear(isbOut); isbOut.appendChild(h('p', { 'class': 'error', text: 'Choose a position from 1 to ' + Math.max(1, raw.length - 1) + '.' })); return; }
    isbnField.input.value = raw.slice(0, p) + raw.charAt(p + 1) + raw.charAt(p) + raw.slice(p + 2);
    checkIsbn();
  }
  var nineField = field('First nine digits of an ISBN-10', 'lesson-nine', '030640615');
  var nineOut = h('div', { 'class': 'lesson-out', 'aria-live': 'polite' });
  isb.appendChild(h('div', { 'class': 'row' }, [button('Check', checkIsbn, { 'class': 'primary' }), button('Swap two neighbors', swapDigits)]));
  isb.appendChild(isbOut);
  isb.appendChild(nineField.wrap);
  isb.appendChild(button('Make the check digit', function () {
    ask('perm', { demo: 'isbn10_check', first9: nineField.input.value }, nineOut, function (a) {
      clear(nineOut);
      var full = nineField.input.value.replace(/\D/g, '') + a.check;
      nineOut.appendChild(h('p', {}, ['The check digit is ', h('strong', { text: a.check }), '. The full ISBN-10 is ' + full + '.']));
      isbnField.input.value = full;
    });
  }));
  isb.appendChild(nineOut);

  /* ---------- 10: elsewhere ---------- */
  section('elsewhere', 'Where else permutations work', [
    'Secret codes: a transposition cipher rearranges the letters of a message, and because every permutation has an ' +
    'inverse, the receiver can put them back.',
    'Rankings and votes: a ranked ballot is a permutation of the candidates, and voting methods turn many of them into one result.',
    'Testing whether a result is chance: a permutation test shuffles the labels on data many times to see how often ' +
    'chance alone gives a difference as large as the real one.'
  ]);

  /* fill in the engine's numbers once it is ready */
  B.ready.then(function () {
    showCycles();
    ask('perm', { demo: 'positions' }, posOut, function (a) {
      clear(posOut);
      posOut.appendChild(h('p', { 'class': 'big-number', text: group(a.positions_3x3) }));
      posOut.appendChild(h('p', { text: 'positions of the 3x3 cube, computed from that rule in cube-core.' }));
    });
    showFactorial();
    showGifts();
  });
})();
