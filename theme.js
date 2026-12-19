/* Theme switch: System (default) -> Light -> Dark. Saved in localStorage.
   The header button is the only theme control; window.siteTheme.set() lets the settings panel's Reset go back to System.
   A page can hand the default mode to something else by setting window.siteThemeAuto = { mode, label, pick } before
   this runs: pick() returns 'light' or 'dark' (or null to follow the system as usual). The home page uses it to follow
   the visitor's clock; window.siteTheme.refresh() re-applies it when the hour or that setting changes. */
(function () {
  var KEY = 'theme', ORDER = ['system', 'light', 'dark'];
  var LABEL = { system: 'System', light: 'Light', dark: 'Dark' };
  var BG = { light: '#e0eefc', dark: '#0e1626' };
  var root = document.documentElement;
  function auto() {
    var a = window.siteThemeAuto, p = a && a.pick && a.pick();
    return (p === 'light' || p === 'dark') ? p : null;
  }
  function labelOf(m) { return (m === 'system' && auto()) ? window.siteThemeAuto.label : LABEL[m]; }
  function saved() {
    try { var t = localStorage.getItem(KEY); return (t === 'light' || t === 'dark') ? t : 'system'; }
    catch (e) { return 'system'; }
  }
  function apply(mode) {
    var look = mode === 'system' ? auto() : mode;
    if (look) root.setAttribute('data-theme', look); else root.removeAttribute('data-theme');
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      var scheme = (metas[i].getAttribute('media') || '').indexOf('dark') > -1 ? 'dark' : 'light';
      metas[i].setAttribute('content', look ? BG[look] : BG[scheme]);
    }
  }
  function render(btn, mode) {
    if (!btn) return;
    var next = ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length];
    btn.setAttribute('data-mode', (mode === 'system' && auto()) ? window.siteThemeAuto.mode : mode);
    btn.setAttribute('aria-label', 'Theme: ' + labelOf(mode) + '. Switch to ' + labelOf(next));
    btn.title = 'Theme: ' + labelOf(mode) + ' (click for ' + labelOf(next) + ')';
    var label = btn.querySelector('.theme-label');
    if (label) label.textContent = labelOf(mode);
  }
  function set(next, store) {
    if (ORDER.indexOf(next) < 0) next = 'system';
    mode = next;
    if (store !== false) {
      try { if (mode === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch (e) {}
    }
    apply(mode);
    render(btn, mode);
  }
  var btn = document.getElementById('theme-toggle');
  var mode = saved();
  apply(mode);
  window.siteTheme = { set: function (m) { set(m); }, refresh: function () { apply(mode); render(btn, mode); } };
  window.addEventListener('storage', function (e) {
    if (e.key === KEY || e.key === null) set(saved(), false);
  });
  if (!btn) return;
  render(btn, mode);
  btn.hidden = false;
  btn.addEventListener('click', function () {
    set(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]);
  });
})();
