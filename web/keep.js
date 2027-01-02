/* Practice history on this device, and only if the person asks. Until then it lives in memory and goes when the page does.
   Nothing here is ever sent anywhere. One entry in the browser's storage holds all of it; anything found there that this
   version cannot read is left alone. tests/js/keep.test.js checks it with stand-ins for the storage. */
(function (root) {
  'use strict';
  var KEY = 'cubeology.practice', VERSION = 1, MOST = 5000, NAMES = ['cases', 'rounds'];

  function make(getStorage) {
    var data = { cases: [], rounds: [] }, mode = 'off', store = null, ours = false;      /* ours: what is saved is something this page can read */
    try {
      store = getStorage();
      var found = store.getItem(KEY);
      if (found !== null) {
        var saved = JSON.parse(found);
        if (saved.version !== VERSION || !NAMES.every(function (n) { return Array.isArray(saved[n]); })) throw new Error('not ours to read');
        NAMES.forEach(function (n) { data[n] = saved[n]; });
        mode = 'on'; ours = true;
      }
    } catch (e) { mode = 'blocked'; }

    function text() { return JSON.stringify({ version: VERSION, cases: data.cases, rounds: data.rounds }); }
    function write() { try { store.setItem(KEY, text()); return true; } catch (e) { mode = 'blocked'; return false; } }
    return {
      state: function () { return mode; },
      on: function () { if (mode === 'off' && write()) { mode = 'on'; ours = true; } return mode === 'on'; },
      /* stop, and delete what was saved and what is in memory */
      off: function () {
        if (!ours) return;
        NAMES.forEach(function (n) { data[n] = []; });
        try { store.removeItem(KEY); mode = 'off'; ours = false; } catch (e) { mode = 'blocked'; }
      },
      read: function (name) { return data[name].slice(); },
      add: function (name, entry) {
        data[name].push(entry);
        if (data[name].length > MOST) data[name] = data[name].slice(-MOST);
        if (mode === 'on') write();
      },
      text: text
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { make: make, KEY: KEY, MOST: MOST };
  else root.Keep = make(function () { return root.localStorage; });
})(typeof window !== 'undefined' ? window : this);
