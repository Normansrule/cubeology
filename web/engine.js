/* The engine behind solving, checking, recognizing, and the lesson's demos: cube-core, reached one of two ways.

   1. On the website, cube-core compiled to WebAssembly (cube_wasm.wasm), run in a worker (worker.js).
   2. In the downloadable app (cubeology serve), the same code behind the server's own /api/ endpoints.

   If neither is there (a copy of the site without the WebAssembly build), the page still draws, turns, scrambles with
   random turns, and solves layer by layer; it says plainly what is missing. Every question answers with a Promise of
   the same JSON either way. */
(function (root) {
  'use strict';

  var state = { mode: 'starting', reason: '' };
  var listeners = [];
  var worker = null, pending = {}, nextId = 1;

  function setMode(mode, reason) {
    state.mode = mode;
    state.reason = reason || '';
    listeners.forEach(function (fn) { fn(state); });
  }

  function tryWasm() {
    if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return Promise.resolve('this browser has no WebAssembly workers');
    return new Promise(function (resolve) {
      var w;
      try { w = new Worker('worker.js'); } catch (e) { resolve('the worker could not start'); return; }
      var timer = setTimeout(function () { w.terminate(); resolve('the WebAssembly took too long to load'); }, 20000);
      w.onmessage = function (ev) {
        var m = ev.data;
        if (m.type === 'ready') {
          clearTimeout(timer);
          worker = w;
          w.onmessage = onWorkerMessage;
          resolve(null);
        } else if (m.type === 'unavailable') {
          clearTimeout(timer);
          w.terminate();
          resolve(m.reason === 'not built' ? 'cube_wasm.wasm is not in this copy of the site' : 'the WebAssembly did not load: ' + m.reason);
        }
      };
      w.onerror = function (e) {
        clearTimeout(timer);
        if (e && e.preventDefault) e.preventDefault();
        resolve('the worker stopped while loading');
      };
    });
  }

  function onWorkerMessage(ev) {
    var m = ev.data;
    if (m.type !== 'answer') return;
    var p = pending[m.id];
    if (!p) return;
    delete pending[m.id];
    try { p.resolve(JSON.parse(m.text)); } catch (e) { p.resolve({ ok: false, error: 'the engine answered with something that is not JSON' }); }
  }

  function tryApi() {
    if (typeof fetch === 'undefined') return Promise.resolve(false);
    return fetch('api/health', { method: 'GET', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return !!(j && j.ok && j.backend === 'cubeology'); })
      .catch(function () { return false; });
  }

  var ready = tryWasm().then(function (why) {
    if (why === null) { setMode('wasm'); return state; }
    return tryApi().then(function (ok) {
      if (ok) setMode('api');
      else setMode('none', why);
      return state;
    });
  });

  /* Ask cube-core a question: 'apply', 'check', 'solve', 'scramble', 'analyze', 'recognize', 'perm', or 'derive'. */
  function ask(question, input) {
    return ready.then(function () {
      if (state.mode === 'wasm') {
        return new Promise(function (resolve) {
          var id = nextId++;
          pending[id] = { resolve: resolve };
          worker.postMessage({ id: id, question: question, input: JSON.stringify(input || {}) });
        });
      }
      if (state.mode === 'api') {
        return fetch('api/' + question, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input || {})
        }).then(function (r) { return r.json(); })
          .catch(function () { return { ok: false, error: 'the cubeology server stopped answering' }; });
      }
      return { ok: false, offline: true, error: 'the solving engine is not loaded' };
    });
  }

  function onChange(fn) { listeners.push(fn); fn(state); }

  root.CubeBackend = { ask: ask, ready: ready, state: state, onChange: onChange };
})(this);
