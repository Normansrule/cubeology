/* The lesson screen. A lesson plays like a solve: one player, one strip, the same keys. Each step puts its line under
   the ones before it, with the reason beside it and the pieces it is about lit on the cube, and a line is ticked only
   when cube-core worked it out twice and got the same answer (crates/cube-core/src/derive.rs). */
(function (root) {
  'use strict';
  var V = root.CubeViews, C = root.CubeEngine, B = root.CubeBackend, L = root.LessonModel, F = root.Formula, APP = root.CubeologyApp;
  var STATES = {
    asking: 'Checking…',
    checked: 'Checked just now',
    failed: 'This line did not check. Please report it.',
    unknown: 'Not checked on this device'
  };
  /* what the permutations page's sections answer, in the order they stand there */
  var SECTIONS = {
    cycles: 'Where does a sequence send each piece? Step round its loops one piece at a time.',
    order: 'How many repeats bring the cube home?',
    parity: 'Why can some cubes never be solved?',
    commutators: 'How do cubers invent algorithms that move only three pieces?',
    counting: 'How fast do arrangements pile up?',
    shuffles: 'How many perfect shuffles put a deck back in order?',
    gifts: 'What are the odds that nobody draws their own name?',
    fifteen: 'Which sliding puzzles are impossible, and how can you tell?',
    isbn: 'How does one digit catch a typing mistake?',
    elsewhere: 'Where else does this math turn up?'
  };
  var LIT_ONLY = 4;          /* lean to show the pieces when there are this few of them */

  function $(id) { return document.getElementById(id); }
  function h(tag, cls, text, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  var files = {}, view = null, now = null, asked = 0;
  function load(id) {
    if (!files[id]) {
      files[id] = fetch('lessons/' + id + '.json').then(function (r) {
        if (!r.ok) throw new Error('no lesson ' + id);
        return r.json();
      });
      files[id].catch(function () { delete files[id]; });
    }
    return files[id];
  }

  /* ---------- the list ---------- */
  function cover(lesson) {
    var c = lesson.cover || {}, svg = V.svgEl('svg', { id: 'cover-' + lesson.id, 'class': 'net', 'aria-hidden': 'true' }), net = new V.Net(svg, { size: 20 });
    var state = c.broken ? L.broken(C.solved(), c.broken) : C.after(c.moves || ''), pieces = L.pieces(c.pieces || null);
    net.update(state);
    if (pieces) net.light(root.Scene.stickersOf(state, pieces));
    return svg;
  }
  function list() {
    var place = $('lesson-list'), ids = L.LIST;
    if (place.childElementCount) return;
    ids.forEach(function (id) { h('li', '', '', place); });
    ids.forEach(function (id, k) {
      load(id).then(function (lesson) {
        var a = h('a', 'lesson-link', '', place.children[k]);
        a.href = '#lessons/' + id;
        a.appendChild(cover(lesson));
        var words = h('span', 'lesson-words', '', a);
        h('strong', '', lesson.title, words);
        h('span', '', lesson.about, words);
      }).catch(function () { h('p', 'error', 'This lesson could not be loaded. Reload the page to try again.', place.children[k]); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#lesson .lesson-part'), function (part) {
      var id = part.id.slice(5), li = h('li', '', '', $('lesson-sections')), a = h('a', '', part.querySelector('h2').textContent, li);
      a.href = '#perm/' + id;
      h('span', '', SECTIONS[id] || '', li);
    });
  }

  /* ---------- one lesson ---------- */
  function open(id, focus) {
    var turn = ++asked;
    close();
    $('lessons-home').hidden = true;
    $('explain').hidden = false;
    $('explain-title').textContent = '';
    $('explain-lines').textContent = '';
    $('explain-trouble').hidden = true;
    load(id).then(function (lesson) {
      if (turn !== asked) return;
      start(lesson, focus);
      F.ready().then(function () { if (turn === asked) { now.drawn = true; paper(); } })
        .catch(function () { if (turn === asked) trouble('The formulas could not be drawn. Reload the page to try again.'); });
      B.ready.then(function () { return B.ask('derive', { kind: lesson.derive }); }).then(function (a) {
        if (turn !== asked) return;        /* an answer to a lesson that has been left */
        now.answer = a;
        if (a.offline) trouble('Cubeology’s engine is not loaded in this copy of the app, so the numbers below cannot be worked out or checked here. Everything else in the lesson works.');
        else if (!a.ok) trouble('The engine could not work these numbers out: ' + a.error);
        paper();
      });
    }).catch(function () {
      if (turn !== asked) return;
      $('explain-title').textContent = 'This lesson could not be loaded';
      trouble('Reload the page to try again, or pick another lesson from the list.');
    });
  }
  function trouble(text) { $('explain-trouble').textContent = text; $('explain-trouble').hidden = false; }
  function close() {
    if (now) { now.player.dispose(); now.strip.dispose(); now = null; }
    if (view) { view.setLit(null); view.lookAt(null); }
  }

  function start(lesson, focus) {
    if (!view) {
      view = new V.CubeView($('explain-canvas'), { zoom: 1.3 });
      view.setMarks($('btn-watch-shapes').getAttribute('aria-pressed') === 'true');
    }
    var timeline = L.toTimeline(lesson), dressed = null;
    now = { lesson: lesson, timeline: timeline, answer: null, drawn: false, shown: null, rows: [], stage: null };
    $('explain-title').textContent = lesson.title;
    if (focus) $('explain-title').focus({ preventScroll: true });
    lesson.segments.forEach(function (s) { now.rows.push(row(s, $('explain-lines'))); });
    ending(lesson, $('explain-end'));
    now.player = root.Timeline.player(timeline, {
      view: view, onChange: follow, hold: function (seg) { return seg.moves.length ? seg.ms : 0; },
      /* the cubes broken by hand: the change fades in, because no turn could make it */
      dress: function (state, seg) {
        var how = seg.step.broken || null;
        if (how !== dressed) { if (dressed !== null || how) view.crossfade(); dressed = how; }
        return how ? L.broken(state, how) : state;
      }
    });
    now.strip = root.Strip.mount($('explain-strip'), timeline, now.player, { label: 'Steps of the lesson', describe: describe });
    follow(now.player);
  }

  function row(s, place) {
    var li = h('li', 'line', '', place), r = { li: li, step: s };
    li.hidden = true;
    r.caption = h('h2', 'line-caption', '', li);
    if (s.tex) {
      r.formula = h('div', 'formula', '', li);
      r.check = h('p', 'line-check', '', li);
    }
    r.why = h('p', 'line-why', '', li);
    return r;
  }
  /* fill in every row with what is known by now */
  function paper() {
    now.rows.forEach(function (r) { write(r, now.lesson, now.answer, now.drawn); });
    if (now.shown !== null) reach();
  }
  function write(r, lesson, answer, drawn) {
    var s = r.step, line = L.line(answer, s.line), state = !answer ? 'asking' : (!line ? 'unknown' : (line.holds ? 'checked' : 'failed'));
    r.caption.textContent = L.fill(s.caption, answer, s.line);
    r.why.textContent = L.fill(s.why, answer, s.line);
    if (!s.tex) return;
    if (drawn) F.draw(r.formula, L.tex(s.tex, answer, s.line), lesson.symbols);
    r.li.setAttribute('data-state', state);
    r.check.textContent = '';
    h('span', 'mark', { asking: '', checked: '✓', failed: '✕', unknown: '?' }[state], r.check).setAttribute('aria-hidden', 'true');
    h('span', 'verdict-words', STATES[state], r.check);
    if (state === 'checked') h('span', 'how', ' The engine also ' + line.check + '.', r.check);
  }
  function legend(lesson, place) {
    var ul = h('ul', 'symbols', '', place);
    Object.keys(lesson.symbols).forEach(function (k) {
      var li = h('li', '', '', ul);
      h('span', 'swatch-sym sym sym-' + lesson.symbols[k].color, lesson.symbols[k].name, li);
    });
  }
  function sources(lesson, place) {
    (lesson.sources || []).forEach(function (s) {
      var p = h('p', 'source', 'Source: ' + s.text + ' ', place), a = h('a', '', s.url.replace(/^https:\/\/|\/$/g, ''), p);
      a.href = s.url; a.rel = 'noreferrer';
    });
  }
  function ending(lesson, place) {
    place.textContent = '';
    place.hidden = true;
    sources(lesson, place);
    var next = L.LIST[L.LIST.indexOf(lesson.id) + 1];
    if (next) load(next).then(function (n) {
      if (!now || now.lesson !== lesson) return;
      var p = h('p', 'next-lesson', 'Next lesson: ', place), a = h('a', '', n.title, p);
      a.href = '#lessons/' + next;
    }).catch(function () {});
  }

  function describe(pos) {
    var t = now.timeline, seg = t.segmentAt(pos), k = t.segments.indexOf(seg), beat = t.beats[Math.min(pos, t.length - 1)];
    return 'Step ' + (k + 1) + ' of ' + t.segments.length + ', ' + L.fill(seg.title, now.answer, seg.step.line) + (beat.move && pos < t.length ? ', ' + beat.move : '');
  }
  /* the last beat has nothing after it, so being on it is being at the end */
  function finished(p) { return p.pos >= now.timeline.length - (now.timeline.beats[now.timeline.length - 1].move ? 0 : 1); }

  /* the paper, the light, and the buttons follow the player */
  function follow(p) {
    if (!now || p !== now.player) return;
    now.strip.update();
    var done = finished(p), t = now.timeline, seg = t.segmentAt(p.pos), k = t.segments.indexOf(seg);
    if (done && p.playing && !t.beats[t.length - 1].move) { p.pause(); return; }
    $('explain-play').textContent = p.playing ? 'Pause' : (done ? 'Start again' : 'Play');
    if (done && document.activeElement === $('explain-next')) $('explain-play').focus({ preventScroll: true });
    if (p.pos === 0 && document.activeElement === $('explain-back')) $('explain-next').focus({ preventScroll: true });
    $('explain-next').disabled = done;
    $('explain-back').disabled = p.pos === 0;
    $('explain-count').textContent = 'Step ' + (k + 1) + ' of ' + t.segments.length;
    if (p.mode === 'scrub' && now.shown !== null || k === now.shown) return;

    now.shown = k;
    now.rows.forEach(function (r, i) { r.li.hidden = i > k; r.li.classList.toggle('now', i === k); });
    $('explain-end').hidden = k < now.rows.length - 1;
    $('explain-live').textContent = describe(p.pos) + '. ' + L.fill(seg.why, now.answer, seg.step.line);
    $('explain-cube').textContent = { twist: 'One corner twisted by hand', flip: 'One edge flipped by hand', swap: 'Two edges swapped by hand' }[seg.step.broken] || '';
    view.setLit(seg.pieces);
    view.lookAt(seg.pieces && seg.pieces.length <= LIT_ONLY ? seg.pieces : null);
    reach();
  }
  /* bring the step being read into view on the paper, without moving the page */
  function reach() {
    var paperBox = $('explain-paper'), r = now.rows[now.shown];
    if (r.formula && now.drawn) F.reach(r.formula);
    var top = r.li.offsetTop - paperBox.offsetTop, bottom = $('explain-end').hidden ? top + r.li.offsetHeight : paperBox.scrollHeight;
    paperBox.scrollTop = Math.min(top - 8, Math.max(0, bottom - paperBox.clientHeight + 8));
  }

  /* ---------- on paper ---------- */
  /* every step in order: a small unfolded cube with letters on it, the formula, and the reason */
  function printable(lesson, answer) {
    var out = h('div', 'twin'), timeline = L.toTimeline(lesson);
    h('h1', '', lesson.title, out);
    h('p', 'lede', lesson.about, out);
    lesson.segments.forEach(function (s, k) {
      var box = h('section', 'twin-step', '', out), seg = timeline.segments[k], state = timeline.stateAt(timeline.startOf(seg));
      if (s.broken) state = L.broken(state, s.broken);
      var fig = h('figure', '', '', box), svg = V.svgEl('svg', { id: 'twin-' + k, 'class': 'net', role: 'img', 'aria-label': 'The cube unfolded at step ' + (k + 1) }, fig);
      var net = new V.Net(svg, { size: 20, letters: true });
      net.update(state);
      if (seg.pieces) net.light(root.Scene.stickersOf(state, seg.pieces));
      var words = h('div', 'twin-words', '', box), r = row(s, words);
      r.li.hidden = false;
      write(r, lesson, answer, !!root.katex);
      r.caption.textContent = (k + 1) + '. ' + r.caption.textContent;
      if (s.moves) h('p', 'twin-moves', 'Turns: ' + s.moves, words);
    });
    h('h2', '', 'What the marks mean', out);
    legend(lesson, out);
    h('p', '', 'The letters say which side a sticker belongs to: U for up (yellow), D for down (white), F for front (blue), B for back (green), R for right (red), and L for left (orange). Stickers with a heavy edge are the pieces the step is about.', out);
    sources(lesson, out);
    return out;
  }
  function clearTwin() { $('print-twin').textContent = ''; document.body.classList.remove('printing-lesson'); }
  root.addEventListener('beforeprint', function () {
    clearTwin();
    if (!now || APP.current() !== 'lessons') return;
    $('print-twin').appendChild(printable(now.lesson, now.answer));
    document.body.classList.add('printing-lesson');
  });
  root.addEventListener('afterprint', clearTwin);

  /* ---------- controls ---------- */
  function toggle() {
    if (!now) return;
    if (now.player.playing) now.player.pause();
    else if (finished(now.player)) now.player.start();
    else now.player.play();
  }
  $('explain-play').addEventListener('click', toggle);
  $('explain-back').addEventListener('click', function () { if (now) now.player.back(); });
  $('explain-next').addEventListener('click', function () { if (now && !finished(now.player)) now.player.next(); });
  $('explain-print').addEventListener('click', function () { root.print(); });
  root.Controls.listen({
    here: function () { return APP.current() === 'lessons'; }, canvas: $('explain-canvas'),
    view: { spin: function (a, b) { view.spin(a, b); } }, player: function () { return now && now.player; }, toggle: toggle
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && now) now.player.pause(); });
  document.addEventListener('cubeology:shapes', function (e) { if (view) view.setMarks(e.detail); });

  /* ---------- the address says which lesson is open ---------- */
  function sync(focus) {
    if (APP.current() !== 'lessons') { if (now) now.player.pause(); return; }
    var id = location.hash.split('/')[1] || '';
    list();
    if (L.LIST.indexOf(id) < 0) {
      asked++;
      close();
      $('explain').hidden = true;
      $('lessons-home').hidden = false;
    } else if (!now || now.lesson.id !== id) open(id, focus);
    else { view.draw(); now.strip.update(); }
  }
  document.addEventListener('cubeology:tab', function () { sync(false); });
  root.addEventListener('hashchange', function () { sync(true); if (APP.current() === 'lessons') root.scrollTo(0, 0); });
  sync(false);

  root.Explainer = {
    printable: printable, SECTIONS: SECTIONS, sync: sync,
    get player() { return now && now.player; }, get timeline() { return now && now.timeline; }, get lesson() { return now && now.lesson; }, get view() { return view; }, get answer() { return now && now.answer; }
  };
})(window);
