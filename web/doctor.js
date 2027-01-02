/* The solve doctor: where the turns in your own solve went. Paste a scramble and a solve, or bring the last one from
   Turn a cube, and it is split into its stages from the turns alone (beside.js), with the fewest turns Cubeology knows
   for the same stage from the same position beside each. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, V = root.CubeViews, T = root.Timeline, L = root.Beside, APP = root.CubeologyApp, h = APP.el, plural = APP.plural;
  function $(id) { return document.getElementById(id); }
  var EXAMPLE = {
    /* as it was written down, comments and all */
    scramble: "L U2 D R' F2 R2 L2 U R' F' D2 F2 D2 B U L2 B2",
    solve: "F' R' D' R y R U' R' u' // X-Cross\nU' R U R' // F2L-2\ny' L' U2' L U' L' U L // F2L-3\nd U R' U' R U R' U' R // F2L-4\nU' R U2 R2 F R F' R U2 R' // LL",
    from: 'Feliks Zemdegs, 4.22 seconds, Cube for Cambodia 2018, as written down on ruwix.com (“Feliks Zemdegs 4.22”, 6 May 2018).'
  };
  var view = null, player = null, strip = null, times = null;

  function read(id, what) {
    var r = C.tryParse($(id).value.replace(/\/\/[^\n]*/g, ' '));
    if (r.error) return { error: 'Could not read the ' + what + ' ' + r.error + '.' };
    return r.moves.length ? r : { error: 'Write the ' + what + ' first, for example R U R′ U′.' };
  }
  function check() {
    var a = read('doctor-scramble', 'scramble'), b = a.error ? a : read('doctor-solve', 'solve');
    $('doctor-error').textContent = b.error || '';
    if (b.error) { close(); return; }
    APP.vectorsReady.then(function () { open(C.after(a.moves), b.moves, null); });
  }
  function close() { $('doctor-result').hidden = true; if (player) { player.dispose(); strip.dispose(); player = null; } }

  function row(cells, head) { return h('tr', {}, cells.map(function (c, i) { return h(head ? 'th' : (i ? 'td' : 'th'), head ? { scope: 'col' } : (i ? {} : { scope: 'row' }), [c]); })); }
  function open(start, moves, when) {
    var lib = APP.library(), d = L.doctor(start, moves, lib), last = L.lastLayer(start, moves, d, lib);
    close();
    times = when;
    $('doctor-result').hidden = false;
    var extra = d.stages.filter(function (s) { return s.best !== null && s.turns > s.best; }).sort(function (a, b) { return (b.turns - b.best) - (a.turns - a.best); })[0];
    $('doctor-head').textContent = plural(d.turns, 'turn', 'turns') + (d.solved ? '' : ', and the cube is not solved');
    $('doctor-say').textContent = !d.known ? 'These turns do not build a cross first, so there are no cross and pairs to measure. You can still watch the solve below.' :
      (d.solved ? '' : 'The last turn leaves the cube unsolved. A turn may be missing or written wrong. ') +
      (extra ? 'The most extra turns went into ' + quiet(extra.name) + ': ' + extra.turns + ', where ' + extra.best + ' would do.' : 'No stage took more turns than the fewest Cubeology knows.') +
      ' The cross is on ' + V.SCHEME[d.color].name.toLowerCase() + '.';
    table(d, last);
    film(start, moves, d);
    $('doctor-head').focus({ preventScroll: true });
    $('doctor-result').scrollIntoView({ block: 'start', behavior: root.Motion.reduced() ? 'auto' : 'smooth' });
  }
  function quiet(name) { return name.charAt(0).toLowerCase() + name.slice(1); }
  function table(d, last) {
    var place = $('doctor-table');
    place.textContent = '';
    if (!d.known) return;
    var most = Math.max.apply(null, d.stages.map(function (s) { return s.turns; }).concat(1));
    var body = d.stages.map(function (s) {
      var cells = [h('span', { text: s.name }), bar(s, most), h('span', { text: s.best === null ? 'not compared' : String(s.best) }), h('span', { text: s.best === null ? '' : String(Math.max(0, s.turns - s.best)) })];
      if (times) cells.push(h('span', { text: pause(s) }));
      return row(cells);
    });
    place.appendChild(h('table', { 'class': 'doctor-table' }, [
      h('caption', { text: 'Fewest: the fewest turns Cubeology knows for that stage from the position you were in. Each is for its own moment, so they do not add up to a better solve: another cross would have led to other pairs.' }),
      h('thead', {}, [row(['Stage', 'Your turns', 'Fewest', 'Extra'].concat(times ? ['Pause before it'] : []), true)]), h('tbody', {}, body)
    ]));
    if (last && d.stages.filter(function (s) { return s.levels[0] >= 6; }).length > 1) {
      place.appendChild(h('p', { 'class': 'hint', text: 'The whole last layer took you ' + plural(last.yours, 'turn', 'turns') + '. The Library’s best two algorithms for it take ' + last.best + '.' }));
    }
  }
  function bar(s, most) {
    var track = h('span', { 'class': 'doctor-bar', 'aria-hidden': 'true' });
    track.style.setProperty('--all', String(s.turns / most));
    track.style.setProperty('--best', String(s.best === null || !s.turns ? 1 : Math.min(1, s.best / s.turns)));
    return h('span', { 'class': 'doctor-turns' }, [h('strong', { text: String(s.turns) }), track]);
  }
  function pause(s) {
    if (!s.turns || !s.from) return '';
    return ((times[s.from] - times[s.from - 1]) / 1000).toFixed(1) + ' seconds';
  }
  /* your own solve on the strip, to go through turn by turn */
  function film(start, moves, d) {
    var segs = d.known ? d.stages.filter(function (s) { return s.moves.length; }).map(function (s, i) { return { id: 's' + i, kind: 'solve', stage: s.name, title: s.name, why: '', moves: s.moves, pieces: null }; }) :
      [{ id: 'all', kind: 'solve', stage: 'Your solve', title: '', why: '', moves: moves, pieces: null }];
    if (!view) { view = new V.CubeView($('doctor-canvas'), { zoom: 1.25 }); view.setMarks($('btn-watch-shapes').getAttribute('aria-pressed') === 'true'); }
    var t = T.build(start, segs);
    player = T.player(t, { view: view, onChange: function (p) { if (p === player && strip) paint(p, t); } });
    strip = root.Strip.mount($('doctor-strip'), t, player, {
      label: 'Your solve', describe: function (pos) { return pos >= t.length ? 'The end, after turn ' + t.length : 'Turn ' + (pos + 1) + ' of ' + t.length + ', ' + t.beats[pos].move + ', ' + t.beats[pos].segment.stage; }
    });
    paint(player, t);
  }
  function paint(p, t) {
    strip.update();
    $('doctor-play').textContent = p.playing ? 'Pause' : 'Play';
    $('doctor-back').disabled = p.pos === 0;
    $('doctor-next').disabled = p.pos >= t.length;
    $('doctor-count').textContent = p.pos >= t.length ? 'The end' : t.beats[p.pos].segment.stage + ', ' + t.beats[p.pos].move;
  }
  function toggle() {
    if (!player) return;
    if (player.playing) { player.pause(); return; }
    if ($('doctor-next').disabled) { player.seek(0); var p = player; (function again() { root.setTimeout(function () { if (player !== p) return; if (p.mode === 'scrub') again(); else if (p.mode === 'rest') p.play(); }, 120); })(); } else player.play();
  }

  $('doctor-form').addEventListener('submit', function (e) { e.preventDefault(); $('doctor-from').textContent = ''; check(); });
  $('doctor-example').addEventListener('click', function () {
    $('doctor-scramble').value = EXAMPLE.scramble; $('doctor-solve').value = EXAMPLE.solve;
    $('doctor-from').textContent = EXAMPLE.from;
    check();
  });
  function lastSolve() {
    var s = APP.lastSolve();
    if (!s) { $('doctor-error').textContent = 'There is no solve to bring yet. Scramble under Turn a cube, solve it there, and come back.'; return; }
    $('doctor-scramble').value = C.format(s.scramble); $('doctor-solve').value = C.format(s.moves);
    $('doctor-from').textContent = 'Your last solve from Turn a cube.'; $('doctor-error').textContent = '';
    APP.vectorsReady.then(function () { open(s.start, s.moves, s.times); });
  }
  $('doctor-last').addEventListener('click', lastSolve);
  $('btn-solve-doctor').addEventListener('click', function () { APP.showTab('doctor'); lastSolve(); });
  $('doctor-play').addEventListener('click', toggle);
  $('doctor-back').addEventListener('click', function () { player.back(); });
  $('doctor-next').addEventListener('click', function () { player.next(); });
  root.Controls.listen({ here: function () { return APP.current() === 'doctor'; }, canvas: $('doctor-canvas'), get view() { return view; }, player: function () { return player; }, toggle: toggle });
  document.addEventListener('cubeology:tab', function (e) { if (player) { if (e.detail !== 'doctor') player.pause(); else view.draw(); } });
  document.addEventListener('cubeology:shapes', function (e) { if (view) view.setMarks(e.detail); });
  root.Doctor = { check: check, get player() { return player; } };
})(window);
