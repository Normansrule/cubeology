/* The cross trainer: a cross of a chosen length to plan and make, on the screen or on a real cube, and then the best one
   beside it. The lengths come from a table of every cross there is (stages.js). */
(function (root) {
  'use strict';
  var C = root.CubeEngine, S = root.CubeStages, P = root.Practice, Say = root.Say, APP = root.CubeologyApp, h = APP.el;
  var stage, level = 3, start, scramble, best, turns, done;
  function n(k) { return APP.plural(k, 'turn', 'turns'); }
  function missing(state) { var s = C.upright(state); return P.CROSS.filter(function (p) { return !P.isHome(s, p); }); }

  function next() {
    stage.stopPlay();
    stage.turning(false); stage.choices([]); stage.panel.textContent = ''; stage.extra.textContent = ''; stage.note('');
    stage.say('White cross on the bottom', 'Choosing a cross', '');
    var state = S.crossCube(level, Math.random);
    stage.ask('solve', { facelets: state.join('') }, function (a) {
      if (!a.ok || !a.solvable) { stage.say('', 'The engine could not work out a scramble', a.error || 'Try another one.'); stage.choices([{ label: 'Another cross', primary: true, run: next }]); return; }
      start = state; scramble = C.inverse(C.parse(a.solution)); best = S.crossBest(start, 5);
      stage.setCube(start);
      ask();
    });
  }
  function ask() {
    turns = []; done = false;
    stage.extra.textContent = '';
    stage.say('White cross on the bottom', 'This cross takes ' + n(level), 'Find all four white edges and plan every turn before you start. Then do it here, or on your own cube and type what you did.');
    stage.turning(true);
    stage.choices([{ label: 'Show me the best one', run: function () { finish(null); } }, { label: 'Another cross', run: next }]);
    stage.panel.textContent = '';
    stage.panel.appendChild(h('p', { 'class': 'drill-label', text: 'The scramble, from a solved cube' }));
    stage.panel.appendChild(stage.tiles(scramble, 'The scramble'));
    var box = h('input', { id: 'cross-typed', spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'cross-said' }), said = h('p', { id: 'cross-said', 'class': 'error', role: 'alert' });
    var form = h('form', { 'class': 'notation' }, [h('label', { 'for': 'cross-typed', text: 'Or type your turns' }), h('div', { 'class': 'row' }, [box, h('button', { type: 'submit', text: 'Check' })]), said]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var r = C.tryParse(box.value);
      if (r.error || !r.moves.length) { said.textContent = r.error ? 'Could not read that ' + r.error + '.' : 'Type the turns you did, for example F R’ D2.'; return; }
      var out = missing(C.apply(start, r.moves));
      if (out.length) { said.textContent = 'Those turns do not make the cross. Not home: ' + out.map(Say.piece).join(', ') + '.'; return; }
      said.textContent = '';
      finish(r.moves);
    });
    stage.extra.appendChild(form);
  }
  function turned(m) {
    if (done) return;
    turns = turns.concat([m]);
    if (!missing(stage.view.state).length) finish(turns);
  }
  /* mine: the turns that made it, or null when they asked to be shown */
  function finish(mine) {
    done = true;
    stage.turning(false);
    stage.extra.textContent = '';
    mine = mine && C.simplify(mine);
    var took = mine ? C.length(mine) : 0;
    stage.say('White cross on the bottom', !mine ? 'The best is ' + n(level) : (took === level ? 'You found a best one: ' + n(took) : 'You took ' + took + '. The best is ' + level),
      mine && took === level ? 'No shorter cross exists for this cube.' : 'Watch where each white edge goes. An edge often moves out of the way before it comes home.');
    var ways = (mine ? [{ label: 'Yours, ' + n(took), moves: mine }] : []).concat(best.map(function (b, i) { return { label: (i ? 'Best ' + (i + 1) : 'Best') + ', ' + n(b.length), moves: C.parse(b.join(' ')) }; }));
    var at = mine && took > level ? 1 : 0;
    function choose(k) {
      at = k;
      stage.choices(ways.map(function (w, i) { return { label: w.label, pressed: i === at, run: function () { choose(i); } }; }).concat({ label: 'Another cross', primary: true, run: next }));
      stage.light(null);
      stage.play({ start: C.upright(start), moves: ways[k].moves, label: ways[k].label });
      stage.view.setLit(P.CROSS);
    }
    choose(at);
  }

  root.Trainer.add({
    id: 'cross', title: 'Cross trainer', track: 'fast', needsEngine: true,
    about: 'A cross of the length you choose, 3 to 8 turns. Plan it, make it, then see the shortest there is.',
    /* the white cross made and nothing else, turned over to be seen from above */
    picture: function () {
      var s = C.solved();
      s = C.STICKERS.map(function (_, i) { return i % 9 === 4 || P.CROSS.some(function (p) { return P.stickers(p).indexOf(i) >= 0; }) ? s[i] : ''; });
      return { state: C.apply(s, 'x2') };
    },
    open: function (s) {
      stage = s;
      stage.onTurn(turned);
      stage.select('Length', [3, 4, 5, 6, 7, 8].map(function (k) { return [String(k), n(k)]; }), String(level), function (v) { level = Number(v); next(); });
      next();
    }
  });
})(window);
