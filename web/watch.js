/* The Watch screen: press once and the computer scrambles the cube, then solves it, saying what each step does while the
   piece it is about stays lit. The cube, the caption, and the strip all follow one player (timeline.js), so whatever is
   on screen is always true of the cube on screen. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, S = root.CubeStages, V = root.CubeViews, B = root.CubeBackend, T = root.Timeline, APP = root.CubeologyApp;
  function $(id) { return document.getElementById(id); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  var METHODS = {
    lbl: { short: 'layer by layer', next: 'Next, layer by layer: the way most people learn first.' },
    speed: { short: 'the speedcuber way', next: 'Next, the speedcuber way, CFOP (cross, first two layers, orientation, permutation): the cross in one go, the quickest pair each time, and one algorithm for each half of the last layer.' },
    cfop: { short: 'by CFOP for learners', next: 'Next, CFOP (cross, first two layers, orientation, permutation) with only a few algorithms to know, so it takes more moves.' },
    short: { short: 'the shortest way I can find', next: 'Next, the shortest way I can find. A person could not see these moves coming.' }
  };
  /* milliseconds to look at the lit piece before its moves begin, by speed */
  var PAUSE = { slow: 3200, normal: 1700, fast: 220 };
  var IDLE_HEAD = $('watch-head').textContent, IDLE_SAY = $('watch-say').textContent;

  var view = new V.CubeView($('watch-canvas'), { zoom: 1.38 });
  var now = null;        /* what is being watched: {timeline, player, strip, scramble, method, random, title} */
  var asked = 0;         /* each press gets a number, so an answer that comes late to an older press is dropped */
  var captioned = null;  /* the caption on screen, so it is written once per step and not once per frame */

  function say(where, head, text, why) {
    $('watch-where').textContent = where;
    $('watch-head').textContent = head;
    $('watch-say').textContent = text;
    $('watch-why').textContent = why || '';
    $('watch-more').hidden = !why;
    if (!why) $('watch-more').open = false;
  }
  function choices(which) {
    $('watch-start').hidden = which !== 'start';
    $('watch-end').hidden = which !== 'end';
  }

  /* ---------- one press ---------- */
  function startOver() {
    var id = ++asked;
    stop();
    choices(null);
    say('Scramble', 'Choosing a position', 'Any position a real cube can reach, each as likely as any other.');
    B.ready.then(function () { return APP.engineReady() ? B.ask('scramble', { seed: APP.seed() }) : null; }).then(function (a) {
      if (id !== asked) return;
      var random = !(a && a.ok), moves = random ? APP.randomTurns(25) : C.parse(a.scramble);
      show({ start: C.solved(), scramble: moves, random: random, method: method(), play: true });
    });
  }
  function method() { return $('watch-method').value; }

  /* Watch a cube being solved. start: a state; scramble: Moves to do to it first, or null; method: 'lbl', 'cfop', or
     'short'. from: 'solve' begins at the first move of the solve instead of at the scramble. */
  function show(o) {
    var id = ++asked, mixed = o.scramble ? C.apply(o.start, o.scramble) : o.start, how = METHODS[o.method] ? o.method : 'lbl';
    stop();
    if (how === 'speed' && !APP.library()) { open(o, 'cfop', staged(mixed, 'cfop'), 'The list of algorithms did not load, so this is the learner’s version.'); return; }
    if (how !== 'short') { open(o, how, staged(mixed, how)); return; }
    if (!APP.engineReady()) { open(o, 'lbl', staged(mixed, 'lbl'), 'The shortest way needs the solving engine, which is not loaded, so this is layer by layer.'); return; }
    B.ask('solve', { facelets: mixed.join('') }).then(function (a) {
      if (id !== asked) return;
      var ok = a.ok && a.solvable;
      open(o, ok ? 'short' : 'lbl', ok ? [{
        id: 'short', kind: 'solve', stage: 'Solution', title: plural(a.length, 'move', 'moves') + ', start to finish', pieces: null,
        why: 'Kociemba’s two-phase algorithm. First it turns the cube until every piece can be finished by U, D, and half turns of the sides, and then it finishes with only those.',
        moves: C.parse(a.solution)
      }] : staged(mixed, 'lbl'));
    });
  }
  function staged(state, how) {
    var r = how === 'speed' ? root.Speed.solve(state, APP.library()) : S.solve(state, how);
    if (!r.ok) return null;
    return r.steps.map(function (s, i) {
      return { id: how + i, kind: 'solve', stage: s.stage, title: s.head, why: s.say, more: s.why, moves: C.parse(s.moves.join(' ')), pieces: s.pieces };
    });
  }

  function open(o, how, steps, note) {
    if (!steps) {
      choices('start');
      say('', 'This cube cannot be solved', 'A piece is twisted, flipped, or swapped in a way no turns can undo. Check it under Your cube.');
      return;
    }
    if (!steps.length) { choices('start'); view.setState(o.start); say('', 'It is already solved', 'Scramble it first, and there will be something to watch.'); return; }
    var segments = [], total = steps.reduce(function (n, s) { return n + C.length(s.moves); }, 0);      /* turning the whole cube is not a move */
    if (o.scramble && o.scramble.length) {
      segments.push({
        id: 'scramble', kind: 'scramble', stage: 'Scramble', moves: o.scramble, pieces: null,
        title: 'Scrambling with ' + plural(o.scramble.length, o.random ? 'random turn' : 'turn', o.random ? 'random turns' : 'turns'),
        why: o.random ? 'The solving engine is not loaded, so these are random turns. Some positions come up a little more often than others.' :
          'The computer picked a position first, every one equally likely, and worked out turns that lead there.'
      });
    }
    segments.push({
      id: 'plan', kind: 'line', stage: 'Plan', moves: [], pieces: null, ms: 2600,
      title: plural(total, 'move', 'moves') + (steps.length > 1 ? ' in ' + plural(steps.length, 'step', 'steps') : '') + ' will solve it',
      why: note || METHODS[how].next
    });
    segments = segments.concat(steps);

    var timeline = T.build(o.start, segments);
    now = { timeline: timeline, steps: steps, total: total, how: how, scramble: o.scramble, random: o.random, start: o.start, plan: segments.indexOf(steps[0]) - 1 };
    captioned = null;
    $('watch-desk').classList.add('running');
    choices(null);
    now.player = T.player(timeline, {
      view: view,
      hold: function (s) { return s.kind === 'solve' && s.pieces ? PAUSE[now.player.speed] : 0; },
      onChange: follow
    });
    now.strip = root.Strip.mount($('watch-strip'), timeline, now.player);
    now.player.setSpeed($('watch-speed').value);
    if (o.from === 'solve') now.player.seek(timeline.startOf(segments[now.plan]));
    if (o.play && o.from !== 'solve') now.player.play(); else if (o.play) root.setTimeout(resume(now.player), 700);
    follow(now.player);
  }
  /* play once the cube has finished gliding to where it was sent */
  function resume(player) {
    return function again() {
      if (!now || now.player !== player || player.playing) return;
      if (player.mode === 'scrub') root.setTimeout(again, 120); else if (player.mode === 'rest') player.play();
    };
  }
  function stop() {
    if (now) { now.player.dispose(); now.strip.dispose(); now = null; }
    view.setLit(null); view.lookAt(null);
  }

  /* ---------- the caption, the light, and the view follow the player ---------- */
  function turns(move) { return !!move && C.length([move]) === 1; }
  function follow(p) {
    if (!now || p !== now.player) return;
    var t = now.timeline, end = p.pos >= t.length, seg = t.segmentAt(p.pos), k = now.steps.indexOf(seg);
    now.strip.update();
    $('watch-play').textContent = p.playing ? 'Pause' : 'Play';
    /* a button that switches off drops the keyboard's place, so hand it on first */
    if (end && (document.activeElement === $('watch-play') || document.activeElement === $('watch-next'))) {
      choices('end'); $('btn-watch-again').focus({ preventScroll: true });
    }
    $('watch-play').disabled = end;
    $('watch-back').disabled = p.pos === 0;
    $('watch-next').disabled = end;
    var at = Math.min(p.pos, t.length - 1), beat = t.beats[at], done = 0;
    for (var i = 0; i < p.pos; i++) if (t.beats[i].segment.kind === 'solve' && turns(t.beats[i].move)) done++;
    $('watch-count').textContent = seg.kind === 'scramble' && !end ? 'Scramble turn ' + (p.pos + 1) + ' of ' + seg.moves.length :
      (beat.move && !end ? (!turns(beat.move) ? 'Turn the whole cube' : 'Move ' + (done + 1) + ' of ' + now.total) : (end ? 'All ' + now.total + ' moves done' : plural(now.total, 'move', 'moves') + ' to go'));

    var key = end ? 'end' : seg.id;
    if (key !== captioned && p.mode !== 'scrub' || captioned === null) {
      captioned = key;
      if (end) {
        say('Solved', 'Solved in ' + plural(now.total, 'move', 'moves'), 'That was ' + METHODS[now.how].short +
          (now.steps.length > 1 ? ', in ' + plural(now.steps.length, 'step', 'steps') : '') + '. Drag the strip to go back to any moment.');
      } else {
        say(seg.kind === 'solve' ? seg.stage + (now.steps.length > 1 ? ', step ' + (k + 1) + ' of ' + now.steps.length : '') : (seg.kind === 'scramble' ? 'Scramble' : 'Scrambled'),
          seg.title, seg.why, seg.more);
      }
      choices(end ? 'end' : null);
      tiles(end ? null : seg);
    }
    if (!end) paintTiles(p.pos - t.startOf(seg));
    /* on a phone there is room for the reason or the move, so the reason gives way once the moves begin (app.css) */
    $('watch-desk').previousElementSibling.classList.toggle('moving', !end && seg.kind === 'solve' && (p.pos > t.startOf(seg) || p.mode === 'turn' || !seg.pieces));
    if (p.mode !== 'scrub') $('watch-move').textContent = !end && beat.move && seg.kind === 'solve' ? root.Say.move(t.stateAt(at), beat.move, seg.pieces) : '';

    /* light the step's piece; before its first move, lean until the piece can be seen, then come back so that R is on the right */
    var lit = !end && seg.pieces && p.mode !== 'scrub' ? seg.pieces : null, wanted = lit ? lit.join() : '';
    if (wanted !== now.lit) { now.lit = wanted; view.setLit(lit); }
    var lean = lit && lit.length <= 2 && p.mode !== 'turn' && p.pos === t.startOf(seg) ? wanted : '';
    if (lean !== now.lean) { now.lean = lean; view.lookAt(lean ? lit : null); }
  }
  function tiles(seg) {
    var row = $('watch-moves');
    row.textContent = '';
    if (!seg || seg.kind === 'line') return;
    seg.moves.forEach(function (m) {
      var s = document.createElement('span');
      s.className = 'tile-move ' + root.Strip.faceClass(m);
      s.textContent = String(m);
      row.appendChild(s);
    });
  }
  function paintTiles(pos) {
    Array.prototype.forEach.call($('watch-moves').children, function (s, i) {
      s.classList.toggle('done', i < pos);
      s.classList.toggle('now', i === pos);
    });
  }

  /* ---------- controls ---------- */
  $('btn-watch-start').addEventListener('click', startOver);
  $('btn-watch-again').addEventListener('click', startOver);
  $('btn-watch-new').addEventListener('click', startOver);
  $('btn-watch-slow').addEventListener('click', function () {
    if (!now) return;
    $('watch-speed').value = 'slow';
    now.player.setSpeed('slow');
    now.player.seek(now.timeline.startOf(now.timeline.segments[now.plan]));
    root.setTimeout(resume(now.player), 900);
    $('watch-play').focus({ preventScroll: true });
  });
  $('btn-watch-try').addEventListener('click', function () {
    if (now) APP.tryIt(now.timeline.stateAt(now.timeline.startOf(now.timeline.segments[now.plan])));
  });
  $('watch-play').addEventListener('click', toggle);
  $('watch-back').addEventListener('click', function () { if (now) now.player.back(); });
  $('watch-next').addEventListener('click', function () { if (now) now.player.next(); });
  function toggle() { if (now) { if (now.player.playing) now.player.pause(); else now.player.play(); } }
  $('watch-speed').addEventListener('change', function () { if (now) now.player.setSpeed(this.value); });
  $('watch-method').addEventListener('change', function () {
    /* the same scramble, solved the other way */
    if (now) show({ start: now.start, scramble: now.scramble, random: now.random, method: this.value, from: 'solve', play: true });
  });
  $('btn-watch-shapes').addEventListener('click', function () {
    var on = this.getAttribute('aria-pressed') !== 'true';
    this.setAttribute('aria-pressed', on ? 'true' : 'false');
    APP.setShapes(on);
  });

  root.Controls.listen({
    here: function () { return APP.current() === 'watch'; }, canvas: $('watch-canvas'), view: view, player: function () { return now && now.player; }
  });
  /* leaving the screen pauses it */
  document.addEventListener('cubeology:tab', function (e) {
    if (e.detail === 'watch') { view.draw(); if (now) now.strip.update(); } else if (now) now.player.pause();
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && now) now.player.pause(); });

  document.addEventListener('cubeology:shapes', function (e) { view.setMarks(e.detail); });

  choices('start');
  say('', IDLE_HEAD, IDLE_SAY);
  root.Watch = { show: show, view: view, get player() { return now && now.player; }, get timeline() { return now && now.timeline; } };
})(window);
