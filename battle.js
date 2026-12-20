/* A small, silent tug of war for the Cannon Capture slide. */
(function(){
  const root = document.documentElement;
  const lane = document.querySelector('.battle-lane');
  const toggle = document.querySelector('.battle-toggle');
  let battle, loading = false, inView = true;
  const random = (min,max) => min + Math.random()*(max-min);
  const lighter = () => root.dataset.fx !== 'full';
  const still = () => root.dataset.motion === 'reduce' || root.dataset.fx === 'off';
  const active = () => root.dataset.world === 'cannon' && !document.hidden;
  let limited = still(), paused = limited;

  function loadBattle(){
    loading = true;
    import('./battle-play.js').then(({startBattle}) => {
      battle = startBattle(lane);
      document.querySelector('.battle-invite').hidden = false;
      toggle.parentElement.hidden = false;
      sync();
    }).catch(error => {
      loading = false;
      console.error('Miniature battle unavailable',error);
    });
  }

  const dust = document.querySelector('.battle-dust');
  const motes = Array.from({length:35}, () => {
    const el = document.createElement('i');
    const x = Math.random(), y = Math.random();
    el.style.left = x*100+'%';
    el.style.top = y*100+'%';
    el.style.setProperty('--size',random(2,6)+'px');
    el.style.setProperty('--life',random(5,12)+'s');
    el.style.animationDelay = -Math.random()*16+'s';
    dust.append(el);
    return {el,x,y};
  });
  window.addEventListener('pointermove',e => {
    if (!active() || paused || lighter() || still() || root.dataset.touches==='off' || e.pointerType!=='mouse') return;
    for (const m of motes){
      const dx = m.x*(innerWidth+80)-40-e.clientX, dy = m.y*(innerHeight+80)-40-e.clientY;
      const strength = Math.max(0,1-Math.hypot(dx,dy)/200);
      m.el.style.translate = strength ? dx*strength+'px '+dy*strength+'px' : '';
    }
  },{passive:true});

  const preview = document.querySelector('.battlefield');
  const video = preview.querySelector('video');
  const control = preview.querySelector('button');
  const label = control.querySelector('.clip-label');
  let hoverTimer, hovering = false;
  function stopClip(){
    clearTimeout(hoverTimer);
    hovering = false;
    video.pause();
    preview.classList.remove('is-playing');
    label.textContent = 'Watch 8s clip';
  }
  function playClip(auto){
    clearTimeout(hoverTimer);
    hovering = auto;
    video.muted = true;
    video.currentTime = 0;
    video.play().catch(error => {
      if (error.name!=='AbortError') stopClip();
    });
  }
  video.addEventListener('playing', () => {
    preview.classList.add('is-playing');
    label.textContent = 'Stop clip';
  });
  video.addEventListener('ended',stopClip);
  control.hidden = false;
  control.addEventListener('click', () => video.paused ? playClip(false) : stopClip());
  preview.addEventListener('pointerenter',e => {
    if (e.pointerType==='mouse' && video.paused && active() && !paused && !lighter() && !still() && root.dataset.touches!=='off')
      hoverTimer = setTimeout(() => playClip(true),600);
  });
  preview.addEventListener('pointerleave', () => {
    clearTimeout(hoverTimer);
    if (hovering) stopClip();
  });

  function sync(){
    clearTimeout(hoverTimer);
    if (!active() || hovering) stopClip();
    root.classList.toggle('battle-paused',paused);
    toggle.classList.toggle('paused',paused);
    toggle.title = paused ? 'Play battle' : 'Pause battle';
    toggle.setAttribute('aria-label',toggle.title);
    if (battle) battle.sync(active() && inView,paused);
    else if (active() && !loading) loadBattle();
  }
  toggle.addEventListener('click', () => { paused = !paused; sync(); });
  new MutationObserver(() => {
    if (limited !== still()){
      limited = still();
      paused = limited;
    }
    sync();
  }).observe(root,{attributes:true,attributeFilter:['data-world','data-theme','data-motion','data-fx','data-touches']});
  if ('IntersectionObserver' in window){
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (battle) battle.sync(active() && inView,paused);
    }).observe(lane);
  }
  document.addEventListener('visibilitychange',sync);
  sync();
})();
