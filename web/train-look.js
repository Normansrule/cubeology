/* Look ahead: one piece lights up and fades, the cube turns, and the question is where that piece is now. Following a
   piece while other things move is what lets a fast solver plan the next pair during this one. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, P = root.Practice, M = root.Motion, APP = root.CubeologyApp;
  var LEAST = 2, MOST = 8, SLOW = 900;
  var stage, turns = LEAST, streak = 0, q;

  function next() {
    q = P.lookAhead(turns, Math.random);
    stage.panel.textContent = '';
    watch();
  }
  function watch() {
    stage.choices([]);
    stage.lock(true);
    stage.setCube(q.state);
    stage.say('Look ahead, ' + APP.plural(turns, 'turn', 'turns'), 'Follow the lit piece', 'It is lit for a moment. Then the cube turns.');
    stage.view.setLit([q.piece]);
    stage.later(1700, function () {
      stage.view.setLit(null);
      stage.later(500, function () { stage.run(q.moves, SLOW, ask); });
    });
  }
  function ask() {
    stage.say('Look ahead, ' + APP.plural(turns, 'turn', 'turns'), 'Where is it now?', '');
    stage.choices(q.options.map(function (o, i) { return { label: o, key: String(i + 1), run: function () { answer(o); } }; }));
  }
  function answer(o) {
    var right = o === q.answer, was = turns;
    streak = right ? streak + 1 : 0;
    if (!right) turns = Math.max(LEAST, turns - 1);
    else if (streak === 3) { turns = Math.min(MOST, turns + 1); streak = 0; }
    stage.lock(false);
    stage.light([q.piece]);
    stage.say(right ? 'Right' : 'Not this time', 'It is at the ' + q.answer, (right ? '' : 'You said the ' + o + '. ') +
      (turns > was ? 'Three in a row, so the next one has ' + turns + ' turns.' : (turns < was ? 'The next one has ' + turns + ' turns.' : '')));
    stage.choices([{ label: 'Next', primary: true, key: 'N', run: next }, { label: 'Watch that again', run: function () {
      var moves = q.moves;
      stage.choices([]);
      stage.setCube(q.state);
      stage.view.setLit([q.piece]);
      stage.run(moves, SLOW, function () { stage.light([q.piece]); stage.choices([{ label: 'Next', primary: true, key: 'N', run: next }]); });
    } }]);
  }

  root.Trainer.add({
    id: 'look', title: 'Look ahead', track: 'fast',
    about: 'Follow one piece while the cube turns, then say where it went. It grows with you, from 2 turns to 8.',
    picture: function () { return { state: C.solved().map(function (_, i) { return i === 8 ? 'U' : ''; }), mode: 'oll' }; },
    open: function (s) {
      stage = s; streak = 0;
      stage.note(M.reduced() ? 'Your device asks for less motion, so each turn fades from one picture to the next. That makes this drill harder.' : 'Three right in a row adds a turn. A miss takes one away.');
      next();
    }
  });
})(window);
