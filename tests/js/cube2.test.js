// The 2x2's algorithms (tests/vectors/cube2.json), checked on the 2x2 sticker engine (web/nxn.js at N = 2), which
// tests/js/nxn.test.js checks against the 3x3 engine's corners. Plain node: node tests/js/cube2.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const C = require(path.join(root, 'web', 'cube.js'));
const X = require(path.join(root, 'web', 'nxn.js'));
const vec = (name) => JSON.parse(fs.readFileSync(path.join(root, 'tests', 'vectors', name), 'utf8'));
const two = X.cube(2);
const data = vec('cube2.json');

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    failures.push(name);
    console.log('FAIL ' + name + '\n     ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n     '));
  }
}

const face = (s, f) => s.slice(f * 4, f * 4 + 4);
const row = (s, f, r) => [s[f * 4 + r * 2], s[f * 4 + r * 2 + 1]];
const one = (a) => a.every((c) => c === a[0]);
const SIDES = [1, 2, 4, 5];
/* a layer is solved when its face is one color and its two stickers on every side match */
const bottomSolved = (s) => one(face(s, 3)) && SIDES.every((f) => one(row(s, f, 1)));
const topSolved = (s) => one(face(s, 0)) && SIDES.every((f) => one(row(s, f, 0)));
/* the PBL page's count: on how many sides a layer's two stickers match (row 0 is the top layer, row 1 the bottom) */
const bars = (s, r) => SIDES.filter((f) => one(row(s, f, r))).length;
const caseOf = (alg) => two.after(X.inverse(two.parse(alg)));
const OPP = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
/* The orientation case of a 2x2 with its bottom face done, read the way cube.js reads a 3x3's: which top stickers
   show the top color (the one opposite the bottom face), the same however the top layer is turned. */
const to3 = two.stickers.map((s) => C.indexOf(s.p, s.n));
function ollKey(s) {
  const top = OPP[s[two.at(3, 0, 0)]], b = C.solved().map(() => 'x');
  [1, 3, 4, 5, 7].forEach((k) => { b[k] = 'U'; });
  to3.forEach((k3, k2) => { if (two.stickers[k2].p[1] > 0) b[k3] = s[k2] === top ? 'U' : 'x'; });
  return C.orientationKey(b);
}
const AUF = ['', 'U', 'U2', "U'"];

test('the 7 OLL algorithms keep the bottom layer, as the page says unmarked ones do, and solve the 7 cases once each', () => {
  assert.equal(data.oll.length, 7);
  const keys = new Set();
  for (const c of data.oll) {
    const s = caseOf(c.alg);
    assert.ok(bottomSolved(s), c.name + ': the bottom layer should be solved in its case');
    assert.ok(!one(face(s, 0)), c.name + ': the top is already oriented');
    assert.ok(two.isSolved(two.apply(s, c.alg)), c.name + ' undoes its case');
    keys.add(ollKey(s));
  }
  const all = C.cornerOnlyCases();
  assert.equal(all.length, 7, 'a 2x2 has the 3x3\'s seven corner-orientation cases');
  assert.deepEqual([...keys].sort(), all.slice().sort(), 'one algorithm for each');
});

test("the 8 PBL algorithms: both layers oriented, and each case's code is what the page says", () => {
  const codes = [];
  for (const c of data.pbl) {
    const s = caseOf(c.alg);
    assert.ok(one(face(s, 0)) && one(face(s, 3)), c.name + ': both faces one color in its case');
    const code = bars(s, 0) + '+' + bars(s, 1);
    assert.equal(code, c.code, c.name + ' (' + c.alg + ')');
    codes.push(code);
  }
  const every = [];
  for (const a of [4, 1, 0]) for (const b of [4, 1, 0]) if (a + b < 8) every.push(a + '+' + b);
  assert.deepEqual(codes.slice().sort(), every.sort(), 'every case but solved, once');
});

test('with both faces done, the sides that match on a layer are always 4, 1, or 0, so the PBL cases are all there are', () => {
  // a long random walk through 2x2s with U on top and D below, using top and bottom turns and each PBL algorithm
  let s = two.solved(), seen = new Set(), states = new Set();
  let x = 12345;
  const rnd = (n) => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x % n; };
  const keep = ['U', "U'", 'D', "D'"].concat(data.pbl.map((c) => c.alg)).concat(data.pbl.map((c) => '(' + c.alg + ")'"));
  for (let i = 0; i < 6000; i++) {
    s = two.apply(s, keep[rnd(keep.length)]);
    assert.ok(one(face(s, 0)) && one(face(s, 3)));
    seen.add(bars(s, 0) + '+' + bars(s, 1));
    states.add(s.join(''));
  }
  assert.ok(states.size > 500, 'only ' + states.size + ' positions visited');
  assert.deepEqual([...seen].sort(), ['0+0', '0+1', '0+4', '1+0', '1+1', '1+4', '4+0', '4+1', '4+4'], 'sides that match are always 4, 1, or 0');
});

test("the beginner method: the trigger drops a corner in, Sune and Anti-Sune orient any top, and the PBL page's T-perm and Y-perm place it", () => {
  const trig = vec('trainer-algs.json').algs.find((a) => a.title.includes('First-layer corners')).alg;
  assert.equal(trig, "R U R' U'");
  // a bottom corner waiting above its place at the front right, in each of its three twists, with the other three
  // bottom corners in place and the top corners in every arrangement and twist: the trigger, repeated at most five
  // times, drops it in and leaves the rest of the bottom layer in place
  const DFR = 4, perms = [];
  (function permute(a, k) {
    if (k === a.length) { perms.push(a.slice()); return; }
    for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; permute(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; }
  })([1, 2, 3, 0], 0);
  let tried = 0, most = 0;
  for (const p of perms) {          /* which pieces sit at UFL, ULB, UBR, and DFR (piece 4 is the DFR corner itself) */
    for (let tw = 0; tw < 81; tw++) {
      for (let t0 = 0; t0 < 3; t0++) {
        const co = [t0, tw % 3, Math.floor(tw / 3) % 3, Math.floor(tw / 9) % 3, Math.floor(tw / 27) % 3];
        if (co.reduce((a, b) => a + b, 0) % 3) continue;
        const cp = [DFR, p[0], p[1], p[2], p[3], 5, 6, 7], twist = co.concat([0, 0, 0]);
        const s3 = C.solved();
        cp.forEach((piece, pos) => {
          for (let k = 0; k < 3; k++) s3[C.CORNER_FACELETS[pos][(k + twist[pos]) % 3]] = C.SOLVED[C.CORNER_FACELETS[piece][k]];
        });
        let s = to3.map((k3) => s3[k3]), k = 0;
        if (p[3] === 0 && bottomSolved(s)) continue;
        while (!bottomSolved(s) && k < 6) { s = two.apply(s, trig); k++; }
        assert.ok(bottomSolved(s) && k <= 5, 'twist ' + t0 + ', top ' + p.join('') + ': ' + k + ' tries');
        most = Math.max(most, k);
        tried++;
      }
    }
  }
  assert.ok(tried > 300, tried + ' positions');
  assert.equal(most, 5, 'some position takes all five tries');
  // Sune or Anti-Sune with top turns between: every OLL case is oriented within three tries
  const sune = data.oll.find((c) => c.name === 'Sune').alg, anti = data.oll.find((c) => c.name === 'Anti-Sune').alg;
  for (const c of data.oll) {
    let frontier = [caseOf(c.alg)], depth = 0;
    while (!frontier.some((s) => one(face(s, 0)) && bottomSolved(s)) && depth < 3) {
      frontier = frontier.flatMap((s) => AUF.flatMap((a) => [sune, anti].map((alg) => two.apply(s, a + ' ' + alg))));
      depth++;
    }
    assert.ok(frontier.some((s) => one(face(s, 0)) && bottomSolved(s)), c.name + ' within three tries');
  }
  // T-perm and Y-perm affect only the top layer, as the page notes, and with top turns one of them finishes any
  // top layer that is oriented
  const T = data.top_only.find((a) => a.name === 'T-perm'), Y = data.top_only.find((a) => a.name === 'Y-perm');
  for (const a of [T, Y]) {
    const s = caseOf(a.alg);
    assert.ok(bottomSolved(s) && one(face(s, 0)), a.name);
    assert.equal(bars(s, 0) + '+' + bars(s, 1), a.code, a.name);
  }
  // every top layer that is oriented over a solved bottom layer, reached by a random walk of top turns and the two
  // algorithms: each one is finished by one of them (or none) with top turns before and after
  const tops = new Set();
  let s = two.solved(), x = 99;
  const rnd = (n) => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x % n; };
  const gens = ['U', T.alg, Y.alg, '(' + T.alg + ")'", '(' + Y.alg + ")'"];
  for (let i = 0; i < 3000; i++) {
    s = two.apply(s, gens[rnd(gens.length)]);
    assert.ok(bottomSolved(s) && one(face(s, 0)));
    tops.add(s.join(''));
  }
  for (const st of tops) {
    const t = st.split('');
    /* the guide's rule: one side matching means the T-perm, none the Y-perm, all four only a turn of the top */
    const use = { 4: '', 1: T.alg, 0: Y.alg }[bars(t, 0)];
    assert.notEqual(use, undefined, 'a top with ' + bars(t, 0) + ' matching sides');
    const ok = AUF.some((a) => AUF.some((b) => two.isSolved(two.apply(t, a + ' ' + use + ' ' + b))));
    assert.ok(ok, st);
  }
  assert.equal(tops.size, 96, 'the 24 arrangements of the top corners, with the cube turned any of four ways about its vertical axis');
});

test('the page names its sources, and CLL is listed as planned rather than filled in', () => {
  for (const s of Object.values(data.sources)) {
    assert.ok(/^https:\/\/www\.speedsolving\.com\/wiki\//.test(s.url));
    assert.equal(s.retrieved, '2026-12-14');
  }
  assert.ok(/^Planned/.test(data.cll));
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exit(1);
