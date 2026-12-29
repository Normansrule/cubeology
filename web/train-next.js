/* Your next move: a whole solve, a step at a time, for someone doing it for the first time. The cube asks what comes next
   and helps as much as it is asked to: which piece, where it goes, the first turn, and then the whole step. Any turns that
   get there count, and the next step is worked out from the cube as it is then. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, S = root.CubeStages, P = root.Practice, Say = root.Say;
  var stage, step, goal, from, turns, hint, asked, lead;

  var PART = {
    Cross: ['Part 1 of 7, the white cross', 'Bring a white edge home', 'White goes on the bottom. Each white edge belongs beside the white center, with its other color touching the matching side.'],
    'First layer': ['Part 2 of 7, the first layer', 'Put a white corner in its gap', 'A white corner belongs between the two sides that have its other colors. The cross has to be whole again when you finish.'],
    'Second layer': ['Part 3 of 7, the middle layer', 'Fill a gap in the middle layer', 'Look on top for an edge with no yellow on it. It belongs between the two sides that have its colors.'],
    'Yellow cross': ['Part 4 of 7, the yellow cross', 'Make a yellow cross on top', 'Only which way the four top edges face matters now. Where they sit comes later.'],
    'Yellow face': ['Part 5 of 7, the yellow face', 'Turn the whole top yellow', 'The cross stays, and the four top corners have to face up too.'],
    'Top corners': ['Part 6 of 7, the top corners', 'Send the top corners home', 'Every corner already faces up. Now each one has to match the sides it touches.'],
    'Top edges': ['Part 7 of 7, the last edges', 'Send the last edges home', 'Only the four top edges are left, and all of them face up.']
  };
  var COUNTED = { Cross: 'white edges', 'First layer': 'white corners', 'Second layer': 'middle edges' };

  function fresh() {
    stage.stopPlay();
    stage.turning(false); stage.light(null); stage.choices([]); stage.note('');
    stage.say('', 'Choosing a cube', 'Any position a real cube can reach.');
    stage.scramble(null, function (moves) {
      asked = 0;
      stage.setCube(C.after(moves));
      begin('');
    });
  }
  /* what is next for the cube as it is now; `done` says what has just been finished */
  function begin(done) {
    var now = stage.view.state, up = C.upright(now);
    stage.stopPlay();
    if (up.join('') !== now.join('')) stage.setCube(up);
    from = up; turns = []; hint = 0; lead = done;
    stage.light(null);
    if (C.isSolved(from)) { solved(); return; }
    step = S.solve(from, 'lbl').steps[0];
    goal = P.goalFor(step, from);
    stage.turning(true);
    var part = PART[step.stage], layer = P.stagePieces(step.stage), where = part[0];
    if (layer) where += ': ' + layer.filter(function (p) { return P.isHome(from, p); }).length + ' of 4 ' + COUNTED[step.stage] + ' home';
    stage.say(where, goal.freed ? step.head : part[1], (done ? done + ' ' : '') + (goal.freed ? step.say : part[2]));
    choices();
  }
  function solved() {
    stage.turning(false);
    stage.say('Solved', 'You solved it', asked ? 'You asked for ' + (asked === 1 ? 'one hint' : asked + ' hints') + '. Do another and see if you need fewer.' : 'And without a single hint.');
    stage.choices([{ label: 'Another cube', primary: true, run: fresh }]);
  }

  function single() { return step.pieces.length === 1; }
  /* the pieces the step is about: for the top layer, only its edges or only its corners */
  function pieces() {
    if (single()) return step.pieces;
    var size = step.stage === 'Yellow cross' || step.stage === 'Top edges' ? 2 : 3;
    return step.pieces.filter(function (p) { return p.length === size; });
  }
  /* what is left of the app's way after the turns made so far; longer than the whole way once they have left it */
  function rest() { return C.simplify(C.inverse(turns).concat(C.parse(step.moves.join(' ')))); }
  function off() { return turns.length > 0 && C.length(rest()) > step.moves.length; }

  function choices() {
    var ask = [single() ? 'Which piece?' : 'Which pieces?', single() ? 'Where does it go?' : 'What do I do with them?', 'What is the first turn?', 'What is the next turn?'][hint];
    var list = [{ label: ask, primary: true, run: help }];
    if (hint === 3) list.push({ label: 'Show me the rest', run: show });
    list.push({ label: 'Undo this step', off: !turns.length, run: back }, { label: 'Carry on from here', off: !turns.length, run: function () { stage.view.flush(); begin(''); } });
    stage.choices(list);
  }
  function help() {
    var state = stage.view.state, p = step.pieces[0], part = PART[step.stage];
    function tell(text) { stage.say(part[0], step.head, text); }
    if (stage.view.busy()) stage.view.flush();
    state = stage.view.state;
    asked++;
    if (hint === 0) {
      hint = 1;
      stage.light(pieces());
      if (!single()) tell(pieces().length + ' pieces are lit: the top ' + (pieces()[0].length === 2 ? 'edges' : 'corners') + '. Leave the layers below as they are.');
      else tell('Look for ' + Say.piece(p) + '. It is lit, at the ' + Say.place(state, p) + '.');
    } else if (hint === 1) {
      hint = 2;
      if (!single() || goal.freed) tell(step.say);
      else {
        var home = Say.place(C.solved(), p), there = P.pieceAt(C.upright(state), p);
        stage.light(there === p ? [p] : [p, there]);
        tell(there === p ? 'It is in its own place already, the ' + home + ', but the wrong way round.' : 'It belongs at the ' + home + '. ' + cap(Say.piece(there)) + ' is there now, and it is lit too.');
      }
    } else {
      hint = 3;
      if (off()) {
        tell('You have gone another way than I would, and that can work too. If you are stuck, undo this step, or carry on from here and I will look at the cube again.');
      } else {
        stage.light(pieces());
        tell(Say.move(state, rest()[0], pieces()));
      }
    }
    choices();
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function back() {
    stage.view.flush();
    var way = C.inverse(turns);
    turns = [];
    stage.turning(false);
    stage.run(way, 90, function () { stage.turning(true); choices(); stage.say(PART[step.stage][0], step.head, 'Back to the start of this step.'); });
  }
  function show() {
    stage.view.flush();
    var way = off() ? C.inverse(turns).concat(C.parse(step.moves.join(' '))) : rest(), title = step.head;
    asked++;
    stage.light(pieces());
    stage.say(PART[step.stage][0], title, step.say);
    stage.choices([{ label: 'Next step', primary: true, off: true, run: next }]);
    stage.play({ start: stage.view.state, moves: way, label: 'The turns of this step', play: true, done: function () { stage.choices([{ label: 'Next step', primary: true, run: next }]); } });
    function next() { stage.stopPlay(); stage.setCube(C.apply(from, step.moves.join(' '))); begin(''); }
  }

  function turned(m) {
    turns = C.simplify(turns.concat([m]));
    var state = stage.view.state;
    if (P.reached(state, goal)) {
      var what = goal.freed ? 'The edge is out.' : (single() ? (P.isHome(C.upright(state), step.pieces[0]) ? cap(Say.piece(step.pieces[0])) + ' is home.' : 'Another one is home.') : 'That part is done.');
      begin(what);
      return;
    }
    if (hint === 3) stage.say(PART[step.stage][0], step.head, off() ? 'That is not the turn I had in mind, and it can still work.' : 'That is it. Ask again for the one after.');
    choices();
  }

  root.Trainer.add({
    id: 'next', title: 'Your next move', track: 'new',
    about: 'Solve a whole cube yourself. Get stuck, and ask: which piece, where it goes, which turn.',
    picture: function () { return { state: C.after(C.parse("R U2 F' L D B' U R2")) }; },
    open: function (s) {
      stage = s;
      stage.onTurn(turned);
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = 'New cube';
      b.addEventListener('click', fresh);
      stage.options.appendChild(b);
      fresh();
    }
  });
})(window);
