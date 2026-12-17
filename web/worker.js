/* Runs cube-core's WebAssembly (cube_wasm.wasm) off the page's main thread, so building the solver's tables and
   searching never freezes the cube.

   The protocol, from crates/cube-wasm: allocate the request with cube_alloc, write UTF-8 JSON there, call the
   question; it frees the request and returns a pointer to four bytes of length (little-endian) and the UTF-8 JSON
   answer, which is given back with cube_free. */
'use strict';

var wasm = null;
var encoder = new TextEncoder();
var decoder = new TextDecoder();

function ask(question, input) {
  var fn = wasm['cube_' + question];
  if (typeof fn !== 'function') return JSON.stringify({ ok: false, error: 'there is no question called ' + question });
  var bytes = encoder.encode(input || '{}');
  var ptr = wasm.cube_alloc(bytes.length) >>> 0;
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  var out = fn(ptr, bytes.length) >>> 0;
  /* read after the call: the memory may have grown, which replaces its buffer */
  var n = new DataView(wasm.memory.buffer).getUint32(out, true);
  var text = decoder.decode(new Uint8Array(wasm.memory.buffer, out + 4, n).slice());
  wasm.cube_free(out, n + 4);
  return text;
}

function stubImports(module) {
  var imports = {};
  WebAssembly.Module.imports(module).forEach(function (imp) {
    imports[imp.module] = imports[imp.module] || {};
    if (imp.kind === 'function') {
      imports[imp.module][imp.name] = function () { throw new Error('cube_wasm.wasm called ' + imp.module + '.' + imp.name); };
    }
  });
  return imports;
}

fetch('cube_wasm.wasm')
  .then(function (r) {
    if (!r.ok) throw new Error('not built');
    return r.arrayBuffer();
  })
  .then(function (buf) { return WebAssembly.compile(buf); })
  .then(function (module) { return WebAssembly.instantiate(module, stubImports(module)); })
  .then(function (instance) {
    wasm = instance.exports;
    postMessage({ type: 'ready' });
    if (typeof wasm.cube_warm_up === 'function') wasm.cube_warm_up();
    postMessage({ type: 'warm' });
  })
  .catch(function (e) { postMessage({ type: 'unavailable', reason: String(e && e.message || e) }); });

onmessage = function (ev) {
  var m = ev.data, text;
  try {
    text = ask(m.question, m.input);
  } catch (e) {
    text = JSON.stringify({ ok: false, error: 'the engine stopped: ' + String(e && e.message || e) });
  }
  postMessage({ type: 'answer', id: m.id, text: text });
};
