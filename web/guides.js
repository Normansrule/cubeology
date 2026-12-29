/* The method guides: prose, plus algorithms that come only from the vector files the tests check
   (tests/vectors/trainer-algs.json, pll.json, oll.json, and blind.json). An algorithm is named by where it lives,
   never retyped as a fact of its own: {trainer: "<alg>"} must match a trainer entry exactly, {pll: "<name>"} a PLL
   case, {oll: <number>} an OLL case, and {blind: "<key>"} one of blind.json's Old Pochmann swaps.
   tests/js/engine.test.js fails if any reference does not resolve. A section with `special` gets a part app.js
   draws (the letter nets, the setup and M2 tables, and the tracer). */
(function (root) {
  'use strict';

  var GUIDES = [
    {
      id: 'beginner',
      title: 'Beginner, layer by layer',
      intro: 'The method most people learn first. Build a white cross on the bottom, finish the white corners, fill ' +
        'in the middle layer, and then finish the yellow top in four short steps. It takes more turns than the ' +
        'faster methods, but there is very little to memorize. The Layer by layer button under Your cube solves ' +
        'your cube this way, one stage at a time, and says why each step works.',
      sections: [
        { title: 'The white cross', text: 'No algorithm here. Find each white edge and bring it down so white is on the ' +
          'bottom and its other color matches the center beside it. A common first plan: gather the four white edges ' +
          'around the yellow center (a "daisy"), then turn each side until the edge’s color matches its center and ' +
          'turn that side twice to send the edge down.' },
        { title: 'The white corners', text: 'Hold a white corner in the top layer, right above the slot it belongs in, ' +
          'with the slot at the front right. Repeat this trigger until the corner drops in with white facing down. ' +
          'It never breaks the cross.', algs: [{ trainer: "R U R' U'" }] },
        { title: 'The middle layer', text: 'Find a top edge with no yellow on it. Turn the top until its front color ' +
          'matches the center below it, so the two make an upside-down T. If its top color matches the right center, ' +
          'send it right; if the left, send it left.', algs: [{ trainer: "U R U' R' U' F' U F" }, { trainer: "U' L' U L U F U' F'" }] },
        { title: 'The yellow cross', text: 'Only which way the top edges face matters now. From a dot, do it once to ' +
          'get an L. Hold an L at the back left and do it once to get a line. Hold a line left to right and do it ' +
          'once more for the cross.',
          algs: [{ trainer: "F R U R' U' F'" }] },
        { title: 'The yellow face', text: 'Twist the corners until the whole top is yellow. Sune twists three corners one ' +
          'way; Anti-Sune twists them the other way. Turn the top between tries to choose which three.',
          algs: [{ trainer: "R U R' U R U2 R'" }, { trainer: "R U2 R' U' R U' R'" }] },
        { title: 'The top corners', text: 'The A-perm moves three top corners around and leaves the fourth. Find a ' +
          'corner already between its matching centers, hold it at the front left, and run the algorithm. Two ' +
          'corners swapped across the diagonal need it twice.', algs: [{ trainer: "R' F R' B2 R F' R' B2 R2" }] },
        { title: 'The top edges', text: 'The U-perm moves three top edges around. Hold a finished edge at the back and ' +
          'run it once or twice; if no edge is finished, run it once and look again.',
          algs: [{ trainer: "R U' R U R U R U' R' U' R2" }, { trainer: "R2 U R U R' U' R' U' R' U R'" }] }
      ]
    },
    {
      id: 'cfop',
      title: 'CFOP: cross, first two layers, OLL, PLL',
      intro: 'The method most speedcubers use. The cross is the same as the beginner method, but planned in full ' +
        'before the first turn. Then each bottom corner is paired with the middle edge next to it and the pair goes ' +
        'in together, so the first two layers finish in four pairs. The last layer is oriented (OLL) and then ' +
        'permuted (PLL). Under Your cube, the speedcuber way solves your cube like this, and CFOP pairs does it with fewer algorithms to know.',
      sections: [
        { title: 'Cross', text: 'Build the white cross on the bottom. Try to plan all four edges before you turn, and ' +
          'keep the cube in one grip so the pairs that follow are easy to see.' },
        { title: 'First two layers (F2L)', text: 'Bring a corner and its edge into the top layer, join them into a ' +
          'pair, and insert the pair into its slot. Most cases are solved by thinking about where the pair needs to ' +
          'be, not by memorizing; these four are the common starting points. Cubeology checks that each one keeps the ' +
          'cross in place.',
          algs: [{ trainer: "U R U' R'" }, { trainer: "U' F' U F" }, { trainer: "R U' R' U R U' R'" }, { trainer: "R U R' U' R U R' U' R U R'" }] },
        { title: 'Orient the last layer (OLL), two looks', text: 'First make the yellow cross on top, then twist the ' +
          'corners. Cubeology counts {ocllTotal} cases with only corners left to twist, and the OLL page gives one ' +
          'algorithm for each of them (OLL 21 to 27), shown here after the three cross algorithms.',
          algs: [{ trainer: "F R U R' U' F'" }, { trainer: "F U R U' R' F'" }, { trainer: "F R U R' U' F' U2 F U R U' R' F'" },
            { oll: 27 }, { oll: 26 }, { oll: 21 }, { oll: 22 }, { oll: 23 }, { oll: 24 }, { oll: 25 }] },
        { title: 'Permute the last layer (PLL), two looks', text: 'First put the corners in place, then the edges. The ' +
          'full one-look set is in Algorithms, under PLL.',
          algs: [{ pll: 'Aa' }, { pll: 'Y' }, { pll: 'Ua' }, { pll: 'Ub' }, { pll: 'H' }, { pll: 'Z' }] },
        { title: 'The full sets', text: 'One-look OLL and PLL replace each pair of looks with a single algorithm per ' +
          'case. Cubeology counts the cases from the cube itself: {ollTotal} orientation cases and {pllTotal} ' +
          'permutation cases, besides the solved one. All {pllTotal} PLL algorithms and all {ollSourced} OLL ' +
          'algorithms are in Algorithms, each checked to solve its own case and no other.' }
      ]
    },
    {
      id: 'roux',
      title: 'Roux: blocks, corners, then six edges',
      intro: 'Roux builds blocks instead of layers and finishes with the middle slice. It uses few turns and few ' +
        'algorithms, and much of it is solved by thinking rather than memorizing.',
      sections: [
        { title: 'First block', text: 'Build a 1 by 2 by 3 block on the left: the bottom-left edge, the two bottom-left ' +
          'corners, and the two middle edges above them, with the left center. This is done by looking, not by ' +
          'algorithm.' },
        { title: 'Second block', text: 'Build the matching block on the right, using R, r, U, and M turns, which leave ' +
          'the first block alone. Now only the four top corners and six edges (the top four and the front and back of ' +
          'the middle slice) remain.' },
        { title: 'The top corners (CMLL)', text: 'Orient and place the four top corners. The M slice and the top edges ' +
          'may be scrambled along the way; the last step fixes them. A gentle start is to do it in two looks with ' +
          'algorithms you may already know: twist the corners with the corner-orienting algorithms, then place them ' +
          'with an A-perm or a Y-perm. These keep both blocks, because Cubeology checks that they keep the first two ' +
          'layers.',
          algs: [{ trainer: "R U R' U R U2 R'" }, { trainer: "R U2 R' U' R U' R'" }, { pll: 'Aa' }, { pll: 'Y' }] },
        { title: 'The last six edges (LSE)', text: 'With only M and U turns, face the edges the right way, place the ' +
          'left and right top edges, and then finish the middle slice. These checked algorithms use only M and U, ' +
          'which makes them good examples of the moves this step is built from.',
          algs: [{ pll: 'Ua' }, { pll: 'Ub' }, { pll: 'H' }, { pll: 'Z' }] }
      ]
    },
    {
      id: 'zz',
      title: 'ZZ: orient the edges first',
      intro: 'ZZ starts by facing every edge the right way. After that, the whole first two layers can be built with R, ' +
        'U, and L turns alone, which never flip an edge, so the last layer always starts with its edges already ' +
        'facing up.',
      sections: [
        { title: 'EOLine', text: 'Face all twelve edges the right way and, at the same time, place the white front and ' +
          'back edges on the bottom (the "line"). An edge faces the right way when it can go home without an F or B ' +
          'quarter turn; Cubeology’s engine counts flips the same way.' },
        { title: 'First two layers with R, U, and L', text: 'Build the left and right blocks around the line. Because ' +
          'R, U, and L turns never flip an edge (Cubeology’s tests check this turn by turn), the edges stay facing ' +
          'the right way, and these are fast turns to make.' },
        { title: 'The last layer', text: 'The top edges already face up, so orienting the last layer only means ' +
          'twisting corners: one of {ocllTotal} cases, each with an algorithm below from the OLL page. Then finish with a ' +
          'PLL from Algorithms.',
          algs: [{ oll: 27 }, { oll: 26 }, { oll: 21 }, { oll: 22 }, { oll: 23 }, { oll: 24 }, { oll: 25 }] }
      ]
    }
    ,
    {
      id: 'blind',
      title: 'Blindfolded: Old Pochmann and M2',
      intro: 'Look at the cube, memorize it as letters, put on a blindfold, and solve it one piece at a time. Old Pochmann ' +
        'swaps one piece at a time into place with two PLL algorithms and is the usual first method; M2 is a faster way ' +
        'to do the edges. Every swap, setup, and table entry below is checked on Cubeology\u2019s engine, and the tracer ' +
        'at the end writes the letters and moves for the cube under Your cube.',
      sections: [
        { title: 'The letters', special: 'letters', text: 'Every sticker gets a letter, so a memorized cycle is a short ' +
          'word. Cubeology uses Speffz, built from the rules its page gives: faces in the order U, L, F, R, B, D, and on ' +
          'each face clockwise from the upper-left corner. Corners and edges each run from A to X.' },
        { title: 'Old Pochmann: edges', text: 'The buffer is the up-right edge; its top sticker is B. Look at the sticker ' +
          'there and find where it belongs: that place is the next letter. A setup brings that place to the top sticker ' +
          'of the up-left edge (D), the T-perm swaps the two edges, and the setup is undone. Keep going with whatever ' +
          'lands in the buffer until the buffer\u2019s own piece comes back; then start a new cycle at any unsolved ' +
          'piece. Setups use only L, Lw, D, and Dw, which leave alone everything else the T-perm moves.',
          algs: [{ blind: 'edge_swap' }] },
        { title: 'Old Pochmann: corners', text: 'The buffer is the left sticker of the up-back-left corner (E), and the ' +
          'target is the bottom sticker of the down-front-right corner (V). The swap is the Y-perm without its first and ' +
          'last moves. Setups use only D, F, and R.', algs: [{ blind: 'corner_swap' }] },
        { title: 'Parity', text: 'Each T-perm also swaps two top corners, and each corner swap also swaps two top edges. ' +
          'When the edge letters are odd, the corner letters are odd too (Cubeology checks this on random cubes), so ' +
          'one swap of each pair is left over. The parity algorithm, done between the edges and the corners, swaps both ' +
          'pairs back. It is the PLL page\u2019s Ra-perm without its first rotation, followed by U\u2032.',
          algs: [{ blind: 'parity' }] },
        { title: 'Every setup', special: 'setups', text: 'The setups J Perm\u2019s two worked examples use, and for the ' +
          'letters they do not reach, the shortest setup Cubeology\u2019s own search found with the same moves. Each is ' +
          'checked to bring its letter to the target and to leave alone everything else the swap moves.' },
        { title: 'M2 edges', special: 'm2', text: 'M2 swaps the down-front edge (the buffer) with the up-back edge. Each ' +
          'target is brought to the up-back place by a short setup, M2 is done, and the setup is undone; the table is ' +
          'the speedsolving.com wiki\u2019s. Two rules here are Cubeology\u2019s own, checked on random cubes rather than ' +
          'taken from the page: after an odd number of targets, UF and DB trade algorithms, and so do FU and BD; and the ' +
          'corners go first, with Old Pochmann, after which the edges are traced on the cube as it is and never need a ' +
          'parity step.' },
        { title: 'Trace my cube', special: 'trace', text: 'Cubeology reads the cube under Your cube and writes out the ' +
          'letters to memorize and every move that follows from them. Scramble it there first, or set up any position.' }
      ]
    }
  ];

  /* Look an algorithm reference up in the loaded vectors. Returns {alg, label, type} or null. */
  function resolve(ref, vectors) {
    if (ref.trainer !== undefined) {
      var t = vectors.trainer.algs.filter(function (a) { return a.alg === ref.trainer; })[0];
      return t ? { alg: t.alg, label: t.title.replace(/^\d+ \u00b7 /, '').replace(/ \u2014 /g, ': '), type: t.type, source: 'trainer' } : null;
    }
    if (ref.pll !== undefined) {
      var p = vectors.pll.cases.filter(function (c) { return c.name === ref.pll; })[0];
      return p ? { alg: p.alg, label: p.name + '-perm', type: 'pll', source: 'pll' } : null;
    }
    if (ref.blind !== undefined) {
      var op = vectors.blind && vectors.blind.op, labels = { edge_swap: 'Edge swap: the T-perm', corner_swap: 'Corner swap: the Y-perm without its ends', parity: 'Parity' };
      return op && op[ref.blind] ? { alg: op[ref.blind], label: labels[ref.blind], type: 'pll', source: 'blind' } : null;
    }
    if (ref.oll !== undefined) {
      var o = vectors.oll.cases.filter(function (c) { return c.number === ref.oll; })[0];
      return o ? { alg: o.alg, label: 'OLL ' + o.number + ': ' + o.name, type: 'oll', source: 'oll' } : null;
    }
    return null;
  }

  var API = { GUIDES: GUIDES, resolve: resolve };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.CubeGuides = API;
})(this);
