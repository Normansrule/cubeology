/* Drawing cubes of any size: a turning 3D view on a canvas (the same drawing as view.js's 3x3, on a finer grid) and
   small top-view diagrams for algorithm cards and cheat sheets. Stickers come from nxn.js. */
(function (root) {
  'use strict';
  var X = root.CubeNxN, V = root.CubeViews;
  var SVG = 'http://www.w3.org/2000/svg';
  var DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

  function turn(k, v, a) {
    var c = Math.cos(a), s = Math.sin(a), d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
    var cr = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    return [v[0] * c + cr[0] * s + k[0] * d * (1 - c), v[1] * c + cr[1] * s + k[1] * d * (1 - c), v[2] * c + cr[2] * s + k[2] * d * (1 - c)];
  }
  function shade(hex, k) {
    var c = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')';
  }

  /* A turning cube of size n on a canvas. opts: onMoveDone(move, tag), onIdle(). */
  function NView(canvas, n, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.setSize(n);
    this.yaw = -0.62; this.pitch = 0.5;
    this.queue = []; this.anim = null; this.frame = null;
    this.speed = 180; this.reduced = false; this.body = '#1d2127';
    this.onMoveDone = (opts && opts.onMoveDone) || function () {};
    this.onIdle = (opts && opts.onIdle) || function () {};
    var self = this, drag = null;
    canvas.addEventListener('pointerdown', function (e) {
      drag = { x: e.clientX, y: e.clientY, yaw: self.yaw, pitch: self.pitch };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag) return;
      self.yaw = drag.yaw + (e.clientX - drag.x) * 0.01;
      self.pitch = Math.max(-1.3, Math.min(1.3, drag.pitch + (e.clientY - drag.y) * 0.01));
      self.draw();
    });
    function end() { drag = null; }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { self.draw(); }).observe(canvas);
  }
  NView.prototype.setSize = function (n) {
    this.cube = X.cube(n);
    this.n = n;
    this.state = this.cube.solved();
    var m = n - 1, cubies = [];
    for (var x = -m; x <= m; x += 2) for (var y = -m; y <= m; y += 2) for (var z = -m; z <= m; z += 2) {
      if (Math.abs(x) === m || Math.abs(y) === m || Math.abs(z) === m) cubies.push([x, y, z]);
    }
    this.cubies = cubies;
    if (this.queue) { this.queue.length = 0; this.anim = null; }
  };
  NView.prototype.setState = function (s) { this.state = s.slice(); this.draw(); };
  NView.prototype.resetView = function () { this.yaw = -0.62; this.pitch = 0.5; this.draw(); };
  NView.prototype.spin = function (dyaw, dpitch) {
    this.yaw += dyaw;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch + dpitch));
    this.draw();
  };
  NView.prototype.busy = function () { return !!this.anim || this.queue.length > 0; };
  NView.prototype.play = function (moves, tag) {
    var self = this;
    moves.forEach(function (m) { self.queue.push({ move: m, tag: tag }); });
    if (!this.anim) this.next();
  };
  NView.prototype.next = function () {
    var self = this, item = this.queue.shift();
    if (!item) { this.anim = null; this.onIdle(); return; }
    var m = item.move, base = item.tag && item.tag.fast ? Math.min(this.speed, 50) : this.speed;
    var dur = this.reduced ? 0 : base * (m.turns === 2 ? 1.45 : 1);
    if (dur === 0) {
      this.state = this.cube.applyMove(this.state, m);
      this.draw();
      this.onMoveDone(m, item.tag);
      this.next();
      return;
    }
    this.anim = { move: m, t0: performance.now(), dur: dur, tag: item.tag, p: 0, turning: this.cube.turning(m) };
    var step = function (now) {
      var a = self.anim;
      if (!a) return;
      a.p = Math.min(1, (now - a.t0) / a.dur);
      self.draw();
      if (a.p < 1) { self.frame = requestAnimationFrame(step); return; }
      self.state = self.cube.applyMove(self.state, a.move);
      self.anim = null;
      self.draw();
      self.onMoveDone(a.move, a.tag);
      self.next();
    };
    this.frame = requestAnimationFrame(step);
  };
  NView.prototype.flush = function () {
    if (this.frame) cancelAnimationFrame(this.frame);
    var pending = [], self = this;
    if (this.anim) pending.push({ move: this.anim.move, tag: this.anim.tag });
    pending = pending.concat(this.queue);
    this.anim = null; this.queue = [];
    pending.forEach(function (it) { self.state = self.cube.applyMove(self.state, it.move); self.onMoveDone(it.move, it.tag); });
    this.draw();
  };
  NView.prototype.draw = function () {
    var cv = this.canvas, ctx = this.ctx, dpr = Math.min(2, root.devicePixelRatio || 1);
    var w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    function cam(v) { var x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy; return [x1, v[1] * cp - z1 * sp, v[1] * sp + z1 * cp]; }
    var D = 10, scale = Math.min(w, h) * 0.3 * D / 2.2;
    function proj(v) { var k = scale / (D - v[2]); return [w / 2 + v[0] * k, h / 2 - v[1] * k]; }
    /* the cube spans -1.5 to 1.5 whatever its size, as the 3x3 view's does */
    var n = this.n, unit = 1.5 / n, cube = this.cube, state = this.state, body = this.body;
    var a = this.anim, axis = null, levels = null, angle = 0;
    if (a) {
      axis = a.turning.axis; levels = a.turning.levels;
      var eased = a.p < 0.5 ? 2 * a.p * a.p : 1 - Math.pow(-2 * a.p + 2, 2) / 2;
      angle = (a.move.turns === 3 ? 1 : -a.move.turns) * eased * Math.PI / 2;
    }
    var light = [-0.35, 0.62, 0.7], ln = Math.hypot(light[0], light[1], light[2]);
    light = [light[0] / ln, light[1] / ln, light[2] / ln];
    var items = this.cubies.map(function (g) {
      var moving = a && levels.indexOf(axis[0] * g[0] + axis[1] * g[1] + axis[2] * g[2]) >= 0;
      function T(v) { return cam(moving ? turn(axis, v, angle) : v); }
      return { g: g, T: T, depth: T([g[0] * unit, g[1] * unit, g[2] * unit])[2] };
    });
    items.sort(function (p, q) { return p.depth - q.depth; });
    var hs = 0.485 * 2 * unit, inset = 0.4 * 2 * unit, m = n - 1;
    items.forEach(function (it) {
      var g = it.g, gw = [g[0] * unit, g[1] * unit, g[2] * unit];
      DIRS.forEach(function (nn) {
        var u = nn[0] ? [0, 1, 0] : [1, 0, 0], vv = nn[2] ? [0, 1, 0] : [0, 0, 1];
        var c = [gw[0] + nn[0] * hs, gw[1] + nn[1] * hs, gw[2] + nn[2] * hs];
        var cc = it.T(c), np = it.T([gw[0] + nn[0], gw[1] + nn[1], gw[2] + nn[2]]), gc = it.T(gw);
        var nv = [np[0] - gc[0], np[1] - gc[1], np[2] - gc[2]];
        var toEye = [-cc[0], -cc[1], D - cc[2]];
        if (nv[0] * toEye[0] + nv[1] * toEye[1] + nv[2] * toEye[2] <= 0) return;
        function corner(su, sv, r) { return proj(it.T([c[0] + (u[0] * su + vv[0] * sv) * r, c[1] + (u[1] * su + vv[1] * sv) * r, c[2] + (u[2] * su + vv[2] * sv) * r])); }
        var lit = Math.max(0, nv[0] * light[0] + nv[1] * light[1] + nv[2] * light[2]);
        var pts = [corner(-1, -1, hs), corner(1, -1, hs), corner(1, 1, hs), corner(-1, 1, hs)];
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath(); ctx.fillStyle = body; ctx.fill();
        if (g[0] * nn[0] + g[1] * nn[1] + g[2] * nn[2] !== m) return;
        var col = V.colorOf(state[cube.indexOf(g, nn)]);
        var sp2 = [corner(-1, -1, inset), corner(1, -1, inset), corner(1, 1, inset), corner(-1, 1, inset)];
        ctx.beginPath(); ctx.moveTo(sp2[0][0], sp2[0][1]);
        for (var j = 1; j < 4; j++) ctx.lineTo(sp2[j][0], sp2[j][1]);
        ctx.closePath();
        ctx.fillStyle = shade(col, 0.62 + 0.38 * lit); ctx.fill();
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(0.75, scale / D * 0.035 * 3 / n);
        ctx.strokeStyle = shade(col, 0.5 + 0.3 * lit); ctx.stroke();
      });
    });
  };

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
