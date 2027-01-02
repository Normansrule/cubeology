/* Two drills on the last layer. The case drill sets up any of the 78 cases, on the screen or by turns to do on a real
   cube, and is over when the case is solved. Name the case shows a permute case from one side and asks which it is. Both
   take their cases from the Library's files, and both remember what was missed. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, P = root.Practice, K = root.Keep, APP = root.CubeologyApp, h = APP.el;
  var stage, list, state, it, turns, missed = {};

  function secs(ms) { return stage.time(ms) + ' seconds'; }
  function title(c) { return c.set === 'orient' ? c.name : 'the ' + c.name + '-perm'; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function record(kind, right, ms) {
    K.add('cases', { id: it.id, kind: kind, when: Date.now(), ms: ms, right: right });
    if (kind === 'solve') { if (right) delete missed[it.id]; else missed[it.id] = true; }
    table(kind);
  }
  function history(kind) { return K.read('cases').filter(function (e) { return e.kind === kind; }); }
  function ready() {
    var c = APP.cases();
    list = c && P.cases(c.oll, c.pll);
    if (!list) stage.say('', 'The list of cases did not load', 'Open Cubeology from the website, or with cubeology serve.');
    return !!list;
  }
  /* every case met so far: how often, how often missed, and the middle time of the right answers */
  function table(kind) {
    var rows = P.summary(history(kind), list).sort(function (a, b) { return b.missed - a.missed || (b.middle || 0) - (a.middle || 0); }), was = stage.extra.querySelector('details');
    stage.extra.textContent = '';
    if (!rows.length) return;
    var body = h('tbody', {}, rows.map(function (r) {
      return h('tr', {}, [h('th', { scope: 'row', text: r.name }), h('td', { text: String(r.seen) }), h('td', { text: String(r.missed) }), h('td', { text: r.middle === null ? 'none yet' : stage.time(r.middle) })]);
    }));
    var box = h('details', { 'class': 'watch-more' }, [h('summary', { text: 'How you are doing, case by case' }), h('div', { 'class': 'table-wrap' }, [h('table', { 'class': 'data' }, [
      h('thead', {}, [h('tr', {}, ['Case', 'Met', 'Missed', 'Middle time'].map(function (t) { return h('th', { scope: 'col', text: t }); }))]), body])])]);
    box.open = !!was && was.open;
    stage.extra.appendChild(box);
  }

  /* ---------- the case drill ---------- */
  var which = 'all', mine = false;
  function choice() {
    var parts = which.split(':');
    return list.filter(function (c) {
      return which === 'all' || which === 'need' || (which === 'missed' ? missed[c.id] : (parts[0] === 'set' ? c.set === parts[1] : (parts[0] === 'group' ? c.set + '/' + c.group === parts[1] : c.id === which.slice(5))));
    }).map(function (c) { return c.id; });
  }
  function next(again) {
    stage.stopPlay();
    stage.clock.reset(); stage.note(''); stage.panel.textContent = ''; stage.turning(false);
    var ids = choice();
    if (!ids.length) {
      stage.setCube(C.solved());
      stage.say('Case drill', 'Nothing is waiting', 'Every case you have missed since you opened Cubeology, you have solved since. Choose another set to go on.');
      stage.choices([]);
      return;
    }
    if (again !== true) { var id = (which === 'need' ? P.pickCase : P.pickAny)(history('solve'), ids, Math.random); it = list.filter(function (c) { return c.id === id; })[0]; }
    state = P.position(it.id, list, Math.random); turns = [];
    if (mine) onYours(); else onScreen();
  }
  function goal() { return it.set === 'orient' ? 'Turn the whole top yellow' : 'Send every top piece home'; }
  function onScreen() {
    stage.setCube(state);
    stage.say('Case drill', goal(), it.set === 'orient' ? 'Where the top pieces end up does not matter, only that they all face up.' : 'The top may still need a turn when you finish. That counts.');
    stage.turning(true);
    stage.choices([{ label: 'Show the algorithm', run: give }, { label: 'Another case', run: next }]);
    stage.clock.start();
  }
  function turned(m) {
    if (!stage.clock.running) return;
    turns.push(m);
    if (!P.caseDone(it.set, stage.view.state)) return;
    var ms = stage.clock.stop();
    stage.turning(false);
    record('solve', true, ms);
    stage.say('Solved', cap(title(it)), secs(ms) + ' and ' + APP.plural(C.length(C.simplify(turns)), 'turn', 'turns') + '.');
    after();
  }
  function after() {
    stage.choices([{ label: 'Next case', primary: true, run: next }, { label: 'This case again', run: function () { next(true); } }, { label: 'Show the algorithm', run: function () { play(); } }]);
  }
  /* asked for before it was solved, it counts as missed */
  function give() {
    stage.clock.reset();
    record('solve', false, null);
    stage.say('Missed, and it will come up again under “Only what I missed”', cap(title(it)), it.set === 'orient' ? 'Look at the pattern of yellow on top before it starts.' : 'Look at the colors round the sides of the top before it starts.');
    play();
  }
  function play() {
    var last = root.Speed.lastLayer(state, APP.library()), part = it.set === 'orient' ? last.oll : last.pll;
    after();
    stage.turning(false);
    stage.play({ start: state, moves: C.parse(part.moves.join(' ')), label: 'The algorithm', play: true });
  }

  function onYours() {
    if (!APP.engineReady()) { stage.say('', 'Your own cube needs the solving engine', 'It works out the turns that set a case up, and it is not loaded here. Practice on the screen instead.'); stage.choices([]); return; }
    stage.say('Case drill', 'Working out the turns', '');
    stage.choices([]);
    stage.setCube(C.solved());
    stage.ask('solve', { facelets: state.join('') }, function (a) {
      if (!a.ok) { stage.say('', 'The engine could not answer', a.error); return; }
      stage.say('Case drill, on your own cube', 'Do these turns on a solved cube', 'Hold it with yellow on top and blue in front. Then start the clock, and ' + (it.set === 'orient' ? 'turn the whole top yellow.' : 'send every top piece home.'));
      stage.panel.appendChild(stage.tiles(C.inverse(C.parse(a.solution)), 'The turns'));
      stage.choices([{ label: 'Start the clock', primary: true, run: function () {
        stage.clock.start();
        stage.choices([{ label: 'Stop', primary: true, run: stop }]);
      } }, { label: 'Show me how it should look', run: function () { stage.setCube(state); } }, { label: 'Another case', run: next }]);
    });
  }
  function stop() {
    var ms = stage.clock.stop();
    function say(right) { record('solve', right, right ? ms : null); stage.say(right ? 'Solved' : 'Missed', cap(title(it)), right ? secs(ms) + '.' : 'It will come up again under “Only what I missed”.'); after(); }
    stage.setCube(state);
    stage.say('Your time is ' + secs(ms), 'Did you solve it?', it.set === 'orient' ? 'The whole top should be yellow, and the two layers below as they were.' : 'The cube should be solved, give or take a turn of the top.');
    stage.choices([{ label: 'Got it', primary: true, run: function () { say(true); } }, { label: 'Missed it', run: function () { say(false); } }]);
  }

  root.Trainer.add({
    id: 'cases', title: 'Case drill', track: 'fast',
    about: 'Any of the 78 last-layer cases, timed, on the screen or on the cube in your hands.',
    picture: function () { return { state: root.CubeViews.caseState("R U R' U R U2 R'"), mode: 'oll' }; },
    open: function (s) {
      stage = s;
      if (!ready()) return;
      stage.onTurn(turned);
      var groups = [], sets = { orient: 'Orient', permute: 'Permute' };
      list.forEach(function (c) { var k = c.set + '/' + c.group; if (!groups.some(function (g) { return g[0] === 'group:' + k; })) groups.push(['group:' + k, sets[c.set] + ': ' + c.group]); });
      var counted = function (set) { return list.filter(function (c) { return c.set === set; }).length; };
      var items = [['all', 'All ' + list.length + ' cases'], ['set:orient', 'Orient the top (OLL), ' + counted('orient')], ['set:permute', 'Permute the top (PLL), ' + counted('permute')], ['missed', 'Only what I missed']];
      if (!P.pickCase.plain) items.push(['need', 'What I need most']);
      stage.select('Practice', items.concat([{ group: 'One group', items: groups }, { group: 'One case', items: list.map(function (c) { return ['case:' + c.id, sets[c.set] + ': ' + c.name]; }) }]), which, function (v) { which = v; next(); });
      stage.select('On', [['screen', 'this cube'], ['mine', 'my own cube']], mine ? 'mine' : 'screen', function (v) { mine = v === 'mine'; next(); });
      table('solve');
      next();
    },
    hidden: function () { if (stage.clock.running) next(true); }
  });

  /* ---------- name the case ---------- */
  var limit = 0, round = 0;
  function show() {
    var ids = list.filter(function (c) { return c.set === 'permute'; }).map(function (c) { return c.id; }), id = P.pickAny(history('name'), ids, Math.random), mineNow = ++round;
    it = list.filter(function (c) { return c.id === id; })[0];
    state = P.position(id, list, Math.random);
    stage.stopPlay(); stage.light(null);
    stage.lock(true);
    stage.setCube(state);
    stage.say('Name the case', 'Which case is this?', 'The front and the right side are enough to tell.');
    stage.clock.start();
    stage.choices(P.options(id, ids, Math.random).map(function (o, i) {
      var c = list.filter(function (x) { return x.id === o; })[0];
      return { label: c.name + '-perm', key: String(i + 1), run: function () { answer(c); } };
    }));
    if (limit) stage.later(limit * 1000, function () { if (mineNow === round && stage.clock.running) answer(null); });
  }
  function answer(c) {
    if (!stage.clock.running) return;
    var ms = stage.clock.stop(), right = c === it;
    record('name', right, right ? ms : null);
    stage.lock(false);
    stage.say(right ? 'Right' : (c ? 'Not this time' : 'Out of time'), 'It is ' + title(it), right ? 'You took ' + secs(ms) + '.' : (c ? 'You said ' + title(c) + '. ' : '') + 'You can turn the cube to look at it now.');
    stage.choices([{ label: 'Next', primary: true, key: 'N', run: show }, { label: 'Show the algorithm', run: function () {
      stage.choices([{ label: 'Next', primary: true, key: 'N', run: show }]);
      stage.play({ start: state, moves: C.parse(root.Speed.lastLayer(state, APP.library()).pll.moves.join(' ')), label: 'The algorithm', play: true });
    } }]);
  }
  root.Trainer.add({
    id: 'name', title: 'Name the case', track: 'fast',
    about: 'See a permute case from one side and name it. The faster you know it, the sooner your hands can start.',
    picture: function () { return { state: root.CubeViews.caseState("R' F R' B2 R F' R' B2 R2") }; },
    open: function (s) {
      stage = s;
      if (!ready()) return;
      stage.select('Time to answer', [['0', 'as long as I like'], ['5', '5 seconds'], ['3', '3 seconds'], ['2', '2 seconds']], String(limit), function (v) { limit = Number(v); show(); });
      table('name');
      show();
    },
    hidden: function () { if (stage.clock.running) show(); }
  });
})(window);
