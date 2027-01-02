/* The Watch screen: press once and the computer scrambles the cube, then solves it, saying what each step does while the
   piece it is about stays lit. The cube, the caption, and the strip all follow one player (timeline.js), so whatever is
   on screen is always true of the cube on screen. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, S = root.CubeStages, V = root.CubeViews, B = root.CubeBackend, T = root.Timeline, APP = root.CubeologyApp, L = root.Beside, A = root.Aloud;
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

  /* Watch a cube being solved. start: a state; scramble: Moves to do to it first, or null; method: a name in METHODS.
     from: 'solve' begins at the first move of the solve instead of at the scramble. story: what has happened already, when
     the person turned the cube on the way (changed(), below); then from: 'yours' begins at their last turn. */
  function show(o) {
    var id = ++asked;
    if (!o.story) stop();
    if (!o.linked) forget();
    solve(o.story ? o.story.state : (o.scramble ? C.apply(o.start, o.scramble) : o.start), o.method, function (r) { if (id === asked) open(o, r); });
  }
  /* fn({how, steps, note}): the steps of one way to solve a state, or null when it cannot be solved. `how` is another way
     when the one asked for is not loaded, and `note` says so. */
  function solve(state, method, fn) {
    var how = METHODS[method] ? method : 'lbl';
    if (how === 'speed' && !APP.library()) { fn({ how: 'cfop', steps: staged(state, 'cfop'), note: 'The list of algorithms did not load, so this is the learner’s version.' }); return; }
    if (how !== 'short') { fn({ how: how, steps: staged(state, how) }); return; }
    if (!APP.engineReady()) { fn({ how: 'lbl', steps: staged(state, 'lbl'), note: 'The shortest way needs the solving engine, which is not loaded, so this is layer by layer.' }); return; }
    if (C.isSolved(state)) { fn({ how: how, steps: [] }); return; }
    /* a cube that was turned as a whole is the same cube to the engine, with each side named by where it is now */
    var named = {};
    [4, 13, 22, 31, 40, 49].forEach(function (i) { named[state[i]] = C.FACES[Math.floor(i / 9)]; });
    B.ask('solve', { facelets: state.map(function (l) { return named[l]; }).join('') }).then(function (a) {
      if (!a.ok || !a.solvable) { fn({ how: 'lbl', steps: staged(state, 'lbl') }); return; }
      fn({ how: 'short', steps: [{
        id: 'short', kind: 'solve', stage: 'Solution', title: plural(a.length, 'move', 'moves') + ', start to finish', pieces: null,
        why: 'Kociemba’s two-phase algorithm. First it turns the cube until every piece can be finished by U, D, and half turns of the sides, and then it finishes with only those.',
        moves: C.parse(a.solution)
      }] });
    });
  }
  function staged(state, how) {
    var r = how === 'speed' ? root.Speed.solve(state, APP.library()) : S.solve(state, how);
    if (!r.ok) return null;
    return r.steps.map(function (s, i) {
      return { id: how + i, kind: 'solve', stage: s.stage, title: s.head, why: s.say, more: s.why, moves: C.parse(s.moves.join(' ')), pieces: s.pieces };
    });
  }

  /* everything before the solve, and the solve */
  function tell(o, r) {
    var out = o.story ? o.story.segments.slice() : [], total = count(r.steps);
    if (!o.story && o.scramble && o.scramble.length) {
      out.push({
        id: 'scramble', kind: 'scramble', stage: 'Scramble', moves: o.scramble, pieces: null,
        title: 'Scrambling with ' + plural(o.scramble.length, o.random ? 'random turn' : 'turn', o.random ? 'random turns' : 'turns'),
        why: o.linked ? 'The scramble that came with the link.' : (o.random ? 'The solving engine is not loaded, so these are random turns. Some positions come up a little more often than others.' :
          'The computer picked a position first, every one equally likely, and worked out turns that lead there.')
      });
    }
    if (!o.story) {
      out.push({
        id: 'plan', kind: 'line', stage: 'Plan', moves: [], pieces: null, ms: 2600,
        title: plural(total, 'move', 'moves') + (r.steps.length > 1 ? ' in ' + plural(r.steps.length, 'step', 'steps') : '') + ' will solve it',
        why: r.note || METHODS[r.how].next
      });
    }
    return out.concat(r.steps);
  }
  /* turning the whole cube is not a move */
  function count(steps) { return steps.reduce(function (n, s) { return n + C.length(s.moves); }, 0); }

  function open(o, r) {
    var steps = r.steps, yours = o.story && o.story.turned.length;
    stop();
    writing = null;
    if (!steps) {
      choices('start');
      say('', 'This cube cannot be solved', 'A piece is twisted, flipped, or swapped in a way no turns can undo. Check it under Your cube.');
      return;
    }
    if (!steps.length && !yours) { choices('start'); view.setState(o.scramble ? C.apply(o.start, o.scramble) : o.start); say('', 'It is already solved', 'Scramble it first, and there will be something to watch.'); return; }
    var segments = tell(o, r), timeline = T.build(o.start, segments), at = 0;
    now = { timeline: timeline, steps: steps, total: count(steps), how: r.how, scramble: o.scramble, random: o.random, linked: o.linked, start: o.start, turned: o.story ? o.story.turned : [], story: o.story };
    now.begin = yours ? (steps.length ? timeline.startOf(steps[0]) : timeline.length) : timeline.startOf(steps[0]) - 1;
    captioned = null;
    $('watch-desk').classList.add('running');
    choices(null);
    if (o.at !== undefined) at = o.at; else if (o.from === 'yours') at = now.begin - 1;
    now.player = T.player(timeline, {
      view: view, at: at,
      hold: function (s) {
        if (A.on && s.title) { now.talking = true; A.say(s.title + '. ' + (s.why || ''), now.player.release); return Infinity; }
        return s.kind === 'solve' && !s.past && s.pieces ? PAUSE[now.player.speed] : 0;
      },
      onChange: follow
    });
    /* one step at a time, the move is what is read out, and the reason too where a step begins */
    var next = now.player.next;
    now.player.next = function () {
      var p = now.player.pos, beat = timeline.beats[p];
      if (A.on && beat) A.say((timeline.startOf(beat.segment) === p ? beat.segment.title + '. ' + (beat.segment.why || '') + ' ' : '') + (beat.move ? root.Say.move(timeline.stateAt(p), beat.move, beat.segment.pieces) : ''));
      next();
    };
    now.strip = root.Strip.mount($('watch-strip'), timeline, now.player);
    now.player.setSpeed($('watch-speed').value);
    if (o.from === 'solve') now.player.seek(now.begin);
    if (o.from === 'yours') {
      next();
      $('watch-note').textContent = steps.length ? 'You turned ' + root.CubeEngine.format(o.story.segments[o.story.segments.length - 1].moves) + '. From here the computer needs ' + plural(now.total, 'move', 'moves') + '. Press Play and it carries on.' : '';
    }
    else if (o.play && o.from !== 'solve') now.player.play(); else if (o.play) root.setTimeout(resume(now.player), 700);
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
    A.stop();
    if (now) { now.player.dispose(); now.strip.dispose(); now = null; }
    view.setLit(null); view.lookAt(null);
  }

  /* ---------- the caption, the light, and the view follow the player ---------- */
  function live(seg) { return seg.kind === 'solve' && !seg.past; }
  function turns(move) { return !!move && C.length([move]) === 1; }
  function follow(p) {
    if (!now || p !== now.player) return;
    var t = now.timeline, end = p.pos >= t.length, seg = t.segmentAt(p.pos), k = now.steps.indexOf(seg);
    now.strip.update();
    if (now.talking && !p.playing) { now.talking = false; A.stop(); }
    $('watch-play').textContent = p.playing ? 'Pause' : 'Play';
    /* a button that switches off drops the keyboard's place, so hand it on first */
    if (end && (document.activeElement === $('watch-play') || document.activeElement === $('watch-next'))) {
      choices('end'); $('btn-watch-again').focus({ preventScroll: true });
    }
    $('watch-play').disabled = end;
    $('watch-back').disabled = p.pos === 0;
    $('watch-next').disabled = end;
    var at = Math.min(p.pos, t.length - 1), beat = t.beats[at], done = 0;
    for (var i = 0; i < p.pos; i++) if (live(t.beats[i].segment) && turns(t.beats[i].move)) done++;
    $('watch-count').textContent = end && !now.total ? 'Solved' : !end && (seg.past || seg.kind === 'yours') ? (seg.past ? 'Before you turned it' : 'Your turn ' + (p.pos - t.startOf(seg) + 1) + ' of ' + seg.moves.length) : seg.kind === 'scramble' && !end ? 'Scramble turn ' + (p.pos + 1) + ' of ' + seg.moves.length :
      (beat.move && !end ? (!turns(beat.move) ? 'Turn the whole cube' : 'Move ' + (done + 1) + ' of ' + now.total) : (end ? 'All ' + now.total + ' moves done' : plural(now.total, 'move', 'moves') + ' to go'));

    var key = end ? 'end' : seg.id;
    if (key !== captioned && p.mode !== 'scrub' || captioned === null) {
      captioned = key;
      if (end) {
        if (now.total) say('Solved', 'Solved in ' + plural(now.total, 'move', 'moves') + (now.turned.length ? ' after yours' : ''), 'That was ' + METHODS[now.how].short +
          (now.steps.length > 1 ? ', in ' + plural(now.steps.length, 'step', 'steps') : '') + '. Drag the strip to go back to any moment.');
        else say('Solved', 'You solved it yourself', 'The last turn was yours, so there is nothing left for the computer to do.');
        if (A.on && p.playing !== true) A.say($('watch-head').textContent);
      } else {
        say(seg.past ? seg.stage + ', before you turned it' : seg.kind === 'yours' ? 'Your turns' : seg.kind === 'solve' ? seg.stage + (now.steps.length > 1 ? ', step ' + (k + 1) + ' of ' + now.steps.length : '') : (seg.kind === 'scramble' ? 'Scramble' : 'Scrambled'),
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
    now.player.seek(now.begin);
    root.setTimeout(resume(now.player), 900);
    $('watch-play').focus({ preventScroll: true });
  });
  $('btn-watch-try').addEventListener('click', function () {
    if (now) APP.tryIt(now.timeline.stateAt(now.begin));
  });
  $('watch-play').addEventListener('click', toggle);
  $('watch-back').addEventListener('click', function () { if (now) now.player.back(); });
  $('watch-next').addEventListener('click', function () { if (now) now.player.next(); });
  function toggle() { if (now) { if (now.player.playing) now.player.pause(); else now.player.play(); } }
  $('watch-speed').addEventListener('change', function () { if (now) now.player.setSpeed(this.value); });
  $('watch-method').addEventListener('change', function () {
    /* the same scramble, and the same turns of theirs, solved the other way */
    if (now) show({ start: now.start, scramble: now.scramble, random: now.random, linked: now.linked && !!now.story, story: now.story, method: this.value, from: 'solve', play: true });
  });
  $('btn-watch-shapes').addEventListener('click', function () {
    var on = this.getAttribute('aria-pressed') !== 'true';
    this.setAttribute('aria-pressed', on ? 'true' : 'false');
    APP.setShapes(on);
  });

  /* ---------- the person turns the cube, and the computer carries on from there ---------- */
  var writing = null;      /* the story while the computer is still working on the rest of it */
  /* what has happened when `moves` are done at beat `at` of `was`: {segments, turned, state} */
  function changed(was, at, moves) {
    var t = was.timeline, past = [], turned = was.turned;
    t.segments.forEach(function (s) {
      var from = t.startOf(s), length = Math.max(1, s.moves.length);
      if (from >= at) return;
      var copy = Object.assign({}, s, { past: s.kind === 'solve' || undefined });
      if (from + length > at) {
        copy.moves = s.moves.slice(0, at - from);
        if (s.kind === 'scramble') copy.title = 'Scrambling, until you stepped in';
      }
      if (!s.past && s.kind === 'solve') copy.id = 'past' + turned.length + s.id;
      past.push(copy);
    });
    /* going back before earlier turns of theirs writes a new ending over them */
    var kept = past.filter(function (s) { return s.kind === 'yours'; }).length, last = past[past.length - 1];
    if (last && last.kind === 'yours') {
      turned = turned.slice(0, kept);
      turned[kept - 1] = Object.assign({}, turned[kept - 1], { moves: last.moves.concat(moves) });
      past[past.length - 1] = yours(last.id, turned[kept - 1].moves);
    } else {
      turned = turned.slice(0, kept).concat({ at: at, method: kept < turned.length ? turned[kept].method : was.how, moves: moves });
      past.push(yours('yours' + kept, moves));
    }
    return { segments: past, turned: turned, state: C.apply(t.stateAt(at), moves) };
  }
  function yours(id, moves) {
    return { id: id, kind: 'yours', stage: 'Your turns', title: 'You turned ' + C.format(moves), why: 'The computer solved the cube again from where you left it.', moves: moves, pieces: null };
  }
  function turnIt(moves) {
    if (!now) return;
    /* a second turn can come before the computer has answered the first */
    var story = writing ? changed({ timeline: T.build(now.start, writing.segments), turned: writing.turned, how: now.how }, Infinity, moves) : changed(now, now.player.land(), moves);
    writing = story;
    show({ start: now.start, scramble: now.scramble, random: now.random, story: story, method: $('watch-method').value, from: 'yours' });
  }
  function takeBack() {
    var t = now && now.turned[now.turned.length - 1];
    if (!t || now.player.land() !== now.begin) { $('watch-note').textContent = 'There is no turn of yours to take back here.'; return; }
    turnIt([C.inverseMove(t.moves[t.moves.length - 1])]);
  }
  function turning() { return !!now && $('btn-watch-turn').getAttribute('aria-pressed') === 'true'; }
  root.Turning.pad($('watch-pad'), turnIt);
  root.Turning.listen({ here: function () { return APP.current() === 'watch' && turning(); }, onMoves: turnIt, onUndo: takeBack });
  $('btn-watch-turn').addEventListener('click', function () {
    var on = this.getAttribute('aria-pressed') !== 'true';
    this.setAttribute('aria-pressed', on ? 'true' : 'false');
    $('watch-pad').hidden = !on;
    $('panel-watch').classList.toggle('turning', on);
    if (on && now) { now.player.pause(); $('watch-pad').scrollIntoView({ block: 'nearest' }); $('watch-note').textContent = 'Turn any side. The computer solves it again from wherever you leave it.'; }
    else $('watch-note').textContent = '';
  });

  /* ---------- a link to this moment ---------- */
  function forget() {
    $('watch-note').textContent = '';
    $('watch-link').hidden = true;
    if (/^#watch\//.test(location.hash)) history.replaceState(null, '', '#watch');
  }
  $('btn-watch-link').addEventListener('click', function () {
    if (!now) return;
    now.player.pause();
    var url = location.href.split('#')[0] + L.link({ method: now.how, pos: now.player.pos, start: now.start, scramble: now.scramble, turned: now.turned });
    if (!L.readLink(url.slice(url.indexOf('#')))) { $('watch-note').textContent = 'There are too many turns of yours in this solve to fit in a link.'; return; }
    var local = /^(localhost|127\.|\[::1\])/.test(location.hostname) ? ' This copy of Cubeology runs on your own computer, so the link works only here.' : '';
    function done(text) { $('watch-note').textContent = text + ' It opens at this moment, with this scramble.' + local; }
    function byHand() { var f = $('watch-link'); f.hidden = false; f.value = url; f.focus(); f.select(); done('Copy the link from the box.'); }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { done('Link copied.'); }, byHand); else byHand();
  });
  function openLink() {
    if (!/^#watch\/./.test(location.hash)) return;
    var want = L.readLink(location.hash), id = ++asked;
    if (!want) { stop(); forget(); choices('start'); say('', IDLE_HEAD, IDLE_SAY); $('watch-desk').classList.remove('running'); $('watch-note').textContent = 'That link is not complete, so here is the start instead.'; return; }
    Promise.all([B.ready, APP.vectorsReady]).then(function () {
      if (id !== asked) return;
      var ways = want.turned.map(function (t) { return t.method; }).concat(want.method), o = { start: want.start, scramble: want.scramble.length ? want.scramble : null, linked: true }, same = true;
      (function chapter(k, story) {
        solve(story ? story.state : C.apply(want.start, want.scramble), ways[k], function (r) {
          if (id !== asked) return;
          if (r.how !== ways[k]) same = false;
          var part = Object.assign({ story: story }, o);
          if (k < want.turned.length && r.steps) {
            var t = T.build(want.start, tell(part, r));
            chapter(k + 1, changed({ timeline: t, turned: story ? story.turned : [], how: r.how }, t.clamp(want.turned[k].at), want.turned[k].moves));
            return;
          }
          $('watch-method').value = r.how;
          open(Object.assign(part, { at: want.pos }), r);
          $('watch-note').textContent = same ? '' : 'Part of Cubeology did not load here, so this is the same scramble solved another way.';
        });
      })(0, null);
    });
  }
  window.addEventListener('hashchange', openLink);

  A.button($('btn-watch-aloud'), $('watch-note'));
  A.onChange(function () { if (!A.on && now) now.player.release(); });
  $('btn-watch-own').addEventListener('click', function () {
    if (now) root.Follow.begin({ start: now.start, scramble: now.scramble, method: now.how });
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
  openLink();
  root.Watch = { show: show, solve: solve, view: view, get player() { return now && now.player; }, get timeline() { return now && now.timeline; } };
})(window);
