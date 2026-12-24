/* Cubes of any size: the turning 3D view (view.js's, on nxn.js's states and moves) and small top-view diagrams for
   algorithm cards and cheat sheets. Stickers come from nxn.js. */
(function (root) {
  'use strict';
  var X = root.CubeNxN, V = root.CubeViews;
  var SVG = 'http://www.w3.org/2000/svg';

  /* A turning cube of size n on a canvas: view.js's TurnView, on nxn.js's states and moves. */
  function NView(canvas, n, opts) { this.sized(n); V.TurnView.call(this, canvas, this.game, opts); }
  NView.prototype = Object.create(V.TurnView.prototype);
  NView.prototype.sized = function (n) { this.cube = X.cube(n); this.n = n; this.game = this.cube; };
  NView.prototype.setSize = function (n) { this.sized(n); this.setGame(this.cube); };

  /* ---------- top-view diagrams ---------- */
  function el(name, attrs, parent) {
    var e = document.createElementNS(SVG, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }
  /* One layer of an N x N cube seen from outside: the face and the row of stickers around it. side 'U' looks down at
     the top; 'D' looks up at the bottom (as if the cube were tipped toward you). mode 'oll' shows only the stickers of
     the face's own color; 'full' shows every color. */
  function diagram(n, state, mode, label, side) {
    var t = X.cube(n), s = Math.max(9, Math.round(42 / n)), pad = 5, size = (n + 2) * s + 2 * pad;
    var svg = el('svg', { viewBox: '0 0 ' + size + ' ' + size, 'class': 'case-diagram', role: 'img', 'aria-label': label || 'top layer' });
    var m = n - 1, down = side === 'D', want = down ? -m : m;
    var faceColor = state[t.at(down ? 3 : 0, Math.floor(n / 2), Math.floor(n / 2))];
    if (mode === 'oll') faceColor = down ? 'D' : 'U';
    t.stickers.forEach(function (st, i) {
      var p = st.p, nn = st.n;
      if (p[1] !== want) return;
      /* looking down at U: x to the right, z toward the bottom of the picture; looking up at D: x right, z up */
      var gx = (p[0] + m) / 2, gz = down ? (m - p[2]) / 2 : (p[2] + m) / 2, x0, y0, w, h, thin = s * 0.42;
      var nz = down ? -nn[2] : nn[2];
      if (nn[1] !== 0) { x0 = pad + (gx + 1) * s; y0 = pad + (gz + 1) * s; w = s; h = s; }
      else if (nz === 1) { x0 = pad + (gx + 1) * s; y0 = pad + (n + 1) * s + (s - thin); w = s; h = thin; }
      else if (nz === -1) { x0 = pad + (gx + 1) * s; y0 = pad; w = s; h = thin; }
      else if (nn[0] === 1) { x0 = pad + (n + 1) * s + (s - thin); y0 = pad + (gz + 1) * s; w = thin; h = s; }
      else { x0 = pad; y0 = pad + (gz + 1) * s; w = thin; h = s; }
      var col;
      if (mode === 'oll') {
        if (state[i] !== faceColor) { if (nn[1] === 0) return; col = '#5b616b'; } else col = V.colorOf(faceColor);
      } else col = V.colorOf(state[i]);
      el('rect', { x: x0 + 0.7, y: y0 + 0.7, width: w - 1.4, height: h - 1.4, rx: 1.4, fill: col, 'class': 'diagram-sticker' }, svg);
    });
    return svg;
  }
  /* The position an algorithm solves on an N x N cube: the solved cube with the algorithm undone. */
  function caseState(n, alg) {
    var t = X.cube(n), r = t.tryParse(alg);
    if (r.error) return null;
    return t.after(X.inverse(r.moves));
  }

  root.CubeBigViews = { NView: NView, diagram: diagram, caseState: caseState };
})(this);
