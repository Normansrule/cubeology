/* What a lesson is: a file in web/lessons/ that says what each step shows, with a gap wherever a number belongs. The
   numbers come from cube-core, and check() refuses a file that has one typed in. Nothing here touches the page.

   {id, title, about, derive, cover: {moves, broken, pieces}, symbols: {p: {name, color}}, sources: [{text, url}], segments: [{id, stage, caption, why,
     line, tex, pieces, moves, broken}]}
   In tex, {{places}} is a value of the step's own line and {{total.places}} of another; \sym{p}{...} marks a symbol.
   pieces: 'corners', 'edges', a list of pieces, or null (a broken cube lights what is broken). broken: a cube turned wrong by hand ('twist', 'flip', 'swap'). */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var C = node ? require('./cube.js') : root.CubeEngine, T = node ? require('./timeline.js') : root.Timeline;
  var LIST = ['corner-positions', 'cube-positions', 'one-in-twelve', 'eighteen-turns'];      /* in the order to read them */
  var BROKEN = ['twist', 'flip', 'swap'];
  var ACRONYMS = ['OLL', 'PLL', 'CFOP', 'F2L', 'IDA*', 'SIAM', 'HTM', 'QTM'];
  var SLOT = /\{\{([\w-]+)(?:\.([\w-]+))?\}\}/g;
  var READ = 65;            /* milliseconds of reading time for each letter of a step */

  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function lineOf(answer, id) { return (answer && answer.ok && answer.lines || []).filter(function (l) { return l.id === id; })[0] || null; }
  function value(answer, own, a, b) {
    var l = lineOf(answer, b ? a : own);
    return l && l.values[b || a] !== undefined ? l.values[b || a] : null;
  }
  /* text with its values in place; a value that is not there shows as a question mark, never as a gap */
  function fill(text, answer, own) {
    return text.replace(SLOT, function (_, a, b) { var v = value(answer, own, a, b); return v === null ? '?' : group(v); });
  }
  function tex(text, answer, own) {
    return text.replace(SLOT, function (_, a, b) { var v = value(answer, own, a, b); return v === null ? '\\text{?}' : group(v).replace(/,/g, '{,}'); });
  }

  /* ---------- the pieces a step is about ---------- */
  function names(slots) {
    var home = C.solved();
    return slots.map(function (slot) { return slot.map(function (i) { return home[i]; }).sort().join(''); });
  }
  var CORNERS = names(C.CORNER_FACELETS), EDGES = names(C.EDGE_FACELETS);
  function key(piece) { return piece.split('').sort().join(''); }
  function pieces(which) {
    if (!which) return null;
    if (which === 'corners') return CORNERS.slice();
    if (which === 'edges') return EDGES.slice();
    return which.map(key);
  }

  /* the places a broken cube is broken at */
  var WHERE = { twist: [C.CORNER_FACELETS[0]], flip: [C.EDGE_FACELETS[1]], swap: [C.EDGE_FACELETS[1], C.EDGE_FACELETS[0]] };
  /* the pieces sitting there, which are the ones to light */
  function brokenPieces(state, how) { return WHERE[how].map(function (slot) { return slot.map(function (i) { return state[i]; }).sort().join(''); }); }
  /* a cube somebody has taken a piece out of and put back wrong; no turns can solve it */
  function broken(state, how) {
    var s = state.slice(), c = WHERE.twist[0], e = WHERE.swap[0], f = WHERE.swap[1];
    function put(to, from) { var was = from.map(function (i) { return state[i]; }); to.forEach(function (i, k) { s[i] = was[k]; }); }
    if (how === 'twist') put(c, [c[1], c[2], c[0]]);
    if (how === 'flip') put(e, [e[1], e[0]]);
    if (how === 'swap') { put(e, f); put(f, e); }
    return s;
  }

  /* ---------- what is wrong with a lesson ---------- */
  function typed(text) {
    var t = text.replace(SLOT, '').replace(/\{,\}/g, ',');
    var big = /\d[\d,]*\d{2}/.exec(t) && /\d{1,3}(?:,\d{3})+|\d{3,}/.exec(t);
    if (big) return big[0];
    var after = /=[\s{]*(?:\\sym\{\w+\}\s*\{\s*)?(\d{2,})(?!\s*!)/.exec(t);
    return after ? after[1] : null;
  }
  /* what is wrong, in words, one string each; answer is cube-core's, or null to check only the file */
  function check(lesson, answer) {
    var out = [], said = '', used = {}, colors = {};
    ['id', 'title', 'about', 'derive'].forEach(function (k) { if (!lesson[k]) out.push('the lesson has no ' + k); });
    Object.keys(lesson.symbols || {}).forEach(function (k) {
      var s = lesson.symbols[k];
      if (!s.name) out.push('symbol ' + k + ' has no name');
      if (!(s.color >= 1 && s.color <= 6)) out.push('symbol ' + k + ' needs a color from 1 to 6');
      if (colors[s.color]) out.push('symbols ' + colors[s.color] + ' and ' + k + ' both have color ' + s.color);
      colors[s.color] = k;
    });
    function words(where, text) {
      var n = typed(text);
      if (n) out.push(where + ': ' + n + ' is typed in; a computed number comes from the engine');
      ACRONYMS.forEach(function (a) {
        var at = (said + ' ' + text).indexOf(a), whole = said + ' ' + text;
        if (at >= 0 && whole[at - 1] !== '(') out.push(where + ': ' + a + ' is used before it is written out');
      });
      said += ' ' + text;
    }
    words('the title', (lesson.title || '') + ' ' + (lesson.about || ''));
    (lesson.segments || []).forEach(function (s) {
      var at = s.id || '(a step with no id)';
      ['id', 'stage', 'caption', 'why'].forEach(function (k) { if (!s[k]) out.push(at + ': no ' + k); });
      words(at, (s.caption || '') + ' ' + (s.why || ''));
      if (!s.tex !== !s.line) out.push(at + ': a formula and the engine’s line go together, and one is missing');
      if (s.tex) {
        var n = typed(s.tex);
        if (n) out.push(at + ': ' + n + ' is typed in; a computed number comes from the engine');
        (s.tex.match(/\\sym\{\w+\}/g) || []).forEach(function (m) {
          var k = m.slice(5, -1);
          if (!lesson.symbols || !lesson.symbols[k]) out.push(at + ': symbol ' + k + ' is not in the list');
        });
      }
      if (/\\sym\{\w+\}\s*\{\s*\\frac/.test(s.tex || '')) out.push(at + ': mark the symbols inside a fraction, not the fraction, or the underline runs through it');
      if (s.line) used[s.line] = true;
      if (answer) {
        if (s.line && !lineOf(answer, s.line)) out.push(at + ': the engine has no line called ' + s.line);
        [s.caption || '', s.why || '', s.tex || ''].join(' ').replace(SLOT, function (slot, a, b) {
          if (value(answer, s.line, a, b) === null) out.push(at + ': no value for ' + slot);
        });
      }
      if (s.moves && C.tryParse(s.moves).error) out.push(at + ': the moves cannot be read');
      if (s.broken && BROKEN.indexOf(s.broken) < 0) out.push(at + ': no broken cube called ' + s.broken);
      if (Array.isArray(s.pieces)) s.pieces.forEach(function (p) {
        if (CORNERS.concat(EDGES).indexOf(key(p)) < 0) out.push(at + ': no piece called ' + p);
      });
    });
    if (answer) answer.lines.forEach(function (l) { if (!used[l.id]) out.push('the lesson never shows the line ' + l.id); });
    return out;
  }

  /* the lesson as beats for the player; a step without moves is one beat, long enough to read */
  function toTimeline(lesson) {
    var state = C.solved();
    return T.build(C.solved(), lesson.segments.map(function (s) {
      if (s.moves) state = C.apply(state, C.parse(s.moves));
      return {
        id: s.id, kind: 'line', stage: s.stage, title: s.caption, why: s.why, pieces: s.broken ? brokenPieces(state, s.broken) : pieces(s.pieces), step: s, tile: true,
        moves: s.moves ? C.parse(s.moves) : [], ms: Math.max(3000, (s.caption.length + s.why.length) * READ)
      };
    }));
  }

  var API = { LIST: LIST, check: check, toTimeline: toTimeline, fill: fill, tex: tex, line: lineOf, pieces: pieces, broken: broken, brokenPieces: brokenPieces, group: group };
  if (node) module.exports = API; else root.LessonModel = API;
})(typeof window !== 'undefined' ? window : this);
