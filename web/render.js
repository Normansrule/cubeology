/* Drawing one frame of a cube of any size.

   Every cube on the page is drawn by one hidden WebGL2 canvas and copied onto its own visible canvas. That keeps the
   page to a single graphics context however many cubes it shows, and it means the visible canvas is never at the mercy
   of that context: if the browser takes it away, or never had one, the same frame is painted with plain canvas calls
   instead, and nothing goes blank.

   A frame: {state, turn, lit, dim, marks, yaw, pitch, zoom, fade, theme}
     state   one color letter per sticker           turn    {axis, levels, angle} or null
     lit     sticker numbers to keep bright, or null; dim (0 to 1) is how far the others have faded
     marks   draw a shape on each color, so none has to be told by hue alone
     fade    {state, p}: another state shown over this one with opacity p (reduced motion)
     over    {copy, alpha}: a still of an earlier picture, fading out on top (reduced motion)
     theme   {body, stage, stickers: {U: '#rrggbb', ...}} */
(function (root) {
  'use strict';
  var Scene = root.Scene;
  var EYE = 10;                              /* the eye's distance, in units where the cube spans -1.5 to 1.5 */
  var LIGHT = (function (v) { var l = Math.hypot(v[0], v[1], v[2]); return v.map(function (x) { return x / l; }); })([-0.35, 0.62, 0.7]);
  /* a sticker keeps at least this much of its color on the darkest face, so red never turns brown */
  var SHADE = 0.84, KEY = 0.18;
  var DIM = 0.55;                            /* how far an unlit sticker fades to the stage */
  var HALF = 0.4;                            /* half a sticker, as a share of a cubie's width */
  /* the shape drawn on each color, and whether it is drawn dark */
  var MARK = { U: 1, D: 2, F: 3, B: 4, R: 5, L: 6 };
  var DARK_MARK = { U: true, D: true, L: true };
  var UP = { '0,1,0': [0, 0, -1], '0,-1,0': [0, 0, 1] };

  function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.slice(i, i + 2), 16) / 255; }); }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function pixelsPerUnit(w, h, zoom) { return Math.min(w, h) * 0.3 * EYE / 2.2 * (zoom || 1); }

  /* ===================== WebGL2 ===================== */
  var BODY_VS = '#version 300 es\n' +
    'layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in mat4 m;\n' +
    'uniform mat3 cam; uniform vec2 px; uniform float unit; out vec3 nn;\n' +
    'vec4 look(vec3 w) { vec3 v = cam * w; float d = ' + EYE + '.0 - v.z; return vec4(v.xy * px, (20.0 * d - 168.0) / 8.0, d); }\n' +
    'void main() { nn = cam * mat3(m) * n; gl_Position = look((m * vec4(p * unit * 2.0, 1.0)).xyz); }';
  var BODY_FS = '#version 300 es\nprecision highp float; in vec3 nn; uniform vec3 body, light; out vec4 o;\n' +
    'void main() { vec3 n = normalize(nn); float k = max(dot(n, light), 0.0); float s = pow(max(dot(n, normalize(light + vec3(0, 0, 1))), 0.0), 24.0);\n' +
    '  o = vec4(body * (0.78 + 0.55 * k) + 0.10 * s, 1.0); }';
  var STICKER_VS = '#version 300 es\n' +
    'layout(location=0) in vec2 q; layout(location=2) in mat4 m; layout(location=6) in vec3 c; layout(location=7) in vec3 e;\n' +
    'uniform mat3 cam; uniform vec2 px; out vec2 uv; out vec3 col, nn, uu, vv; flat out vec2 k;\n' +
    'vec4 look(vec3 w) { vec3 v = cam * w; float d = ' + EYE + '.0 - v.z; return vec4(v.xy * px, (20.0 * d - 168.0) / 8.0, d); }\n' +
    'void main() { uv = q; col = c; k = e.xy; nn = cam * m[2].xyz; uu = normalize(cam * m[0].xyz); vv = normalize(cam * m[1].xyz);\n' +
    '  gl_Position = look(m[3].xyz + (m[0].xyz * q.x + m[1].xyz * q.y)); }';
  var STICKER_FS = '#version 300 es\nprecision highp float;\n' +
    'in vec2 uv; in vec3 col, nn, uu, vv; flat in vec2 k; uniform vec3 light, stage; uniform float dim, marks; out vec4 o;\n' +
    'float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }\n' +
    'float shape(vec2 p) {\n' +
    '  if (k.y < 1.5) return length(p) - 0.36;\n' +
    '  if (k.y < 2.5) return abs(length(p) - 0.34) - 0.085;\n' +
    '  if (k.y < 3.5) return box(p, vec2(0.46, 0.12), 0.04);\n' +
    '  if (k.y < 4.5) return box(vec2(p.x, abs(p.y) - 0.24), vec2(0.46, 0.11), 0.04);\n' +
    '  if (k.y < 5.5) return max(-p.y - 0.32, dot(vec2(abs(p.x), p.y), vec2(0.866, 0.5)) - 0.24);\n' +
    '  return min(box(p, vec2(0.44, 0.105), 0.04), box(p, vec2(0.105, 0.44), 0.04)); }\n' +
    'void main() {\n' +
    '  float d = box(uv, vec2(1.0), 0.2), w = fwidth(d);\n' +
    '  vec2 g = vec2(dFdx(d), dFdy(d)); float rim = smoothstep(-0.13, -0.01, d);\n' +
    /* the edge of a sticker curves away: tip the normal outward there, along the distance's slope in the sticker's plane */
    '  vec2 dir = abs(uv.x) - 0.8 > 0.0 && abs(uv.y) - 0.8 > 0.0 ? normalize(uv - sign(uv) * 0.8) : (abs(uv.x) > abs(uv.y) ? vec2(sign(uv.x), 0.0) : vec2(0.0, sign(uv.y)));\n' +
    '  vec3 flatn = normalize(nn), n = normalize(flatn + 0.55 * rim * (uu * dir.x + vv * dir.y));\n' +
    '  float key = max(dot(n, light), 0.0), s = pow(max(dot(n, normalize(light + vec3(0, 0, 1))), 0.0), 40.0);\n' +
    '  vec3 c = mix(col, stage, k.x * dim);\n' +
    '  c = c * (' + SHADE.toFixed(2) + ' + ' + KEY.toFixed(2) + ' * key) + 0.07 * s * rim;\n' +
    '  if (marks > 0.5 && k.y > 0.5) { float m = shape(uv / 1.05), a = 1.0 - smoothstep(-fwidth(m), fwidth(m), m);\n' +
    '    vec3 ink = k.y < 2.5 || k.y > 5.5 ? vec3(0.075, 0.125, 0.172) : vec3(1.0); c = mix(c, mix(ink, stage, k.x * dim), a * 0.92); }\n' +
    '  float a = 1.0 - smoothstep(-w, w * 0.2, d); if (a <= 0.0) discard; o = vec4(c * a, a); }';
  var SHADOW_VS = '#version 300 es\n' +
    'layout(location=0) in vec2 q; uniform mat3 cam; uniform vec2 px; out vec2 uv;\n' +
    'void main() { uv = q; vec3 v = cam * vec3(q.x * 3.1, -1.8, q.y * 3.1); float d = ' + EYE + '.0 - v.z; gl_Position = vec4(v.xy * px, 0.0, d); }';
  var SHADOW_FS = '#version 300 es\nprecision highp float; in vec2 uv; uniform float dark; out vec4 o;\n' +
    'void main() { float r = length(uv); o = vec4(0.0, 0.0, 0.0, dark * pow(max(1.0 - r, 0.0), 1.6)); }';

  /* a box with rounded edges: a grid on each side, its outer lines pulled onto the rounding */
  function roundedBox(half, r, k) {
    var line = [], i, j;
    for (i = 0; i <= k; i++) line.push(-half + r * (1 - Math.cos(i / k * Math.PI / 2)));
    line = line.concat(line.map(function (x) { return -x; }).reverse());
    var verts = [], idx = [], n = line.length, inner = half - r;
    for (var side = 0; side < 6; side++) {
      var axis = side >> 1, sign = side & 1 ? 1 : -1, base = verts.length / 6;
      for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
        var p = [0, 0, 0]; p[axis] = sign * half; p[(axis + 1) % 3] = line[i]; p[(axis + 2) % 3] = line[j];
        var c = p.map(function (x) { return Math.max(-inner, Math.min(inner, x)); });
        var d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(d[0], d[1], d[2]) || 1;
        verts.push(c[0] + d[0] / l * r, c[1] + d[1] / l * r, c[2] + d[2] / l * r, d[0] / l, d[1] / l, d[2] / l);
      }
      for (i = 0; i < n - 1; i++) for (j = 0; j < n - 1; j++) {
        var a = base + i * n + j, b = a + n;
        if (sign > 0) idx.push(a, b, b + 1, a, b + 1, a + 1); else idx.push(a, b + 1, b, a, a + 1, b + 1);
      }
    }
    return { verts: new Float32Array(verts), idx: new Uint16Array(idx) };
  }

  /* the page's one graphics context, made on first use; null where there is none */
  var shared = null, live = [];
  function acquire() {
    if (shared) return shared;
    var canvas = root.document.createElement('canvas'), gl = null;
    try { gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }); } catch (e) { gl = null; }
    shared = { canvas: canvas, gl: gl, lost: !gl };
    if (!gl) return shared;
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); shared.lost = true; redrawAll(); });
    canvas.addEventListener('webglcontextrestored', function () { setUp(); redrawAll(); });
    setUp();
    return shared;
  }
  function redrawAll() { live.forEach(function (r) { r.redraw(); }); }

  function setUp() {
    var gl = shared.gl;
    function program(vs, fs) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
        var sh = gl.createShader(s[0]);
        gl.shaderSource(sh, s[1]); gl.compileShader(sh); gl.attachShader(p, sh);
      });
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'the shaders did not link');
      var u = {};
      for (var i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        var name = gl.getActiveUniform(p, i).name;
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p: p, u: u };
    }
    function buffer(target, data) { var b = gl.createBuffer(); gl.bindBuffer(target, b); if (data) gl.bufferData(target, data, gl.STATIC_DRAW); return b; }
    function matrix(stride) {
      for (var c = 0; c < 4; c++) {
        gl.enableVertexAttribArray(2 + c); gl.vertexAttribPointer(2 + c, 4, gl.FLOAT, false, stride, 16 * c); gl.vertexAttribDivisor(2 + c, 1);
      }
    }
    try {
      shared.body = program(BODY_VS, BODY_FS); shared.sticker = program(STICKER_VS, STICKER_FS); shared.shadow = program(SHADOW_VS, SHADOW_FS);
      var box = roundedBox(0.4925, 0.1, 4);
      shared.count = box.idx.length;
      shared.bodyVao = gl.createVertexArray(); gl.bindVertexArray(shared.bodyVao);
      buffer(gl.ARRAY_BUFFER, box.verts);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      buffer(gl.ELEMENT_ARRAY_BUFFER, box.idx);
      shared.poses = buffer(gl.ARRAY_BUFFER); matrix(64);

      var quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      shared.stickerVao = gl.createVertexArray(); gl.bindVertexArray(shared.stickerVao);
      var quadBuffer = buffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      shared.tiles = buffer(gl.ARRAY_BUFFER); matrix(88);
      [6, 7].forEach(function (loc, i) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 88, 64 + 12 * i); gl.vertexAttribDivisor(loc, 1); });

      shared.shadowVao = gl.createVertexArray(); gl.bindVertexArray(shared.shadowVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      shared.lost = gl.isContextLost();
    } catch (e) { shared.lost = true; }
  }

  function drawGl(target, w, h, W, H, scene, frame, state, alpha, scratch) {
    var gl = shared.gl, cv = shared.canvas;
    if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    var cy = Math.cos(frame.yaw), sy = Math.sin(frame.yaw), cp = Math.cos(frame.pitch), sp = Math.sin(frame.pitch);
    var cam = [cy, sy * sp, -sy * cp, 0, cp, sp, sy, -cy * sp, cy * cp], per = pixelsPerUnit(w, h, frame.zoom);
    function use(pr) { gl.useProgram(pr.p); gl.uniformMatrix3fv(pr.u.cam, false, cam); gl.uniform2f(pr.u.px, per * 2 / w, per * 2 / h); if (pr.u.light) gl.uniform3fv(pr.u.light, LIGHT); }

    var under = Math.max(0, Math.min(1, (frame.pitch - 0.05) / 0.35));
    if (under > 0) {
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      use(shared.shadow); gl.uniform1f(shared.shadow.u.dark, 0.3 * under);
      gl.bindVertexArray(shared.shadowVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);

    var poses = Scene.pose(scene, frame.turn, scratch.poses);
    use(shared.body); gl.uniform1f(shared.body.u.unit, scene.unit); gl.uniform3fv(shared.body.u.body, rgb(frame.theme.body));
    gl.bindVertexArray(shared.bodyVao); gl.bindBuffer(gl.ARRAY_BUFFER, shared.poses); gl.bufferData(gl.ARRAY_BUFFER, poses, gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES, shared.count, gl.UNSIGNED_SHORT, 0, scene.cubies.length);

    var t = scratch.tiles, o = 0, side = scene.unit * 2, colors = scratch.colors(frame.theme);
    scene.cubies.forEach(function (c, i) {
      var m = 16 * i;
      function carry(v, k, at) { for (var r = 0; r < 3; r++) t[at + r] = (poses[m + r] * v[0] + poses[m + 4 + r] * v[1] + poses[m + 8 + r] * v[2]) * k; t[at + 3] = 0; }
      c.faces.forEach(function (f) {
        var up = UP[f.normal.join(',')] || [0, 1, 0], right = cross(up, f.normal), letter = state[f.sticker];
        carry(right, HALF * side, o); carry(up, HALF * side, o + 4); carry(f.normal, 1, o + 8);
        for (var r = 0; r < 3; r++) t[o + 12 + r] = poses[m + 12 + r] + t[o + 8 + r] * 0.503 * side;
        t[o + 15] = 1;
        var col = colors[letter] || colors.none;
        t[o + 16] = col[0]; t[o + 17] = col[1]; t[o + 18] = col[2];
        t[o + 19] = frame.lit && frame.lit.indexOf(f.sticker) < 0 ? DIM : 0;
        t[o + 20] = MARK[letter] || 0; t[o + 21] = 0;
        o += 22;
      });
    });
    use(shared.sticker);
    gl.uniform3fv(shared.sticker.u.stage, rgb(frame.theme.stage));
    gl.uniform1f(shared.sticker.u.dim, frame.dim === undefined ? 1 : frame.dim); gl.uniform1f(shared.sticker.u.marks, frame.marks ? 1 : 0);
    gl.bindVertexArray(shared.stickerVao); gl.bindBuffer(gl.ARRAY_BUFFER, shared.tiles); gl.bufferData(gl.ARRAY_BUFFER, t, gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, scene.stickers);
    gl.bindVertexArray(null);
    target.globalAlpha = alpha;
    target.drawImage(cv, 0, cv.height - H, W, H, 0, 0, W, H);
    target.globalAlpha = 1;
  }

  /* ===================== plain canvas ===================== */
  function mixHex(col, stage, amount, k) {
    return 'rgb(' + col.map(function (c, i) { return Math.round(255 * Math.min(1, (c + (stage[i] - c) * amount) * k)); }).join(',') + ')';
  }
  function drawPlain(ctx, w, h, dpr, scene, frame, state, alpha, colors) {
    var per = pixelsPerUnit(w, h, frame.zoom), side = scene.unit * 2, stage = rgb(frame.theme.stage), dim = frame.dim === undefined ? 1 : frame.dim;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = alpha;
    function flat(v) { var k = per / (EYE - v[2]); return [w / 2 + v[0] * k, h / 2 - v[1] * k]; }
    function fill(points, style) {
      ctx.beginPath();
      points.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.closePath(); ctx.fillStyle = style; ctx.fill();
    }
    scene.cubies.map(function (c) {
      var turning = frame.turn && Scene.inTurn(c, frame.turn);
      function see(v) { return Scene.toCamera(turning ? Scene.rotate(frame.turn.axis, v, frame.turn.angle) : v, frame); }
      var at = c.at.map(function (x) { return x * scene.unit; });
      return { c: c, at: at, see: see, depth: see(at)[2] };
    }).sort(function (a, b) { return a.depth - b.depth; }).forEach(function (it) {
      for (var d = 0; d < 6; d++) {
        var n = [0, 0, 0]; n[d >> 1] = d & 1 ? 1 : -1;
        var up = UP[n.join(',')] || [0, 1, 0], right = cross(up, n), nv = it.see(n);
        var mid = it.see(it.at.map(function (x, i) { return x + n[i] * side / 2; }));
        if (-nv[0] * mid[0] - nv[1] * mid[1] + nv[2] * (EYE - mid[2]) <= 0) continue;
        var spot = function (x, y) { return flat(it.see(it.at.map(function (a, i) { return a + side * (n[i] * 0.4925 + right[i] * x + up[i] * y); }))); };
        var quad = function (x, y, a, b) { return [spot(x - a, y - b), spot(x + a, y - b), spot(x + a, y + b), spot(x - a, y + b)]; };
        fill(quad(0, 0, 0.4925, 0.4925), frame.theme.body);
        var face = it.c.faces.filter(function (f) { return f.normal[d >> 1] === n[d >> 1] && n[d >> 1] !== 0; })[0];
        if (!face) continue;
        var letter = state[face.sticker], key = Math.max(0, nv[0] * LIGHT[0] + nv[1] * LIGHT[1] + nv[2] * LIGHT[2]), k = SHADE + KEY * key;
        var fade = frame.lit && frame.lit.indexOf(face.sticker) < 0 ? DIM * dim : 0;
        fill(quad(0, 0, HALF, HALF), mixHex(colors[letter] || colors.none, stage, fade, k));
        if (!frame.marks || !MARK[letter]) continue;
        var ink = mixHex(DARK_MARK[letter] ? [0.075, 0.125, 0.172] : [1, 1, 1], stage, fade, 1), s = HALF;
        var round = function (r) { var out = []; for (var i = 0; i < 24; i++) out.push(spot(Math.cos(i * Math.PI / 12) * r * s, Math.sin(i * Math.PI / 12) * r * s)); return out; };
        if (letter === 'U') fill(round(0.38), ink);
        else if (letter === 'D') { fill(round(0.45), ink); fill(round(0.27), mixHex(colors.D, stage, fade, k)); }
        else if (letter === 'F') fill(quad(0, 0, 0.48 * s, 0.13 * s), ink);
        else if (letter === 'B') { fill(quad(0, 0.25 * s, 0.48 * s, 0.12 * s), ink); fill(quad(0, -0.25 * s, 0.48 * s, 0.12 * s), ink); }
        else if (letter === 'R') fill([spot(-0.46 * s, -0.33 * s), spot(0.46 * s, -0.33 * s), spot(0, 0.5 * s)], ink);
        else { fill(quad(0, 0, 0.46 * s, 0.11 * s), ink); fill(quad(0, 0, 0.11 * s, 0.46 * s), ink); }
      }
    });
    ctx.restore();
  }

  /* ===================== one cube on one canvas ===================== */
  function create(canvas, opts) {
    var ctx = canvas.getContext('2d'), scene = Scene.build(opts.n), last = null, palette = {}, paletteOf = null;
    var scratch = {
      poses: new Float32Array(16 * scene.cubies.length), tiles: new Float32Array(22 * scene.stickers),
      colors: function (theme) {
        if (paletteOf !== theme.stickers) {
          palette = { none: rgb('#8a8f98') }; paletteOf = theme.stickers;
          Object.keys(theme.stickers).forEach(function (k) { palette[k] = rgb(theme.stickers[k]); });
        }
        return palette;
      }
    };
    var self = {
      get kind() { return acquire().lost ? 'canvas2d' : 'webgl2'; },
      draw: function (frame) {
        last = frame;
        var w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, root.devicePixelRatio || 1);
        if (!w || !h) return;
        var W = Math.round(w * dpr), H = Math.round(h * dpr), gl = acquire();
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        ctx.clearRect(0, 0, W, H);
        function layer(state, alpha) {
          if (gl.lost) drawPlain(ctx, w, h, dpr, scene, frame, state, alpha, scratch.colors(frame.theme));
          else drawGl(ctx, w, h, W, H, scene, frame, state, alpha, scratch);
        }
        layer(frame.state, 1);
        if (frame.fade) layer(frame.fade.state, frame.fade.p);
        if (frame.over && frame.over.alpha > 0) { ctx.globalAlpha = frame.over.alpha; ctx.drawImage(frame.over.copy, 0, 0, W, H); ctx.globalAlpha = 1; }
      },
      /* a still of what is on the canvas now */
      snapshot: function () {
        var copy = root.document.createElement('canvas');
        copy.width = Math.max(1, canvas.width); copy.height = Math.max(1, canvas.height);
        copy.getContext('2d').drawImage(canvas, 0, 0);
        return copy;
      },
      redraw: function () { if (last) self.draw(last); },
      dispose: function () { live = live.filter(function (r) { return r !== self; }); last = null; }
    };
    live.push(self);
    return self;
  }

  /* for the tests: the graphics context every cube shares */
  root.Render = { create: create, context: function () { return acquire().gl; } };
})(window);
