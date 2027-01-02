/* Captions read aloud, with voices that are stored on the device and no others: some browsers also offer voices that send
   the words to a server to be spoken, and those are never used. Off until asked for, and not remembered. */
(function (root) {
  'use strict';
  var synth = root.speechSynthesis, B = root.Beside, on = false, turn = 0, listeners = [];

  function voice() {
    var ours = (synth ? synth.getVoices() : []).filter(function (v) { return v.localService && /^en\b/i.test(v.lang); });
    return ours.filter(function (v) { return v.default; })[0] || ours[0] || null;
  }
  function tell() { listeners.forEach(function (fn) { fn(); }); }
  function stop() { turn++; if (synth) synth.cancel(); }
  /* say it, then done(), once. Some voices never say that they have finished, so after long enough it goes on anyway. */
  function say(text, done) {
    stop();
    var mine = turn, v = on && voice(), words = B.speakable(text), over = false;
    function finish() { if (over) return; over = true; if (done && mine === turn) done(); }
    if (!v || !words) { root.setTimeout(finish, 0); return; }
    var u = new root.SpeechSynthesisUtterance(words);
    u.voice = v; u.lang = v.lang;
    u.onend = finish; u.onerror = finish;
    root.setTimeout(finish, 2500 + words.split(' ').length * 700);
    synth.speak(u);
  }

  /* a button that turns it on and off, and the line beside it that says why it cannot */
  function button(btn, note) {
    btn.addEventListener('click', function () {
      if (!on && !voice()) { note.textContent = 'This browser has no English voice stored on the device, so nothing can be read aloud here. Cubeology does not use voices that send the words away.'; return; }
      note.textContent = '';
      on = !on;
      if (!on) stop();
      tell();
    });
    listeners.push(function () { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }
  /* some browsers load the list only once it is asked for */
  if (synth) synth.getVoices();
  root.addEventListener('pagehide', stop);

  root.Aloud = { say: say, stop: stop, button: button, get on() { return on; }, onChange: function (fn) { listeners.push(fn); } };
})(window);
