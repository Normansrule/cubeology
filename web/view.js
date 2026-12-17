/* Drawing the cube: the turning 3D cube on a canvas, the flat net (with cycle arrows), and the small top-view
   diagrams for algorithm cards and cheat sheets. Everything here reads stickers from cube.js; nothing needs the
   WebAssembly. */
(function (root) {
  'use strict';
  var C = root.CubeEngine;
  var SVG = 'http://www.w3.org/2000/svg';

  /* The color scheme: yellow on top, white below, blue in front, green behind, red right, orange left. */
  var SCHEME = {
    U: { hex: '#f5d327', name: 'yellow' }, D: { hex: '#f6f6f1', name: 'white' }, F: { hex: '#1f63c6', name: 'blue' },
    B: { hex: '#1f9a58', name: 'green' }, R: { hex: '#c8302b', name: 'red' }, L: { hex: '#f08a1d', name: 'orange' }
  };
  var FACE_NAMES = { U: 'Up', R: 'Right', F: 'Front', D: 'Down', L: 'Left', B: 'Back' };
  function colorOf(letter) { return SCHEME[letter] ? SCHEME[letter].hex : '#8a8f98'; }

  function rgb(hex) { return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; }
  function shade(hex, k) {
    var c = rgb(hex);
    return 'rgb(' + Math.round(c[0] * k) + ',' + Math.round(c[1] * k) + ',' + Math.round(c[2] * k) + ')';
  }
  function el(name, attrs, parent) {
    var e = document.createElementNS(SVG, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- 3D ---------- */
  var CUBIES = [];
  for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) {
    if (x || y || z) CUBIES.push([x, y, z]);
  }
  var DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

  /* v turned by angle a (radians, right-handed) about the unit axis k */
  function turn(k, v, a) {
    var c = Math.cos(a), s = Math.sin(a), d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
    var cr = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    return [v[0] * c + cr[0] * s + k[0] * d * (1 - c), v[1] * c + cr[1] * s + k[1] * d * (1 - c), v[2] * c + cr[2] * s + k[2] * d * (1 - c)];
  }

  function CubeView(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.state = C.solved();
    this.yaw = -0.62; this.pitch = 0.5;
    this.queue = [];
    this.anim = null;
    this.speed = 180;          /* milliseconds for a quarter turn */
    this.reduced = false;
    this.onMoveDone = (opts && opts.onMoveDone) || function () {};
    this.onIdle = (opts && opts.onIdle) || function () {};
    this.body = '#1d2127';
    this.frame = null;
    var self = this;
    var drag = null;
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

  CubeView.prototype.setState = function (s) { this.state = s.slice(); this.draw(); };
  CubeView.prototype.resetView = function () { this.yaw = -0.62; this.pitch = 0.5; this.draw(); };
  CubeView.prototype.spin = function (dyaw, dpitch) {
    this.yaw += dyaw;
    this.pitch = Math.max(-1.3, Math.min(1.3, this.pitch + dpitch));
    this.draw();
  };
  CubeView.prototype.busy = function () { return !!this.anim || this.queue.length > 0; };
  CubeView.prototype.clearQueue = function () { this.queue.length = 0; };
  /* Queue moves (cube.js Move objects); each is drawn turning, then applied. */
  CubeView.prototype.play = function (moves, tag) {
    var self = this;
    moves.forEach(function (m) { self.queue.push({ move: m, tag: tag }); });
    if (!this.anim) this.next();
  };
  CubeView.prototype.next = function () {
    var self = this;
    var item = this.queue.shift();
    if (!item) { this.anim = null; this.onIdle(); return; }
    var m = item.move;
    var base = item.tag && item.tag.fast ? Math.min(this.speed, 60) : this.speed;
    var dur = this.reduced ? 0 : base * (m.turns === 2 ? 1.45 : 1);
    if (dur === 0) {
      this.state = C.applyMove(this.state, m);
      this.anim = null;
      this.draw();
      this.onMoveDone(m, item.tag);
      this.next();
      return;
    }
    this.anim = { move: m, t0: performance.now(), dur: dur, tag: item.tag, p: 0 };
    var step = function (now) {
      var a = self.anim;
      if (!a) return;
      a.p = Math.min(1, (now - a.t0) / a.dur);
      self.draw();
      if (a.p < 1) { self.frame = requestAnimationFrame(step); return; }
      self.state = C.applyMove(self.state, a.move);
      self.anim = null;
      self.draw();
      self.onMoveDone(a.move, a.tag);
      self.next();
    };
    this.frame = requestAnimationFrame(step);
  };
  /* Finish at once: apply the turning move and everything queued. */
  CubeView.prototype.flush = function () {
    if (this.frame) cancelAnimationFrame(this.frame);
    var pendingMoves = [];
    if (this.anim) pendingMoves.push({ move: this.anim.move, tag: this.anim.tag });
    pendingMoves = pendingMoves.concat(this.queue);
    this.anim = null;
    this.queue = [];
    var self = this;
    pendingMoves.forEach(function (it) {
      self.state = C.applyMove(self.state, it.move);
      self.onMoveDone(it.move, it.tag);
    });
    this.draw();
  };

  CubeView.prototype.draw = function () {
    var cv = this.canvas, ctx = this.ctx;
    var dpr = Math.min(2, root.devicePixelRatio || 1);
    var w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    var cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    function cam(v) {
      var x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy;
      return [x1, v[1] * cp - z1 * sp, v[1] * sp + z1 * cp];
    }
    var D = 10, scale = Math.min(w, h) * 0.3 * D / 2.2;
    function proj(v) { var k = scale / (D - v[2]); return [w / 2 + v[0] * k, h / 2 - v[1] * k]; }
    var a = this.anim, axis = null, layers = null, k = 0, angle = 0;
    if (a) {
      axis = C.AXIS[a.move.base][0]; layers = C.AXIS[a.move.base][1]; k = C.axisIndex(axis);
      var eased = a.p < 0.5 ? 2 * a.p * a.p : 1 - Math.pow(-2 * a.p + 2, 2) / 2;
      var quarter = a.move.turns === 3 ? 1 : -a.move.turns;   /* clockwise seen from the axis is a negative angle */
      angle = quarter * eased * Math.PI / 2;
    }
    var light = [-0.35, 0.62, 0.7], ln = Math.hypot(light[0], light[1], light[2]);
    light = [light[0] / ln, light[1] / ln, light[2] / ln];
    var state = this.state, body = this.body;
    var items = CUBIES.map(function (g) {
      var moving = a && layers.indexOf(g[k]) >= 0;
      function T(v) { return cam(moving ? turn(axis, v, angle) : v); }
      return { g: g, T: T, depth: T(g)[2] };
    });
    items.sort(function (p, q) { return p.depth - q.depth; });
    var hs = 0.485, inset = 0.4;
    items.forEach(function (it) {
      var g = it.g;
      DIRS.forEach(function (n) {
        /* two directions along the face */
        var u = n[0] ? [0, 1, 0] : [1, 0, 0];
        var vv = n[2] ? [0, 1, 0] : [0, 0, 1];
        var c = [g[0] + n[0] * hs, g[1] + n[1] * hs, g[2] + n[2] * hs];
        var cc = it.T(c), nn = it.T([g[0] + n[0], g[1] + n[1], g[2] + n[2]]), gc = it.T(g);
        var nv = [nn[0] - gc[0], nn[1] - gc[1], nn[2] - gc[2]];
        var toEye = [-cc[0], -cc[1], D - cc[2]];
        if (nv[0] * toEye[0] + nv[1] * toEye[1] + nv[2] * toEye[2] <= 0) return;
        function corner(su, sv, r) {
          return proj(it.T([c[0] + (u[0] * su + vv[0] * sv) * r, c[1] + (u[1] * su + vv[1] * sv) * r, c[2] + (u[2] * su + vv[2] * sv) * r]));
        }
        var lit = Math.max(0, nv[0] * light[0] + nv[1] * light[1] + nv[2] * light[2]);
        var pts = [corner(-1, -1, hs), corner(1, -1, hs), corner(1, 1, hs), corner(-1, 1, hs)];
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (var i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        ctx.fillStyle = body;
        ctx.fill();
        var outer = g[0] * n[0] + g[1] * n[1] + g[2] * n[2] === 1;
        if (!outer) return;
        var idx = C.indexOf(g, n);
        var col = colorOf(state[idx]);
        var sp2 = [corner(-1, -1, inset), corner(1, -1, inset), corner(1, 1, inset), corner(-1, 1, inset)];
        ctx.beginPath();
        ctx.moveTo(sp2[0][0], sp2[0][1]);
        for (var j = 1; j < 4; j++) ctx.lineTo(sp2[j][0], sp2[j][1]);
        ctx.closePath();
        ctx.fillStyle = shade(col, 0.62 + 0.38 * lit);
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1, scale / D * 0.035);
        ctx.strokeStyle = shade(col, 0.5 + 0.3 * lit);
        ctx.stroke();
      });
    });
  };

  /* ---------- the flat net ---------- */
  var NET_OFFSET = { 0: [3, 0], 4: [0, 3], 2: [3, 3], 1: [6, 3], 5: [9, 3], 3: [3, 6] };   /* face index: [col, row] */
  function netCell(i) {
    var f = Math.floor(i / 9), k = i % 9, o = NET_OFFSET[f];
    return [o[0] + (k % 3), o[1] + Math.floor(k / 3)];
  }

  /* A read-only net drawn in an SVG, with optional cycle arrows. */
  function Net(svg, opts) {
    this.svg = svg;
    this.size = (opts && opts.size) || 20;
    var s = this.size;
    svg.setAttribute('viewBox', '0 0 ' + (12 * s) + ' ' + (9 * s));
    var defs = el('defs', {}, svg);
    ['corner', 'edge', 'sticker'].forEach(function (kind) {
      var m = el('marker', { id: svg.id + '-head-' + kind, viewBox: '0 0 10 10', refX: '8.5', refY: '5', markerWidth: '5', markerHeight: '5', orient: 'auto-start-reverse' }, defs);
      el('path', { d: 'M0,0 L10,5 L0,10 z', 'class': 'arrowhead arrowhead-' + kind }, m);
    });
    this.rects = [];
    for (var i = 0; i < 54; i++) {
      var c = netCell(i);
      this.rects.push(el('rect', { x: c[0] * s + 1, y: c[1] * s + 1, width: s - 2, height: s - 2, rx: s * 0.14, 'class': 'net-sticker' }, svg));
    }
    this.arrows = el('g', { 'class': 'net-arrows' }, svg);
  }
  Net.prototype.update = function (state) {
    for (var i = 0; i < 54; i++) this.rects[i].setAttribute('fill', colorOf(state[i]));
  };
  Net.prototype.center = function (i) { var c = netCell(i), s = this.size; return [c[0] * s + s / 2, c[1] * s + s / 2]; };
  /* cycles: [{stickers: [i, j, ...], kind: 'corner'|'edge'|'sticker'}] */
  Net.prototype.showCycles = function (cycles) {
    var g = this.arrows, self = this;
    while (g.firstChild) g.removeChild(g.firstChild);
    cycles.forEach(function (cyc) {
      var st = cyc.stickers;
      if (st.length < 2) {
        var p0 = self.center(st[0]);
        el('circle', { cx: p0[0], cy: p0[1], r: self.size * 0.32, 'class': 'cycle-ring cycle-' + cyc.kind }, g);
        return;
      }
      for (var k = 0; k < st.length; k++) {
        var p = self.center(st[k]), q = self.center(st[(k + 1) % st.length]);
        var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
        var bend = Math.min(0.35 * len, self.size * 1.2);
        var cx = mx - dy / len * bend, cy2 = my + dx / len * bend;
        var shorten = self.size * 0.28;
        var ex = q[0] - (q[0] - cx) / Math.hypot(q[0] - cx, q[1] - cy2) * shorten;
        var ey = q[1] - (q[1] - cy2) / Math.hypot(q[0] - cx, q[1] - cy2) * shorten;
        el('path', {
          d: 'M' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ' Q' + cx.toFixed(1) + ',' + cy2.toFixed(1) + ' ' + ex.toFixed(1) + ',' + ey.toFixed(1),
          'class': 'cycle-arrow cycle-' + cyc.kind, 'marker-end': 'url(#' + self.svg.id + '-head-' + cyc.kind + ')'
        }, g);
      }
    });
  };

  /* ---------- top-view diagrams of a case ---------- */
  /* The top layer seen from above: the 9 U stickers and the 12 side stickers around them. mode 'oll' shows only
     which stickers are yellow (the U color); 'full' shows every color. */
  function diagram(state, mode, label) {
    var s = 14, pad = 5, svg = el('svg', { viewBox: '0 0 ' + (5 * s + 2 * pad) + ' ' + (5 * s + 2 * pad), 'class': 'case-diagram', role: 'img', 'aria-label': label || 'top layer' });
    C.STICKERS.forEach(function (st, i) {
      var p = st.p, n = st.n;
      if (p[1] !== 1) return;
      var col = mode === 'oll' ? (state[i] === 'U' ? colorOf('U') : '#5b616b') : colorOf(state[i]);
      var gx = p[0] + 1, gz = p[2] + 1, x0, y0, w, h, thin = s * 0.42;
      if (n[1] === 1) { x0 = pad + (gx + 1) * s; y0 = pad + (gz + 1) * s; w = s; h = s; }
      else if (n[2] === 1) { x0 = pad + (gx + 1) * s; y0 = pad + 4 * s + (s - thin); w = s; h = thin; }
      else if (n[2] === -1) { x0 = pad + (gx + 1) * s; y0 = pad; w = s; h = thin; }
      else if (n[0] === 1) { x0 = pad + 4 * s + (s - thin); y0 = pad + (gz + 1) * s; w = thin; h = s; }
      else if (n[0] === -1) { x0 = pad; y0 = pad + (gz + 1) * s; w = thin; h = s; }
      else return;
      if (mode === 'oll' && n[1] !== 1 && state[i] !== 'U') return;
      el('rect', { x: x0 + 0.8, y: y0 + 0.8, width: w - 1.6, height: h - 1.6, rx: 1.6, fill: col, 'class': 'diagram-sticker' }, svg);
    });
    return svg;
  }

  /* The state an algorithm solves, upright: the solved cube with the algorithm undone. */
  function caseState(alg) {
    var r = C.tryParse(alg);
    if (r.error) return null;
    return C.upright(C.after(C.inverse(r.moves)));
  }

  root.CubeViews = {
    SCHEME: SCHEME, FACE_NAMES: FACE_NAMES, colorOf: colorOf, CubeView: CubeView, Net: Net, netCell: netCell,
    diagram: diagram, caseState: caseState, svgEl: el
  };
})(this);
