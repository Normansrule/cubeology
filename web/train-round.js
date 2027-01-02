/* A competition round on a real cube: five solves with inspection, timed and averaged by the World Cube Association
   Regulations (the rules are in practice.js, each with its number). Space, a finger, or a mouse does the same thing: hold
   to get ready, let go to start, press to stop. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, P = root.Practice, K = root.Keep, APP = root.CubeologyApp, h = APP.el;
  var BOUNCE = 60;               /* milliseconds after starting in which a press is the same press */
  var stage, today = false, results, phase = 'idle', inspected, began, startedAt, waited, ticking = null, called, pad;

  function shown(r) { return r.dnf ? 'DNF' : stage.time(r.ms); }
  function newRound() { results = []; next(); }
  function next() {
    phase = 'idle';
    clearInterval(ticking);
    stage.clock.reset(); stage.choices([]); stage.panel.textContent = '';
    scores();
    stage.say(title(), 'Choosing a scramble', '');
    stage.scramble(today ? P.daySeed(new Date()) : null, function (moves) {
      stage.setCube(C.after(moves));
      stage.say(title(), 'Scramble your cube', 'Start solved, with yellow on top and blue in front. It should then look like the one here.');
      stage.panel.appendChild(stage.tiles(moves, 'The scramble'));
      stage.choices([{ label: 'Start inspection', primary: true, run: inspect }]);
    });
  }
  function title() { return today ? 'Today’s scramble' : 'Competition round, solve ' + (results.length + 1) + ' of 5'; }

  function inspect() {
    phase = 'inspect'; began = performance.now(); called = null;
    stage.choices([]);
    stage.panel.textContent = '';
    pad = h('button', { type: 'button', 'class': 'hold primary', text: 'Hold, then let go to start' });
    stage.panel.appendChild(pad);
    pad.focus({ preventScroll: true });
    stage.say(title(), 'Look the cube over', 'You have 15 seconds. Hold Space or the button, and let go to start.');
    show();
    ticking = setInterval(show, 100);
  }
  function show() {
    var ms = performance.now() - began;
    if (phase === 'inspect' || phase === 'ready') {
      var i = P.inspection(ms);
      stage.clock.show(i.penalty === 'DNF' ? 'DNF' : (i.penalty ? '+2' : String(Math.ceil((15000 - ms) / 1000))));
      if (i.call !== called) { called = i.call; stage.note(i.call + ' have gone'); APP.tick(); }
      if (i.penalty === 'DNF') { clearInterval(ticking); inspected = ms; add('not solved', 'You took 17 seconds or more to start, so this one does not count: did not finish (DNF).'); }
    } else if (phase === 'solve') stage.clock.show(stage.time(performance.now() - startedAt, 1));
  }
  function press() {
    if (phase === 'inspect') { phase = 'ready'; pad.textContent = 'Let go to start'; pad.classList.add('down'); }
    else if (phase === 'solve' && performance.now() - startedAt >= BOUNCE) stop();
  }
  function release() {
    if (phase !== 'ready') return;
    startedAt = performance.now(); inspected = startedAt - began;
    phase = 'solve';
    pad.classList.remove('down');
    pad.textContent = 'Stop';
    stage.note('');
    stage.say(title(), 'Solve it', 'Press Space or anywhere on this screen to stop.');
  }
  function stop() {
    waited = performance.now() - startedAt;
    phase = 'judge';
    clearInterval(ticking);
    stage.clock.show(stage.time(waited));
    stage.panel.textContent = '';
    stage.say(title(), 'How did it end?', 'One turn away means a single turn of one side would finish it. That adds 2 seconds.');
    stage.choices([['Solved', 'solved'], ['One turn away', 'one turn'], ['Not solved', 'not solved']].map(function (e, i) {
      return { label: e[0], key: String(i + 1), primary: !i, run: function () { add(e[1]); } };
    }));
  }
  function add(end, why) {
    var r = P.result({ ms: waited || 0, inspectionMs: inspected, end: end });
    phase = 'idle'; waited = 0;
    results.push(r);
    stage.clock.show(shown(r));
    stage.panel.textContent = '';
    var text = why || (r.dnf ? 'It counts as did not finish (DNF).' : (r.extra ? 'That is with ' + r.extra + ' seconds added.' : ''));
    if (today) {
      K.add('rounds', { when: Date.now(), day: P.daySeed(new Date()), results: results });
      scores();
      stage.say('Today’s scramble', r.dnf ? 'Did not finish' : stage.time(r.ms) + ' seconds', text + ' Everyone with the same date and the same version of Cubeology gets this scramble.');
      stage.choices([{ label: 'Do it again', primary: true, run: newRound }]);
      return;
    }
    if (results.length < 5) {
      scores();
      stage.say('Solve ' + results.length + ' of 5', r.dnf ? 'Did not finish' : stage.time(r.ms) + ' seconds', text);
      stage.choices([{ label: 'Next solve', primary: true, run: next }]);
      return;
    }
    var a = P.averageOf5(results);
    K.add('rounds', { when: Date.now(), results: results, average: a.ms });
    scores(a);
    stage.clock.show(a.dnf ? 'DNF' : stage.time(a.ms));
    stage.say('Your average of five', a.dnf ? 'Did not finish (DNF)' : stage.time(a.ms) + ' seconds', a.dnf ? 'One solve that does not count is allowed. Two make the whole average not count.' : 'The best and the worst are left out, and the other three averaged.');
    stage.choices([{ label: 'Another round', primary: true, run: newRound }]);
  }
  function scores(a) {
    stage.extra.textContent = '';
    if (!results.length) return;
    stage.extra.appendChild(h('ol', { 'class': 'scores', 'aria-label': 'This round' }, results.map(function (r, i) {
      var why = a && !a.dnf ? (i === a.best ? 'best, left out' : (i === a.worst ? 'worst, left out' : '')) : '';
      return h('li', {}, [h('strong', { text: shown(r) }), h('span', { text: [r.extra ? '+' + r.extra + ' in it' : '', why].filter(Boolean).join(', ') })]);
    })));
  }

  /* one press is one press, whatever makes it; while the clock runs, anywhere on the stage stops it */
  function here() { return root.Trainer.open === 'round' && /^(inspect|ready|solve)$/.test(phase); }
  document.addEventListener('keydown', function (e) {
    if (e.key !== ' ' || !here()) return;
    e.preventDefault();
    if (!e.repeat) press();
  }, true);
  document.addEventListener('keyup', function (e) { if (e.key === ' ' && root.Trainer.open === 'round' && /^(ready|solve|judge)$/.test(phase)) { e.preventDefault(); release(); } }, true);
  document.getElementById('drill').addEventListener('pointerdown', function (e) {
    if (!here() || phase === 'inspect' && e.target !== pad) return;
    e.preventDefault();
    press();
  });
  document.addEventListener('pointerup', function () { if (here()) release(); });
  document.addEventListener('pointercancel', function () { if (phase === 'ready') { phase = 'inspect'; pad.textContent = 'Hold, then let go to start'; pad.classList.remove('down'); } });
  function leave() { clearInterval(ticking); phase = 'idle'; results = []; }

  root.Trainer.add({
    id: 'round', title: 'Competition round', track: 'fast',
    about: 'Five solves of your own cube with 15 seconds to look each one over, timed and averaged by the official rules.',
    picture: function () { return { text: '15' }; },
    open: function (s) {
      stage = s;
      stage.select('Scrambles', [['round', 'five new ones'], ['today', 'today’s, the same for everyone']], today ? 'today' : 'round', function (v) { today = v === 'today'; newRound(); });
      stage.note('This is practice by the World Cube Association’s rules, not an official result.');
      newRound();
    },
    close: leave,
    hidden: function () { if (here()) { next(); stage.note('The screen went off or out of sight, so that solve was not timed.'); } }
  });
})(window);
