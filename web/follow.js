/* Follow along: solving the cube in your hands. One huge turn at a time, big enough to read from across the table; a tap
   anywhere goes on. Now and then it stops to ask if your cube looks like this one, because a slip found early is a small
   one. When it does not, you paint what you have (Enter your cube) and the rules in beside.js say which turn went wrong. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, V = root.CubeViews, B = root.CubeBackend, T = root.Timeline, W = root.Watch, L = root.Beside, A = root.Aloud, APP = root.CubeologyApp;
  var h = APP.el, plural = APP.plural;
  function $(id) { return document.getElementById(id); }
  var FAR = 14;            /* never more turns than this between two checks, unless a step is longer */
  var view = null, run = null, awake = null, asked = 0;
  var place = $('follow-place'), act = $('follow-act');

  /* ---------- a run: every turn from start to solved, and the places to stop and check ---------- */
  /* segments as in timeline.js, each with moves; scramble: how many of the turns only mix the cube up */
  function begin(o) {
    var id = ++asked;
    say('Working out the turns.');
    APP.showTab('follow');
    W.solve(o.scramble ? C.apply(o.start, o.scramble) : o.start, o.method, function (r) {
      if (id !== asked) return;
      if (!r.steps) { say('This cube cannot be solved: a piece is twisted, flipped, or swapped in a way no turns can undo.'); home(); return; }
      if (!r.steps.length) { say('That cube is solved already.'); home(); return; }
      say('');
      var first = o.scramble && o.scramble.length ? [{ id: 'scramble', kind: 'scramble', stage: 'Scramble', title: 'Mix it up', why: '', moves: o.scramble, pieces: null }] : [];
      start(o.start, first.concat(r.steps), r.how);
    });
  }
  function start(state, segments, how) {
    segments = segments.filter(function (s) { return s.moves.length; });
    var t = T.build(state, segments), checks = [], since = 0;
    segments.forEach(function (s, i) {
      var end = t.startOf(s) + s.moves.length, next = segments[i + 1];
      since += s.moves.length;
      if (next && (next.stage !== s.stage || since + next.moves.length > FAR)) { checks.push(end); since = 0; }
    });
    run = { t: t, how: how, checks: checks, pos: 0, sure: 0, mode: 'hold' };
    stayAwake(true);
    paint(true);
  }
  function home() { run = null; stayAwake(false); paint(); }
  function say(text) { $('follow-note').textContent = text; }

  /* phones put the screen out after half a minute; where the browser can stop that, it is asked to */
  function stayAwake(on) {
    if (!on) { if (awake) awake.release().catch(function () {}); awake = null; return; }
    if (!navigator.wakeLock || awake) return;
    navigator.wakeLock.request('screen').then(function (lock) {
      if (!run || awake) { lock.release(); return; }
      awake = lock;
      lock.addEventListener('release', function () { if (awake === lock) awake = null; });
    }, function () {});
  }

  /* ---------- what is on the screen ---------- */
  /* how to hold the cube so that it matches: read from the centers, because some steps turn the whole cube */
  function held(state) { return V.SCHEME[state[4]].name.toLowerCase() + ' on top and ' + V.SCHEME[state[22]].name.toLowerCase() + ' in front'; }
  function tile(move, cls) { return h('span', { 'class': 'tile-move ' + root.Strip.faceClass(move) + (cls ? ' ' + cls : ''), text: String(move) }); }
  function button(text, fn, cls) { var b = h('button', { type: 'button', 'class': cls || '', text: text }); b.addEventListener('click', fn); return b; }
  function clear(e) { e.textContent = ''; }
  function counts(move) { return 'xyz'.indexOf(move.base) < 0; }
  function counted(from, to) { var n = 0; for (var k = from; k < to; k++) if (counts(run.t.beats[k].move)) n++; return n; }

  function paint(focus) {
    $('follow-home').hidden = !!run;
    $('follow-play').hidden = !run;
    document.body.classList.toggle('following', !!run && APP.current() === 'follow');
    A.stop();
    if (!run) { $('follow-method').value = $('watch-method').value === 'short' ? 'short' : ($('watch-method').value === 'speed' ? 'speed' : 'lbl'); return; }
    if (!view) { view = new V.CubeView($('follow-canvas'), { zoom: 1.3 }); view.setMarks($('btn-watch-shapes').getAttribute('aria-pressed') === 'true'); }
    var screen = SCREENS[run.mode]();
    $('follow-play').setAttribute('data-mode', run.mode);
    clear(place); clear(act);
    (screen.place || []).forEach(function (e) { place.appendChild(e); });
    (screen.act || []).forEach(function (e) { act.appendChild(e); });
    $('follow-head').textContent = screen.head;
    $('follow-say').textContent = screen.say || '';
    $('follow-where').textContent = screen.where || '';
    $('follow-bar').style.setProperty('--done', String(run.pos / run.t.length));
    $('follow-read').textContent = [screen.head, screen.say].filter(Boolean).join('. ');
    if (A.on) A.say($('follow-read').textContent);
    view.setLit(null);
    (screen.cube || show)();
    if (focus) { var b = act.querySelector('.primary'); if (b) b.focus({ preventScroll: true }); }
  }
  function show() { view.flush(); view.setState(run.t.stateAt(run.pos)); }
  /* the cube as it is now, then the turn, so that what moves is what to do */
  function demo(state, move) {
    var mine = ++asked;
    view.flush(); view.setState(state);
    if (!move) return;
    root.setTimeout(function () { if (mine === asked && run) view.play([move], { ms: 620 }); }, 420);
  }

  var SCREENS = {
    hold: function () {
      var s = run.t.stateAt(run.pos), fresh = C.isSolved(s);
      return {
        head: fresh ? 'Start with a solved cube' : 'Hold your cube like this', say: 'Hold it with ' + held(s) + ', and keep it that way.',
        where: plural(counted(run.pos, run.t.length), 'turn', 'turns') + (run.t.segments[0].kind === 'scramble' ? ', to mix it up and solve it' : ' to go'),
        act: [button('My cube looks like this', function () { go('move'); }, 'primary big')].concat(fresh ? [button('It is mixed up already', function () { paintMine(); })] : [button('Mine looks different', function () { paintMine(); })])
      };
    },
    move: function () {
      var b = run.t.beats[run.pos], s = b.segment, from = run.t.startOf(s), state = run.t.stateAt(run.pos), left = counted(run.pos, run.t.length);
      var title = s.kind === 'scramble' ? 'Scramble' : s.stage + (s.title && s.title !== s.stage ? ': ' + s.title : '');
      return {
        head: '', say: root.Say.move(state, b.move, null), where: title + '. Turn ' + (run.pos - from + 1) + ' of ' + s.moves.length,
        place: [tile(b.move, 'huge')].concat(run.pos + 1 < run.t.length && run.checks.indexOf(run.pos + 1) < 0 ? [h('p', { 'class': 'follow-next', text: 'then ' + run.t.beats[run.pos + 1].move })] : []),
        act: [button('Done, next', next, 'primary big'), button('Back', back), button('Show me again', function () { demo(state, b.move); }), button('Mine looks different', function () { paintMine(); })],
        cube: function () { demo(state, b.move); }, left: left
      };
    },
    check: function () {
      var s = run.t.stateAt(run.pos), seg = run.t.beats[run.pos - 1].segment;
      return {
        head: 'Does yours look like this?', say: 'Hold it with ' + held(s) + '. Check the sides you can see.',
        where: seg.kind === 'scramble' ? 'The cube is mixed up' : 'After: ' + seg.stage,
        act: [button('Yes, carry on', function () { run.sure = run.pos; go('move'); }, 'primary big'), button('Mine looks different', function () { paintMine(); }), button('Back', back)]
      };
    },
    done: function () {
      return {
        head: 'Solved', say: 'That is the cube in your hands, done. Does yours agree?', where: plural(counted(0, run.t.length), 'turn', 'turns') + ' in all',
        act: [button('Yes', function () { home(); $('follow-go').focus(); }, 'primary big'), button('Mine looks different', function () { paintMine(); }), button('Back', back)]
      };
    },
    slip: function () { return run.found; }
  };
  function go(mode) { run.mode = mode; paint(true); }
  function next() {
    run.pos++;
    go(run.pos >= run.t.length ? 'done' : run.checks.indexOf(run.pos) >= 0 && run.sure !== run.pos ? 'check' : 'move');
  }
  function back() {
    if (run.mode === 'move' && !run.pos) { go('hold'); return; }
    if (run.mode === 'hold') return;
    run.pos = Math.max(0, run.pos - 1);
    if (run.sure > run.pos) run.sure = 0;
    go('move');
  }
  /* the big way on, for a tap or a key */
  function onward() { var b = act.querySelector('.primary'); if (b && run.mode !== 'slip') b.click(); }

  /* ---------- mine looks different ---------- */
  function paintMine(mine) {
    var s = L.upright(run.t.stateAt(run.pos));
    APP.paintCube(mine || s, {
      text: 'This is how your cube should look. Paint only the stickers that differ, holding it with yellow on top and blue in front.',
      go: 'Find my slip', onGo: compare, back: 'Back to the solve', onBack: function () { APP.showTab('follow'); paint(true); }
    });
  }
  function compare(cube) {
    APP.showTab('follow');
    var t = run.t, moves = t.beats.map(function (b) { return b.move; }), want = L.upright(t.stateAt(run.pos)).join('');
    if (cube.join('') === want) {
      found({ head: 'That is the same cube', say: 'What you painted is exactly what the solve expects, so nothing has gone wrong.', act: [button('Carry on', function () { run.sure = run.pos; go(run.pos >= t.length ? 'done' : 'move'); }, 'primary big'), again(cube)] });
      return;
    }
    var at = L.placeOf(t.stateAt(0), moves, run.pos, cube);
    if (at >= 0) {
      found({
        head: at >= t.length ? 'Yours is solved' : 'You are at turn ' + (at + 1), say: at < run.pos ? 'Nothing is wrong with your cube. It is where the solve was ' + plural(run.pos - at, 'turn', 'turns') + ' ago.' : 'Nothing is wrong with your cube. It is ' + plural(at - run.pos, 'turn', 'turns') + ' ahead of the screen.',
        act: [button('Go on from there', function () { run.pos = at; run.sure = at; go(at >= t.length ? 'done' : 'move'); }, 'primary big'), again(cube)]
      });
      return;
    }
    /* since the last time the two cubes agreed, and only if that explains nothing, from the very start */
    var slips = search(run.sure, cube);
    if (!slips.length && run.sure) slips = search(0, cube);
    if (slips.length) { showSlip(slips, 0, cube); return; }
    unexplained(cube);
  }
  function again(cube) { return button('Look at the stickers again', function () { paintMine(cube); }); }
  function found(screen) { run.found = screen; if (!screen.cube) screen.cube = show; go('slip'); }
  /* a slip on the turn that is on the screen counts too: it may be done already */
  function search(from, cube) {
    var t = run.t, out = [], seen = {};
    [run.pos, run.pos + 1].forEach(function (done) {
      if (done > t.length || done <= from) return;
      var moves = t.beats.slice(from, done).map(function (b) { return b.move; });
      L.slips(t.stateAt(from), moves, done - from, cube).forEach(function (s) {
        var key = (s.at + from) + ' ' + s.did;
        /* leaving out the turn that has not been asked for yet is not a slip */
        if (seen[key] || done > run.pos && s.at + from === run.pos && !s.did) return;
        seen[key] = true;
        out.push({ at: s.at + from, asked: s.asked, did: s.did, kind: s.kind, done: done, from: from });
      });
    });
    return out;
  }
  function words(s) {
    var a = String(s.asked), d = String(s.did);
    return s.kind === 'left out' ? 'You left out ' + a : s.kind === 'another side' ? 'You turned ' + d + ' where it asked for ' + a :
      s.kind === 'other way' ? 'You turned ' + s.asked.base + ' the other way' : s.kind === 'too far' ? 'You turned ' + s.asked.base + ' twice, not once' : 'You turned ' + s.asked.base + ' once, not twice';
  }
  function showSlip(slips, k, cube) {
    var s = slips[k], t = run.t, state = t.stateAt(s.at), seg = t.beats[s.at].segment, near = [];
    for (var i = Math.max(0, s.at - 2); i <= Math.min(s.done - 1, s.at + 2); i++) {
      near.push(h('figure', { 'class': i === s.at ? 'slip-here' : '' }, [tile(t.beats[i].move, i === s.at ? 'ring' : 'done'), h('figcaption', { text: i === s.at ? (s.did ? 'yours: ' + s.did : 'left out') : '' })]));
    }
    var fix = C.inverse(t.beats.slice(s.at + 1, s.done).map(function (b) { return b.move; })).concat(s.did ? [C.inverseMove(s.did)] : []);
    found({
      head: words(s), where: 'Turn ' + (s.at - t.startOf(seg) + 1) + ' of ' + seg.moves.length + ' in ' + seg.stage + ', ' + plural(s.done - s.at, 'turn', 'turns') + ' ago',
      say: slips.length === 1 ? 'Of all the single wrong turns there could be ' + (s.from ? 'since the last check' : 'since the start') + ', only this one gives the cube you painted.' :
        plural(slips.length, 'single wrong turn gives', 'different single wrong turns give') + ' the cube you painted. This is number ' + (k + 1) + '.',
      place: [h('div', { 'class': 'slip-tiles' }, near)],
      cube: function () { demo(state, s.did); },
      act: [
        button('Solve it from where it is', function () { fresh(cube); }, 'primary big'),
        button(fix.length ? 'Undo ' + plural(C.length(fix), 'turn', 'turns') + ' and put it right' : 'Put it right', function () {
          var wrong = C.apply(s.did ? C.applyMove(state, s.did) : state, t.beats.slice(s.at + 1, s.done).map(function (b) { return b.move; }));
          var rest = t.segments.slice(t.segments.indexOf(seg)).map(function (g, j) { return j ? g : Object.assign({}, g, { moves: g.moves.slice(s.at - t.startOf(seg)) }); });
          start(wrong, [{ id: 'undo', kind: 'solve', stage: 'Back to the slip', title: '', why: '', moves: fix, pieces: null }].concat(rest), run.how);
          go('hold');
        }),
        button('What it asked for', function () { demo(state, s.asked); })
      ].concat(s.did ? [button('What you did', function () { demo(state, s.did); })] : [])
        .concat(slips.length > 1 ? [button('See the next one that fits', function () { showSlip(slips, (k + 1) % slips.length, cube); })] : []).concat([again(cube)])
    });
  }
  /* a new solve from the cube as it is now */
  function fresh(cube) { begin({ start: cube, scramble: null, method: run.how }); }
  function unexplained(cube) {
    var id = ++asked;
    (APP.engineReady() ? B.ask('check', { facelets: cube.join('') }) : Promise.resolve(null)).then(function (a) {
      if (id !== asked || !run) return;
      W.solve(cube, 'lbl', function (r) {
        if (!r.steps || a && a.ok && !a.solvable) {
          found({ head: 'No turn can do this', say: (a && a.reason ? a.reason + ' ' : 'No cube that is only turned can look like the one you painted. ') + 'Look again at the stickers first. If they are right, a piece has been twisted or taken out.',
            act: [button('Look at the stickers again', function () { paintMine(cube); }, 'primary big'), button('Back to the solve', function () { go(run.pos ? 'check' : 'hold'); })] });
        } else {
          found({ head: 'More than one turn went differently', say: 'No single wrong turn gives the cube you painted. It can still be solved, so start again from how it is now. If a sticker was painted wrong, put that right first.',
            act: [button('Solve it from where it is', function () { fresh(cube); }, 'primary big'), again(cube)] });
        }
      });
    });
  }

  /* ---------- starting and steering ---------- */
  $('follow-go').addEventListener('click', function () {
    say('Choosing a position.');
    Promise.all([B.ready, APP.vectorsReady]).then(function () { return APP.engineReady() ? B.ask('scramble', { seed: APP.seed() }) : null; }).then(function (a) {
      begin({ start: C.solved(), scramble: a && a.ok ? C.parse(a.scramble) : APP.randomTurns(25), method: $('follow-method').value });
    });
  });
  $('follow-mine').addEventListener('click', function () { enterMine(); });
  function enterMine() {
    APP.paintCube(null, {
      text: 'Paint the cube in your hands, holding it with yellow on top and blue in front. Then solve it one turn at a time.',
      go: 'Follow along', onGo: function (cube) { begin({ start: cube, scramble: null, method: $('follow-method').value }); }, back: 'Back', onBack: function () { APP.showTab('follow'); }
    });
  }
  $('follow-stop').addEventListener('click', function () { home(); $('follow-go').focus(); });
  A.button($('follow-aloud'), $('follow-note-play'));
  A.onChange(function () { if (A.on && run && APP.current() === 'follow') A.say($('follow-read').textContent); });
  /* a tap anywhere that is not a control goes on; the cube can still be dragged */
  $('follow-stage').addEventListener('click', function (e) { if (!e.target.closest('button, canvas') && run && run.mode !== 'slip') onward(); });
  document.addEventListener('keydown', function (e) {
    if (APP.current() !== 'follow' || !run || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector('dialog[open]')) return;
    var tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT') return;
    if (e.key === '?') { root.Controls.showKeys(); e.preventDefault(); return; }
    if (e.target === $('follow-canvas')) return;
    if ((e.key === ' ' || e.key === 'Enter') && /^(BUTTON|A)$/.test(tag)) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); onward(); }
    else if (e.key === 'ArrowLeft' && run.mode !== 'slip') { e.preventDefault(); back(); }
  });
  $('follow-canvas').addEventListener('keydown', function (e) {
    var d = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
    if (d) { e.preventDefault(); view.spin(d[0], d[1]); }
  });
  document.addEventListener('cubeology:tab', function (e) {
    document.body.classList.toggle('following', !!run && e.detail === 'follow');
    if (e.detail !== 'follow') { A.stop(); stayAwake(false); } else if (run) { stayAwake(true); view.draw(); }
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && run && APP.current() === 'follow') stayAwake(true); });
  document.addEventListener('cubeology:shapes', function (e) { if (view) view.setMarks(e.detail); });
  paint();
  root.Follow = { begin: begin, compare: compare, get run() { return run; }, get view() { return view; } };
})(window);
