/* The strip: every move of a solve as a small tile, grouped by stage. It is the map of the solve and also its scrubber.

   On a wide screen all the tiles are in view at once. On a narrow one each stage is a short bar, and a film of large
   lettered tiles slides under a fixed middle. It is one slider to a keyboard or a screen reader: Left and Right go a
   move, Page Up and Page Down a step, Home and End to the ends. */
(function (root) {
  'use strict';
  var FACES = 'URFDLB';

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function faceClass(move) { return 'f-' + (FACES.indexOf(move.base) >= 0 ? move.base : 'other'); }

  /* turning the whole cube is a tile but not a move */
  function counts(beat) { return !!beat.move && beat.segment.kind === 'solve' && !beat.segment.past && 'xyz'.indexOf(beat.move.base) < 0; }

  /* Fills `place` with the strip of a timeline, driving a player. {update(), dispose()}
     opts: label, and describe(pos), what a screen reader hears at a position */
  function mount(place, timeline, player, opts) {
    place.textContent = '';
    var host = el('div', 'strip', place);       /* a new one each time, so nothing listens for a solve that is gone */
    host.setAttribute('role', 'slider');
    host.setAttribute('tabindex', '0');
    host.setAttribute('aria-label', opts && opts.label || 'Moves');
    host.setAttribute('aria-valuemin', '0');
    host.setAttribute('aria-valuemax', String(timeline.length));

    var solving = timeline.segments.filter(function (s) { return s.kind === 'solve' && !s.past; });
    var moves = 0, tiles = [], cards = [], groups = [];
    var map = el('div', 'strip-map', host), film = el('div', 'strip-film', host), reel = el('div', 'strip-reel', film);
    timeline.beats.forEach(function (beat, k) {
      if (!beat.move && !beat.segment.tile) { tiles.push(null); cards.push(null); return; }
      var g = groups[groups.length - 1];
      if (!g || g.stage !== beat.segment.stage) {
        g = { stage: beat.segment.stage, from: k, count: 0, box: el('div', 'seg', map) };
        el('span', 'seg-name', g.box).textContent = g.stage;
        g.row = el('div', 'seg-tiles', g.box);
        groups.push(g);
      }
      g.count++;
      if (counts(beat)) moves++;
      /* a step to read and not to turn is a hollow tile */
      if (!beat.move) { tiles.push(el('i', 'line', g.row)); cards.push(null); return; }
      tiles.push(el('i', faceClass(beat.move), g.row));
      var card = el('span', 'tile-move ' + faceClass(beat.move), reel);
      card.textContent = String(beat.move);
      cards.push(card);
    });
    groups.forEach(function (g) { g.box.style.setProperty('--n', String(g.count)); });

    /* ---------- painting ---------- */
    var shown = null;
    function mark(k) {
      [tiles[k], cards[k]].forEach(function (t) {
        if (!t) return;
        t.classList.toggle('done', k < player.pos);
        t.classList.toggle('now', k === player.pos);
      });
    }
    function describe(pos) {
      var last = timeline.length;
      if (opts && opts.describe) return opts.describe(pos);
      if (pos >= last) return 'Solved, after move ' + moves + ' of ' + moves;
      var beat = timeline.beats[pos], s = beat.segment;
      if (s.kind === 'scramble') return 'Scramble, turn ' + (pos - timeline.startOf(s) + 1) + ' of ' + s.moves.length + ', ' + beat.move;
      if (!beat.move) return 'Before the first move';
      if (s.past || s.kind !== 'solve') return s.stage + ', ' + beat.move;
      var n = 0;
      for (var k = 0; k <= pos; k++) if (counts(timeline.beats[k])) n++;
      return (counts(beat) ? 'Move ' + n + ' of ' + moves : 'Turn the whole cube') + ', ' + beat.move + ', ' + s.stage + ', step ' + (solving.indexOf(s) + 1) + ' of ' + solving.length;
    }
    function update() {
      var pos = player.pos, from = shown === null ? 0 : Math.min(shown, pos), to = shown === null ? timeline.length : Math.max(shown, pos);
      shown = pos;
      for (var k = from; k <= Math.min(to, timeline.length - 1); k++) mark(k);
      groups.forEach(function (g) {
        g.box.classList.toggle('on', pos >= g.from && pos < g.from + g.count);
        g.box.style.setProperty('--done', String(Math.max(0, Math.min(1, (pos - g.from) / g.count))));
      });
      host.setAttribute('aria-valuenow', String(pos));
      host.setAttribute('aria-valuetext', describe(pos));
      center();
    }
    /* slide the film until the coming move is in the middle */
    function center() {
      if (!film.clientWidth) return;
      var card = cards[Math.min(player.pos, cards.length - 1)] || cards[Math.min(player.pos + 1, cards.length - 1)];
      if (card) reel.style.transform = 'translateX(' + Math.round(film.clientWidth / 2 - card.offsetLeft - card.offsetWidth / 2) + 'px)';
    }

    /* ---------- pointing ---------- */
    /* the beat under a point on the map */
    function beatAt(x) {
      var best = 0, off = Infinity;
      groups.forEach(function (g) {
        var r = g.row.getBoundingClientRect(), miss = Math.max(r.left - x, x - r.right, 0);
        if (miss < off) { off = miss; best = g.from + Math.max(0, Math.min(g.count - 1, Math.floor((x - r.left) / r.width * g.count))); }
      });
      var end = groups.length && x > groups[groups.length - 1].row.getBoundingClientRect().right - 1;
      return end ? timeline.length : best;
    }
    var drag = null;
    host.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      host.focus({ preventScroll: true });
      var onFilm = film.contains(e.target), width = cards.filter(Boolean)[0];
      drag = { film: onFilm, x: e.clientX, pos: player.pos, moved: false, step: width ? width.offsetWidth + 6 : 40, card: cards.indexOf(e.target) };
      host.setPointerCapture(e.pointerId);
      if (!onFilm) player.seek(beatAt(e.clientX));
    });
    host.addEventListener('pointermove', function (e) {
      if (!drag) return;
      if (Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
      if (!drag.moved) return;
      player.seek(drag.film ? drag.pos + (drag.x - e.clientX) / drag.step : beatAt(e.clientX));
    });
    function release() {
      if (drag && drag.film && !drag.moved && drag.card >= 0) player.seek(drag.card);
      drag = null;
    }
    host.addEventListener('pointerup', release);
    host.addEventListener('pointercancel', function () { drag = null; });

    function key(e) {
      var act = {
        ArrowRight: e.shiftKey ? player.nextStep : player.next, ArrowUp: player.next,
        ArrowLeft: e.shiftKey ? player.prevStep : player.back, ArrowDown: player.back,
        PageUp: player.nextStep, PageDown: player.prevStep,
        Home: player.start, End: player.end
      }[e.key];
      if (!act || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation();
      act();
    }
    host.addEventListener('keydown', key);
    var sizes = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(center) : null;
    if (sizes) sizes.observe(film);
    update();
    return { update: update, moves: moves, steps: solving.length, dispose: function () { if (sizes) sizes.disconnect(); } };
  }

  root.Strip = { mount: mount, faceClass: faceClass };
})(window);
