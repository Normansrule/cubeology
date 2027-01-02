/* One move in words: which side turns, which way, and where the pieces the step is about go. It reads the stickers
   before and after the move, so it says what happens on this cube and not what usually happens. */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var C = node ? require('./cube.js') : root.CubeEngine;
  var COLOR = { U: 'yellow', R: 'red', F: 'blue', D: 'white', L: 'orange', B: 'green' };
  var SIDE = { U: 'the top', D: 'the bottom', F: 'the front', B: 'the back', R: 'the right side', L: 'the left side' };
  /* clockwise is judged facing the side, which is easy to forget for the sides that cannot be seen */
  var SEEN = { B: ', seen from behind', D: ', seen from below', L: ', seen from the left' };
  var PLACE = { U: 'top', D: 'bottom', F: 'front', B: 'back', L: 'left', R: 'right' };
  var SLICE = { M: ['between left and right', 'L'], E: ['between top and bottom', 'D'], S: ['between front and back', 'F'] };
  var WHOLE = { x: 'R', y: 'U', z: 'F' };
  var ORDER = 'UDFBLR', SHOW = 'UDRLFB';      /* the order places and colors are read out in */
  var SLOTS = C.CORNER_FACELETS.concat(C.EDGE_FACELETS);

  function sorted(letters, order) { return letters.slice().sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); }); }
  function list(words) { return words.length < 3 ? words.join(' and ') : words.slice(0, -1).join(', ') + ', and ' + words[words.length - 1]; }
  function key(letters) { return letters.slice().sort().join(''); }
  function find(state, piece) {
    var want = key(piece.split(''));
    return SLOTS.filter(function (slot) { return key(slot.map(function (i) { return state[i]; })) === want; })[0];
  }
  function place(slot) { return sorted(slot.map(function (i) { return C.FACES[Math.floor(i / 9)]; }), ORDER).map(function (f) { return PLACE[f]; }).join(' '); }
  /* a piece in its own place, right way round or not: '' when it is somewhere else */
  function arrival(state, slot) {
    var centers = slot.map(function (i) { return state[Math.floor(i / 9) * 9 + 4]; }), letters = slot.map(function (i) { return state[i]; });
    if (letters.join('') === centers.join('')) return ', where it belongs';
    return key(letters) === key(centers) ? ', its own place, but the wrong way round' : '';
  }

  function turning(move) {
    var b = move.base, name = b + (move.turns === 2 ? '2' : (move.turns === 3 ? '′' : ''));
    var way = move.turns === 2 ? 'half way round' : 'a quarter turn ' + (move.turns === 1 ? 'clockwise' : 'counterclockwise');
    if (SIDE[b]) return name + ' turns ' + SIDE[b] + ' ' + way + (move.turns === 2 ? '' : SEEN[b] || '') + '.';
    if (SLICE[b]) return name + ' turns the middle layer ' + SLICE[b][0] + ' ' + (move.turns === 2 ? way : 'a quarter turn, ' + (move.turns === 1 ? 'the way ' : 'against the way ') + SLICE[b][1] + ' turns') + '.';
    if (WHOLE[b]) return name + ' turns the whole cube ' + way + ', seen from ' + SIDE[WHOLE[b]] + '.';
    return name + ' turns two layers on ' + SIDE[b.toUpperCase()] + ' ' + way + '.';
  }
  function follow(before, after, piece) {
    var from = find(before, piece), to = find(after, piece);
    if (!from || !to) return '';
    var what = 'T' + named(piece).slice(1);
    if (from === to) return ' ' + what + ' stays where it is.';
    return ' ' + what + ' goes from ' + place(from) + ' to ' + place(to) + arrival(after, to) + '.';
  }
  /* state: before the move. pieces: the lit ones, or null */
  function say(state, move, pieces) {
    var out = turning(move);
    if (!pieces || !pieces.length) return out;
    var after = C.applyMove(state, move);
    if (pieces.length <= 2) return out + pieces.map(function (p) { return follow(state, after, p); }).join('');
    var n = pieces.filter(function (p) { return find(state, p) !== find(after, p); }).length;
    return out + (n === 0 ? ' None of the lit pieces move.' : (n === pieces.length ? ' All ' + n + ' lit pieces move.' :
      ' ' + n + ' of the ' + pieces.length + ' lit pieces ' + (n === 1 ? 'moves.' : 'move.')));
  }

  /* where a piece is, in words: "top front right" */
  function where(state, piece) { var at = find(state, piece); return at ? place(at) : ''; }
  /* a piece in words: "the white and blue edge" */
  function named(piece) { return 'the ' + list(sorted(piece.split(''), SHOW).map(function (l) { return COLOR[l]; })) + (piece.length === 3 ? ' corner' : ' edge'); }

  var API = { move: say, place: where, piece: named };
  if (node) module.exports = API; else root.Say = API;
})(typeof window !== 'undefined' ? window : this);
