/* The Train screen: a list of drills in two tracks, and one stage they all share, with a cube, a clock, a caption, buttons
   to answer with, and moves to turn. Each drill is a file of its own (train-*.js) that adds itself here and drives the
   stage it is given. #train is the list and #train/ID is a drill. Leaving stops everything: the clock, whatever is
   turning, and any answer still on its way from the engine. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, V = root.CubeViews, B = root.CubeBackend, T = root.Timeline, APP = root.CubeologyApp, h = APP.el;
  function $(id) { return document.getElementById(id); }

  var drills = [], open = null, view = null, visit = 0;        /* visit: a new number each time a drill opens or closes */
  var onTurn = null, after = null, playing = null, turnable = false, undoable = [];

  /* ---------- times ---------- */
  function time(ms, places) {
    var unit = places === 1 ? 100 : 10, n = Math.floor(ms / unit), per = 1000 / unit, s = Math.floor(n / per), part = String(n % per);
    while (part.length < (places === 1 ? 1 : 2)) part = '0' + part;
    var m = Math.floor(s / 60);
    return (m ? m + ':' + (s % 60 < 10 ? '0' : '') : '') + (s % 60) + '.' + part;
  }
  var ticking = null, began = 0;
  var clock = {
    start: function () { clock.reset(); began = performance.now(); clock.show('0.0'); ticking = setInterval(function () { clock.show(time(performance.now() - began, 1)); }, 100); },
    /* milliseconds since start(), left on show to the hundredth */
    stop: function () {
      if (!ticking) return 0;
      var ms = performance.now() - began;
      clearInterval(ticking); ticking = null;
      clock.show(time(ms));
      return ms;
    },
    reset: function () { clearInterval(ticking); ticking = null; clock.show(''); },
    show: function (text) { $('drill-clock').textContent = text; $('drill-clock').hidden = !text; },
    get running() { return !!ticking; }
  };

  /* ---------- the stage a drill drives ---------- */
  function set(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }      /* so a screen reader hears each thing once */
  var buttons = [];
  var stage = {
    clock: clock, time: time,
    get view() { return view; },
    panel: $('drill-panel'), extra: $('drill-extra'), options: $('drill-options'),
    say: function (where, head, text) { set('drill-where', where); set('drill-head', head); set('drill-say', text || ''); },
    note: function (text) { set('drill-note', text || ''); },
    /* [{label, key, primary, off, pressed, run}]. Asked again with the same labels, the buttons stay, and so does the focus. */
    choices: function (list) {
      var place = $('drill-choices'), had = place.contains(document.activeElement);
      if (list.length !== buttons.length || list.some(function (c, i) { return c.label !== buttons[i].choice.label; })) {
        place.textContent = '';
        buttons = list.map(function () {
          var b = { el: h('button', { type: 'button' }) };
          b.el.addEventListener('click', function () { b.choice.run(); });
          place.appendChild(b.el);
          return b;
        });
      }
      place.classList.toggle('answers', list.length === 4 && list.every(function (c) { return !!c.key; }));
      list.forEach(function (c, i) {
        var b = buttons[i];
        b.choice = c;
        b.el.textContent = '';
        if (c.key) b.el.appendChild(h('kbd', { text: c.key, 'aria-hidden': 'true' }));
        b.el.appendChild(h('span', { text: c.label }));
        b.el.className = c.primary ? 'primary' : '';
        b.el.disabled = !!c.off;
        if (c.pressed === undefined) b.el.removeAttribute('aria-pressed'); else b.el.setAttribute('aria-pressed', c.pressed ? 'true' : 'false');
      });
      if (had && !place.contains(document.activeElement) || had && document.activeElement.disabled) {
        var next = buttons.filter(function (b) { return !b.el.disabled; })[0];
        (next ? next.el : $('drill-title')).focus({ preventScroll: true });
      }
    },
    /* fn(move) after each turn the person makes */
    onTurn: function (fn) { onTurn = fn; },
    turning: function (on) { turnable = on; paintPad(); },
    setCube: function (state) { stage.stopPlay(); quiet(); view.crossfade(); view.setState(state); undoable = []; },
    light: function (pieces) { view.setLit(pieces); view.lookAt(pieces && pieces.length < 3 ? pieces : null); },
    lock: function (on) { view.locked = on; if (on) view.resetView(); },
    /* turn these on the cube, then fn(); ms for a quarter turn */
    run: function (moves, ms, fn) {
      var speed = view.speed;
      view.flush();
      view.speed = ms;
      after = function () { view.speed = speed; if (fn) fn(); };
      if (moves.length) view.play(moves, { source: 'drill' }); else idle();
    },
    /* wait, unless the drill has been left by then */
    later: function (ms, fn) { var v = visit; setTimeout(function () { if (v === visit) fn(); }, ms); },
    ask: function (question, input, fn) {
      var v = visit, mine = stage.asked = (stage.asked || 0) + 1;
      B.ask(question, input).then(function (a) { if (v === visit && mine === stage.asked) fn(a); });
    },
    /* a random position to start from, as Moves; random turns when there is no engine */
    scramble: function (seed, fn) {
      if (!APP.engineReady()) { fn(APP.randomTurns(25)); return; }
      stage.ask('scramble', { seed: seed || APP.seed() }, function (a) { fn(a.ok ? C.parse(a.scramble) : APP.randomTurns(25)); });
    },
    tiles: function (moves, label) {
      var row = h('div', { 'class': 'drill-tiles', role: 'img', 'aria-label': label + ': ' + C.format(moves) });
      moves.forEach(function (m) { row.appendChild(h('span', { 'class': 'tile-move f-' + ('URFDLB'.indexOf(m.base) >= 0 ? m.base : 'other'), text: String(m) })); });
      return row;
    },
    /* a choice among the drill's settings: items are [value, label] or {group, items} */
    select: function (label, items, value, fn) {
      var id = 'drill-set-' + stage.options.children.length, box = h('select', { id: id });
      (function fill(list, into) {
        list.forEach(function (i) {
          if (i.group) { var g = h('optgroup', { label: i.group }); into.appendChild(g); fill(i.items, g); } else into.appendChild(h('option', { value: i[0], text: i[1] }));
        });
      })(items, box);
      box.value = value;
      box.addEventListener('change', function () { fn(box.value); });
      stage.options.appendChild(h('span', { 'class': 'option' }, [h('label', { 'for': id, text: label }), box]));
      return box;
    },
    /* Show moves on the cube with their tiles, to play and step through. o: start, moves, label, play, done() */
    play: function (o) {
      stage.stopPlay();
      quiet();
      var line = T.build(o.start, [{ id: 'show', kind: 'solve', stage: o.label, title: o.label, moves: o.moves }]), row = stage.tiles(o.moves, o.label), over = false;
      undoable = [];
      stage.panel.textContent = '';
      stage.panel.appendChild(row);
      playing = { line: line, o: o };
      playing.player = T.player(line, { view: view, onChange: function (p) {
        if (!playing || p !== playing.player) return;
        paintPlayer(row);
        if (p.pos === line.length && p.mode === 'rest' && !over) { over = true; if (o.done) o.done(); }
      } });
      paintPad();
      paintPlayer(row);
      if (o.play) playing.player.play();
    },
    stopPlay: function () {
      if (!playing) return;
      var state = playing.line.stateAt(playing.player.pos);
      playing.player.dispose(); playing = null;
      view.setState(state);
      stage.panel.textContent = '';
      paintPad();
    }
  };
  function quiet() { after = null; view.clearQueue(); view.flush(); }

  function paintPlayer(row) {
    var p = playing.player, n = playing.line.length;
    Array.prototype.forEach.call(row.children, function (t, k) { t.classList.toggle('done', k < p.pos); t.classList.toggle('now', k === p.pos); });
    set('drill-play', p.playing ? 'Pause' : (p.pos >= n ? 'Again' : 'Play'));
    set('drill-count', p.pos + ' of ' + n);
  }
  /* the desk shows the player while something plays, the move buttons while the cube is the person's, or neither */
  function paintPad() {
    $('drill-player').hidden = !playing;
    $('drill-pad').hidden = !!playing || !turnable;
    $('drill-undo').hidden = !!playing || !turnable;
  }
  function toggle() {
    var p = playing.player;
    if (p.playing) p.pause(); else if (p.pos >= playing.line.length) { p.seek(0); again(p); } else p.play();
  }
  /* play once the cube has glided back to the start */
  function again(p) { stage.later(80, function () { if (!playing || playing.player !== p) return; if (p.mode === 'rest') p.play(); else again(p); }); }

  /* ---------- the person's turns ---------- */
  function turned(m, tag) { if (tag && tag.source === 'mine' && onTurn) onTurn(m); }
  function idle() { if (after && !view.busy()) { var fn = after; after = null; fn(); } }
  function yours(moves) {
    if (!turnable || playing || after) return;
    moves.forEach(function (m) { undoable.push(m); });
    view.play(moves, { source: 'mine' });
  }
  function undo() {
    if (!turnable || playing || after || !undoable.length) return;
    view.play([C.inverseMove(undoable.pop())], { source: 'mine' });
  }
  root.Turning.pad($('drill-pad'), yours);
  root.Turning.listen({ here: function () { return !!open && turnable && !playing; }, onMoves: yours, onUndo: undo });
  $('drill-undo').addEventListener('click', undo);
  $('drill-look').addEventListener('click', function () { if (!view.locked) view.resetView(); });
  $('drill-back').addEventListener('click', function () { playing.player.back(); });
  $('drill-next').addEventListener('click', function () { playing.player.next(); });
  $('drill-play').addEventListener('click', toggle);
  root.Controls.listen({
    here: function () { return !!open; }, canvas: $('drill-canvas'), view: { spin: function (a, b) { view.spin(a, b); } },
    player: function () { return playing && playing.player; }, toggle: toggle
  });
  document.addEventListener('keydown', function (e) {
    if (!open || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    /* a key held down is one press */
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && $('drill-choices').contains(e.target)) { e.preventDefault(); return; }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target && e.target.tagName) || e.repeat) return;
    var hit = buttons.filter(function (b) { return b.choice.key === e.key.toUpperCase() && !b.el.disabled; })[0];
    if (hit) { e.preventDefault(); hit.choice.run(); }
  });

  /* ---------- opening and leaving ---------- */
  function clear() {
    stage.say('', '', ''); stage.note(''); stage.choices([]); clock.reset();
    [stage.panel, stage.extra, stage.options].forEach(function (e) { e.textContent = ''; });
    onTurn = null; turnable = false; undoable = [];
  }
  function start(drill, focus) {
    leave();
    var mine = ++visit;
    open = drill;
    $('train-home').hidden = true;
    $('drill').hidden = false;
    $('drill-title').textContent = drill.title;
    if (!view) {
      view = new V.CubeView($('drill-canvas'), { zoom: 1.3, onMoveDone: turned, onIdle: idle });
      view.setMarks($('btn-watch-shapes').getAttribute('aria-pressed') === 'true');
    }
    view.setState(C.solved());
    paintPad();
    if (focus) $('drill-title').focus({ preventScroll: true });
    Promise.all([B.ready, APP.vectorsReady]).then(function () {
      if (mine !== visit) return;
      if (drill.needsEngine && !APP.engineReady()) stage.say('', 'This one needs the solving engine', 'It is not loaded in this copy of Cubeology. Your next move works without it.');
      else drill.open(stage);
    });
  }
  function leave() {
    if (!open) return;
    var was = open;
    open = null; visit++;
    stage.stopPlay();
    quiet();
    if (was.close) was.close();
    view.locked = false; view.speed = 180;
    view.setLit(null); view.resetView();
    clear();
  }
  function sync(focus) {
    var id = APP.current() === 'train' ? location.hash.split('/')[1] || '' : null, drill = drills.filter(function (d) { return d.id === id; })[0];
    if (drill && open === drill) return;
    if (drill) { start(drill, focus); return; }
    leave();
    $('drill').hidden = true;
    $('train-home').hidden = false;
    paintKeep();
  }
  document.addEventListener('cubeology:tab', function () { sync(false); });
  root.addEventListener('hashchange', function () { sync(true); if (APP.current() === 'train') root.scrollTo(0, 0); });
  document.addEventListener('cubeology:shapes', function (e) { if (view) view.setMarks(e.detail); });
  /* a phone that locks, or another browser tab: time nobody was watching is not a time */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden || !open) return;
    if (playing) playing.player.pause();
    if (open.hidden) open.hidden();
  });

  /* a drill's picture: the top of a cube in the state it draws, or a few words in the clock's type */
  function picture(d) {
    var p = d.picture(), svg = p.text ? h('span', { 'class': 'way-clock', text: p.text }) : V.diagram(p.state, p.mode || 'full', '');
    svg.removeAttribute('role'); svg.removeAttribute('aria-label');
    svg.setAttribute('aria-hidden', 'true');
    return svg;
  }
  function card(d) {
    var words = h('span', { 'class': 'way-words' }, [h('strong', { text: d.title }), h('span', { text: d.about })]), a = h('a', { 'class': 'way drawn', href: '#train/' + d.id }, [picture(d), words]), missing = h('span', { 'class': 'way-closed', text: 'Closed here: it needs the solving engine, which is not loaded.' });
    missing.hidden = true;
    words.appendChild(missing);
    if (d.needsEngine) B.onChange(function (st) { missing.hidden = st.mode !== 'none'; });
    return h('li', {}, [a]);
  }
  function add(d) {
    drills.push(d);
    var list = $('train-' + d.track);
    /* the drills come before the links to other screens */
    list.insertBefore(card(d), list.querySelector('.elsewhere'));
    sync(false);
  }

  /* ---------- remembering, only if asked ---------- */
  var K = root.Keep;
  function paintKeep() {
    var on = K.state() === 'on', blocked = K.state() === 'blocked', n = K.read('cases').length + K.read('rounds').length;
    $('keep-on').checked = on;
    $('keep-on').disabled = blocked;
    $('keep-tools').hidden = !on;
    set('keep-say', blocked ? 'This browser is not letting Cubeology save, so practice is remembered only until you close the page.' :
      (on ? 'Saved on this device: ' + APP.plural(n, 'result', 'results') + '. Turning this off deletes them.' : 'Off: your results go when you close the page.'));
  }
  $('keep-on').addEventListener('change', function () { if ($('keep-on').checked) K.on(); else K.off(); paintKeep(); });
  $('keep-copy').addEventListener('click', function () {
    var url = URL.createObjectURL(new Blob([K.text()], { type: 'application/json' })), a = h('a', { href: url, download: 'cubeology-practice.json' });
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });

  root.Trainer = { add: add, get open() { return open && open.id; }, get view() { return view; }, get stage() { return stage; }, get playing() { return playing && playing.player; } };
})(window);
