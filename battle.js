/* A small, silent tug of war for the Cannon Capture slide. */
(function(){
  const root = document.documentElement;
  const lane = document.querySelector('.battle-lane');
  const lines = lane.querySelector('svg');
  const toggle = document.querySelector('.battle-toggle');
  const meter = document.querySelector('.territory');
  const teams = ['free-team','sun-team','rose-team'];
  const colours = ['neutral','gold','rose'];
  const tower = document.getElementById('battle-tower');
  const faces = [null, ...document.querySelectorAll('.battle-score img')];
  const moods = [];
  // The 12-tooth ring from Cannon Capture's towerBaseDraw, in board units.
  const gear = [];
  for (let i=0; i<12; i++){
    for (const [offset,r] of [[-.5,29.5],[-.275,35.2],[.275,35.2]]){
      const angle = (i+offset)*Math.PI/6;
      gear.push([r*Math.cos(angle),r*Math.sin(angle)].map(n => n.toFixed(2)).join(','));
    }
  }
  tower.content.querySelector('.gear').setAttribute('d','M'+gear.join(' L')+'Z');
  const random = (min,max) => min + Math.random()*(max-min);
  const lighter = () => root.dataset.fx !== 'full';
  const still = () => root.dataset.motion === 'reduce' || root.dataset.fx === 'off';
  const active = () => root.dataset.world === 'cannon' && !document.hidden;
  const guns = [], shots = [];
  let limited = still(), paused = limited, frame = 0, last = 0, diameter;

  function score(){
    for (const side of [1,2]){
      const count = guns.filter(g => g.side === side).length;
      document.getElementById(colours[side]+'-count').textContent = count;
      meter.style.setProperty('--'+colours[side]+'-share', 100*count/guns.length+'%');
    }
  }

  function cheer(side){
    const face = faces[side];
    const src = 'images/cannon/'+(side===1 ? 'pip' : 'faye');
    face.src = src+'-happy.svg';
    clearTimeout(moods[side]);
    moods[side] = setTimeout(() => { face.src = src+'-neutral.svg'; },1800);
  }

  function reload(g,seconds){
    g.delay = g.interval = seconds;
    g.fill.style.transform = 'scaleX(0)';
  }

  function setOwner(g, side){
    g.side = side;
    g.hits = g.challenger = 0;
    reload(g,.28);
    g.repeat = false;
    g.target = null;
    g.path.removeAttribute('d');
    g.button.className = 'turret '+teams[side]+(g.double ? ' double' : '');
    g.button.style.setProperty('--progress','0');
    g.button.title = 'Fire '+colours[side]+' cannon '+(g.index+1);
    g.button.setAttribute('aria-label',g.button.title);
  }

  function layout(){
    const width = lane.clientWidth, height = lane.clientHeight;
    const compact = width <= 600;
    const positions = compact
      ? [[9,65],[27,56],[50,69],[73,56],[91,65]]
      : [[6,63],[19,36],[34,65],[50,64],[66,65],[81,36],[94,63]];
    // Preserve the current game on height changes (including browser chrome).
    if (positions.length !== guns.length){
      for (const shot of shots) shot.el.remove();
      shots.length = 0;
      for (const g of guns) g.button.remove();
      lines.replaceChildren();
      guns.length = 0;
      for (let i=0; i<positions.length; i++){
        const button = document.createElement('button');
        button.type = 'button';
        button.append(tower.content.cloneNode(true));
        const path = document.createElementNS(lines.namespaceURI,'path');
        lines.append(path);
        lane.append(button);
        const g = {button, path, index:i, home:i===0 || i===positions.length-1,
          double:i===1 || i===positions.length-2, fill:button.querySelector('.reload i'),
          barrel:button.querySelector('.turret-barrel'), weapon:button.querySelector('.gun')};
        guns.push(g);
        const side = i<2 ? 1 : i>=positions.length-2 ? 2 : 0;
        setOwner(g,side);
        reload(g,random(.65,1.45));
        g.angle = i<positions.length/2 ? 0 : Math.PI;
        g.barrel.style.rotate = g.angle+'rad';
        button.addEventListener('click', () => {
          if (!active() || g.ready > performance.now()) return;
          g.ready = performance.now()+300;
          // A neutral volunteers for whichever side is recruiting it.
          const ally = g.side || g.challenger || (Math.random()<.5 ? 1 : 2);
          aim(g,ally);
          fire(g,ally);
        });
      }
      score();
    }
    diameter = guns[0].button.querySelector('.turret-base').getBoundingClientRect().width;
    guns.forEach((g,i) => {
      g.x = positions[i][0]*width/100;
      g.y = positions[i][1]*height/100;
      g.button.style.left = g.x+'px';
      g.button.style.top = g.y+'px';
    });
    for (const g of guns) if (g.target) point(g,g.target,g.side);
    for (const shot of shots) move(shot);
  }

  function point(g,target,side){
    const angle = Math.atan2(target.y-g.y,target.x-g.x);
    // Rotate through the shorter arc even when crossing the -pi seam.
    g.angle += Math.atan2(Math.sin(angle-g.angle),Math.cos(angle-g.angle));
    g.barrel.style.rotate = g.angle+'rad';
    g.path.setAttribute('class',teams[side]);
    g.path.setAttribute('d','M'+g.x+' '+g.y+' L'+target.x+' '+target.y);
    g.target = target;
  }

  function aim(g,side){
    const choices = guns.filter(t => t !== g && !t.home && t.side !== side);
    choices.sort((a,b) => Math.abs(g.index-a.index)-Math.abs(g.index-b.index));
    // Home cannons are safe, but can still receive the winning team's shots.
    const nearest = choices[0] || (side===1 ? guns[guns.length-1] : guns[0]);
    point(g,choices.length>1 && Math.random()<.18 ? choices[1] : nearest,side);
  }

  function effect(className,side){
    const el = document.createElement('span');
    el.className = className+' '+teams[side];
    lane.append(el);
    return el;
  }

  function burst(target,side,captured){
    if (paused || still()) return;
    const count = captured ? (lighter()?5:10) : (lighter()?0:3);
    for (let i=0; i<=count; i++){
      const el = effect(i ? 'battle-spark' : 'battle-flash',side);
      el.style.left = target.x+'px';
      el.style.top = target.y+'px';
      const angle = i ? Math.PI*2*i/count : 0;
      const radius = diameter*random(.75,captured?1.6:1);
      const end = i ? 'translate('+Math.cos(angle)*radius+'px,'+Math.sin(angle)*radius+'px) scale(.1)'
                    : 'scale('+(captured?1.9:1.35)+')';
      const anim = el.animate([{transform:'scale(.85)',opacity:.9},{transform:end,opacity:0}],
        {duration:captured?850:420,easing:'ease-out'});
      anim.onfinish = () => el.remove();
    }
  }

  function impact(target,side,special,dart){
    let captured = false;
    if (!target.home && target.side !== side){
      if (target.challenger !== side) target.hits = 0;
      target.challenger = side;
      // Compress the match into a few seconds. A burst splits its damage
      // across two darts, so both types have comparable capture times.
      target.hits += special ? 3 : dart ? .5 : 1;
      const needed = target.side ? 4 : 2;
      if (target.hits >= needed){
        setOwner(target,side);
        score();
        captured = true;
        if (!still() && !paused) cheer(side);
      } else {
        target.button.style.setProperty('--challenger','var(--'+colours[side]+')');
        target.button.style.setProperty('--progress',100*target.hits/needed);
      }
    }
    burst(target,side,captured);
  }

  function fire(g,side,followUp=false){
    const target = g.target;
    const lastStand = g.home && !guns.some(t => t!==g && t.side===side);
    const special = !followUp && Math.random()<.035;
    const dart = !special && g.double && !paused;
    g.repeat = dart && !followUp;
    reload(g, g.repeat ? .2 : lastStand ? .82 : g.home ? random(1,1.4) : random(1.45,2.45));
    if (!g.side || paused){
      g.target = null;
      g.path.removeAttribute('d');
    }
    if (paused){ impact(target,side,special,false); return; }
    if (!still() && !lighter()){
      const kick = dart ? -2.5 : -5;
      g.weapon.animate([{transform:'translateX('+kick+'px)'},{transform:'translateX(0)'}],
        {duration:dart ? 70 : 110,easing:'ease-out'});
    }
    const distance = Math.hypot(target.x-g.x,target.y-g.y);
    const el = effect('battle-round'+(special?' special':dart?' dart':''),side);
    const shot = {el,source:g,target,side,special,offset:dart ? (followUp?1:-1)*diameter*.107 : 0,
      duration:Math.min(1.85,.38+distance/510),time:0};
    shots.push(shot);
    move(shot);
  }

  function move({source,target,el,time,duration,offset}){
    const dx = target.x-source.x, dy = target.y-source.y;
    const distance = Math.hypot(dx,dy);
    const fraction = (diameter*.75 + (distance-diameter*1.22)*time/duration)/distance;
    const drift = offset*(1-fraction)/distance;
    const x = source.x + dx*fraction - dy*drift, y = source.y + dy*fraction + dx*drift;
    el.style.transform = 'translate('+x+'px,'+y+'px) rotate('+Math.atan2(dy,dx)+'rad)';
  }

  function tick(now){
    frame = requestAnimationFrame(tick);
    if (now-last < (lighter()?40:29)) return;
    const dt = Math.min(.2,(now-last)/1000);
    last = now;
    for (const g of guns){
      if (!g.side) continue;
      g.delay -= dt;
      g.fill.style.transform = 'scaleX('+Math.min(1,1-g.delay/g.interval)+')';
      if (!g.target || g.target.side===g.side){
        g.repeat = false;
        aim(g,g.side);
        g.delay = Math.max(g.delay,.38);
      }
      if (g.delay>0) continue;
      fire(g,g.side,g.repeat);
      if (!g.repeat && Math.random()<.35) aim(g,g.side);
    }
    for (let i=shots.length-1; i>=0; i--){
      const s = shots[i];
      s.time += dt;
      if (s.time<s.duration) move(s);
      else {
        s.el.remove();
        shots.splice(i,1);
        impact(s.target,s.side,s.special,s.offset!==0);
      }
    }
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
    if (!frame || lighter() || still() || root.dataset.touches==='off' || e.pointerType!=='mouse') return;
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
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(hoverTimer);
    if (!active() || hovering) stopClip();
    root.classList.toggle('battle-paused',paused);
    toggle.classList.toggle('paused',paused);
    toggle.title = paused ? 'Play battle' : 'Pause battle';
    toggle.setAttribute('aria-label',toggle.title);
    if (!active()) return;
    if (!guns.length) layout();
    toggle.parentElement.hidden = false;
    if (!paused){
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  toggle.addEventListener('click', () => { paused = !paused; sync(); });
  new MutationObserver(() => {
    if (limited !== still()){
      limited = still();
      paused = limited;
    }
    sync();
  }).observe(root,{attributes:true,attributeFilter:['data-world','data-motion','data-fx','data-touches']});
  new ResizeObserver(() => { if (guns.length) layout(); }).observe(lane);
  document.addEventListener('visibilitychange',sync);
  sync();
})();
