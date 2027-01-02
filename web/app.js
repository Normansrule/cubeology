/* Cubeology's page: the screens, the cube and its controls, solving and playback, entering a cube, the algorithm
   library, the method guides, and the cheat sheets. The permutations lesson is in lesson.js. */
(function () {
  'use strict';
  var C = window.CubeEngine, S = window.CubeStages, SP = window.Speed, V = window.CubeViews, B = window.CubeBackend, G = window.CubeGuides;
  var BLD = window.CubeBlind;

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

  /* An algorithm written as face-colored chips, keeping its published grouping: each move is a chip the color of the
     face it turns, and parentheses, brackets, and repeat counts stay as written. */
  var TOKEN = /\s*(\([^\S]*|\)[0-9]*['\u2019]?|\[|\]|,|:|[0-9]*[URFDLB]w[0-9]*['\u2019]?|[0-9]*[URFDLBMESxyzudrlfb][0-9]*['\u2019]?)/y;
  function chips(text, cls) {
    var wrap = h('span', { 'class': 'chips' + (cls ? ' ' + cls : ''), role: 'text', 'aria-label': text });
    var tokens = [], m;
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.length && (m = TOKEN.exec(text))) tokens.push(m[1].trim());
    if (/\S/.test(text.slice(TOKEN.lastIndex))) {
      wrap.appendChild(h('code', { 'class': 'alg-text', text: text }));
      return wrap;
    }
    tokens.forEach(function (t) {
      if ('()[],:'.indexOf(t.charAt(0)) >= 0) { wrap.appendChild(h('span', { 'class': 'mark', 'aria-hidden': 'true', text: t })); return; }
      var bare = t.replace(/^[0-9]+/, ''), base = bare.charAt(0);   /* a big-cube layer count (2R, 3Rw) comes first */
      var upper = base.toUpperCase(), face = 'URFDLB'.indexOf(upper) >= 0 && 'MESxyz'.indexOf(base) < 0 ? upper : 'other';
      var wide = face !== 'other' && (base !== upper || bare.charAt(1) === 'w');
      wrap.appendChild(h('span', { 'class': 'chip f-' + face + (wide ? ' wide' : ''), 'aria-hidden': 'true', text: t.replace('\u2019', "'") }));
    });
    return wrap;
  }

  /* ===================== the screens ===================== */
  /* Five areas, each with one or more screens. A screen is its name after the #, so links, bookmarks, and the browser's
     Back button all work; the names the first version used still open the same screens. */
  var AREAS = { watch: ['watch', 'race'], train: ['train'], learn: ['methods', 'lessons', 'perm'], library: ['algs', 'sizes', 'sheets'], yours: ['cube', 'enter', 'follow', 'doctor'] };
  var screen = '';
  function areaOf(name) { return Object.keys(AREAS).filter(function (a) { return AREAS[a].indexOf(name) >= 0; })[0]; }
  function currentTab() { return screen; }
  function select(name) {
    var area = areaOf(name);
    if (!area || name === screen) return;
    screen = name;
    Array.prototype.forEach.call(document.querySelectorAll('.panel'), function (p) { p.hidden = p.id !== 'panel-' + name; });
    document.body.setAttribute('data-screen', name);
    Array.prototype.forEach.call(document.querySelectorAll('.areas a'), function (a) {
      var here = a.getAttribute('data-area') === area;
      if (here) a.setAttribute('aria-current', AREAS[area].length > 1 ? 'true' : 'page'); else a.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.pages [data-area]'), function (row) { row.hidden = row.getAttribute('data-area') !== area; });
    Array.prototype.forEach.call(document.querySelectorAll('.pages a'), function (a) {
      if (a.getAttribute('href') === '#' + name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (name === 'cube') view.draw();
    /* on a narrow screen the row of pages scrolls, so bring this one into it */
    var on = document.querySelector('.pages a[aria-current]'), row = on && on.parentNode;
    if (row) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    document.dispatchEvent(new CustomEvent('cubeology:tab', { detail: name }));
  }
  function showTab(name) {
    if (!areaOf(name) || name === screen) return;
    history.pushState(null, '', '#' + name);
    select(name);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () {
    var name = named() || 'watch';
    if (areaOf(name) && name !== screen) { select(name); window.scrollTo(0, 0); }
    toPart();
  });
  /* #perm/order is the screen perm, at its part order; #lessons/ID is a lesson (explainer.js) */
  function named() { return location.hash.slice(1).split('/')[0]; }
  function toPart() {
    var part = /^#perm\/([a-z]+)$/.exec(location.hash), at = part && $('part-' + part[1]);
    if (at) at.scrollIntoView();
  }

  function engineReady() { return B.state.mode === 'wasm' || B.state.mode === 'api'; }

  /* ===================== the cube ===================== */
  var view = new V.CubeView($('cube-canvas'), { onMoveDone: moveDone, onIdle: idle });
  var net = new V.Net($('net'), { size: 20 });
  var undoStack = [];        /* the person's own moves, for Undo */
  var turnsMade = 0;
  var timer = { armed: false, start: 0, stop: 0, tick: null };


  function setStatus(text) { $('status').textContent = text || ''; }

  function fmtTime(ms) {
    var t = Math.max(0, ms) / 1000, m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  function startTimer() {
    timer.start = performance.now(); timer.stop = 0;
    clearInterval(timer.tick);
    timer.tick = setInterval(function () { $('timer').textContent = fmtTime(performance.now() - timer.start); }, 100);
  }
  function stopTimer() {
    if (!timer.tick) return;
    clearInterval(timer.tick); timer.tick = null;
    timer.stop = performance.now();
    $('timer').textContent = fmtTime(timer.stop - timer.start);
  }
  function resetTimer() { clearInterval(timer.tick); timer.tick = null; timer.armed = false; $('timer').textContent = fmtTime(0); }

  /* the badge follows every turn, so it never says Solved over a cube that is not */
  function showSolved(solved) { $('solved-flag').classList.toggle('on', solved); }
  function moveDone(m, tag) {
    net.update(view.state);
    showSolved(C.isSolved(view.state));
    recognizeId++;                 /* an answer about an earlier position is out of date */
    if (engineReady()) clear($('ll-readout'));
    if (log && tag && (tag.source === 'user' || tag.source === 'undo')) { log.moves.push(m); log.times.push(performance.now()); }
    if (tag && tag.source === 'user') {
      turnsMade++;
      $('move-count').textContent = String(turnsMade);
      if (timer.armed && !timer.tick) { timer.armed = false; startTimer(); }
    }
    if (sound.on) sound.click();
    var solved = C.isSolved(view.state);
    if (solved && timer.tick) {
      stopTimer();
      setStatus('Solved in ' + fmtTime(timer.stop - timer.start) + ' and ' + plural(turnsMade, 'turn', 'turns') + '.');
      if (lastSolve()) $('btn-solve-doctor').hidden = false;
    }
  }
  /* the person's own turns since the last scramble, for the solve doctor: kept in memory and gone with the page */
  var log = null;
  function lastSolve() { return log && log.moves.length && C.apply(log.start, log.moves).join('') === view.state.join('') ? log : null; }
  function idle() {
    var solved = C.isSolved(view.state);
    showSolved(solved);
    $('cube-state').textContent = solved ? 'The cube is solved.' : 'The cube is not solved.';
    if (playing) { if (sol && sol.pos < sol.moves.length) stepForward(); else stopPlaying(); }
    recognize();
  }

  /* moves typed, clicked, or keyed by the person */
  function userMoves(moves) {
    if (!moves.length) return;
    if (sol && !sol.fromUser) closeSolution('You turned the cube, so the solution was put away.');
    moves.forEach(function (m) { undoStack.push(m); });
    view.play(moves, { source: 'user' });
  }
  function undo() {
    var m = undoStack.pop();
    if (!m) { setStatus('Nothing to undo.'); return; }
    if (sol) closeSolution();
    view.play([C.inverseMove(m)], { source: 'undo' });
  }

  /* the move pads and the letter keys (turning.js) */
  window.Turning.pad($('move-pad'), userMoves);
  window.Turning.pad($('move-pad-more'), userMoves, ['M', 'E', 'S', 'r', 'u', 'f', 'l', 'd', 'b', 'x', 'y', 'z']);
  window.Turning.listen({ here: function () { return currentTab() === 'cube'; }, onMoves: userMoves, onUndo: undo });

  $('notation-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = $('notation').value, r = C.tryParse(text);
    if (r.error) { $('notation-error').textContent = 'Could not read that ' + r.error + '.'; return; }
    $('notation-error').textContent = '';
    if (!r.moves.length) { setStatus('Type some moves first, for example R U R′ U′.'); return; }
    userMoves(r.moves);
    setStatus('Doing ' + plural(C.length(r.moves), 'turn', 'turns') + ': ' + C.format(r.moves) + '.');
  });

  /* the rest of the keys are the ones every player shares (controls.js) */
  document.addEventListener('keydown', function (e) {
    if (currentTab() !== 'cube' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target && e.target.tagName)) return;
    if (e.key === 'Escape' && sol) closeSolution();
  });
  window.Controls.listen({
    here: function () { return currentTab() === 'cube'; }, canvas: $('cube-canvas'), view: view, player: function () { return sol && solutionPlayer; }
  });

  /* ===================== scramble, reset, undo ===================== */
  function randomTurns(n) {
    var buf = new Uint32Array(n * 3), out = [], prev = null, prev2 = null, opp = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' }, i = 0;
    crypto.getRandomValues(buf);
    while (out.length < n) {
      if (i >= buf.length) { crypto.getRandomValues(buf); i = 0; }
      var f = 'URFDLB'.charAt(buf[i++] % 6);
      if (f === prev || (f === prev2 && opp[prev] === f)) continue;
      out.push(new C.Move(f, 1 + (buf[i++ % buf.length] % 3)));
      prev2 = prev; prev = f;
    }
    return out;
  }
  function seed() {
    var a = new Uint32Array(2);
    crypto.getRandomValues(a);
    return (BigInt(a[0]) * 4294967296n + BigInt(a[1])).toString();
  }
  function startFromScramble(moves, note) {
    view.flush();
    closeSolution();
    undoStack = [];
    turnsMade = 0;
    $('move-count').textContent = '0';
    resetTimer();
    log = { start: C.apply(view.state, moves), scramble: C.isSolved(view.state) ? moves : [], moves: [], times: [] };
    $('btn-solve-doctor').hidden = true;
    view.play(moves, { source: 'scramble', fast: true });
    timer.armed = true;
    setStatus(note);
  }
  $('btn-scramble').addEventListener('click', function () {
    view.flush();
    if (!engineReady()) {
      var mv = randomTurns(25);
      startFromScramble(mv, 'Scrambled with 25 random turns: ' + C.format(mv) + '. (Without the engine this is a random-turn scramble, which is not every position equally likely.)');
      return;
    }
    setStatus('Choosing a random position…');
    B.ask('scramble', { seed: seed() }).then(function (a) {
      if (!a.ok) { setStatus('The scramble failed: ' + a.error); return; }
      view.flush();
      view.setState(C.solved());
      startFromScramble(C.parse(a.scramble), 'A random-state scramble: a random position, solved, and the solution reversed. ' +
        plural(a.length, 'turn', 'turns') + ': ' + a.scramble);
    });
  });
  $('btn-reset').addEventListener('click', function () {
    view.flush(); view.clearQueue(); closeSolution();
    view.setState(C.solved()); net.update(view.state);
    undoStack = []; turnsMade = 0; $('move-count').textContent = '0'; resetTimer();
    setStatus('Back to solved.');
    idle();
  });
  $('btn-undo').addEventListener('click', undo);
  $('btn-view').addEventListener('click', function () { view.resetView(); });
  $('speed').addEventListener('change', function () { view.speed = Number($('speed').value); });
  $('speed').appendChild(h('option', { value: '0', text: 'Instant' }));

  /* sound: a short tick per turn, off until asked for */
  var sound = {
    on: false, ctx: null,
    click: function () {
      if (!this.ctx) return;
      var o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime;
      o.type = 'triangle'; o.frequency.value = 520;
      g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + 0.07);
    }
  };
  $('btn-sound').addEventListener('click', function () {
    sound.on = !sound.on;
    if (sound.on && !sound.ctx && window.AudioContext) sound.ctx = new AudioContext();
    this.setAttribute('aria-pressed', sound.on ? 'true' : 'false');
    this.textContent = sound.on ? 'Sound on' : 'Sound off';
  });

  /* ===================== solutions and playback ===================== */
  var sol = null, playing = false;

  /* steps: [{title, why, moves: [Move]}]; the solution is all their moves in order */
  function openSolution(title, summary, steps, opts) {
    view.flush();
    var moves = [], owner = [];
    steps.forEach(function (s, i) { s.moves.forEach(function (m) { moves.push(m); owner.push(i); }); });
    sol = { title: title, steps: steps, moves: moves, owner: owner, pos: 0, fromUser: !!(opts && opts.fromUser) };
    $('solution-title').textContent = title;
    $('solution-summary').textContent = summary;
    var list = $('solution-steps');
    clear(list);
    steps.forEach(function (s, i) {
      var li = h('li', { 'class': 'step', 'data-step': String(i) });
      var head = h('p', { 'class': 'step-title' });
      if (s.stage) head.appendChild(h('span', { 'class': 'step-stage', text: s.stage }));
      head.appendChild(document.createTextNode(s.title));
      li.appendChild(head);
      var row = h('span', { 'class': 'chips' });
      s.moves.forEach(function (m, j) {
        row.appendChild(h('span', { 'class': 'chip f-' + ('URFDLB'.indexOf(m.base) >= 0 ? m.base : 'other'), 'data-move': String(i) + ':' + j, text: String(m) }));
      });
      li.appendChild(row);
      list.appendChild(li);
    });
    $('solution').hidden = false;
    paintSolution();
  }
  function closeSolution(message) {
    stopPlaying();
    sol = null;
    $('solution').hidden = true;
    if (message) setStatus(message);
  }
  function paintSolution() {
    if (!sol) return;
    var pos = sol.pos, n = sol.moves.length;
    $('solution-progress').textContent = pos + ' of ' + plural(n, 'move', 'moves') + ' done';
    $('btn-back').disabled = pos === 0;
    $('btn-next').disabled = pos >= n;
    $('btn-play').disabled = pos >= n;
    $('btn-play').textContent = playing ? 'Pause' : 'Play';
    $('btn-play').setAttribute('aria-label', playing ? 'Pause' : 'Play the rest');
    var cur = pos < n ? sol.owner[pos] : sol.steps.length - 1;
    var k = 0;
    Array.prototype.forEach.call($('solution-steps').querySelectorAll('.chip'), function (c) {
      c.classList.toggle('done', k < pos);
      c.classList.toggle('current', k === pos);
      k++;
    });
    Array.prototype.forEach.call($('solution-steps').querySelectorAll('.step'), function (li, i) {
      li.classList.toggle('active', i === cur);
    });
    var step = sol.steps[cur];
    var why = $('solution-why');
    clear(why);
    if (step && step.why) why.appendChild(h('p', { text: step.why }));
    var active = $('solution-steps').querySelector('.step.active');
    if (active && active.scrollIntoView && !window.Motion.reduced()) active.scrollIntoView({ block: 'nearest' });
  }
  function stepForward() {
    if (!sol || sol.pos >= sol.moves.length) { stopPlaying(); return; }
    var m = sol.moves[sol.pos];
    sol.pos++;
    view.play([m], { source: 'solution' });
    paintSolution();
  }
  function stepBack() {
    if (!sol || sol.pos === 0) return;
    stopPlaying();
    sol.pos--;
    view.play([C.inverseMove(sol.moves[sol.pos])], { source: 'solution' });
    paintSolution();
  }
  function stopPlaying() { playing = false; if (sol) paintSolution(); }
  $('btn-next').addEventListener('click', function () { stopPlaying(); stepForward(); });
  $('btn-back').addEventListener('click', stepBack);
  function togglePlaying() {
    if (playing) { stopPlaying(); return; }
    playing = true;
    paintSolution();
    if (!view.busy()) stepForward();
  }
  $('btn-play').addEventListener('click', togglePlaying);
  /* turn on or back to a place in the solution, every move of the way; a long way takes about as long as a short one */
  var GLIDE = 1200;
  function goTo(pos) {
    stopPlaying();
    var to = Math.max(0, Math.min(sol.moves.length, pos)), from = sol.pos;
    var way = to >= from ? sol.moves.slice(from, to) : C.inverse(sol.moves.slice(to, from));
    sol.pos = to;
    view.play(way, { source: 'solution', fast: true, ms: GLIDE / Math.max(1, way.length) });
    paintSolution();
  }
  /* where a step begins: the one at pos, or the one d steps from it */
  function stepStart(d) {
    var s = sol.pos < sol.moves.length ? sol.owner[sol.pos] : sol.steps.length, at = sol.owner.indexOf(s);
    if (d < 0 && at >= 0 && sol.pos > at) return at;
    at = sol.owner.indexOf(s + d);
    return at >= 0 ? at : (d > 0 ? sol.moves.length : 0);
  }
  var solutionPlayer = {
    get playing() { return playing; },
    play: togglePlaying, pause: stopPlaying, next: function () { stopPlaying(); stepForward(); }, back: stepBack,
    nextStep: function () { goTo(stepStart(1)); }, prevStep: function () { goTo(stepStart(-1)); },
    start: function () { goTo(0); }, end: function () { goTo(sol.moves.length); }
  };
  $('btn-close-solution').addEventListener('click', function () { closeSolution(); });

  function solveShortest() {
    view.flush();
    if (C.isSolved(view.state)) { setStatus('It is already solved.'); return; }
    if (!engineReady()) { setStatus('The shortest solve needs the engine, which is not loaded. Try Layer by layer, which works without it.'); return; }
    setStatus('Searching for a short solution…');
    var state = view.state.join('');
    B.ask('solve', { facelets: state }).then(function (a) {
      if (!a.ok) { setStatus('The solver could not read the cube: ' + a.error); return; }
      if (!a.solvable) { setStatus('This cube cannot be solved: ' + a.reason); return; }
      if (view.state.join('') !== state) { setStatus('The cube changed while the solver worked; ask again.'); return; }
      var moves = C.parse(a.solution);
      openSolution('Shortest solution found', plural(a.length, 'move', 'moves') + ', found by Kociemba’s two-phase ' +
        'algorithm. It may not be the shortest possible, but it is short.', [{ title: 'Solution', why: 'Phase one turns the ' +
        'cube until every corner and edge faces a way that U, D, and half turns of the sides can finish; phase two ' +
        'finishes with only those turns.', moves: moves }]);
      setStatus('Press Play, or Next to go one move at a time.');
    });
  }
  function solveStaged(method) {
    view.flush();
    if (C.isSolved(view.state)) { setStatus('It is already solved.'); return; }
    if (method === 'speed' && !library()) { setStatus('The list of algorithms did not load, so the speedcuber way is not available. The other ways to solve still work.'); return; }
    var r = method === 'speed' ? SP.solve(view.state, library()) : S.solve(view.state, method);
    if (!r.ok) {
      setStatus('The ' + { speed: 'speedcuber', cfop: 'CFOP', lbl: 'layer-by-layer' }[method] + ' solver got stuck at the ' + r.failedAt +
        ' stage, which happens when the cube cannot be solved. Check it in Enter your cube.');
      return;
    }
    var steps = r.steps.map(function (s) { return { stage: s.stage, title: s.title, why: s.why, moves: s.moves.map(function (x) { return C.parse(x)[0]; }) }; });
    openSolution({ speed: 'The speedcuber way, explained', cfop: 'CFOP, explained', lbl: 'Layer by layer, explained' }[method],
      plural(C.length(C.parse(r.moves.join(' '))), 'move', 'moves') + ' in ' + plural(steps.length, 'step', 'steps') + '. Longer than the shortest ' +
      'solution, but each step is one a person can learn.', steps);
    setStatus('Press Next to go one move at a time, or Play.');
  }
  $('btn-solve-short').addEventListener('click', solveShortest);
  $('btn-solve-lbl').addEventListener('click', function () { solveStaged('lbl'); });
  $('btn-solve-speed').addEventListener('click', function () { solveStaged('speed'); });
  $('btn-solve-cfop').addEventListener('click', function () { solveStaged('cfop'); });

  /* ===================== last-layer recognition ===================== */
  var recognizeId = 0;
  function recognize() {
    if (!engineReady() || !view || view.busy()) return;
    var id = ++recognizeId, out = $('ll-readout');
    B.ask('recognize', { facelets: view.state.join('') }).then(function (a) {
      if (id !== recognizeId || !a.ok) return;
      clear(out);
      if (a.stage === 'solved') out.textContent = 'Solved.';
      else if (a.stage === 'unsolvable') out.textContent = 'This pattern breaks a rule: ' + a.reason;
      else if (a.stage === 'f2l') {
        out.textContent = a.first_layer ? 'The first layer is done; the middle layer is next.' :
          (a.cross ? 'The cross is done; the first-layer corners are next.' : 'Solve the first two layers and Cubeology names the last-layer case here.');
      } else if (a.stage === 'oll') {
        if (a.case) {
          out.appendChild(h('span', { text: 'OLL ' + a.case.number + ', ' + a.case.name + ': ' }));
          out.appendChild(chips(a.case.alg));
        } else {
          out.textContent = 'An orientation case (' + plural(a.edges_oriented, 'edge', 'edges') + ' and ' +
            plural(a.corners_oriented, 'corner', 'corners') + ' already facing up) that is not in the library' +
            (a.unsourced_numbers && a.unsourced_numbers.length ? ': one of OLL ' + a.unsourced_numbers.join(', ') : '') + '.';
        }
      } else if (a.stage === 'pll') {
        if (a.case) {
          out.appendChild(h('span', { text: 'PLL, the ' + a.case.name + '-perm: ' }));
          out.appendChild(chips(a.case.alg));
        } else out.textContent = 'Every top piece faces up; one top turn finishes it.';
      }
    });
  }

  /* ===================== the vectors: every algorithm comes from these files ===================== */
  var vectors = null;
  var VECTOR_FILES = ['pll', 'oll', 'trainer-algs', 'cube2', 'cube4', 'blind'];
  var vectorsReady = Promise.all(VECTOR_FILES.map(function (n) {
    return fetch('vectors/' + n + '.json').then(function (r) { if (!r.ok) throw new Error(n); return r.json(); });
  })).then(function (v) {
    vectors = { pll: v[0], oll: v[1], trainer: v[2], cube2: v[3], cube4: v[4], blind: v[5] };
    return vectors;
  }).catch(function () {
    vectors = null;
    return null;
  });

  /* the last-layer algorithms, ready for the speedcuber's solve; null until the files are here */
  var algs = null;
  function library() {
    if (!algs && vectors) algs = SP.library(vectors.oll.cases, vectors.pll.cases);
    return algs;
  }

  /* put a position on the turning cube with the timer armed, for the person to solve */
  function tryIt(state) {
    showTab('cube');
    view.flush(); closeSolution();
    view.setState(state); net.update(view.state);
    undoStack = []; turnsMade = 0; $('move-count').textContent = '0'; resetTimer();
    log = { start: state.slice(), scramble: [], moves: [], times: [] };
    $('btn-solve-doctor').hidden = true;
    timer.armed = true;
    setStatus('Your turn. The timer starts with your first move.');
    idle();
    $('cube-canvas').focus();
  }
  $('btn-solve-watch').addEventListener('click', function () {
    view.flush();
    if (C.isSolved(view.state)) { setStatus('It is already solved.'); return; }
    var state = view.state;
    showTab('watch');
    window.Watch.show({ start: state, scramble: null, method: $('watch-method').value, play: true });
  });
  /* a shape on each color, on every cube at once */
  function setShapes(on) { view.setMarks(on); document.dispatchEvent(new CustomEvent('cubeology:shapes', { detail: on })); }

  function showOnCube(alg, label) {
    var r = C.tryParse(alg);
    if (r.error) return;
    showTab('cube');
    view.flush(); view.clearQueue();
    closeSolution();
    view.setState(C.after(C.inverse(r.moves)));
    net.update(view.state);
    undoStack = []; turnsMade = 0; $('move-count').textContent = '0'; resetTimer();
    openSolution(label, 'The cube is set up in the case this algorithm solves. Play it to watch it work.',
      [{ title: label, why: 'Written as published: ' + alg + '.' + (r.moves.some(function (m) { return 'xyz'.indexOf(m.base) >= 0; }) ?
        ' Its rotations (x, y, z) turn the whole cube, so the cube may end up held a different way, with every face one color.' : ''),
        moves: r.moves }]);
    setStatus('Set up: ' + label + '. Press Play or Next.');
    idle();
    $('cube-canvas').focus();
  }

  function algCard(item, mode) {
    var st = V.caseState(item.alg);
    var card = h('article', { 'class': 'card' });
    var head = h('div', { 'class': 'card-head' });
    if (st) head.appendChild(V.diagram(st, mode, 'The case ' + item.label + ' solves, seen from above'));
    var t = h('div', { 'class': 'card-title' }, [h('h3', { text: item.label })]);
    if (item.note) t.appendChild(h('p', { 'class': 'card-note', text: item.note }));
    head.appendChild(t);
    card.appendChild(head);
    card.appendChild(chips(item.alg));
    var btn = h('button', { 'class': 'show', text: 'Show on the cube', 'aria-label': 'Show on the cube: ' + item.label });
    btn.addEventListener('click', function () { showOnCube(item.alg, item.label); });
    card.appendChild(btn);
    return card;
  }

  /* ===================== algorithm library ===================== */
  /* the trainer's algorithms as cards: in the library, and on the Train screen */
  function trainerGrid() {
    var grid = h('div', { 'class': 'grid' });
    var label = function (a) { return a.title.replace(/^\d+ \u00b7 /, '').replace(/ \u2014 /g, ': '); };
    vectors.trainer.algs.forEach(function (a) {
      var note = typeNote(a.type);
      if (a.type === 'oll') {
        /* computed here: a different algorithm in the set that solves the very same orientation case */
        var key = C.orientationKey(C.caseOf(a.alg));
        var twin = vectors.trainer.algs.filter(function (b) {
          return b.type === 'oll' && b.alg !== a.alg && C.orientationKey(C.caseOf(b.alg)) === key;
        })[0];
        if (twin) note += '. Solves the same case as \u201c' + label(twin) + '\u201d: the trainer gives one case two names';
      }
      /* a case number in a trainer title is the trainer's: check it against the sourced case with that number */
      var num = /\bOLL (\d+)\b/.exec(a.title);
      if (num) {
        var sourced = vectors.oll.cases.filter(function (c) { return c.number === Number(num[1]); })[0];
        if (!sourced) note += '. The number ' + num[1] + ' is the trainer\u2019s label; that case is not yet sourced here, so the number is unchecked';
        else if (C.orientationKey(C.caseOf(a.alg)) === C.orientationKey(C.caseOf(sourced.alg))) note += '. Checked: it solves OLL ' + num[1] + ', as its title says';
        else note += '. The trainer calls this OLL ' + num[1] + ', but it solves a different case';
      }
      grid.appendChild(algCard({ alg: a.alg, label: label(a), note: note }, a.type === 'oll' || a.type === 'oll-edge' ? 'oll' : 'full'));
    });
    return grid;
  }
  var algSet = 'pll';
  function renderAlgs() {
    var intro = $('alg-intro'), list = $('alg-list'), sets = $('alg-sets');
    clear(intro); clear(list); clear(sets);
    if (!vectors) { intro.appendChild(h('p', { 'class': 'notice', text: 'The algorithm files (vectors/*.json) did not load. Open Cubeology from the website or with cubeology serve.' })); return; }
    var defs = [
      { id: 'pll', label: 'PLL (' + vectors.pll.cases.length + ')' },
      { id: 'oll', label: 'OLL (' + vectors.oll.cases.length + (vectors.oll.missing.length ? ' of ' + (vectors.oll.cases.length + vectors.oll.missing.length) : '') + ')' },
      { id: 'trainer', label: 'From the trainer (' + vectors.trainer.algs.length + ')' }
    ];
    defs.forEach(function (d) {
      var b = h('button', { 'aria-pressed': d.id === algSet ? 'true' : 'false', text: d.label });
      b.addEventListener('click', function () { algSet = d.id; renderAlgs(); });
      sets.appendChild(b);
    });
    if (algSet === 'pll') {
      intro.appendChild(h('p', { text: 'All ' + vectors.pll.cases.length + ' permutation cases of the last layer, one algorithm each, from the ' +
        'speedsolving.com wiki’s PLL page (retrieved ' + vectors.pll.retrieved + '). Cubeology checks that each one only ' +
        'rearranges the last layer and that together they cover every case once.' }));
      ['edges', 'corners', 'both'].forEach(function (g) {
        var names = { edges: 'Edges only', corners: 'Corners only', both: 'Corners and edges' };
        list.appendChild(h('h2', { 'class': 'group-head', text: names[g] }));
        var grid = h('div', { 'class': 'grid' });
        vectors.pll.cases.filter(function (c) { return c.group === g; }).forEach(function (c) {
          grid.appendChild(algCard({ alg: c.alg, label: c.name + '-perm' }, 'full'));
        });
        list.appendChild(grid);
      });
    } else if (algSet === 'oll') {
      var total = C.ollCases().length - 1;
      intro.appendChild(h('p', { text: 'The orientation cases of the last layer, one algorithm each, from the speedsolving.com ' +
        'wiki’s OLL page (retrieved ' + vectors.oll.retrieved + '). Cubeology counts ' + total + ' cases from the cube itself and checks that each of these ' + vectors.oll.cases.length +
        ' algorithms keeps the first two layers and that together they cover every case once. The diagrams show yellow ' +
        'stickers only, since orientation is all that matters here.' }));
      var shapes = [];
      vectors.oll.cases.forEach(function (c) { if (shapes.indexOf(c.shape) < 0) shapes.push(c.shape); });
      var SHAPE_NAMES = { 'edges oriented': 'All edges oriented (OCLL)', dot: 'No edges oriented (dot cases)', 'corners oriented': 'All corners oriented' };
      shapes.forEach(function (sh) {
        list.appendChild(h('h2', { 'class': 'group-head', text: SHAPE_NAMES[sh] || (sh.charAt(0).toUpperCase() + sh.slice(1) + ' shapes') }));
        var grid = h('div', { 'class': 'grid' });
        vectors.oll.cases.filter(function (c) { return c.shape === sh; }).forEach(function (c) {
          grid.appendChild(algCard({ alg: c.alg, label: 'OLL ' + c.number + ': ' + c.name }, 'oll'));
        });
        list.appendChild(grid);
      });
      if (vectors.oll.missing.length) {
        var miss = h('section', { 'class': 'missing' });
        miss.appendChild(h('h2', { 'class': 'group-head', text: 'Still needed: ' + plural(vectors.oll.missing.length, 'case', 'cases') }));
        miss.appendChild(h('p', { text: 'OLL ' + vectors.oll.missing.join(', ') + '. These need an algorithm from a source Cubeology can ' +
          'open and check, so none is shown rather than one from memory.' }));
        list.appendChild(miss);
      }
    } else {
      intro.appendChild(h('p', { text: 'The algorithms from the cube trainer this project grew from. Cubeology checks each ' +
        'one does what its title says: last-layer algorithms keep the first two layers, the A-perm, U-perm, T-perm, and ' +
        'Y-perm move exactly the pieces their names promise, F2L inserts keep the cross, and second-layer inserts keep ' +
        'the first layer.' }));
      list.appendChild(trainerGrid());
    }
  }
  function typeNote(t) {
    return { trigger: 'First layer', edge: 'Second layer', 'oll-edge': 'Orientation, edges', oll: 'Orientation, corners', pll: 'Permutation', f2l: 'First two layers' }[t] || '';
  }

  /* ===================== method guides ===================== */
  var guideId = 'beginner';
  /* how many corners-only orientation cases there are, and how many the trainer's corner algorithms solve */
  function ocllCounts() {
    var keys = {};
    vectors.trainer.algs.forEach(function (a) {
      if (a.type === 'oll' && /corners/i.test(a.title)) keys[C.orientationKey(C.caseOf(a.alg))] = true;
    });
    return { total: C.cornerOnlyCases().length, covered: Object.keys(keys).length };
  }
  function fill(text) {
    if (!vectors) return text;
    var o = ocllCounts();
    text = text.replace(/\{ocllTotal\}/g, String(o.total)).replace(/\{ocllCovered\}/g, String(o.covered));
    return text.replace(/\{pllTotal\}/g, String(vectors.pll.cases.length))
      .replace(/\{ollTotal\}/g, String(vectors.oll.cases.length + vectors.oll.missing.length))
      .replace(/\{ollSourced\}/g, String(vectors.oll.cases.length))
      .replace(/\{ollMissing\}/g, String(vectors.oll.missing.length));
  }
  function renderGuide() {
    var sets = $('method-sets'), art = $('guide');
    clear(sets); clear(art);
    G.GUIDES.forEach(function (g) {
      var b = h('button', { 'aria-pressed': g.id === guideId ? 'true' : 'false', text: g.title.split(':')[0].split(',')[0] });
      b.addEventListener('click', function () { guideId = g.id; renderGuide(); });
      sets.appendChild(b);
    });
    var guide = G.GUIDES.filter(function (g) { return g.id === guideId; })[0];
    art.appendChild(h('h2', { text: guide.title }));
    art.appendChild(h('p', { 'class': 'lede', text: fill(guide.intro) }));
    var ol = h('ol', { 'class': 'guide-steps' });
    guide.sections.forEach(function (s) {
      var li = h('li', {}, [h('h3', { text: s.title }), h('p', { text: fill(s.text) })]);
      if (s.special && vectors) li.appendChild(special(s.special));
      if (s.algs && vectors) {
        var grid = h('div', { 'class': 'grid' });
        s.algs.forEach(function (ref) {
          var r = G.resolve(ref, vectors);
          if (r) grid.appendChild(algCard(r, r.type === 'oll' || r.type === 'oll-edge' ? 'oll' : 'full'));
        });
        li.appendChild(grid);
      }
      ol.appendChild(li);
    });
    art.appendChild(ol);
  }

  /* ===================== blindfolded: the letters, the tables, and the tracer ===================== */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(name, attrs, parent) {
    var e = document.createElementNS(SVGNS, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  /* the unfolded cube with every corner or edge sticker lettered; centers carry their face's name */
  function letterNet(kind, label) {
    var s = 22, svg = svgEl('svg', { viewBox: '0 0 ' + 12 * s + ' ' + 9 * s, 'class': 'letter-net', role: 'img', 'aria-label': label });
    for (var i = 0; i < 54; i++) {
      var c = V.netCell(i), face = C.SOLVED[i], L = BLD.letterOf(kind, i), center = i % 9 === 4;
      svgEl('rect', { x: c[0] * s + 1, y: c[1] * s + 1, width: s - 2, height: s - 2, rx: 3, fill: V.colorOf(face), 'class': 'net-sticker' + (L || center ? '' : ' faded') }, svg);
      var text = L || (center ? face : '');
      if (!text) continue;
      var t = svgEl('text', { x: c[0] * s + s / 2, y: c[1] * s + s / 2 + 4, 'text-anchor': 'middle', 'class': 'net-letter ink-' + face + (center ? ' net-face' : '') }, svg);
      t.textContent = text;
    }
    return svg;
  }
  function dataTable(caption, heads, rows) {
    var t = h('table', { 'class': 'data' }), tr = h('tr');
    t.appendChild(h('caption', { text: caption }));
    heads.forEach(function (x) { tr.appendChild(h('th', { scope: 'col', text: x })); });
    var tbody = h('tbody');
    rows.forEach(function (r) {
      var row = h('tr');
      r.forEach(function (cell, k) {
        var td = h(k === 0 ? 'th' : 'td', k === 0 ? { scope: 'row' } : {});
        if (typeof cell === 'string') td.textContent = cell; else td.appendChild(cell);
        row.appendChild(td);
      });
      tbody.appendChild(row);
    });
    t.appendChild(h('thead', {}, [tr]));
    t.appendChild(tbody);
    return h('div', { 'class': 'table-wrap' }, [t]);
  }
  function lettersOf(kind) {
    return Object.keys(BLD.LETTERS[kind]).map(Number).sort(function (a, b) { return BLD.letterOf(kind, a) < BLD.letterOf(kind, b) ? -1 : 1; });
  }
  function setupRows(kind) {
    var op = vectors.blind.op, buffer = kind === 'edge' ? op.edge_buffer : op.corner_buffer;
    var bufferPiece = BLD.placeName(kind, BLD.stickerOf(kind, buffer)).split('').sort().join('');
    return lettersOf(kind).map(function (idx) {
      var L = BLD.letterOf(kind, idx), place = BLD.placeName(kind, idx);
      if (place.split('').sort().join('') === bufferPiece) return [L, place, 'buffer', ''];
      var su = BLD.setupFor(op, kind, L);
      return [L, place, su.setup || 'none (already the target)', su.source === 'page' ? 'J Perm' : 'search'];
    });
  }
  function special(kind) {
    var wrap = h('div', { 'class': 'special special-' + kind }), op = vectors.blind.op;
    if (kind === 'letters') {
      var pair = h('div', { 'class': 'letter-nets' });
      pair.appendChild(h('figure', {}, [letterNet('edge', 'The edge letters A to X on the unfolded cube; the table under Every setup lists each letter’s place.'), h('figcaption', { text: 'Edge letters' })]));
      pair.appendChild(h('figure', {}, [letterNet('corner', 'The corner letters A to X on the unfolded cube; the table under Every setup lists each letter’s place.'), h('figcaption', { text: 'Corner letters' })]));
      wrap.appendChild(pair);
      wrap.appendChild(h('p', { 'class': 'hint', text: 'Up on top, Front in the middle, Down at the bottom of the net. Rules from ' + vectors.blind.lettering.source + ', retrieved ' + vectors.blind.lettering.retrieved + '.' }));
    } else if (kind === 'setups') {
      var more = h('details', { 'class': 'setups-details' }, [h('summary', { text: 'Show the setup for every letter' })]);
      more.appendChild(dataTable('Edge setups, to the target D', ['Letter', 'Place', 'Setup', 'From'], setupRows('edge')));
      more.appendChild(dataTable('Corner setups, to the target V', ['Letter', 'Place', 'Setup', 'From'], setupRows('corner')));
      more.appendChild(h('p', { 'class': 'hint', text: 'A place names its sticker’s face first: BU is the back sticker of the up-back edge. From: J Perm, the worked examples on ' + op.source + ' (retrieved ' + op.retrieved + '); search, Cubeology’s own search with the same moves.' }));
      wrap.appendChild(more);
    } else if (kind === 'm2') {
      var byPlace = {};
      lettersOf('edge').forEach(function (idx) { byPlace[BLD.placeName('edge', idx)] = BLD.letterOf('edge', idx); });
      var rows = Object.keys(vectors.blind.m2.targets).map(function (place) { return [place, byPlace[place], chips(vectors.blind.m2.targets[place])]; });
      var m2more = h('details', { 'class': 'setups-details' }, [h('summary', { text: 'Show the M2 table' })]);
      m2more.appendChild(dataTable('M2 algorithms by target (the buffer is DF)', ['Target', 'Letter', 'Algorithm'], rows));
      m2more.appendChild(h('p', { 'class': 'hint', text: 'From ' + vectors.blind.m2.source + ', retrieved ' + vectors.blind.m2.retrieved + '.' }));
      wrap.appendChild(m2more);
    } else if (kind === 'trace') {
      var form = h('div', { 'class': 'tracer' });
      var radios = h('fieldset', { 'class': 'radios' }, [h('legend', { text: 'Method' })]);
      [['op', 'Old Pochmann: edges, parity, corners'], ['m2', 'M2: corners first, then M2 edges']].forEach(function (o, i) {
        var id = 'trace-' + o[0], input = h('input', { type: 'radio', name: 'trace-method', id: id, value: o[0] });
        if (i === 0) input.checked = true;
        radios.appendChild(h('span', {}, [input, h('label', { 'for': id, text: o[1] })]));
      });
      form.appendChild(radios);
      var go = h('button', { 'class': 'primary', type: 'button', id: 'btn-trace', text: 'Trace the cube under Your cube' });
      var out = h('div', { 'class': 'trace-out', id: 'trace-out', 'aria-live': 'polite' });
      go.addEventListener('click', function () { traceInto(out, document.querySelector('input[name="trace-method"]:checked').value); });
      form.appendChild(go);
      form.appendChild(out);
      wrap.appendChild(form);
    }
    return wrap;
  }
  function traceInto(out, method) {
    view.flush();
    clear(out);
    var r = method === 'm2' ? BLD.solveM2(view.state, vectors.blind) : BLD.solveOP(view.state, vectors.blind);
    if (!r.ok) { out.appendChild(h('p', { 'class': 'verdict verdict-bad', text: 'Cubeology cannot trace this cube: ' + r.error + '.' })); return; }
    if (!r.edges.length && !r.corners.length) { out.appendChild(h('p', { text: 'The cube under Your cube is solved, so there is nothing to memorize. Scramble it there and trace it again.' })); return; }
    var memo = h('dl', { 'class': 'memo' });
    var parts = method === 'm2' ? [['Corners, first', r.cornerPairs], ['Edges, for M2', r.edgePairs]] : [['Edges', r.edgePairs], ['Corners', r.cornerPairs]];
    parts.forEach(function (p) { memo.appendChild(h('dt', { text: p[0] })); memo.appendChild(h('dd', { 'class': 'memo-letters', text: p[1] || 'none' })); });
    memo.appendChild(h('dt', { text: 'Parity' }));
    memo.appendChild(h('dd', { text: method === 'm2' ? (r.oddCorners ? 'The corner letters are odd, so the edges are traced as the cube will be after the corners; no parity step.' : 'None needed.') :
      (r.parity ? 'Yes: the letters are odd, so do the parity algorithm between the edges and the corners.' : 'No: the letters are even.') }));
    out.appendChild(memo);
    var total = C.length(C.parse(r.moves));
    out.appendChild(h('p', { text: plural(r.edges.length, 'edge letter', 'edge letters') + ', ' + plural(r.corners.length, 'corner letter', 'corner letters') + ', and ' + plural(total, 'turn', 'turns') + ' in all. Cubeology played them on a copy of the cube, and it comes out solved.' }));
    var list = h('ol', { 'class': 'trace-steps' });
    r.steps.forEach(function (st) {
      var what = st.kind === 'parity' ? 'Parity algorithm' : (st.kind === 'edge' ? 'Edge ' : 'Corner ') + st.letter + ' (' + st.place + ')';
      var how = st.kind === 'parity' ? '' : (r.method === 'm2' && st.kind === 'edge' ? (st.uses !== st.place ? 'the ' + st.uses + ' algorithm, since the slice is a half turn out' : 'its table algorithm') :
        (st.setup ? 'setup ' + st.setup + ', swap, undo' : 'swap, no setup'));
      list.appendChild(h('li', {}, [h('span', { 'class': 'trace-what', text: what }), how ? ': ' + how : null]));
    });
    out.appendChild(h('details', { 'class': 'trace-details' }, [h('summary', { text: 'Every step, in order' }), list]));
    var play = h('button', { type: 'button', id: 'btn-trace-play', text: 'Play these moves on the cube' });
    play.addEventListener('click', function () {
      var steps = r.steps.map(function (st) {
        var stage = st.kind === 'parity' ? 'Parity' : (st.kind === 'edge' ? 'Edges' : 'Corners');
        var title = st.kind === 'parity' ? 'Parity algorithm' : st.letter + ' (' + st.place + ')';
        var why = st.kind === 'parity' ? 'Swaps back the two edges and two corners that an odd number of swaps leaves exchanged.' :
          (r.method === 'm2' && st.kind === 'edge' ? 'The M2 table’s algorithm for ' + st.uses + ': it brings this sticker to the buffer at DF.' :
            (st.setup ? 'The setup ' + st.setup + ' brings ' + st.letter + ' to the target, the swap exchanges it with the buffer, and the setup is undone.' : st.letter + ' is the target itself, so the swap needs no setup.'));
        return { stage: stage, title: title, why: why, moves: C.parse(st.moves) };
      });
      showTab('cube');
      openSolution(method === 'm2' ? 'Blindfolded, by M2' : 'Blindfolded, by Old Pochmann', plural(steps.length, 'step', 'steps') + ', ' +
        plural(total, 'turn', 'turns') + '. Each letter is a setup, the swap, and the setup undone.', steps);
      setStatus('Press Play, or Next to go one move at a time.');
      $('cube-canvas').focus();
    });
    out.appendChild(play);
  }

  /* ===================== cheat sheets ===================== */
  function sheetRow(label, alg, mode) {
    var st = V.caseState(alg);
    var row = h('div', { 'class': 'sheet-row' });
    if (st) row.appendChild(V.diagram(st, mode, label));
    row.appendChild(h('div', {}, [h('p', { 'class': 'sheet-label', text: label }), h('p', { 'class': 'sheet-alg', text: alg })]));
    return row;
  }
  function sheetRowN(n, label, alg, mode) {
    var BV = window.CubeBigViews, st = BV.caseState(n, alg), row = h('div', { 'class': 'sheet-row' });
    if (st) {
      if (mode === 'pbl') {
        var pair = h('div', { 'class': 'diagram-pair' });
        pair.appendChild(BV.diagram(n, st, 'full', label + ', top layer from above', 'U'));
        pair.appendChild(BV.diagram(n, st, 'full', label + ', bottom layer from below', 'D'));
        row.appendChild(pair);
      } else row.appendChild(BV.diagram(n, st, mode, label, 'U'));
    }
    row.appendChild(h('div', {}, [h('p', { 'class': 'sheet-label', text: label }), h('p', { 'class': 'sheet-alg', text: alg })]));
    return row;
  }
  function renderSheet() {
    var out = $('sheet'), which = $('sheet-choice').value;
    clear(out);
    if (!vectors && which !== 'notation') { out.appendChild(h('p', { 'class': 'notice', text: 'The algorithm files did not load.' })); return; }
    var title = $('sheet-choice').selectedOptions[0].textContent;
    out.appendChild(h('h2', { 'class': 'sheet-title', text: 'Cubeology cheat sheet: ' + title }));
    var body = h('div', { 'class': 'sheet-body' });
    function fromGuide(id, filter) {
      var g = G.GUIDES.filter(function (x) { return x.id === id; })[0];
      g.sections.forEach(function (s) {
        if (filter && !filter(s)) return;
        body.appendChild(h('h3', { text: s.title }));
        if (!s.algs) { body.appendChild(h('p', { 'class': 'sheet-text', text: fill(s.text) })); return; }
        s.algs.forEach(function (ref) {
          var r = G.resolve(ref, vectors);
          if (r) body.appendChild(sheetRow(r.label, r.alg, r.type === 'oll' || r.type === 'oll-edge' ? 'oll' : 'full'));
        });
      });
    }
    if (which === 'beginner') fromGuide('beginner');
    else if (which === 'twolook') fromGuide('cfop', function (s) { return /two looks/.test(s.title); });
    else if (which === 'pll') vectors.pll.cases.forEach(function (c) { body.appendChild(sheetRow(c.name + '-perm', c.alg, 'full')); });
    else if (which === 'oll') {
      vectors.oll.cases.forEach(function (c) { body.appendChild(sheetRow('OLL ' + c.number + ': ' + c.name, c.alg, 'oll')); });
      if (vectors.oll.missing.length) body.appendChild(h('p', { 'class': 'sheet-text', text: 'Not yet sourced: OLL ' + vectors.oll.missing.join(', ') + '.' }));
    } else if (which === 'cube2') {
      var c2 = vectors.cube2;
      body.appendChild(h('h3', { text: 'Beginner: the top corners' }));
      c2.top_only.forEach(function (a) { body.appendChild(sheetRowN(2, a.name + (a.code === '1+4' ? ', one side matches' : ', no side matches'), a.alg, 'full')); });
      body.appendChild(h('h3', { text: 'Ortega: OLL' }));
      c2.oll.forEach(function (o) { body.appendChild(sheetRowN(2, o.name, o.alg, 'oll')); });
      body.appendChild(h('h3', { text: 'Ortega: PBL (top, then bottom)' }));
      c2.pbl.forEach(function (p) { body.appendChild(sheetRowN(2, p.name + ' (' + p.code + ')', p.alg, 'pbl')); });
    } else if (which === 'cube4') {
      vectors.cube4.algs.forEach(function (a) { body.appendChild(sheetRowN(4, a.name, a.alg, 'full')); });
      body.appendChild(h('p', { 'class': 'sheet-text', text: 'Rw turns the outer two layers; 2R the second layer alone. PLL parity is finished with U2.' }));
    } else if (which === 'blind') {
      var op = vectors.blind.op;
      body.appendChild(h('div', { 'class': 'letter-nets' }, [
        h('figure', {}, [letterNet('edge', 'Edge letters'), h('figcaption', { text: 'Edge letters' })]),
        h('figure', {}, [letterNet('corner', 'Corner letters'), h('figcaption', { text: 'Corner letters' })])]));
      [['Edge swap (buffer B, target D)', op.edge_swap], ['Corner swap (buffer E, target V)', op.corner_swap], ['Parity', op.parity]].forEach(function (r) {
        body.appendChild(h('div', { 'class': 'sheet-row notation-row' }, [h('p', { 'class': 'sheet-label', text: r[0] }), h('p', { 'class': 'sheet-alg', text: r[1] })]));
      });
      [['edge', 'Edge setups'], ['corner', 'Corner setups']].forEach(function (k) {
        body.appendChild(h('h3', { text: k[1] }));
        var items = setupRows(k[0]).filter(function (r) { return r[2] !== 'buffer'; });
        body.appendChild(h('ul', { 'class': 'sheet-setups' }, items.map(function (r) {
          return h('li', {}, [h('span', { 'class': 'sheet-label', text: r[0] }), ' ' + (r[3] ? r[2] : '(none)')]);
        })));
      });
    } else {
      [['R L U D F B', 'Turn that face a quarter turn clockwise, as you look straight at it.'],
       ["R'", 'A prime: the same face a quarter turn counterclockwise.'],
       ['R2', 'A half turn; the direction does not matter.'],
       ['r  or  Rw', 'A wide turn: the face and the slice behind it together.'],
       ['M E S', 'The middle slices: M turns like L, E like D, S like F.'],
       ['x y z', 'Turn the whole cube: x like R, y like U, z like F.'],
       ['(R U)3', 'Do the group in parentheses three times.'],
       ['[A, B]', 'A commutator: A, then B, then A undone, then B undone.'],
       ['[A: B]', 'A conjugate: A, then B, then A undone.']].forEach(function (r) {
        body.appendChild(h('div', { 'class': 'sheet-row notation-row' }, [h('p', { 'class': 'sheet-alg', text: r[0] }), h('p', { 'class': 'sheet-text', text: r[1] })]));
      });
    }
    out.appendChild(body);
    out.appendChild(h('p', { 'class': 'sheet-foot', text: 'Every algorithm on this sheet is checked by Cubeology’s engine. normansrule.github.io/cubeology' }));
  }
  $('sheet-choice').addEventListener('change', renderSheet);
  $('btn-print').addEventListener('click', function () { window.print(); });

  /* ===================== enter your cube ===================== */
  var PALETTE = ['U', 'R', 'F', 'D', 'L', 'B'];
  var editState = C.solved(), paint = 'U', editorButtons = [], focusIndex = 4;
  PALETTE.forEach(function (letter, i) {
    var id = 'paint-' + letter;
    var input = h('input', { type: 'radio', name: 'paint', id: id, value: letter });
    if (letter === paint) input.checked = true;
    input.addEventListener('change', function () { paint = letter; });
    var label = h('label', { 'for': id, 'class': 'swatch-label' }, [h('span', { 'class': 'swatch f-' + letter, 'aria-hidden': 'true' }), (i + 1) + ' ' + V.SCHEME[letter].name]);
    $('palette').appendChild(h('span', { 'class': 'swatch-choice' }, [input, label]));
  });
  var faceNames = ['Up', 'Right', 'Front', 'Down', 'Left', 'Back'];
  for (var i = 0; i < 54; i++) {
    (function (i) {
      var cell = V.netCell(i), f = Math.floor(i / 9), k = i % 9, center = k === 4;
      var b = h('button', { 'class': 'sticker', type: 'button', tabindex: i === focusIndex ? '0' : '-1' });
      b.style.gridColumn = String(cell[0] + 1);
      b.style.gridRow = String(cell[1] + 1);
      if (center) b.setAttribute('aria-disabled', 'true');
      b.addEventListener('click', function () {
        if (center) { setVerdict('note', 'Centers stay put on a real cube, so they are fixed here.'); return; }
        editState[i] = paint;
        paintEditor();
      });
      b.addEventListener('focus', function () { focusIndex = i; });
      b.addEventListener('keydown', function (e) {
        var n = { 1: 'U', 2: 'R', 3: 'F', 4: 'D', 5: 'L', 6: 'B' }[e.key];
        if (n) { paint = n; $('paint-' + n).checked = true; e.preventDefault(); return; }
        var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        var c = V.netCell(i), target = null;
        for (var step = 1; step < 12 && target === null; step++) {
          var want = [c[0] + d[0] * step, c[1] + d[1] * step];
          for (var j = 0; j < 54; j++) { var cj = V.netCell(j); if (cj[0] === want[0] && cj[1] === want[1]) { target = j; break; } }
        }
        if (target !== null) moveFocus(target);
      });
      editorButtons.push(b);
      $('editor').appendChild(b);
      b.dataset.face = faceNames[f];
      b.dataset.pos = 'row ' + (Math.floor(k / 3) + 1) + ', column ' + (k % 3 + 1);
    })(i);
  }
  function moveFocus(j) {
    editorButtons.forEach(function (b, idx) { b.tabIndex = idx === j ? 0 : -1; });
    editorButtons[j].focus();
  }
  /* ring the stickers a check found wrong, until the pattern changes */
  function markWrong(stickers) {
    editorButtons.forEach(function (b, i) {
      var on = stickers.indexOf(i) >= 0;
      b.classList.toggle('wrong', on);
      if (on) b.setAttribute('aria-label', b.getAttribute('aria-label') + ', on a piece that cannot exist');
    });
  }
  function paintEditor() {
    editorButtons.forEach(function (b, i) {
      var letter = editState[i];
      b.className = 'sticker f-' + letter + (i % 9 === 4 ? ' center' : '');
      b.setAttribute('aria-label', b.dataset.face + ' face, ' + b.dataset.pos + ': ' + V.SCHEME[letter].name + (i % 9 === 4 ? ', center' : ''));
    });
    $('facelets').value = editState.join('');
  }
  function setVerdict(kind, title, body, detail) {
    var v = $('verdict');
    clear(v);
    v.className = 'verdict verdict-' + kind;
    v.appendChild(h('p', { 'class': 'verdict-title', text: title }));
    if (body) v.appendChild(h('p', { text: body }));
    if (detail) v.appendChild(h('p', { 'class': 'verdict-detail', text: 'In detail: ' + detail + '.' }));
  }
  var RULE_TITLES = { ok: 'Solvable', counts: 'Not solvable: the color counts are off', centers: 'Not solvable: two centers match',
    pieces: 'Not solvable: a piece that cannot exist', twist: 'Not solvable: one corner is twisted', flip: 'Not solvable: one edge is flipped',
    parity: 'Not solvable: two pieces are swapped' };
  function checkEditor() {
    if (!engineReady()) { setVerdict('note', 'Checking needs the engine, which is not loaded.', 'You can still put the cube on screen and try the layer-by-layer solver; it stops if the cube cannot be solved.'); return Promise.resolve(null); }
    return B.ask('check', { facelets: editState.join('') }).then(function (a) {
      if (!a.ok) { setVerdict('bad', 'Cubeology could not read that pattern.', a.error); return null; }
      setVerdict(a.solvable ? 'good' : 'bad', RULE_TITLES[a.rule] || a.rule, a.reason, a.solvable ? null : a.detail);
      paintEditor();
      if (a.rule === 'pieces') {
        markWrong(C.impossibleStickers(editState));
        $('verdict').appendChild(h('p', { 'class': 'verdict-detail', text: 'The ringed stickers are on pieces that no cube has, or has only once.' }));
      } else if (a.rule === 'twist' || a.rule === 'flip' || a.rule === 'parity') {
        $('verdict').appendChild(h('p', { 'class': 'verdict-detail', text: 'Every piece is real, so no single sticker is wrong. This rule is about the whole cube at once.' }));
      }
      return a;
    });
  }
  $('btn-edit-check').addEventListener('click', checkEditor);
  $('btn-edit-solve').addEventListener('click', function () {
    var go = function () {
      showTab('cube');
      view.flush(); view.clearQueue(); closeSolution();
      view.setState(editState.slice()); net.update(view.state);
      undoStack = []; turnsMade = 0; $('move-count').textContent = '0'; resetTimer();
      idle();
      if (engineReady()) solveShortest(); else solveStaged('lbl');
    };
    if (!engineReady()) { go(); return; }
    checkEditor().then(function (a) { if (a && a.solvable) go(); });
  });
  $('btn-edit-follow').addEventListener('click', function () {
    var go = function () { window.Follow.begin({ start: editState.slice(), scramble: null, method: $('follow-method').value }); };
    if (!engineReady()) { go(); return; }
    checkEditor().then(function (a) { if (a && a.solvable) go(); });
  });
  /* another screen asks for a cube to be painted: {text, go, onGo(stickers), back, onBack()}; state null keeps what is there */
  var wanted = null;
  function paintCube(state, o) {
    if (state) editState = state.slice();
    showTab('enter');
    paintEditor(); clear($('verdict')); $('verdict').className = 'verdict';
    wanted = o;
    $('enter-for-text').textContent = o.text;
    $('enter-for-go').textContent = o.go; $('enter-for-back').textContent = o.back;
    $('enter-for').hidden = false; $('btn-edit-follow').hidden = true;
    moveFocus(0);
  }
  function unwant() { var o = wanted; wanted = null; $('enter-for').hidden = true; $('btn-edit-follow').hidden = false; return o; }
  $('enter-for-go').addEventListener('click', function () { unwant().onGo(editState.slice()); });
  $('enter-for-back').addEventListener('click', function () { unwant().onBack(); });
  document.addEventListener('cubeology:tab', function (e) { if (e.detail !== 'enter' && wanted) unwant(); });
  $('btn-edit-copy').addEventListener('click', function () { view.flush(); editState = view.state.slice(); paintEditor(); setVerdict('note', 'Copied the cube on screen. Check it, or change stickers first.'); });
  $('btn-edit-clear').addEventListener('click', function () { editState = C.solved(); paintEditor(); setVerdict('note', 'Back to solved. Paint the stickers to match your cube.'); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-break]'), function (b) {
    b.addEventListener('click', function () {
      var s = C.solved(), cf = C.CORNER_FACELETS[0], ef = C.EDGE_FACELETS, kind = b.getAttribute('data-break');
      if (kind === 'twist') { var t = s[cf[0]]; s[cf[0]] = s[cf[2]]; s[cf[2]] = s[cf[1]]; s[cf[1]] = t; }
      else if (kind === 'flip') { var u = s[ef[0][0]]; s[ef[0][0]] = s[ef[0][1]]; s[ef[0][1]] = u; }
      else {
        var a0 = s[ef[0][0]], a1 = s[ef[0][1]];
        s[ef[0][0]] = s[ef[1][0]]; s[ef[0][1]] = s[ef[1][1]]; s[ef[1][0]] = a0; s[ef[1][1]] = a1;
      }
      editState = s;
      paintEditor();
      checkEditor();
    });
  });
  $('facelets-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = $('facelets').value.replace(/\s+/g, '').toUpperCase();
    if (text.length !== 54 || /[^URFDLB]/.test(text)) {
      setVerdict('bad', 'That is not 54 stickers.', 'Use exactly 54 letters, each one of U R F D L B (it has ' + text.length + ').');
      return;
    }
    editState = text.split('');
    paintEditor();
    setVerdict('note', 'Read. Press Check it.');
  });

  /* ===================== start ===================== */
  /* ===================== the engine's status ===================== */
  function showEngine(st) {
    var chip = $('engine-status'), note = $('engine-note');
    chip.className = 'engine engine-' + st.mode;
    chip.hidden = st.mode === 'wasm' || st.mode === 'api';     /* only worth a word while it loads or when it is missing */
    if (st.mode === 'starting') { chip.textContent = 'Loading the engine…'; return; }
    if (st.mode === 'wasm') chip.textContent = 'Engine ready, running in this page';
    else if (st.mode === 'api') chip.textContent = 'Engine ready, running on this computer';
    else chip.textContent = 'Engine not loaded';
    if (st.mode === 'none') {
      clear(note);
      note.appendChild(h('strong', { text: 'The solving engine is not in this copy of Cubeology' }));
      note.appendChild(document.createTextNode(' (' + st.reason + '). Turning, random-turn scrambles, and the explained ' +
        'layer-by-layer and CFOP solves still work. The shortest solve, checking a cube you enter, case names, and ' +
        'the math demos need it. To add it, run '));
      note.appendChild(h('code', { text: 'cargo build --release -p cube-wasm --target wasm32-unknown-unknown' }));
      note.appendChild(document.createTextNode(' and copy '));
      note.appendChild(h('code', { text: 'target/wasm32-unknown-unknown/release/cube_wasm.wasm' }));
      note.appendChild(document.createTextNode(' next to index.html, or open the app with '));
      note.appendChild(h('code', { text: 'cubeology serve' }));
      note.appendChild(document.createTextNode('.'));
      note.hidden = false;
    } else {
      note.hidden = true;
    }
    recognize();
  }
  /* registered only now that everything it touches exists: the engine may already be ready */
  B.onChange(showEngine);
  net.update(view.state);
  paintEditor();
  vectorsReady.then(function () { renderAlgs(); renderGuide(); renderSheet(); if (vectors) $('train-list').appendChild(trainerGrid()); });
  document.addEventListener('cubeology:tab', function (e) { if (e.detail === 'cube') { net.update(view.state); recognize(); } });
  select(areaOf(named()) ? named() : 'watch');
  toPart();
  idle();
  view.draw();

  window.CubeologyApp = { showOnCube: showOnCube, chips: chips, el: h, plural: plural,
    cases: function () { return vectors && { oll: vectors.oll.cases, pll: vectors.pll.cases }; }, view: view, engineReady: engineReady, vectorsReady: vectorsReady, library: library, showTab: showTab, current: currentTab,
    tick: function () { if (sound.on) sound.click(); }, randomTurns: randomTurns, seed: seed, tryIt: tryIt, paintCube: paintCube, lastSolve: lastSolve, setShapes: setShapes };
})();
