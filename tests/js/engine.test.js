// The page's own sticker engine (web/cube.js) and the staged solver (web/stages.js), checked against the same
// reference vectors cube-core is checked against. Plain node, nothing to install: node tests/js/engine.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const C = require(path.join(root, 'web', 'cube.js'));
const S = require(path.join(root, 'web', 'stages.js'));
const G = require(path.join(root, 'web', 'guides.js'));
const vec = (name) => JSON.parse(fs.readFileSync(path.join(root, 'tests', 'vectors', name), 'utf8'));

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    failures.push(name);
    console.log('FAIL ' + name + '\n     ' + String(e && e.message || e).split('\n').join('\n     '));
  }
}

/* a small fixed random source, so every run checks the same cubes */
function lcg(seed) {
  let s = seed >>> 0;
  return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return Math.floor((s / 4294967296) * n); };      /* the low digits of s repeat, so use the high ones */
}
function randomScramble(rnd, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push('URFDLB'[rnd(6)] + ['', "'", '2'][rnd(3)]);
  return out.join(' ');
}

test('every move in moves.json moves the stickers exactly as the reference does', () => {
  const moves = vec('moves.json');
  const keys = Object.keys(moves);
  assert.ok(keys.length > 0);
  for (const k of keys) assert.equal(C.after(k).join(''), moves[k], k);
});

test("every scramble in scrambles.json reaches its facelets, and kociemba's solution solves it here", () => {
  for (const c of vec('scrambles.json')) {
    const st = C.after(c.scramble);
    assert.equal(st.join(''), c.facelets, c.scramble);
    assert.ok(C.isSolved(C.apply(st, c.kociemba)), 'kociemba fails on ' + c.scramble);
    assert.ok(C.isSolved(C.apply(st, C.inverse(C.parse(c.scramble)))), 'undo fails on ' + c.scramble);
  }
});

test('the piece tables match pieces.json', () => {
  const p = vec('pieces.json');
  assert.deepEqual(C.CORNER_FACELETS, p.corner_facelets);
  assert.deepEqual(C.EDGE_FACELETS, p.edge_facelets);
});

test("notation reads the forms cube-core's notation tests read, and stops where cube-core stops", () => {
  const f = (s) => C.format(C.parse(s));
  assert.equal(f("R U R' U'"), "R U R' U'");
  assert.equal(f("RUR'U'"), "R U R' U'");
  assert.equal(f("R2' U3 F4 L’"), "R2 U' L'");
  assert.equal(f("Rw r' M2 x y' z2"), "r r' M2 x y' z2");
  assert.equal(f('(R U)2'), 'R U R U');
  assert.equal(f("(R U)'"), "U' R'");
  assert.equal(f("(R U)2'"), "U' R' U' R'");
  assert.equal(f('[R, U]'), "R U R' U'");
  assert.equal(f('[F: [R, U]]'), "F R U R' U' F'");
  assert.equal(f("[R U R', D]"), "R U R' D R U' R' D'");
  assert.equal(C.tryParse('R U Q').at, 4);
  assert.ok(C.tryParse('(R U').error);
  assert.ok(C.tryParse('[R U]').error);
  assert.ok(C.tryParse('R99999').error);
  // the same limits as cube-core's notation (refuses_more_turns_or_nesting_than_it_can_hold)
  assert.ok(C.tryParse('(((R U)999)999)999').error);
  assert.ok(C.tryParse('('.repeat(100000)).error);
  assert.ok(C.tryParse('[R, '.repeat(100000)).error);
  assert.equal(C.parse('R '.repeat(C.MAX_TURNS)).length, C.MAX_TURNS);
  assert.ok(C.tryParse('R '.repeat(C.MAX_TURNS + 1)).error);
  assert.equal(C.parse('(R U)1000').length, 2000);
  assert.equal(C.parse('('.repeat(C.MAX_DEPTH) + 'R' + ')'.repeat(C.MAX_DEPTH)).length, 1);
  assert.ok(C.tryParse('('.repeat(C.MAX_DEPTH + 1) + 'R' + ')'.repeat(C.MAX_DEPTH + 1)).error);
  assert.equal(C.format(C.simplify(C.parse("R R U U' R2 F"))), 'F');
  assert.equal(C.format(C.simplify(C.parse("R U U' R"))), 'R2');
  assert.equal(C.format(C.simplify(C.parse("R' R' R'"))), 'R');
});

test('the identities between slices, wide turns, and rotations hold', () => {
  const same = (a, b) => assert.equal(C.after(a).join(''), C.after(b).join(''), a + ' = ' + b);
  same('M', "R L' x'"); same('E', "U D' y'"); same('S', "F' B z"); same('r', "R M'"); same('Rw', 'r');
  same('u', "U E'"); same('f', 'F S'); same('x', "R M' L'"); same('y', "U E' D'"); same('z', "F S B'");
});

test('the orders the permutations lesson quotes come out of counting repeats (pinned in tests/permutations.rs)', () => {
  for (const [seq, n] of [['R', 4], ["R U R' U'", 6], ['R U', 105], ["R U2 D' B D'", 1260]]) {
    const m = C.parse(seq);
    let s = C.solved(), k = 0;
    do { s = C.apply(s, m); k++; } while (!C.isSolved(s) && k < 5000);
    assert.equal(k, n, seq);
  }
});

/* edge orientation as cube-core counts it: an edge is flipped when its U or D sticker (F or B in the middle layer)
   is not in the position's first sticker place */
function flippedEdges(state) {
  const t = C.relabel(state);
  return C.EDGE_FACELETS.filter(([a, b]) => {
    const first = 'UD'.includes(t[a]) || 'UD'.includes(t[b]) ? 'UD' : 'FB';
    return !first.includes(t[a]);
  }).length;
}
test('R, U, L, and D turns never flip an edge, and F and B quarter turns do (the ZZ guide relies on it)', () => {
  for (const b of 'RULD') for (const s of ['', "'", '2']) assert.equal(flippedEdges(C.after(b + s)), 0, b + s);
  for (const b of 'FB') {
    assert.equal(flippedEdges(C.after(b)), 4, b);
    assert.equal(flippedEdges(C.after(b + '2')), 0, b + '2');
  }
  const rnd = lcg(11);
  for (let i = 0; i < 50; i++) {
    const seq = Array.from({ length: 30 }, () => 'RULD'[rnd(4)] + ['', "'", '2'][rnd(3)]).join(' ');
    assert.equal(flippedEdges(C.after(seq)), 0, seq);
  }
});

/* the first two layers, read from stickers on an upright cube */
function f2lKept(st) {
  for (let k = 27; k < 36; k++) if (st[k] !== 'D') return false;
  for (const face of [1, 2, 4, 5]) for (let k = 3; k < 9; k++) if (st[face * 9 + k] !== st[face * 9 + 4]) return false;
  return true;
}
test('every PLL and OLL algorithm in the vectors keeps the first two layers here too', () => {
  for (const c of vec('pll.json').cases) {
    const st = C.upright(C.after(C.inverse(C.parse(c.alg))));
    assert.ok(f2lKept(st), 'PLL ' + c.name);
    assert.ok(st.slice(0, 9).every((x) => x === 'U'), 'PLL ' + c.name + ' should only permute');
    assert.ok(!C.isSolved(st), 'PLL ' + c.name + ' solves nothing');
  }
  for (const c of vec('oll.json').cases) {
    const st = C.upright(C.after(C.inverse(C.parse(c.alg))));
    assert.ok(f2lKept(st), 'OLL ' + c.number);
    assert.ok(!st.slice(0, 9).every((x) => x === 'U'), 'OLL ' + c.number + ' is already oriented');
  }
});

/* how many top edges and corners face up on an upright cube */
function upCounts(st) {
  return { edges: [1, 3, 5, 7].filter((k) => st[k] === 'U').length, corners: [0, 2, 6, 8].filter((k) => st[k] === 'U').length };
}
test('the 57 OLL algorithms cover the 57 orientation cases once, and the groups the page puts them in are right', () => {
  const oll = vec('oll.json');
  assert.equal(C.ollCases().length, 58, 'orientation cases, the solved one included');
  assert.deepEqual(oll.missing, []);
  assert.equal(oll.cases.length, 57);
  assert.deepEqual(oll.cases.map((c) => c.number).sort((a, b) => a - b), Array.from({ length: 57 }, (_, i) => i + 1));
  const keys = new Set();
  for (const c of oll.cases) {
    const st = C.caseOf(c.alg);
    const key = C.orientationKey(st);
    assert.ok(!keys.has(key), 'OLL ' + c.number + ' solves the same case as an earlier one');
    keys.add(key);
    const up = upCounts(st);
    const edges = c.shape === 'edges oriented' ? 4 : (c.shape === 'dot' || c.number === 20 ? 0 : 2);
    assert.equal(up.edges, edges, 'OLL ' + c.number + ' (' + c.shape + ') should have ' + edges + ' top edges facing up');
    assert.equal(up.corners === 4, c.shape === 'corners oriented', 'OLL ' + c.number + ': corners-oriented group');
    assert.ok(C.isSolved(C.apply(C.after(C.inverse(C.parse(c.alg))), c.alg)), 'OLL ' + c.number + ' undoes its own case');
  }
  keys.add(C.orientationKey(C.solved()));
  assert.deepEqual([...keys].sort(), C.ollCases(), 'with solved, exactly the 58 cases');
  assert.ok(oll.cases.every((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.retrieved || '2026-12-01')));
});

test("the trainer's case numbers agree with the sourced OLL cases they name", () => {
  const oll = vec('oll.json');
  let checked = 0;
  for (const a of vec('trainer-algs.json').algs) {
    const m = /\bOLL (\d+)\b/.exec(a.title);
    if (!m) continue;
    const c = oll.cases.find((x) => x.number === Number(m[1]));
    assert.ok(c, a.title);
    assert.equal(C.orientationKey(C.caseOf(a.alg)), C.orientationKey(C.caseOf(c.alg)), a.title);
    checked++;
  }
  assert.equal(checked, 1, 'the trainer names one OLL number (27, Sune)');
});

test("the trainer's seven corner algorithms solve five of the seven corners-only cases (T is U's case, L is H's)", () => {
  assert.equal(C.cornerOnlyCases().length, 7, 'orientation cases with every top edge facing up');
  const corner = vec('trainer-algs.json').algs.filter((a) => a.type === 'oll' && a.title.startsWith('OLL corners'));
  assert.equal(corner.length, 7);
  const key = (title) => C.orientationKey(C.caseOf(corner.find((a) => a.title.endsWith(title)).alg));
  assert.equal(new Set(corner.map((a) => C.orientationKey(C.caseOf(a.alg)))).size, 5);
  assert.equal(key('\u2014 T'), key('\u2014 U'), 'the trainer\'s T algorithm solves the U case');
  assert.equal(key('\u2014 L'), key('\u2014 H'), 'the trainer\'s L algorithm solves the H case');
  for (const a of corner) assert.ok(C.cornerOnlyCases().includes(C.orientationKey(C.caseOf(a.alg))), a.title);
});

test('the staged solver solves random cubes by layers and by CFOP pairs, and each stage leaves what it promises', () => {
  const rnd = lcg(2026);
  const CROSS = S.CROSS_HOMES;
  const FIRST = CROSS.concat([[1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1]]);
  const F2L = FIRST.concat(S.MIDSLOT.map((m) => m.pos));
  const promise = { Cross: CROSS, 'First layer': FIRST, 'Second layer': F2L, 'First two layers': F2L };
  let solves = 0;
  for (let i = 0; i < 150; i++) {
    const scramble = randomScramble(rnd, 25);
    for (const method of ['lbl', 'cfop']) {
      const start = C.after(scramble);
      const r = S.solve(start, method);
      assert.ok(r.ok, method + ' failed at ' + r.failedAt + ' on ' + scramble);
      let st = start;
      const done = {};
      r.steps.forEach((step, k) => {
        st = C.apply(st, step.moves.join(' '));
        const next = r.steps[k + 1];
        if (!next || next.stage !== step.stage) done[step.stage] = true;   /* the stage's last step */
        const cube = S.fromState(st);
        for (const stage of Object.keys(done)) {
          for (const p of promise[stage] || []) assert.ok(cube.pieceSolved(p), method + ': after ' + step.title + ', ' + stage + ' is undone (' + scramble + ')');
        }
      });
      assert.ok(C.isSolved(st), method + ' does not solve ' + scramble);
      solves++;
    }
  }
  assert.equal(solves, 300);
});

test('the staged solver works on any color scheme and whole-cube orientation, and stops on an impossible cube', () => {
  const scheme = { U: 'w', R: 'r', F: 'g', D: 'y', L: 'o', B: 'b' };
  const st = C.apply(C.after("R U2 F' L D B2 R'"), 'x y').map((c) => scheme[c]);
  const r = S.solve(st, 'lbl');
  assert.ok(r.ok && C.isSolved(C.apply(st, r.moves.join(' '))));
  const twisted = C.solved();
  const [a, b, c] = C.CORNER_FACELETS[0];
  [twisted[a], twisted[b], twisted[c]] = [twisted[c], twisted[a], twisted[b]];
  assert.equal(S.solve(twisted, 'lbl').ok, false);
});

test("the staged solver's last-layer algorithms are the trainer's, or their inverses", () => {
  const trainer = vec('trainer-algs.json').algs.map((a) => a.alg);
  for (const key of ['edgeOrient', 'sune', 'antisune', 'aperm', 'uperm', 'upermB']) assert.ok(trainer.includes(S.ALG[key]), key);
  assert.equal(S.inverseOf(S.ALG.uperm), S.ALG.upermB, 'Ub is the inverse of Ua');
  assert.ok(trainer.includes("U R U' R' U' F' U F") && trainer.includes("U' L' U L U F U' F'"), 'the second-layer inserts');
});

test('only pieces that cannot exist are called impossible', () => {
  const rnd = lcg(11);
  for (let i = 0; i < 40; i++) {
    const alg = randomScramble(rnd, 25);
    assert.deepEqual(C.impossibleStickers(C.after(C.parse(alg))), [], alg);
  }
  const at = (piece) => piece.slice().sort((a, b) => a - b);
  const [c, d] = C.CORNER_FACELETS, [e] = C.EDGE_FACELETS;
  const twisted = C.solved(); [twisted[c[0]], twisted[c[1]], twisted[c[2]]] = [twisted[c[1]], twisted[c[2]], twisted[c[0]]];
  assert.deepEqual(C.impossibleStickers(twisted), [], 'a twisted corner is a real piece');
  const mirrored = C.solved(); [mirrored[c[0]], mirrored[c[1]]] = [mirrored[c[1]], mirrored[c[0]]];
  assert.deepEqual(at(C.impossibleStickers(mirrored)), at(c), 'a mirrored corner is not');
  const same = C.solved(); same[e[1]] = same[e[0]];
  assert.deepEqual(at(C.impossibleStickers(same)), at(e), 'an edge with one color twice is not');
  const copied = C.solved(); d.forEach((x, k) => { copied[x] = copied[c[k]]; });
  assert.deepEqual(at(C.impossibleStickers(copied)), at(c.concat(d)), 'neither of two copies can be trusted');
});

test('every algorithm a method guide shows resolves to a checked entry in the vectors', () => {
  const vectors = { pll: vec('pll.json'), oll: vec('oll.json'), trainer: vec('trainer-algs.json'), blind: vec('blind.json') };
  let n = 0;
  for (const g of G.GUIDES) {
    for (const s of g.sections) {
      for (const ref of s.algs || []) {
        const r = G.resolve(ref, vectors);
        assert.ok(r, g.id + ' / ' + s.title + ': ' + JSON.stringify(ref) + ' is not in the vectors');
        n++;
      }
    }
  }
  assert.ok(n > 20, 'only ' + n + ' references');
});

test('the server compiles in every web file, and the page and the server send the same policy', () => {
  const serve = fs.readFileSync(path.join(root, 'crates', 'cube-cli', 'src', 'serve.rs'), 'utf8');
  const embedded = [...serve.matchAll(/^    web!\("([^"]+)", [^)]+\),$/gm)].map((m) => m[1]);
  const files = fs.readdirSync(path.join(root, 'web'), { withFileTypes: true, recursive: true }).filter((e) => e.isFile())
    .map((e) => path.relative(path.join(root, 'web'), path.join(e.parentPath || e.path, e.name)).split(path.sep).join('/'))
    .filter((f) => !f.startsWith('.') && !f.endsWith('.wasm'));
  for (const f of files) assert.ok(embedded.includes(f), f + ' is in web/ but not compiled into cubeology serve');
  const html = fs.readFileSync(path.join(root, 'web', 'index.html'), 'utf8');
  const meta = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const header = serve.match(/pub const CSP: &str = "([\s\S]*?)";/)[1].replace(/\\\n/g, '');
  assert.equal(header, meta + "; frame-ancestors 'none'", 'the header is the meta policy plus frame-ancestors');
  for (const m of html.matchAll(/<script src="([^"]+)"/g)) assert.ok(files.includes(m[1]), m[1] + ' is loaded but missing');
  // every vector file the page fetches is compiled into the server and copied onto the website
  const app = fs.readFileSync(path.join(root, 'web', 'app.js'), 'utf8');
  const fetched = JSON.parse(app.match(/var VECTOR_FILES = (\[[^\]]+\]);/)[1].replace(/'/g, '"'));
  const servedVectors = [...serve.matchAll(/^    vector!\("([^"]+)"\),$/gm)].map((m) => m[1]);
  const pages = fs.readFileSync(path.join(root, '.github', 'workflows', 'pages.yml'), 'utf8');
  const serveTest = fs.readFileSync(path.join(root, 'crates', 'cube-cli', 'tests', 'serve.rs'), 'utf8');
  for (const n of fetched) {
    assert.ok(servedVectors.includes(n + '.json'), n + '.json is fetched but not compiled into cubeology serve');
    assert.ok(pages.includes('tests/vectors/' + n + '.json'), n + '.json is fetched but not copied onto the website');
    assert.ok(serveTest.includes('"' + n + '.json"'), n + '.json is not in the server test\'s list');
    assert.ok(fs.existsSync(path.join(root, 'tests', 'vectors', n + '.json')), n + '.json');
  }
  // and every node test in tests/js runs in CI and before the website is built
  const ci = fs.readFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'utf8');
  for (const t of fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js') && f !== 'wasm.test.js')) {
    assert.ok(ci.includes('node tests/js/' + t), t + ' does not run in CI');
    assert.ok(pages.includes('node tests/js/' + t), t + ' does not run before the website is built');
  }
  for (const f of files.filter((x) => /\.(js|html|css)$/.test(x))) {
    const text = fs.readFileSync(path.join(root, 'web', f), 'utf8');
    const urls = [...text.matchAll(/https?:\/\/[^\s"')<]+/g)].map((m) => m[0])
      .filter((u) => !u.startsWith('https://github.com/Normansrule/cubeology') && !['http://www.w3.org/2000/svg', 'http://www.w3.org/1998/Math/MathML'].includes(u));      // the names of two formats, which nothing fetches
    assert.deepEqual(urls, [], f + ' refers to outside addresses');
  }
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exit(1);
