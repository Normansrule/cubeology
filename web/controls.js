/* One set of keys for everything that plays: Watch, the lessons, and a solution on the cube. The list a person sees
   with ? is in index.html (#keys), and tests/browser/controls.spec.js holds the two together. */
(function (root) {
  'use strict';
  var LOOK = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] };
  var help = root.document.getElementById('keys');

  function showKeys() { if (!help.open) help.showModal(); }
  help.addEventListener('click', function (e) { if (e.target === help) help.close(); });
  Array.prototype.forEach.call(root.document.querySelectorAll('.btn-keys'), function (b) { b.addEventListener('click', showKeys); });
  root.document.getElementById('keys-close').addEventListener('click', function () { help.close(); });

  /* o: here() is this screen showing, canvas and view (the arrows look round the cube when it has the focus), and
     player() with play, pause, next, back, nextStep, prevStep, start, end, or null when nothing is open;
     toggle(), when the Play button does more than play and pause */
  function listen(o) {
    root.document.addEventListener('keydown', function (e) {
      if (!o.here() || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || help.open) return;
      var tag = e.target && e.target.tagName;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;
      if (e.key === '?') { e.preventDefault(); showKeys(); return; }
      if (e.target === o.canvas && LOOK[e.key] && !e.shiftKey) { e.preventDefault(); o.view.spin(LOOK[e.key][0], LOOK[e.key][1]); return; }
      var p = o.player();
      if (!p) return;
      if (e.key === ' ' && /^(BUTTON|SUMMARY|A)$/.test(tag)) return;      /* the key presses what has the focus */
      var act = {
        ' ': o.toggle || function () { if (p.playing) p.pause(); else p.play(); },
        ArrowRight: e.shiftKey ? p.nextStep : p.next, ArrowLeft: e.shiftKey ? p.prevStep : p.back, Home: p.start, End: p.end
      }[e.key];
      if (act) { e.preventDefault(); act(); }
    });
  }

  root.Controls = { listen: listen, showKeys: showKeys };
})(window);
