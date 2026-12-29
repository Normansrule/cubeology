/* Saving on the device (web/keep.js): off until asked for, gone when turned off, and never in the way.
   node tests/js/keep.test.js */
'use strict';
const assert = require('assert');
const { make, KEY, MOST } = require('../../web/keep.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 4).join('\n     ')); }
}
function storage(start) {
  const data = Object.assign({}, start);
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; } };
}
const entry = (n) => ({ id: 'permute/T', when: n, ms: 1000, right: true });

test('nothing is written while saving is off, and practice still has its history', () => {
  const s = storage(), k = make(() => s);
  k.add('cases', entry(1));
  assert.strictEqual(k.state(), 'off');
  assert.deepStrictEqual(s.data, {});
  assert.deepStrictEqual(k.read('cases'), [entry(1)]);
});
test('turning it on keeps what is in memory, and the next visit finds it', () => {
  const s = storage(), k = make(() => s);
  k.add('cases', entry(1));
  assert.strictEqual(k.on(), true);
  k.add('rounds', { when: 2 });
  const later = make(() => s);
  assert.strictEqual(later.state(), 'on');
  assert.deepStrictEqual(later.read('cases'), [entry(1)]);
  assert.deepStrictEqual(later.read('rounds'), [{ when: 2 }]);
  assert.deepStrictEqual(JSON.parse(later.text()).cases, [entry(1)]);
});
test('turning it off deletes everything, and touches nothing else', () => {
  const s = storage({ theme: 'dark' }), k = make(() => s);
  k.add('cases', entry(1)); k.on(); k.off();
  assert.strictEqual(k.state(), 'off');
  assert.deepStrictEqual(s.data, { theme: 'dark' });
  assert.deepStrictEqual(k.read('cases'), []);
});
test('storage that is missing, or throws on reading or writing, only says so', () => {
  const thrower = () => { throw new Error('blocked'); };
  for (const get of [thrower, () => undefined, () => ({ getItem: thrower }), () => Object.assign(storage(), { setItem: thrower })]) {
    const k = make(get);
    assert.strictEqual(k.on(), false);
    assert.strictEqual(k.state(), 'blocked');
    k.add('cases', entry(1));
    k.off();
    assert.deepStrictEqual(k.read('cases'), [entry(1)]);
  }
});
test('storage that fills up later stops saving and keeps practicing', () => {
  const s = storage(), k = make(() => s);
  k.on();
  s.setItem = () => { throw new Error('full'); };
  k.add('cases', entry(1));
  assert.strictEqual(k.state(), 'blocked');
  assert.strictEqual(k.read('cases').length, 1);
  k.off();
  assert.deepStrictEqual(s.data, {}, 'and what was saved before can still be deleted');
});
test('anything unreadable, or from a newer version, is left as it was', () => {
  for (const text of ['not json', 'null', '{}', '{"version":2,"cases":[],"rounds":[]}', '{"version":1,"cases":7,"rounds":[]}']) {
    const s = storage({ [KEY]: text }), k = make(() => s);
    assert.strictEqual(k.state(), 'blocked');
    k.on(); k.add('cases', entry(1)); k.off();
    assert.strictEqual(s.data[KEY], text);
  }
});
test('the oldest go first at the limit', () => {
  const k = make(() => storage());
  for (let n = 0; n < MOST + 3; n++) k.add('cases', entry(n));
  assert.strictEqual(k.read('cases').length, MOST);
  assert.strictEqual(k.read('cases')[0].when, 3);
});

console.log(passed + ' passed' + (failed ? ', ' + failed + ' failed' : ''));
process.exit(failed ? 1 : 0);
