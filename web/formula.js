/* Formulas, drawn by KaTeX (web/katex/), which is fetched only when a lesson first needs it.

   \sym{p}{8!} marks a symbol of the lesson: it gets that symbol's color and its own underline, the same everywhere on
   the page. KaTeX writes the formula twice, once to look at and once as MathML for a screen reader. It must be drawn
   with render() and never as text put into the page, because the page's security policy refuses styles written in
   markup. */
(function (root) {
  'use strict';
  var SAFE = /^sym sym-[1-6]$/, loading = null;

  function add(tag, attrs) {
    return new Promise(function (resolve, reject) {
      var e = root.document.createElement(tag);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      e.onload = resolve;
      e.onerror = function () { reject(new Error('could not load ' + (attrs.src || attrs.href))); };
      root.document.head.appendChild(e);
    });
  }
  function ready() {
    if (!loading) {
      loading = Promise.all([add('link', { rel: 'stylesheet', href: 'katex/katex.min.css' }), add('script', { src: 'katex/katex.min.js' })]);
      loading.catch(function () { loading = null; });      /* so opening the lesson again tries again */
    }
    return loading;
  }

  function expand(tex, symbols) {
    var out = '', at = 0, m, find = /\\sym\{(\w+)\}\s*\{/g;
    while ((m = find.exec(tex))) {
      var open = find.lastIndex, end = open, deep = 1;
      while (end < tex.length && deep) { var c = tex.charAt(end++); if (c === '{') deep++; else if (c === '}') deep--; }
      var body = expand(tex.slice(open, end - 1), symbols), s = symbols && symbols[m[1]];
      /* the braces round the whole keep the space before the next sign out of the underline */
      out += tex.slice(at, m.index) + '{' + (s ? '\\htmlClass{sym sym-' + s.color + '}{' + body + '}' : body) + '}';
      at = find.lastIndex = end;
    }
    return out + tex.slice(at);
  }
  /* draw tex into el, on a line of its own; it scrolls in its own box when it is wider than the page */
  function draw(el, tex, symbols) {
    el.classList.add('formula');
    el.textContent = '';
    root.katex.render(expand(tex, symbols), el, {
      displayMode: true, throwOnError: false, output: 'htmlAndMathml',
      trust: function (c) { return c.command === '\\htmlClass' && SAFE.test(c.class); },
      strict: function (code) { return code === 'htmlExtension' ? 'ignore' : 'error'; }
    });
    reach(el);
  }
  /* a box that scrolls has to be reachable with the keyboard, and one that does not should not be a stop */
  function reach(el) {
    if (el.scrollWidth > el.clientWidth + 1) {
      el.setAttribute('tabindex', '0'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Formula, scrolls sideways');
    } else ['tabindex', 'role', 'aria-label'].forEach(function (a) { el.removeAttribute(a); });
  }

  root.Formula = { ready: ready, draw: draw, reach: reach };
})(window);
