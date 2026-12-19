/* Home page: the worlds carousel, the camera pan, clouds, the time hello and the clock sky.
   Loaded at the end of index.html, before the deferred shared scripts run. */
(function(){
  var root=document.documentElement,track=document.getElementById('world-track');
  if(!track)return;
  var slides=[].slice.call(track.querySelectorAll('.world')),n=slides.length,
      thumbs=[].slice.call(document.querySelectorAll('.wt')),strip=document.querySelector('.w-thumbs'),
      live=document.getElementById('w-live'),cur=-1,swiped=0;
  function smooth(){return root.getAttribute('data-motion')==='reduce'?'auto':'smooth'}
  function nameOf(i){return slides[i].getAttribute('data-name')}
  /* Each thumbnail sits at -1 (previous), 0 (current) or 1 (next); the rest wait off to the side. */
  function place(dir){
    thumbs.forEach(function(t,i){
      var d=((i-cur)%n+n)%n;if(d>n/2)d-=n;
      var hidden=Math.abs(d)>1,wasHidden=t._d===undefined||Math.abs(t._d)>1,x=d;
      if(hidden)x=wasHidden?(t._x===undefined?2:t._x):(dir>0?-2:2);
      else if(wasHidden&&dir){t.style.transition='none';t.style.setProperty('--x',dir>0?2:-2);t.offsetWidth;t.style.transition=''}
      t._d=d;t._x=x;t.style.setProperty('--x',x);
      t.classList.toggle('is-hidden',hidden);t.classList.toggle('is-prev',d===-1);t.classList.toggle('is-next',d===1);
      if(d===0){t.setAttribute('aria-current','true');t.setAttribute('aria-label','Current world: '+nameOf(i))}
      else{t.removeAttribute('aria-current');t.setAttribute('aria-label',hidden?nameOf(i):(d<0?'Previous':'Next')+' world: '+nameOf(i))}
      if(hidden){t.setAttribute('tabindex','-1');t.setAttribute('aria-hidden','true')}
      else{t.removeAttribute('tabindex');t.removeAttribute('aria-hidden')}
    });
  }
  function show(i,dir){
    if(i===cur)return;var was=cur;cur=i;
    if(dir===undefined)dir=was<0?0:(i>was?1:-1);
    root.setAttribute('data-world',slides[i].getAttribute('data-world'));
    if(live&&was>=0)live.textContent=nameOf(i);
    place(dir);
  }
  function go(i,dir,how){
    i=(i+n)%n;
    track.scrollTo({left:slides[i].offsetLeft,behavior:how||smooth()});
    show(i,dir);
  }
  thumbs.forEach(function(t,i){t.addEventListener('click',function(e){
    if(i===cur||Date.now()-swiped<350)return;
    /* A short screen may need to scroll down to reach the strip. Start the new scene at the top. */
    if(window.scrollY>0 && e.detail)window.scrollTo({top:0,behavior:smooth()});
    var d=((i-cur)%n+n)%n;go(i,d>n/2?-1:1);
  })});
  track.closest('.worlds').addEventListener('keydown',function(e){
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowRight'){e.preventDefault();go(cur+1,1)}
    else if(e.key==='ArrowLeft'){e.preventDefault();go(cur-1,-1)}
  });
  /* Swiping the thumbnail strip moves one world, like swiping the page */
  var sx=null;
  strip.addEventListener('pointerdown',function(e){sx=e.clientX},{passive:true});
  strip.addEventListener('pointerup',function(e){
    if(sx===null)return;var dx=e.clientX-sx;sx=null;
    if(Math.abs(dx)>40){swiped=Date.now();go(dx<0?cur+1:cur-1,dx<0?1:-1)}
  });
  strip.addEventListener('pointercancel',function(){sx=null});
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)show(slides.indexOf(e.target))})},{root:track,threshold:.6});
    slides.forEach(function(s){io.observe(s)});
  }else{
    track.addEventListener('scroll',function(){show(Math.round(track.scrollLeft/track.clientWidth))},{passive:true});
  }
  var start=0;
  slides.forEach(function(s,j){if(location.hash==='#'+s.id)start=j});
  if(start)go(start,0,'auto');else show(0,0);
})();
/* Camera: the landscape layers move at different speeds (parallax). Far hills barely move,
   the forest moves more, and the blurred trunks up front move most. Three things pan it:
   a short glide when the page opens, swiping away from the Sleepy cat world, and (on computers
   with full effects) a gentle sway with the mouse. It only runs while something is moving. */
(function(){
  var root=document.documentElement,track=document.getElementById('world-track');
  var layers=[].slice.call(document.querySelectorAll('.clouds2 [data-depth],.land [data-depth],.fore [data-depth]'));
  if(!track||!layers.length)return;
  var depth=layers.map(function(l){return parseFloat(l.getAttribute('data-depth'))});
  var swipe=0,introX=0,introY=0,sway=0,swayTo=0,raf=0,t0=0,DUR=2600,FROM_X=-.65,FROM_Y=1;
  function still(){return root.getAttribute('data-motion')==='reduce'||root.getAttribute('data-fx')==='off'}
  function ease(t){return 1-Math.pow(1-t,3)}
  function unit(){return Math.min(70,innerWidth*0.06)}
  function draw(x,y){
    for(var i=0;i<layers.length;i++){
      layers[i].style.transform=(x||y)?'translate3d('+(-x*depth[i]).toFixed(1)+'px,'+(y*depth[i]).toFixed(1)+'px,0)':'';
    }
  }
  function frame(now){
    raf=0;
    if(still()){draw(0,0);return}
    var busy=false;
    if(t0<0)t0=now;
    if(t0){var t=Math.min(1,(now-t0)/DUR),k=1-ease(t);introX=FROM_X*k;introY=FROM_Y*k;if(t<1)busy=true;else t0=0}
    sway+=(swayTo-sway)*0.06;
    if(Math.abs(swayTo-sway)>0.002)busy=true;else sway=swayTo;
    var u=unit();
    draw((swipe+introX+sway)*u,introY*u*0.35);
    if(busy)kick();
  }
  function kick(){if(!raf)raf=requestAnimationFrame(frame)}
  track.addEventListener('scroll',function(){swipe=Math.max(0,Math.min(1,track.scrollLeft/track.clientWidth))*1.4;kick()},{passive:true});
  if(!still()&&track.scrollLeft<4){t0=-1;introX=FROM_X;introY=FROM_Y;draw(introX*unit(),introY*unit()*0.35);kick()}
  if(window.matchMedia&&matchMedia('(hover:hover) and (pointer:fine)').matches){
    addEventListener('pointermove',function(e){
      if(root.getAttribute('data-fx')!=='full')return;
      swayTo=(e.clientX/innerWidth-.5)*0.6;kick();
    },{passive:true});
  }
  /* If the visitor changes motion or effects in Site settings, settle straight away */
  new MutationObserver(kick).observe(root,{attributes:true,attributeFilter:['data-motion','data-fx']});
})();
/* Two matching bands let the lights travel with the forest, independent of each glow. */
document.querySelectorAll('.ly-flies').forEach(function(layer){
  var band=document.createElement('div');
  band.className='fly-band';
  while(layer.firstChild)band.appendChild(layer.firstChild);
  layer.append(band,band.cloneNode(true));
});
/* Drift left from the cloud's original position, wrapping outside the viewport. */
(function(){
  [].forEach.call(document.querySelectorAll('.cl'),function(c){
    var w=c.offsetWidth,d=parseFloat(getComputedStyle(c).getPropertyValue('--d'))||200;
    if(!w)return;
    c.style.animationDelay=(-(innerWidth+40-c.offsetLeft)/(innerWidth+w+80)*d).toFixed(1)+'s';
  });
})();
/* A breeze passes from right to left. Each stem follows the same gust, with a
   little extra lag and spring at its tip. Animate local transforms only. */
(function(){
  var root=document.documentElement,vines=document.querySelectorAll('.vine');
  if(!vines.length||!root.animate)return;
  var timer,active=[];
  function between(a,b){return a+Math.random()*(b-a)}
  function bend(el,angle,delay,duration){
    var frames=[0,1,.54,.79,-.23,.1,0].map(function(amount,i){
      return {transform:'rotate('+(angle*amount)+'deg)',offset:[0,.28,.4,.51,.72,.88,1][i],easing:'ease-in-out'};
    });
    active.push(el.animate(frames,{delay:delay,duration:duration}));
  }
  /* A stronger gust sometimes carries a leaf away from each edge of the canopy. */
  function shedLeaves(power,crossing,duration){
    if(power<.6||innerWidth<=1000)return;
    document.querySelectorAll('.loose-leaf').forEach(function(leaf,i){
      var x=i?between(75,85):between(14,24),drift=between(90,160)*power;
      leaf.style.left=x+'%';
      active.push(leaf.animate([
        {transform:'translate(0,10px) rotate(20deg)',opacity:0},
        {transform:'translate(-20px,54px) rotate(-38deg)',opacity:.85,offset:.22},
        {transform:'translate(-'+drift*.7+'px,87px) rotate(-125deg) scaleY(.55)',opacity:.75,offset:.5},
        {transform:'translate(-'+drift*.88+'px,145px) rotate(-202deg)',opacity:.55,offset:.8},
        {transform:'translate(-'+drift+'px,200px) rotate(-254deg)',opacity:0}
      ],{duration:duration,delay:crossing*(1-x/100)+duration*.22,easing:'ease-out'}));
    });
  }
  function blow(){
    var power=between(.28,1),duration=between(3200,5200),crossing=between(600,1450);
    var full=root.dataset.fx==='full';
    active=[];
    vines.forEach(function(vine){
      if(!vine.offsetWidth)return;
      var delay=crossing*(1-vine.offsetLeft/innerWidth);
      var scale=parseFloat(vine.style.getPropertyValue('--size'));
      var angle=power*(full?18:13)*between(.9,1.12)/Math.sqrt(scale);
      bend(vine,angle,delay,duration);
      if(full)bend(vine.querySelector('.v-tip'),angle*.85,delay+160,duration);
    });
    if(full){
      shedLeaves(power,crossing,duration);
      document.querySelectorAll('.cl-ly,.bokeh,.bush,.crown').forEach(function(layer){
        var distance=power*parseFloat(layer.dataset.depth)*18;
        var delay=layer.classList.contains('b-left')||layer.classList.contains('c-left')?crossing:0;
        active.push(layer.animate([
          {translate:'0 0'},{translate:-distance+'px -3px',offset:.38},{translate:'0 0'}
        ],{delay:delay,duration:duration+600,easing:'ease-in-out'}));
      });
    }
    timer=setTimeout(blow,duration+crossing+between(1100,4300));
  }
  function sync(){
    clearTimeout(timer);
    active.forEach(function(animation){animation.cancel()});
    active=[];
    if(document.hidden||root.dataset.world!=='sleepy'||root.dataset.motion==='reduce'||root.dataset.fx==='off')return;
    timer=setTimeout(blow,between(500,1500));
  }
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-world','data-fx','data-motion']});
  document.addEventListener('visibilitychange',sync);
  sync();
})();
/* Time hello: "It's 9:41 pm, good evening!" from the visitor's own clock, in their usual
   12- or 24-hour style. It updates on the minute, and the sky follows the same clock (the hook
   in <head> and theme.js do that; the theme button then says "Clock"). Nothing leaves the
   device. Visitors can turn it off in Site settings ("Use my clock"): then the plain hello
   shows and the theme button goes back to System. */
(function(){
  var root=document.documentElement,el=document.querySelector('[data-greet]');
  if(!el)return;
  var tb=document.getElementById('theme-toggle');
  if(tb&&!tb.querySelector('.i-clock'))tb.insertAdjacentHTML('afterbegin','<svg class="i-clock" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>');
  /* While the clock is choosing the sky (data-sky="clock"): golden hour at dawn and dusk, and the
     moon and sun move with the time. The moon rises low on the left at 6 pm, is highest around
     midnight and sets low on the right at 6 am (by day it is below the hills). Its path stays
     above the hello, so it never sits behind text; on phones it keeps to the strip of sky above
     the cat. The dawn sun rises on the left, the dusk sun sinks on the right. */
  var moon=document.querySelector('.dreams .moon'),placed=false;
  function golden(d){
    d=d instanceof Date?d:new Date();
    var a=window.siteThemeAuto,t;try{t=localStorage.getItem('theme')}catch(e){}
    var clock=!!(a&&a.golden&&t!=='light'&&t!=='dark'&&a.pick()),g=clock?a.golden():null;
    if(clock)root.setAttribute('data-sky','clock');else root.removeAttribute('data-sky');
    if(g)root.setAttribute('data-golden',g);else root.removeAttribute('data-golden');
    if(clock)arc(d);
  }
  /* The moon's path is measured from the page, so it fits any screen: outside the content column it
     rises and sets low over the hills; over the column it stays above the cat. If there is no sky
     above the cat (short screens, phones), it passes behind the cat but still above the hello and
     buttons, so it never sits behind text. */
  function box(sel){
    var r=null;
    [].forEach.call(document.querySelectorAll(sel),function(e){
      var b=e.getBoundingClientRect();if(!b.width)return;
      r=r?{l:Math.min(r.l,b.left),t:Math.min(r.t,b.top),r:Math.max(r.r,b.right),b:Math.max(r.b,b.bottom)}:{l:b.left,t:b.top,r:b.right,b:b.bottom};
    });
    return r;
  }
  function arc(d){
    var W=innerWidth,H=innerHeight,land=Math.max(230,Math.min(480,H*.5)),
        mins=d.getHours()*60+d.getMinutes(),
        n=((mins-1080)%1440+1440)%1440/720,slide=document.getElementById('sleepy');
    if(moon&&slide&&n<=1){
      var r=moon.offsetWidth/2||30,pad=16,sy=scrollY,sl=slide.getBoundingClientRect().left,
          cat=box('.w-sleepy .mascot'),text=box('#hi,.w-intro,.w-sleepy .btn,.w-sleepy .ph,.w-hint'),strip=box('.w-thumbs'),
          parts=[cat,text,strip].filter(Boolean),
          L=Math.min.apply(null,parts.map(function(p){return p.l}))-sl-r-pad,
          R=Math.max.apply(null,parts.map(function(p){return p.r}))-sl+r+pad,
          minY=57+r*.7,low=H-land*.62,
          yc=(cat||text).t+sy-r-pad;
      if(yc<minY&&text)yc=Math.max(minY,text.t+sy-r-pad);
      yc=Math.min(yc,low);
      var top=Math.max(minY,Math.min(150,yc)),x0=W*.1,x4=W*.9,x=x0+(x4-x0)*n,y;
      if(L<=x0||R>=x4)y=yc+(top-yc)*Math.sin(Math.PI*n);
      else if(x<L)y=low+(yc-low)*Math.sin(Math.PI/2*(x-x0)/(L-x0));
      else if(x>R)y=low+(yc-low)*Math.sin(Math.PI/2*(x4-x)/(x4-R));
      else y=yc+(top-yc)*Math.sin(Math.PI*(x-L)/(R-L));
      root.style.setProperty('--moon-x',Math.round(x-r)+'px');
      root.style.setProperty('--moon-y',Math.round(y-r)+'px');
      if(!placed){placed=true;setTimeout(function(){root.setAttribute('data-moon-set','')},60)}
    }
    var g=root.getAttribute('data-golden'),p=(mins%60)/60,ridge=H-land*.64,c;
    if(g==='dawn'){c=ridge+45-120*p;root.style.setProperty('--sun-x',(26+4*p).toFixed(1)+'%')}
    else if(g==='dusk'){c=ridge-75+120*p;root.style.setProperty('--sun-x',(70+4*p).toFixed(1)+'%')}
    if(c!==undefined)root.style.setProperty('--sun-b',Math.round(H-c-85)+'px');
  }
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){golden()});
  addEventListener('load',function(){golden()});
  function sky(d){if(window.siteTheme&&window.siteTheme.refresh)window.siteTheme.refresh();golden(d)}
  new MutationObserver(function(){golden()}).observe(root,{attributes:true,attributeFilter:['data-theme']});
  var rz=0;addEventListener('resize',function(){clearTimeout(rz);rz=setTimeout(function(){golden()},150)});
  var KEY='greetClock',plain=el.innerHTML,timer=0;
  function on(){try{return localStorage.getItem(KEY)!=='0'}catch(e){return true}}
  function twelve(){try{var hc=new Intl.DateTimeFormat(undefined,{hour:'numeric'}).resolvedOptions().hourCycle;return hc?hc==='h12'||hc==='h11':/[ap]m/i.test(new Date().toLocaleTimeString())}catch(e){return true}}
  function pad(n){return(n<10?'0':'')+n}
  function render(){
    clearTimeout(timer);
    if(!on()){el.innerHTML=plain;root.removeAttribute('data-daypart');sky(new Date());return}
    var d=new Date(),h=d.getHours(),m=d.getMinutes(),
        part=h>=5&&h<12?'morning':h>=12&&h<18?'afternoon':h>=18&&h<23?'evening':'late',
        t=twelve()?((h%12)||12)+':'+pad(m)+'\u00a0'+(h<12?'am':'pm'):pad(h)+':'+pad(m),
        say={morning:'good morning!',afternoon:'good afternoon!',evening:'good evening!',late:'still up?'}[part];
    el.innerHTML='It\u2019s <time class="w-time" datetime="'+pad(h)+':'+pad(m)+'">'+t+'</time>, '+say;
    root.setAttribute('data-daypart',part);
    sky(d);
    timer=setTimeout(render,60000-d.getSeconds()*1000-d.getMilliseconds()+50);
  }
  render();
  document.addEventListener('visibilitychange',function(){if(!document.hidden)render()});
  /* The switch lives in Site settings, which settings.js builds once the page has loaded */
  document.addEventListener('DOMContentLoaded',function(){
    var panel=document.getElementById('site-settings');
    if(!panel)return;
    var foot=panel.querySelector('.sp-foot'),row=document.createElement('div'),hint=document.createElement('p');
    row.className='sp-row';
    row.innerHTML='<span class="sp-label" id="sp-gc-label">Use my clock</span><button type="button" class="switch sp-gc" role="switch" aria-labelledby="sp-gc-label" aria-describedby="sp-gc-hint"></button>';
    hint.className='sp-hint';hint.id='sp-gc-hint';
    hint.textContent='On the home page, the hello shows the time on your device and the sky follows it: day from 6 am, night from 6 pm, with golden light at dawn and dusk. Picking Light or Dark on the theme button keeps that look instead. Your time stays on your device.';
    panel.insertBefore(row,foot);panel.insertBefore(hint,foot);
    var sw=row.querySelector('.sp-gc');
    function sync(){sw.setAttribute('aria-checked',on()?'true':'false')}
    sw.addEventListener('click',function(){try{if(on())localStorage.setItem(KEY,'0');else localStorage.removeItem(KEY)}catch(e){}sync();render()});
    var reset=panel.querySelector('.sp-reset');
    if(reset)reset.addEventListener('click',function(e){try{localStorage.removeItem(KEY)}catch(e){}sync();render()});
    sync();
  });
})();
