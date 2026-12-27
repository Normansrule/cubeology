/* The colors in web/tokens.css, checked for contrast in both themes (Web Content Accessibility Guidelines 2.2, level
   AA: 4.5 to 1 for text, 3 to 1 for the edges and marks a person has to see). If a pair fails, the token changes, never
   the threshold. node tests/js/tokens.test.js */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '../../web/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
function block(selector) {
  const at = css.indexOf(selector + ' {');
  assert(at >= 0, 'no block ' + selector);
  const body = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at)), out = {};
  body.split(';').forEach((d) => { const m = /^\s*(--[\w-]+):\s*(.+?)\s*$/s.exec(d); if (m) out[m[1]] = m[2]; });
  return out;
}
const light = block(':root'), system = block(':root:not([data-theme="light"])'), chosen = block(':root[data-theme="dark"]');
const themes = { light: light, dark: Object.assign({}, light, chosen) };

function value(theme, name) {
  let v = themes[theme][name];
  for (let m; (m = /^var\((--[\w-]+)\)$/.exec(v)); ) v = themes[theme][m[1]];
  assert(/^#[0-9a-f]{6}$/i.test(v), theme + ' ' + name + ' is ' + v);
  return v;
}
function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function check(pairs, least) {
  Object.keys(themes).forEach((t) => pairs.forEach(([fg, bg]) => {
    const r = contrast(value(t, fg), value(t, bg));
    console.log('     ' + t.padEnd(5) + ' ' + (fg + ' on ' + bg).padEnd(30) + r.toFixed(2));
    assert(r >= least, t + ': ' + fg + ' on ' + bg + ' is ' + r.toFixed(2) + ', under ' + least);
  }));
}
const grounds = ['--ground', '--stage', '--panel'];
const cross = (fgs, bgs) => [].concat(...fgs.map((f) => bgs.map((b) => [f, b])));

test('the contrast formula gives 21 for black on white', () => assert(Math.abs(contrast('#000000', '#ffffff') - 21) < 1e-9));
test('the dark theme is the same whether the system or the person chose it', () => assert.deepStrictEqual(system, chosen));
test('text reads on every ground', () => check(cross(['--ink', '--quiet'], grounds), 4.5));
test('text reads on the accent', () => check([['--accent-ink', '--accent']], 4.5));
test('links and verdicts read as text', () => check([['--accent', '--ground'], ['--accent', '--panel'], ['--good', '--good-bg'], ['--bad', '--bad-bg'], ['--good', '--ground'], ['--good', '--stage'], ['--bad', '--ground'], ['--bad', '--panel'], ['--ink', '--good-bg'], ['--quiet', '--good-bg'], ['--ink', '--bad-bg'], ['--quiet', '--bad-bg']], 4.5));
test('the symbols of a formula read as text', () => check(cross([1, 2, 3, 4, 5, 6].map((n) => '--sym-' + n), ['--stage', '--panel']), 4.5));
test('letters read on every move tile', () => check(['U', 'D', 'F', 'B', 'R', 'L', 'other'].map((f) => ['--c-' + f + '-ink', '--c-' + f]), 4.5));
test('the edge of a field, the focus ring, and the primary button can be seen', () => check(cross(['--field-edge', '--focus'], grounds).concat([['--accent', '--ground'], ['--accent', '--stage'], ['--accent', '--panel']]), 3));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
