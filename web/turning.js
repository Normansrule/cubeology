/* Turning a cube by hand: the move buttons and the letter keys. Your cube and the drills on the Train screen share them;
   each says when it is the one in front. */
(function (root) {
  'use strict';
  var C = root.CubeEngine, doc = root.document;
  var LETTERS = { u: 'U', r: 'R', f: 'F', d: 'D', l: 'L', b: 'B', m: 'M', e: 'E', s: 'S', x: 'x', y: 'y', z: 'z' };
  var NAMES = { U: 'top', D: 'bottom', R: 'right face', L: 'left face', F: 'front face', B: 'back face', M: 'middle slice', E: 'equator slice', S: 'standing slice',
    x: 'whole cube on x', y: 'whole cube on y', z: 'whole cube on z', u: 'top two layers', d: 'bottom two layers', r: 'right two layers', l: 'left two layers', f: 'front two layers', b: 'back two layers' };

  /* one button for each way to turn each of `bases`: 'U', "U'" and U2 */
  function pad(container, onMoves, bases) {
    (bases || ['U', 'D', 'R', 'L', 'F', 'B']).forEach(function (base) {
      ['', "'", '2'].forEach(function (suffix) {
        var btn = doc.createElement('button'), how = suffix === "'" ? 'counterclockwise' : (suffix === '2' ? 'twice' : 'clockwise');
        btn.type = 'button';
        btn.className = 'chip pad-btn f-' + ('URFDLB'.indexOf(base) >= 0 ? base : 'other');
        btn.setAttribute('aria-label', base + suffix + ', turn the ' + NAMES[base] + ' ' + how);
        btn.textContent = base + suffix;
        btn.addEventListener('click', function () { onMoves(C.parse(base + suffix)); });
        container.appendChild(btn);
      });
    });
  }

  /* keys: U R F D L B M E S X Y Z turn (Shift for the other way) and Backspace undoes, while o.here() */
  function listen(o) {
    doc.addEventListener('keydown', function (e) {
      if (!o.here() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || doc.querySelector('dialog[open]')) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target && e.target.tagName)) return;
      var base = e.key.length === 1 && LETTERS[e.key.toLowerCase()];
      if (base) { e.preventDefault(); o.onMoves([new C.Move(base, e.shiftKey ? 3 : 1)]); }
      else if (e.key === 'Backspace') { e.preventDefault(); o.onUndo(); }
    });
  }

  root.Turning = { pad: pad, listen: listen };
})(window);
