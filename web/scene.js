/* The cube as geometry, for any size: where each cubie stands, which stickers it carries, how a turning layer moves,
   which stickers belong to a piece, and how far to lean to see one. No drawing happens here, so it is all tested in
   Node (tests/js/scene.test.js). Coordinates are nxn.js's doubled grid; `unit` turns them into the drawing's units, in
   which every cube spans -1.5 to 1.5. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var X = node ? require('./nxn.js') : root.CubeNxN, C = node ? require('./cube.js') : root.CubeEngine;

  var built = {};
  /* {n, unit, cubies: [{at: [x, y, z], faces: [{normal, sticker}]}]} */
  function build(n) {
    if (built[n]) return built[n];
    var cube = X.cube(n), byPlace = {}, cubies = [];
    cube.stickers.forEach(function (s, i) {
      var key = s.p.join(',');
      if (!byPlace[key]) { byPlace[key] = { at: s.p, faces: [] }; cubies.push(byPlace[key]); }
      byPlace[key].faces.push({ normal: s.n, sticker: i });
    });
    return (built[n] = { n: n, unit: 1.5 / n, stickers: cube.count, cubies: cubies });
  }

  /* v turned by angle a (radians, right-handed) about the unit axis k */
  function rotate(k, v, a) {
    var c = Math.cos(a), s = Math.sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c);
    return [
      v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d,
      v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d,
      v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d
    ];
  }

  /* a cube.js move as the layers it turns; nxn.js answers the same for its own moves with cube.turning(move) */
  function turnOf(move) {
    var a = C.AXIS[move.base], sign = a[0][C.axisIndex(a[0])];
    return { axis: a[0], levels: a[1].map(function (l) { return 2 * l * sign; }) };
  }
  /* clockwise seen from the axis is a negative angle; three quarters clockwise is drawn as one back */
  function fullAngle(move) { return (move.turns === 3 ? 1 : -move.turns) * Math.PI / 2; }
  function inTurn(cubie, turn) {
    var p = cubie.at, a = turn.axis;
    return turn.levels.indexOf(a[0] * p[0] + a[1] * p[1] + a[2] * p[2]) >= 0;
  }

  /* One column-major 4 by 4 matrix per cubie, in the order of scene.cubies. turn: {axis, levels, angle}, or null. */
  function pose(scene, turn, out) {
    var m = out || new Float32Array(16 * scene.cubies.length), basis = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    var turned = turn ? basis.map(function (b) { return rotate(turn.axis, b, turn.angle); }) : basis;
    scene.cubies.forEach(function (c, k) {
      var b = turn && inTurn(c, turn) ? turned : basis, o = 16 * k, u = scene.unit, p = c.at;
      for (var r = 0; r < 3; r++) {
        m[o + r] = b[0][r]; m[o + 4 + r] = b[1][r]; m[o + 8 + r] = b[2][r];
        m[o + 12 + r] = u * (b[0][r] * p[0] + b[1][r] * p[1] + b[2][r] * p[2]);
      }
      m[o + 3] = m[o + 7] = m[o + 11] = 0; m[o + 15] = 1;
    });
    return m;
  }

  /* The cubie now carrying a piece. A piece is its colors in alphabetical order: "DFR", "BU", or a center's "U". */
  function cubieOf(state, piece) {
    var cubies = build(3).cubies;
    for (var k = 0; k < cubies.length; k++) {
      if (cubies[k].faces.length !== piece.length) continue;
      if (cubies[k].faces.map(function (f) { return state[f.sticker]; }).sort().join('') === piece) return cubies[k];
    }
    return null;
  }
  function stickersOf(state, pieces) {
    var out = [];
    pieces.forEach(function (p) { var c = cubieOf(state, p); if (c) c.faces.forEach(function (f) { out.push(f.sticker); }); });
    return out;
  }

  /* ---------- the view ---------- */
  /* v as the camera sees it: x to the right, y up, z toward the eye */
  function toCamera(v, view) {
    var cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    var x = v[0] * cy + v[2] * sy, z = -v[0] * sy + v[2] * cy;
    return [x, v[1] * cp - z * sp, v[1] * sp + z * cp];
  }
  var SEEN = 0.38;    /* a sticker facing the eye by at least this much is easy to see */
  /* how squarely a piece's best sticker faces the eye, from -1 to 1 */
  function facing(state, piece, view) {
    var c = cubieOf(state, piece);
    return c ? Math.max.apply(null, c.faces.map(function (f) { return toCamera(f.normal, view)[2]; })) : 1;
  }
  /* The nearest view to `home` from which every named piece can be seen. */
  function leanFor(state, pieces, home) {
    if (!pieces) return home;
    function seen(v) { return pieces.every(function (p) { return facing(state, p, v) >= SEEN; }); }
    if (seen(home)) return home;
    var best = null, cost = Infinity, step = Math.PI / 36;
    for (var a = -36; a <= 36; a++) for (var b = -30; b <= 30; b++) {
      var v = { yaw: home.yaw + a * step, pitch: home.pitch + b * step }, d = Math.hypot(a, b);
      if (d >= cost || Math.abs(v.pitch) > 1.3) continue;
      if (seen(v)) { best = v; cost = d; }
    }
    return best || home;
  }

  var API = {
    build: build, pose: pose, rotate: rotate, turnOf: turnOf, fullAngle: fullAngle, inTurn: inTurn, stickersOf: stickersOf,
    toCamera: toCamera, facing: facing, leanFor: leanFor, SEEN: SEEN
  };
  if (node) module.exports = API;
  else root.Scene = API;
})(typeof window !== 'undefined' ? window : this);
