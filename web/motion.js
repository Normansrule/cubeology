/* Motion: damped springs, and whether the person asked for less of it.

   Every moving thing here is a mass on a spring with a damper, so it can be interrupted at any moment and carry on from
   the same place at the same speed. The position is worked out from the formula, not stepped frame by frame: the same
   time always gives the same picture, on a fast screen, a slow one, or in a screenshot. */
(function (root) {
  'use strict';

  /* response: the undamped period in milliseconds. damping: the damping ratio; 1 is critical, below 1 overshoots. */
  var PRESETS = {
    turn: { response: 420, damping: 0.82 },
    scrub: { response: 240, damping: 1 },
    camera: { response: 700, damping: 1 }
  };
  var HOME = 0.002;      /* settled: within this share of the distance, for good */

  /* A spring from one value to another. at(ms) gives its position x and speed v (per millisecond). */
  function spring(o) {
    var to = o.to, d0 = o.from - o.to, v0 = o.velocity || 0, z = o.damping, w = 2 * Math.PI / o.response;
    var size = Math.max(Math.abs(d0), Math.abs(v0) / w);

    function at(ms) {
      if (ms <= 0) return { x: o.from, v: v0 };
      var e, x, v;
      if (z < 1) {
        var wd = w * Math.sqrt(1 - z * z), b = (v0 + z * w * d0) / wd, c = Math.cos(wd * ms), s = Math.sin(wd * ms);
        e = Math.exp(-z * w * ms);
        x = e * (d0 * c + b * s);
        v = -z * w * x + e * wd * (b * c - d0 * s);
      } else {
        /* z of 1; stiffer damping than critical is never asked for */
        var k = v0 + w * d0;
        e = Math.exp(-w * ms);
        x = e * (d0 + k * ms);
        v = e * (k - w * (d0 + k * ms));
      }
      return { x: to + x, v: v };
    }

    /* walk back from a time when it is surely home to the last moment it was not */
    var settled = 0;
    if (size > 0) {
      var t = Math.ceil(12 / ((z < 1 ? z : 1) * w));
      while (t > 0 && Math.abs(at(t - 1).x - to) < HOME * size) t--;
      settled = t;
    }
    return { at: at, settled: settled };
  }

  /* How far a turn has come after a share p of its time: the turn spring, squeezed so it is home when its time is up.
     It goes about one degree past and settles back, as a real layer does. */
  var TURN = spring({ from: 0, to: 1, response: PRESETS.turn.response, damping: PRESETS.turn.damping });
  function swing(p) { return p <= 0 ? 0 : (p >= 1 ? 1 : TURN.at(p * TURN.settled).x); }

  /* ---------- the person's preference, read live ---------- */
  var query = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(query && query.matches); }
  /* calls fn(reduced) whenever the preference changes; returns a function that stops it */
  function onReducedChange(fn) {
    if (!query || !query.addEventListener) return function () {};
    var on = function () { fn(query.matches); };
    query.addEventListener('change', on);
    return function () { query.removeEventListener('change', on); };
  }

  var API = { spring: spring, PRESETS: PRESETS, swing: swing, reduced: reduced, onReducedChange: onReducedChange };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Motion = API;
})(typeof window !== 'undefined' ? window : this);
