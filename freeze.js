/* The frozen battle from bug report CC-929, in miniature (portfolio.html). Two builds, two addresses, one broken pair.
   A drawing of the bug, not the game: this file only switches states, and styles.css moves the shots. Without
   JavaScript the before and after notes stay on the page. */
(function () {
  'use strict';
  var slot = document.querySelector('[data-freeze]');
  if (!slot) return;
  var build = '0.100.38', address = 'debug', emoteTimer = 0;

  function cannon(x, y, cls, barrel) {
    var b = { up: [-3, -19, 6, 15], left: [-19, -3, 15, 6], right: [4, -3, 15, 6] }[barrel];
    return '<g class="' + cls + '" transform="translate(' + x + ' ' + y + ')"><circle r="10"/><rect x="' + b[0] + '" y="' + b[1] +
      '" width="' + b[2] + '" height="' + b[3] + '" rx="2.5"/></g>';
  }
  function shots(x, cls) {
    return [0, 1, 2].map(function (n) { return '<circle class="tb-shot ' + cls + ' n' + n + '" cx="' + x + '" cy="85" r="3.5"/>'; }).join('');
  }
  var board = '<svg viewBox="0 0 320 170" focusable="false">' +
    '<g class="tb-wall"><rect x="72" y="6" width="176" height="8" rx="3"/><rect x="72" y="156" width="176" height="8" rx="3"/>' +
    '<rect x="6" y="47" width="8" height="76" rx="3"/><rect x="306" y="47" width="8" height="76" rx="3"/>' +
    '<rect x="156" y="50" width="8" height="70" rx="3"/><rect x="128" y="81" width="64" height="8" rx="3"/></g>' +
    shots(64, 'tb-gold') + shots(256, 'tb-rose') +
    cannon(160, 36, 'tb-grey', 'up') + cannon(160, 146, 'tb-grey', 'up') + cannon(106, 85, 'tb-grey', 'up') + cannon(214, 85, 'tb-grey', 'up') +
    '<circle class="tb-take tb-gold" cx="106" cy="85" r="10"/><circle class="tb-take tb-rose" cx="214" cy="85" r="10"/>' +
    cannon(42, 85, 'tb-gold', 'right') + cannon(278, 85, 'tb-rose', 'left') +
    '<circle class="tb-ring" cx="160" cy="85" r="26"/></svg>';

  function toggle(name, label, options) {
    return '<div class="seg" role="group" aria-label="' + label + '" data-pick="' + name + '">' + options.map(function (o) {
      return '<button type="button" data-v="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  slot.classList.remove('retest');
  slot.innerHTML = '<div class="tryit" role="group" aria-labelledby="try-t">' +
    '<p id="try-t"><strong>Try it.</strong> Four ways to start this battle, and one is broken.</p>' +
    '<div class="try-board" aria-hidden="true">' + board + '<span class="try-emote" hidden>😊</span></div>' +
    '<p class="try-perf"></p>' +
    '<div class="try-controls">' + toggle('build', 'Build', [['0.100.38', '0.100.38'], ['0.100.39', '0.100.39']]) +
    toggle('address', 'Address', [['debug', 'Debug address'], ['plain', 'Plain address']]) +
    '<button type="button" class="try-emote-btn">Send an emote</button></div>' +
    '<p class="try-say" role="status"></p>' +
    '<p class="try-note">A small drawing of the bug, not the real game.</p></div>';

  var stage = slot.querySelector('.try-board'), perf = slot.querySelector('.try-perf'), say = slot.querySelector('.try-say');
  var emote = slot.querySelector('.try-emote');

  function frozen() { return build === '0.100.38' && address === 'plain'; }
  function show(first) {
    slot.querySelectorAll('[data-pick]').forEach(function (group) {
      var now = group.getAttribute('data-pick') === 'build' ? build : address;
      group.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === now ? 'true' : 'false'); });
    });
    stage.classList.remove('is-playing');
    void stage.offsetWidth;                       // start the battle again from its first frame
    stage.classList.toggle('is-playing', !frozen());
    perf.textContent = frozen() ? 'FPS 0.0 · 6 cannons · 0 shots' : 'FPS 60 · 6 cannons · shots flying';
    perf.classList.toggle('bad', frozen());
    say.textContent = frozen() ? 'Found it! It draws one frame and stops. This is what players got.'
      : first || (build === '0.100.38' && address === 'debug') ? 'Runs fine. This is what the agent’s tests saw.'
      : address === 'plain' ? 'Fixed. This is the one I verified on the live site.' : 'Runs fine.';
  }
  slot.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('try-emote-btn')) {
      clearTimeout(emoteTimer);
      emote.hidden = true;
      void emote.offsetWidth;
      emote.hidden = false;
      emoteTimer = setTimeout(function () { emote.hidden = true; }, 1600);
      say.textContent = frozen() ? 'The emote still works, so the game looks alive. The board never moves.' : 'The emote works, and so does the battle.';
      return;
    }
    if (b.parentNode.getAttribute('data-pick') === 'build') build = b.getAttribute('data-v'); else address = b.getAttribute('data-v');
    show();
  });
  show(true);
})();
