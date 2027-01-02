/* A solve as a list of beats, one per move, and the player that runs along it.

   Everything on screen is worked out from one number, how far along the timeline we are, so playing, stepping,
   dragging the strip, and jumping can interrupt each other in any order and the cube always matches the position.
   Nothing here touches the page: tests/js/timeline.test.js runs the player on a clock it turns by hand. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var C = node ? require('./cube.js') : root.CubeEngine, M = node ? require('./motion.js') : root.Motion;
  var KEEP = 16;                                       /* a stored state every so many beats, so a jump is quick */
  var SPEEDS = { slow: 900, normal: 450, fast: 160 };  /* milliseconds for a quarter turn */
  var SCRAMBLE = 220, HALF_TURN = 1.45;                /* a scramble turns at least this fast; a half turn takes longer */

  /* segments: [{id, kind: 'scramble'|'solve'|'line', stage, title, why, moves, pieces}]. One with no moves is one beat
     with move null: a moment to read a line while the cube stands still, for its `ms` milliseconds (or a second). */
  function build(start, segments) {
    var beats = [], starts = [], kept = [start.slice()];
    segments.forEach(function (s, i) {
      starts.push(beats.length);
      (s.moves.length ? s.moves : [null]).forEach(function (m) { beats.push({ segment: s, index: i, move: m }); });
    });
    var length = beats.length;
    function clamp(pos) { return Math.max(0, Math.min(length, Math.round(pos))); }
    function run(state, from, to) {
      for (var k = from; k < to; k++) if (beats[k].move) state = C.applyMove(state, beats[k].move);
      return state;
    }
    for (var k = KEEP; k <= length; k += KEEP) kept.push(run(kept[kept.length - 1], k - KEEP, k));
    return {
      beats: beats, segments: segments, length: length, clamp: clamp,
      stateAt: function (pos) { var p = clamp(pos), j = Math.floor(p / KEEP); return run(kept[j], j * KEEP, p); },
      segmentAt: function (pos) { return beats[Math.min(clamp(pos), length - 1)].segment; },
      startOf: function (segment) { return starts[segments.indexOf(segment)]; }
    };
  }

  /* opts: view {hold(state, move, fraction, beat), crossfade()}, onChange(player), hold(segment) -> milliseconds to wait
     before that segment's first move while playing (Infinity: until release()), at: the beat to begin on, pace(beat,
     speed) -> milliseconds for a beat in place of the usual, dress(state, segment) -> the state to draw in place of the real one, and
     for the tests reduced() and clock {now, ask, cancel}. */
  function player(timeline, opts) {
    var dress = opts.dress || function (state) { return state; };
    var view = opts.view, reduced = opts.reduced || M.reduced, tell = opts.onChange || function () {};
    var clock = opts.clock || {
      now: function () { return performance.now(); },
      ask: function (fn) { return root.requestAnimationFrame(fn); },
      cancel: function (id) { root.cancelAnimationFrame(id); }
    };
    var frame = null, act = null, gone = false;
    var self = {
      pos: 0, playing: false, mode: 'rest', speed: 'normal',
      play: function () {
        if (gone || self.playing || self.pos >= timeline.length && !act) return;
        self.playing = true;
        if (self.mode === 'rest') advance(); else changed();
      },
      pause: function () {
        self.playing = false;
        if (self.mode === 'hold') rest(); else changed();
      },
      next: function () { step(1); },
      back: function () { step(-1); },
      seek: seek,
      start: function () { seek(0); },
      end: function () { seek(timeline.length); },
      nextStep: function () {
        var i = timeline.segments.indexOf(timeline.segmentAt(goal())) + 1;
        seek(i < timeline.segments.length ? timeline.startOf(timeline.segments[i]) : timeline.length);
      },
      prevStep: function () {
        var g = goal(), s = timeline.segmentAt(g), at = timeline.startOf(s), i = timeline.segments.indexOf(s);
        seek(g > at || i === 0 ? at : timeline.startOf(timeline.segments[i - 1]));
      },
      /* stop here and now, finishing whatever is turning; answers where that is */
      land: function () { self.playing = false; settle(); changed(); return self.pos; },
      release: function () { if (act && act.kind === 'hold') act.until = 0; },
      setSpeed: function (name) { if (SPEEDS[name]) { self.speed = name; changed(); } },
      dispose: function () { gone = true; self.playing = false; act = null; if (frame !== null) clock.cancel(frame); frame = null; }
    };

    function changed() { if (!gone) tell(self); }
    function wake() { if (frame === null && !gone) frame = clock.ask(tick); }
    function show(x) {
      var at = Math.max(0, Math.min(timeline.length, x)), k = Math.floor(at), beat = timeline.beats[k];
      view.hold(dress(timeline.stateAt(k), timeline.segmentAt(k)), beat ? beat.move : null, beat ? at - k : 0, k);
    }
    /* one beat, turned by a share of its way: the same layer even while the spring is a touch past the end */
    function showTurn(a, share) {
      var k = Math.min(a.from, a.to), beat = timeline.beats[k];
      view.hold(dress(timeline.stateAt(k), beat.segment), beat.move, beat.move ? (a.to > a.from ? share : 1 - share) : 0, k);
    }
    function rest() { act = null; self.mode = 'rest'; changed(); }
    /* where we will be once whatever is moving has stopped */
    function goal() { return act && act.to !== undefined ? act.to : self.pos; }
    function settle() { if (act && act.to !== undefined) { self.pos = act.to; show(self.pos); } act = null; self.mode = 'rest'; }

    function pace(beat) {
      if (opts.pace) return opts.pace(beat, SPEEDS[self.speed]);
      if (!beat.move) return beat.segment.ms || 1000;
      var ms = SPEEDS[self.speed];
      if (beat.segment.kind === 'scramble') ms = Math.min(ms, SCRAMBLE);
      return ms * (beat.move.turns === 2 ? HALF_TURN : 1);
    }
    function turnTo(to) {
      var beat = timeline.beats[Math.min(self.pos, to)], calm = reduced();
      act = { kind: 'turn', from: self.pos, to: to, t0: clock.now(), dur: pace(beat), calm: calm };
      self.mode = 'turn';
      if (calm && beat.move) { view.crossfade(); show(to); }
      changed(); wake();
    }
    function advance() {
      if (self.pos >= timeline.length) { self.playing = false; rest(); return; }
      var beat = timeline.beats[self.pos], wait = 0;
      if (opts.hold && timeline.startOf(beat.segment) === self.pos) wait = opts.hold(beat.segment);
      if (wait > 0) {
        act = { kind: 'hold', until: clock.now() + wait };
        self.mode = 'hold'; changed(); wake();
      } else turnTo(self.pos + 1);
    }
    function step(d) {
      if (gone) return;
      self.playing = false; settle();
      var to = self.pos + d;
      if (to < 0 || to > timeline.length) { changed(); return; }
      /* nothing turns on a beat with no move, so there is nothing to wait for */
      if (!timeline.beats[Math.min(self.pos, to)].move) { self.pos = to; show(to); changed(); return; }
      turnTo(to);
    }
    /* glide to a position, turning everything on the way; asked again on the way, it bends toward the new one */
    function seek(pos) {
      if (gone) return;
      var to = timeline.clamp(pos), now = clock.now(), from = self.pos, v = 0, P = M.PRESETS.scrub;
      self.playing = false;
      if (act && act.kind === 'scrub') { var at = act.spring.at(now - act.t0); from = at.x; v = at.v; }
      else if (act && act.kind === 'turn') from = act.calm ? act.to : act.from + (act.to - act.from) * M.swing((now - act.t0) / act.dur);
      if (reduced()) {
        if (to !== from) view.crossfade();
        self.pos = to; act = null; show(to); rest();
        return;
      }
      act = { kind: 'scrub', to: to, t0: now, spring: M.spring({ from: from, to: to, velocity: v, response: P.response, damping: P.damping }) };
      self.mode = 'scrub';
      changed(); wake();
    }

    function tick(now) {
      frame = null;
      if (!act || gone) return;
      if (act.kind === 'hold') {
        if (now < act.until) { wake(); return; }
        turnTo(self.pos + 1);
        return;
      }
      var t = now - act.t0;
      if (act.kind === 'turn') {
        if (t < act.dur) {
          if (!act.calm) showTurn(act, M.swing(t / act.dur));
          wake();
          return;
        }
      } else {
        var x = act.spring.at(t).x, near = Math.abs(x - act.to) < 0.004 && t > 60;
        if (t < act.spring.settled && !near) {
          show(x);
          var here = timeline.clamp(x);
          if (here !== self.pos) { self.pos = here; changed(); }
          wake();
          return;
        }
      }
      settle();
      if (self.playing) advance(); else changed();
    }

    self.pos = timeline.clamp(opts.at || 0);
    show(self.pos);
    return self;
  }

  var API = { build: build, player: player, SPEEDS: SPEEDS };
  if (node) module.exports = API;
  else root.Timeline = API;
})(typeof window !== 'undefined' ? window : this);
