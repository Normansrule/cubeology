/* The race: one scramble, three ways to solve it, one turn each per beat. The cubes share one clock (timeline.js), and the
   three tracks are drawn to one scale, so how far apart the ways are can be seen without counting. On a phone there is
   room for one large cube; the tracks choose which. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, V = root.CubeViews, B = root.CubeBackend, T = root.Timeline, W = root.Watch, APP = root.CubeologyApp, h = APP.el;
  function $(id) { return document.getElementById(id); }
  var WAYS = [
    { id: 'lbl', name: 'Layer by layer', about: 'The way most people learn first' },
    { id: 'speed', name: 'The speedcuber way', about: 'The whole cross, pairs, then two algorithms' },
    { id: 'short', name: 'The shortest found', about: 'A computer’s search' }
  ];
  var lanes = WAYS.map(function (w, i) {
    var lane = { way: w, canvas: h('canvas', { role: 'img', 'aria-label': w.name + ': the cube' }), stage: h('p', { 'class': 'race-stage', text: w.about }), left: h('strong', { text: '' }), of: h('span', { text: '' }) };
    lane.box = h('section', { 'class': 'race-lane', 'aria-label': w.name }, [h('h2', { text: w.name }), lane.stage, lane.canvas, h('p', { 'class': 'race-count' }, [lane.left, lane.of])]);
    $('race-lanes').appendChild(lane.box);
    lane.pick = h('button', { type: 'button', 'class': 'race-pick', 'aria-pressed': i === 0 ? 'true' : 'false' }, [h('span', { 'class': 'race-name', text: w.name }), h('span', { 'class': 'race-of' })]);
    lane.track = h('span', { 'class': 'race-track', 'aria-hidden': 'true' });
    lane.pick.addEventListener('click', function () { front(i); });
    $('race-tracks').appendChild(h('div', { 'class': 'race-row' }, [lane.pick, lane.track]));
    return lane;
  });
  var player = null, line = null, asked = 0, longest = 0, done = '';

  function front(k) { lanes.forEach(function (l, i) { l.box.classList.toggle('front', i === k); l.pick.setAttribute('aria-pressed', i === k ? 'true' : 'false'); if (l.view) l.view.draw(); }); }
  function wide(m) { return 'xyz'.indexOf(m.base) >= 0; }

  function start(play) {
    var id = ++asked;
    if (player) { player.dispose(); player = null; }
    $('race-say').textContent = 'Choosing a position.';
    Promise.all([B.ready, APP.vectorsReady]).then(function () { return APP.engineReady() ? B.ask('scramble', { seed: APP.seed() }) : null; }).then(function (a) {
      if (id !== asked) return;
      show(a && a.ok ? C.parse(a.scramble) : APP.randomTurns(25), play);
    });
  }
  function show(scramble, play) {
    var id = ++asked, state = C.after(scramble), left = lanes.length;
    if (player) { player.dispose(); player = null; }
    lanes.forEach(function (lane) {
      W.solve(state, lane.way.id, function (r) {
        if (id !== asked) return;
        lane.solve = r;
        if (--left === 0) ready(scramble, state, play);
      });
    });
  }
  function ready(scramble, state, play) {
    longest = 0; done = '';
    waiting();
    lanes.forEach(function (lane) {
      /* a beat is a turn: turning the whole cube costs nothing, so it is done together with the turn after it */
      lane.beats = []; lane.states = [state];
      var at = state;
      lane.solve.steps.forEach(function (s) {
        s.moves.forEach(function (m) {
          if (wide(m)) { at = C.applyMove(at, m); if (lane.beats.length) lane.states[lane.states.length - 1] = at; else lane.states[0] = at; return; }
          at = C.applyMove(at, m);
          lane.beats.push({ move: m, stage: s.stage }); lane.states.push(at);
        });
      });
      lane.n = lane.beats.length;
      longest = Math.max(longest, lane.n);
      lane.box.querySelector('h2').textContent = lane.solve.how === lane.way.id ? lane.way.name : lane.way.name + ' (not loaded here)';
    });
    lanes.forEach(function (lane) {
      lane.track.textContent = '';
      lane.track.style.setProperty('--share', String(lane.n / longest));
      lane.bits = lane.beats.map(function (b) { var i = h('i', { 'class': root.Strip.faceClass(b.move) }); lane.track.appendChild(i); return i; });
      lane.pick.querySelector('.race-of').textContent = APP.plural(lane.n, 'turn', 'turns');
    });
    var long = lanes.filter(function (l) { return l.n === longest; })[0];
    line = T.build(state, [{ id: 'race', kind: 'solve', stage: 'Race', title: '', moves: long.beats.map(function (b) { return b.move; }) }]);
    $('race-seek').max = String(longest);
    $('race-box').classList.add('ready');
    player = T.player(line, {
      /* the player says which beat and how far through it; each lane draws its own cube there */
      view: {
        hold: function (_, move, share, k) { lanes.forEach(function (l) { var at = Math.min(k, l.n); l.view.hold(l.states[at], at < l.n && move ? l.beats[at].move : null, at < l.n ? share : 0); }); },
        crossfade: function () { lanes.forEach(function (l) { l.view.crossfade(); }); }
      },
      pace: function (_, ms) { return ms; },
      onChange: paint
    });
    player.setSpeed($('race-speed').value);
    $('race-scramble').textContent = 'The scramble: ' + C.format(scramble);
    paint(player);
    if (play) player.play();
  }
  function paint(p) {
    if (p !== player) return;
    var pos = p.pos, end = pos >= longest;
    lanes.forEach(function (l) {
      var at = Math.min(pos, l.n), togo = l.n - at;
      l.stage.textContent = togo === 0 ? 'Solved in ' + APP.plural(l.n, 'turn', 'turns') : (l.solve.how === 'short' ? 'No stages a person would recognize' : l.beats[at].stage);
      l.left.textContent = String(togo);
      l.of.textContent = ' ' + (togo === 1 ? 'turn' : 'turns') + ' to go, of ' + l.n;
      l.box.classList.toggle('home', togo === 0);
      l.bits.forEach(function (b, k) { b.classList.toggle('done', k < at); });
    });
    $('race-tracks').style.setProperty('--at', String(pos / longest));
    $('race-seek').value = String(pos);
    $('race-seek').setAttribute('aria-valuetext', 'Turn ' + pos + ' of ' + longest + '. To go: ' + lanes.map(function (l) { return l.way.name + ', ' + Math.max(0, l.n - pos); }).join('; '));
    $('race-play').textContent = p.playing ? 'Pause' : (end ? 'Again' : 'Play');
    $('race-back').disabled = pos === 0;
    $('race-next').disabled = end;
    $('race-count').textContent = 'Turn ' + pos + ' of ' + longest;
    say(pos, end);
  }
  /* said once for each cube that gets home, and not again for every turn */
  function say(pos, end) {
    var home = lanes.filter(function (l) { return pos >= l.n; }), key = end ? 'end' : home.map(function (l) { return l.way.id; }).join();
    if (key === done && pos) return;
    done = key;
    var short = lanes[2], text = 'Every cube gets one turn a beat. Whole-cube turns are free.';
    if (end) text = 'All three are home. ' + (short.solve.how === 'short' ? 'The shortest took ' + short.n + ' turns, and no person could have seen them coming. The longer ways can be learned, because each stage looks like something.' : '');
    else if (home.length) text = home.map(function (l) { return l.way.name; }).join(' and ') + (home.length === 1 ? ' is' : ' are') + ' home after ' + Math.max.apply(null, home.map(function (l) { return l.n; })) + ' turns. The others keep going.';
    $('race-say').textContent = text;
  }
  function toggle() {
    if (!player) { start(true); return; }
    if (player.playing) player.pause();
    else if (player.pos >= longest) { player.seek(0); again(player); } else player.play();
  }
  function again(p) { root.setTimeout(function () { if (player !== p) return; if (p.mode === 'rest') p.play(); else if (p.mode === 'scrub') again(p); }, 120); }

  $('race-start').addEventListener('click', function () { start(true); $('race-play').focus({ preventScroll: true }); });
  $('race-new').addEventListener('click', function () { start(true); });
  $('race-play').addEventListener('click', toggle);
  $('race-back').addEventListener('click', function () { player.back(); });
  $('race-next').addEventListener('click', function () { player.next(); });
  $('race-seek').addEventListener('input', function () { if (player) player.seek(Number(this.value)); });
  $('race-speed').addEventListener('change', function () { if (player) player.setSpeed(this.value); });
  root.Controls.listen({ here: function () { return APP.current() === 'race'; }, canvas: null, view: null, player: function () { return player; }, toggle: toggle });
  document.addEventListener('cubeology:tab', function (e) { if (e.detail !== 'race' && player) player.pause(); if (e.detail === 'race') { waiting(); lanes.forEach(function (l) { l.view.draw(); }); } });
  document.addEventListener('visibilitychange', function () { if (document.hidden && player) player.pause(); });
  document.addEventListener('cubeology:shapes', function (e) { lanes.forEach(function (l) { if (l.view) l.view.setMarks(e.detail); }); });
  /* three solved cubes wait at the line; drawn when the screen is first opened */
  function waiting() { lanes.forEach(function (l) { if (!l.view) l.view = new V.CubeView(l.canvas, { zoom: 1.25 }); l.view.setMarks($('btn-watch-shapes').getAttribute('aria-pressed') === 'true'); }); }
  front(0);
  if (APP.current() === 'race') waiting();
  root.Race = { show: show, get player() { return player; }, get lanes() { return lanes; } };
})(window);
