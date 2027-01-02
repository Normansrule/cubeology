/* Drawing the cube: the turning 3D cube on a canvas, the flat net (with cycle arrows), and the small top-view
   diagrams for algorithm cards and cheat sheets. Everything here reads stickers from cube.js; nothing needs the
   WebAssembly. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, M = root.Motion;
  var SVG = 'http://www.w3.org/2000/svg';

  /* The color scheme: yellow on top, white below, blue in front, green behind, red right, orange left. */
  var SCHEME = {
    U: { hex: '#f5d327', name: 'yellow' }, D: { hex: '#f6f6f1', name: 'white' }, F: { hex: '#1f63c6', name: 'blue' },
    B: { hex: '#1f9a58', name: 'green' }, R: { hex: '#c8302b', name: 'red' }, L: { hex: '#f08a1d', name: 'orange' }
  };
  var FACE_NAMES = { U: 'Up', R: 'Right', F: 'Front', D: 'Down', L: 'Left', B: 'Back' };
  function colorOf(letter) { return SCHEME[letter] ? SCHEME[letter].hex : '#8a8f98'; }

  function el(name, attrs, parent) {
    var e = document.createElementNS(SVG, name);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(e);
    return e;
  }

  /* ---------- 3D ---------- */
  var HOME = { yaw: -0.62, pitch: 0.5 }, TILT = 1.3;
  var FAST = 60;                 /* a scramble's quarter turn takes this many milliseconds at most */
  var LIT = 220, FADE = 160;     /* milliseconds to light a piece, and to fade one picture into the next */

  /* A turning cube on a canvas, whatever its size. game: {n, solved(), applyMove(state, move), turning(move)}.
     opts: onMoveDone(move, tag), onIdle(), zoom. bigview.js uses it for the other sizes. */
  function TurnView(canvas, game, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.home = { yaw: HOME.yaw, pitch: HOME.pitch };      /* the view the person chose; a lean comes back to it */
    this.yaw = HOME.yaw; this.pitch = HOME.pitch;
    this.zoom = opts.zoom || 1.2;
    this.queue = []; this.anim = null; this.held = null; this.camera = null; this.fading = null;
    this.lit = null; this.dim = 0; this.lighting = null; this.marks = false;
    this.locked = false;         /* a drill that asks what can be seen from here holds the view still */
    this.speed = 180;            /* milliseconds for a quarter turn; 0 is instant */
    this.onMoveDone = opts.onMoveDone || function () {};
    this.onIdle = opts.onIdle || function () {};
    this.frame = null;
    this.setGame(game);
    this.readTheme();
    var self = this, drag = null;
    this.tick = function (now) { self.frame = null; self.advance(now); };
    canvas.addEventListener('pointerdown', function (e) {
      if (self.locked) return;
      drag = { x: e.clientX, y: e.clientY, yaw: self.yaw, pitch: self.pitch };
      self.camera = null;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (drag) self.look(drag.yaw + (e.clientX - drag.x) * 0.01, drag.pitch + (e.clientY - drag.y) * 0.01);
    });
    function end() { drag = null; }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    root.document.addEventListener('cubeology:theme', function () { self.readTheme(); self.draw(); });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(function () { self.draw(); }).observe(canvas);
  }
  TurnView.prototype.setGame = function (game) {
    if (this.renderer) this.renderer.dispose();
    this.game = game;
    this.renderer = root.Render.create(this.canvas, { n: game.n });
    this.state = game.solved();
    this.queue = []; this.anim = null; this.held = null; this.fading = null;
  };
  TurnView.prototype.readTheme = function () {
    var stickers = {};
    Object.keys(SCHEME).forEach(function (k) { stickers[k] = SCHEME[k].hex; });
    this.theme = { body: root.Theme.color('--cube-body'), stage: root.Theme.color('--stage'), stickers: stickers };
  };

  /* ---------- where the cube is looked at from ---------- */
  TurnView.prototype.look = function (yaw, pitch) {
    this.yaw = yaw;
    this.pitch = Math.max(-TILT, Math.min(TILT, pitch));
    this.home = { yaw: this.yaw, pitch: this.pitch };
    this.draw();
  };
  TurnView.prototype.spin = function (dyaw, dpitch) { if (this.locked) return; this.camera = null; this.look(this.yaw + dyaw, this.pitch + dpitch); };
  TurnView.prototype.resetView = function () { this.home = { yaw: HOME.yaw, pitch: HOME.pitch }; this.moveCamera(this.home); };
  /* lean until every named piece can be seen (cube.js states only); null goes back to the person's own view */
  TurnView.prototype.lookAt = function (pieces) { this.moveCamera(root.Scene.leanFor(this.state, pieces, this.home)); };
  TurnView.prototype.moveCamera = function (to) {
    var now = performance.now(), at = this.camera ? this.cameraAt(now) : null, P = M.PRESETS.camera;
    if (Math.abs(to.yaw - this.yaw) < 1e-4 && Math.abs(to.pitch - this.pitch) < 1e-4 && !this.camera) return;
    if (M.reduced()) {
      this.crossfade();
      this.camera = null; this.yaw = to.yaw; this.pitch = to.pitch;
      this.draw();
      return;
    }
    this.camera = {
      t0: now,
      yaw: M.spring({ from: this.yaw, to: to.yaw, velocity: at ? at.yaw.v : 0, response: P.response, damping: P.damping }),
      pitch: M.spring({ from: this.pitch, to: to.pitch, velocity: at ? at.pitch.v : 0, response: P.response, damping: P.damping })
    };
    this.wake();
  };
  TurnView.prototype.cameraAt = function (now) {
    var t = now - this.camera.t0;
    return { yaw: this.camera.yaw.at(t), pitch: this.camera.pitch.at(t), home: t >= Math.max(this.camera.yaw.settled, this.camera.pitch.settled) };
  };

  /* ---------- light and marks ---------- */
  /* keep the named pieces and the six centers bright and let the rest fade back; null lights everything */
  TurnView.prototype.setLit = function (pieces) {
    this.lighting = { from: this.dim, to: pieces ? 1 : 0, t0: performance.now(), dur: M.reduced() ? 0 : LIT };
    if (pieces) this.lit = pieces.slice();
    this.wake();
  };
  TurnView.prototype.setMarks = function (on) { this.marks = !!on; this.draw(); };

  /* ---------- states and turns ---------- */
  TurnView.prototype.setState = function (s) { this.state = s.slice(); this.held = null; this.draw(); };
  /* a state with one layer part of the way round: fraction 0 is before the move, 1 after it (used for scrubbing) */
  TurnView.prototype.hold = function (state, move, fraction) {
    this.state = state;
    this.held = move && fraction ? { move: move, p: fraction } : null;
    this.draw();
  };
  /* let the picture on screen now fade into whatever is drawn next (reduced motion) */
  TurnView.prototype.crossfade = function () {
    this.fading = { copy: this.renderer.snapshot(), t0: performance.now(), dur: FADE };
    this.wake();
  };
  TurnView.prototype.busy = function () { return !!this.anim || this.queue.length > 0; };
  TurnView.prototype.clearQueue = function () { this.queue.length = 0; };
  /* Queue moves; each is drawn turning, then applied. */
  TurnView.prototype.play = function (moves, tag) {
    var self = this;
    moves.forEach(function (m) { self.queue.push({ move: m, tag: tag }); });
    if (!this.anim) this.next();
  };
  /* since: when the turn before this one should have ended. A hurried run (tag.ms) keeps to its time on a slow computer
     by not drawing the turns there was no frame for. */
  TurnView.prototype.next = function (since) {
    var skipped = false;
    for (;;) {
      var item = this.queue.shift();
      if (!item) { this.anim = null; if (skipped) this.draw(); this.onIdle(); return; }
      var m = item.move, fast = item.tag && item.tag.fast, base = fast ? Math.min(this.speed, item.tag.ms || FAST) : this.speed;
      /* with less motion, a turn fades from before to after instead of sweeping round; a fast scramble just happens */
      var calm = M.reduced(), dur = calm && fast ? 0 : base * (m.turns === 2 ? 1.45 : 1);
      var now = performance.now(), hurry = since && item.tag && item.tag.ms && dur > 0, t0 = hurry ? since : now;
      if (hurry && t0 + dur <= now) {
        since = t0 + dur; skipped = true;
        this.state = this.game.applyMove(this.state, m);
        this.onMoveDone(m, item.tag);
        continue;
      }
      if (dur > 0) {
        this.anim = { move: m, tag: item.tag, t0: t0, dur: dur, p: 0, calm: calm };
        this.wake();
        return;
      }
      this.state = this.game.applyMove(this.state, m);
      this.draw();
      this.onMoveDone(m, item.tag);
    }
  };
  /* Finish at once: apply the turning move and everything queued. */
  TurnView.prototype.flush = function () {
    var self = this, pending = (this.anim ? [this.anim] : []).concat(this.queue);
    this.anim = null; this.queue = [];
    pending.forEach(function (it) {
      self.state = self.game.applyMove(self.state, it.move);
      self.onMoveDone(it.move, it.tag);
    });
    this.draw();
  };

  /* one screen refresh: move whatever is moving, draw, and ask for another if anything still is */
  TurnView.prototype.wake = function () { if (!this.frame) this.frame = requestAnimationFrame(this.tick); };
  TurnView.prototype.advance = function (now) {
    var a = this.anim, done = null;
    if (a) {
      a.p = Math.max(0, Math.min(1, (now - a.t0) / a.dur));
      if (a.p >= 1) { done = a; this.state = this.game.applyMove(this.state, a.move); this.anim = null; }
    }
    if (this.camera) {
      var c = this.cameraAt(now);
      this.yaw = c.yaw.x; this.pitch = c.pitch.x;
      if (c.home) this.camera = null;
    }
    if (this.lighting) {
      var l = this.lighting, q = l.dur ? Math.min(1, (now - l.t0) / l.dur) : 1;
      this.dim = l.from + (l.to - l.from) * q;
      if (q >= 1) { this.lighting = null; if (!l.to) this.lit = null; }
    }
    if (this.fading && now - this.fading.t0 >= this.fading.dur) this.fading = null;
    this.draw(now);
    if (done) { this.onMoveDone(done.move, done.tag); if (!this.anim) this.next(done.t0 + done.dur); }
    if (this.anim || this.camera || this.lighting || this.fading) this.wake();
  };

  TurnView.prototype.draw = function (now) {
    var a = this.anim, state = this.state, turn = null, fade = null, self = this;
    function layer(move, share) {
      var t = self.game.turning(move);
      return { axis: t.axis, levels: t.levels, angle: root.Scene.fullAngle(move) * share };
    }
    if (a && a.calm) fade = { state: this.game.applyMove(state, a.move), p: a.p };
    else if (a) turn = layer(a.move, M.swing(a.p));
    else if (this.held) turn = layer(this.held.move, this.held.p);
    var lit = this.lit && this.dim > 0 ? root.Scene.stickersOf(state, this.lit).concat(CENTERS) : null;
    this.renderer.draw({
      state: state, turn: turn, fade: fade, lit: lit, dim: this.dim, marks: this.marks,
      yaw: this.yaw, pitch: this.pitch, zoom: this.zoom, theme: this.theme,
      over: this.fading ? { copy: this.fading.copy, alpha: 1 - Math.max(0, Math.min(1, ((now || performance.now()) - this.fading.t0) / this.fading.dur)) } : null
    });
  };
  var CENTERS = [4, 13, 22, 31, 40, 49];

  /* the 3x3, on cube.js's states and moves */
  var THREE = { n: 3, solved: C.solved, applyMove: C.applyMove, turning: root.Scene.turnOf };
  function CubeView(canvas, opts) { TurnView.call(this, canvas, THREE, opts); }
  CubeView.prototype = Object.create(TurnView.prototype);

  /* ---------- the flat net ---------- */
  var NET_OFFSET = { 0: [3, 0], 4: [0, 3], 2: [3, 3], 1: [6, 3], 5: [9, 3], 3: [3, 6] };   /* face index: [col, row] */
  function netCell(i) {
    var f = Math.floor(i / 9), k = i % 9, o = NET_OFFSET[f];
    return [o[0] + (k % 3), o[1] + Math.floor(k / 3)];
  }

  /* A read-only net drawn in an SVG, with optional cycle arrows. */
  var PAD = 0.7;
  /* An arrow has to read on all six sticker colors and on the page in both themes, and no one color does. So each is
     drawn twice, dark and then white inside it. Corners are solid with a filled head, edges dashed with an open one. */
  var ARROW = { casing: '#13202c', line: '#ffffff' };
  function Net(svg, opts) {
    this.svg = svg;
    this.size = (opts && opts.size) || 20;
    var s = this.size;
    var pad = Math.round(s * PAD);      /* room for an arrow that swings past the edge stickers */
    svg.setAttribute('viewBox', [-pad, -pad, 12 * s + 2 * pad, 9 * s + 2 * pad].join(' '));
    var defs = el('defs', {}, svg);
    ['corner', 'edge', 'sticker'].forEach(function (kind) {
      var m = el('marker', { id: svg.id + '-head-' + kind, viewBox: '-1.5 -1.5 13 13', refX: '7', refY: '5', markerUnits: 'userSpaceOnUse', markerWidth: String(s * (kind === 'sticker' ? 0.42 : 0.62)), markerHeight: String(s * (kind === 'sticker' ? 0.42 : 0.62)), orient: 'auto-start-reverse' }, defs);
      el('path', kind === 'edge' ? { d: 'M2,1.5 L8,5 L2,8.5', fill: 'none', stroke: ARROW.casing, 'stroke-width': 4.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } :
        { d: 'M1.5,1 L9,5 L1.5,9 z', fill: ARROW.line, stroke: ARROW.casing, 'stroke-width': 1.7, 'stroke-linejoin': 'round' }, m);
      if (kind === 'edge') el('path', { d: 'M2,1.5 L8,5 L2,8.5', fill: 'none', stroke: ARROW.line, 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, m);
    });
    this.rects = [];
    for (var i = 0; i < 54; i++) {
      var c = netCell(i);
      this.rects.push(el('rect', { x: c[0] * s + 1, y: c[1] * s + 1, width: s - 2, height: s - 2, rx: s * 0.14, 'class': 'net-sticker' }, svg));
    }
    /* with letters each sticker says its face, so the net reads without color */
    this.letters = opts && opts.letters ? this.rects.map(function (_, i) {
      var c = netCell(i);
      return el('text', { x: c[0] * s + s / 2, y: c[1] * s + s / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': s * 0.62, 'class': 'net-letter' }, svg);
    }) : null;
    this.arrows = el('g', { 'class': 'net-arrows' }, svg);
    this.pointer = el('g', { 'class': 'net-arrows' }, svg);
  }
  /* ring these stickers and let the rest step back; null for none */
  Net.prototype.light = function (stickers) {
    this.svg.classList.toggle('lighting', !!stickers);
    this.rects.forEach(function (r, i) { r.classList.toggle('lit', !!stickers && stickers.indexOf(i) >= 0); });
  };
  Net.prototype.update = function (state) {
    for (var i = 0; i < 54; i++) {
      this.rects[i].setAttribute('fill', colorOf(state[i]));
      if (this.letters) { this.letters[i].textContent = state[i]; this.letters[i].setAttribute('class', 'net-letter ink-' + state[i]); }
    }
  };
  Net.prototype.center = function (i) { var c = netCell(i), s = this.size; return [c[0] * s + s / 2, c[1] * s + s / 2]; };
  /* cycles: [{stickers: [i, j, ...], kind: 'corner'|'edge'|'sticker'}] */
  Net.prototype.showCycles = function (cycles) { this.pointAt(null); this.drawCycles(this.arrows, cycles); };
  /* one hop of one cycle over the rest, which step back: hop k goes from sticker k of the cycle to the next */
  Net.prototype.pointAt = function (cycle, k) {
    this.arrows.classList.toggle('back', !!cycle);
    this.drawCycles(this.pointer, cycle ? [cycle] : [], k);
  };
  Net.prototype.drawCycles = function (g, cycles, hop) {
    var self = this;
    while (g.firstChild) g.removeChild(g.firstChild);
    function twice(name, shape, cls, head, thin) {
      var under = el(name, shape, g), over = el(name, shape, g);
      under.setAttribute('class', cls + ' casing');
      over.setAttribute('class', cls);
      if (head) over.setAttribute('marker-end', head);
      [[under, ARROW.casing, thin ? 3 : 4.6], [over, ARROW.line, thin ? 1.1 : 2]].forEach(function (d) {
        d[0].setAttribute('fill', 'none'); d[0].setAttribute('stroke', d[1]); d[0].setAttribute('stroke-width', d[2]);
      });
    }
    cycles.forEach(function (cyc) {
      var st = cyc.stickers, thin = cyc.kind === 'sticker';
      if (st.length < 2) {
        var p0 = self.center(st[0]);
        twice('circle', { cx: p0[0], cy: p0[1], r: self.size * 0.3 }, 'cycle-ring cycle-' + cyc.kind, null, thin);
        return;
      }
      for (var k = 0; k < st.length; k++) {
        if (hop !== undefined && k !== hop) continue;
        var p = self.center(st[k]), q = self.center(st[(k + 1) % st.length]);
        var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
        var bend = Math.min(0.35 * len, self.size * 1.2);
        var cx = mx - dy / len * bend, cy2 = my + dx / len * bend;
        var shorten = self.size * 0.28;
        var ex = q[0] - (q[0] - cx) / Math.hypot(q[0] - cx, q[1] - cy2) * shorten;
        var ey = q[1] - (q[1] - cy2) / Math.hypot(q[0] - cx, q[1] - cy2) * shorten;
        twice('path', {
          d: 'M' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ' Q' + cx.toFixed(1) + ',' + cy2.toFixed(1) + ' ' + ex.toFixed(1) + ',' + ey.toFixed(1)
        }, 'cycle-arrow cycle-' + cyc.kind, 'url(#' + self.svg.id + '-head-' + cyc.kind + ')', thin);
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
    SCHEME: SCHEME, FACE_NAMES: FACE_NAMES, colorOf: colorOf, TurnView: TurnView, CubeView: CubeView, Net: Net, ARROW: ARROW, netCell: netCell,
    diagram: diagram, caseState: caseState, svgEl: el
  };
})(this);
