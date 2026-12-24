/* Light or dark: the system's choice until the person makes one. The choice lasts for the visit; nothing is saved.
   Whoever paints on a canvas listens for "cubeology:theme" and reads the colors again. */
(function (root) {
  'use strict';
  var doc = root.document, query = root.matchMedia ? root.matchMedia('(prefers-color-scheme: dark)') : null;
  var choice = 'system';

  function systemTheme() { return query && query.matches ? 'dark' : 'light'; }
  function current() { return choice === 'system' ? systemTheme() : choice; }
  function announce() { doc.dispatchEvent(new CustomEvent('cubeology:theme', { detail: current() })); }

  /* choice: 'system', 'light', or 'dark' */
  function set(next) {
    choice = next === 'light' || next === 'dark' ? next : 'system';
    if (choice === 'system') doc.documentElement.removeAttribute('data-theme');
    else doc.documentElement.setAttribute('data-theme', choice);
    announce();
  }
  /* the other theme; choosing what the system already says goes back to following the system */
  function toggle() {
    var want = current() === 'dark' ? 'light' : 'dark';
    set(want === systemTheme() ? 'system' : want);
  }
  /* a token's color, such as color('--stage') */
  function color(name) { return getComputedStyle(doc.documentElement).getPropertyValue(name).trim(); }

  if (query && query.addEventListener) query.addEventListener('change', function () { if (choice === 'system') announce(); });

  var button = doc.getElementById('btn-theme');
  function paint() {
    if (!button) return;
    var dark = current() === 'dark';
    button.textContent = dark ? 'Light' : 'Dark';
    button.setAttribute('aria-label', dark ? 'Use light colors' : 'Use dark colors');
  }
  if (button) button.addEventListener('click', toggle);
  doc.addEventListener('cubeology:theme', paint);
  paint();

  root.Theme = { set: set, toggle: toggle, current: current, color: color };
})(this);
