import { rules, towers, aimShot, aimAngle, angleDelta, turnToward, clampPoint,
  dropCancels, applyCaptureHit, capturePopScale } from './battle-game.js';
import { effects } from './battle-fx.js';

const rad=Math.PI/180;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const names={gold:'Pip',rose:'Faye',neutral:'Neutral'};
const teams={gold:'sun-team',rose:'rose-team',neutral:'free-team'};
const sides=['gold','rose'];
// A short skirmish. Preserve relative damage and healing, shorten the time to a flip.
const threshold=g=>rules.threshold/(g.side==='neutral'?4:2);
const manualMs=12000;

export function startBattle(lane){
  const root=document.documentElement, meter=document.querySelector('.territory');
  const lines=lane.querySelector('svg'), reticle=lines.querySelector('circle');
  const status=document.querySelector('.battle-status'), result=document.querySelector('.battle-result');
  const fx=effects(lane), guns=[], shots=[], moods={};
  const bounds={x:0,y:0,w:0,h:0};
  let scale, time=0, nextRound=0, selected=null, drag=null;
  let running=false, frame=0, last=0, still, lite;

  function score(){
    for(const side of sides){
      const count=guns.filter(g=>g.side===side).length;
      document.getElementById(side+'-count').textContent=count;
      meter.style.setProperty('--'+side+'-share',100*count/guns.length+'%');
    }
  }
  function cheer(side){
    const face=document.querySelector('.battle-score .'+teams[side]+' img');
    const src='images/cannon/'+names[side].toLowerCase();
    face.src=src+'-happy.svg';
    clearTimeout(moods[side]);
    moods[side]=setTimeout(()=>{ face.src=src+'-neutral.svg'; },1800);
  }
  function own(g,side){
    Object.assign(g,{side,attacker:null,progress:0,target:null,manual:0,delay:rules.kickoff,flip:time,kick:0});
    const el=g.button;
    el.className='turret '+teams[side];
    el.innerHTML=towers[g.kind][side]+'<span class="reload"><i></i></span>';
    const svg=el.firstElementChild;
    svg.classList.add('turret-base');
    svg.setAttribute('focusable','false');
    svg.insertAdjacentHTML('beforeend','<circle class="capture-ring" r="39" pathLength="100" transform="rotate(-90)"/>');
    g.barrels=svg.querySelectorAll('.tw-aim');
    g.transform=null;
    g.fill=el.querySelector('i');
    g.art=svg;
    el.style.setProperty('--progress',0);
    const weapon=g.kind==='machinegun'?'machine gun':'cannon';
    el.title=names[side]+' '+weapon+' '+(g.index+1)+(side==='neutral'?'':' · Drag to aim');
    el.setAttribute('aria-label',el.title);
    g.path.setAttribute('class',teams[side]);
  }
  function restart(){
    cancel();
    nextRound=0;
    result.hidden=true;
    shots.length=0;
    fx.clear();
    for(const g of guns){
      own(g,g.index<2?'gold':g.index>=guns.length-2?'rose':'neutral');
      g.flip=-Infinity;
      g.angle=g.side==='rose'?Math.PI:0;
      g.delay=350+Math.random()*650;
      g.alternate=false;
    }
    score();
    for(const g of guns) if(g.side!=='neutral') automatic(g);
  }
  function layout(){
    const w=lane.clientWidth,h=lane.clientHeight;
    if(!w || !h) return;
    scale=parseFloat(getComputedStyle(lane.querySelector('.battle-gauge')).width)/68;
    const oldW=bounds.w,oldH=bounds.h;
    bounds.w=w/scale; bounds.h=h/scale;
    lines.setAttribute('viewBox','0 0 '+bounds.w+' '+bounds.h);
    // Stagger the middle ranks so allies don't intercept every shot on a wide board.
    // Leave the central tower clear of the score even on a short screen.
    const middle=Math.max(53,(55+scale*44)*100/h);
    const places=w<=600
      ? [[9,69],[27,51],[50,68],[73,51],[91,69]]
      : [[6,65],[19,33],[34,72],[50,middle],[66,72],[81,33],[94,65]];
    const reset=places.length!==guns.length;
    if(reset){
      cancel();
      for(const g of guns){ g.path.remove(); g.button.remove(); }
      guns.length=0;
      places.forEach((_,index)=>{
        const path=document.createElementNS(lines.namespaceURI,'path');
        lines.prepend(path);
        const button=document.createElement('button');
        button.type='button';
        button.setAttribute('aria-describedby','battle-help');
        lane.append(button);
        const kind=index===1 || index===places.length-2?'machinegun':'normal';
        const g={index,path,button,kind,id:String(index)};
        guns.push(g);
        controls(g);
      });
    }else{
      const sx=bounds.w/oldW, sy=bounds.h/oldH;
      for(const g of guns) if(g.target && !g.target.button){
        g.target.x*=sx; g.target.y*=sy;
      }
      for(const {ball} of shots){
        ball.x*=sx; ball.y*=sy;
        const k=Math.hypot(ball.vx,ball.vy)/Math.hypot(ball.vx*sx,ball.vy*sy);
        ball.vx*=sx*k; ball.vy*=sy*k;
      }
    }
    guns.forEach((g,i)=>{
      const [left,top]=places[i];
      g.x=left*bounds.w/100;
      g.y=top*bounds.h/100;
      g.button.style.left=left+'%'; g.button.style.top=top+'%';
    });
    fx.resize(bounds.w,bounds.h,scale);
    if(reset) restart();
    draw();
  }

  // Only take over gestures that start on a cannon. Leave the lane swipeable.
  function cancel(){
    const prior=drag;
    drag=null;
    if(prior && prior.g.button.hasPointerCapture(prior.id)) prior.g.button.releasePointerCapture(prior.id);
    selected=null;
    status.textContent='';
  }
  function pick(g){
    selected=g;
    status.textContent=names[g.side]+' '+(g.index+1)+' selected. Choose a target or press Escape.';
  }
  function order(g,to){
    cancel();
    if(!to || dropCancels(to,g) || g.side==='neutral' || nextRound) return;
    g.target=to;
    g.manual=time+manualMs;
    g.orderedSide=to.side;
    status.textContent=names[g.side]+' '+(g.index+1)+' aiming at '+(to.button?'tower '+(to.index+1):'the board')+'.';
  }
  function tap(g){
    if(selected) order(selected,g);
    else if(g.side!=='neutral') pick(g);
    draw();
  }
  function targetAt(e){
    const box=lane.getBoundingClientRect();
    const x=(e.clientX-box.left)*bounds.w/box.width, y=(e.clientY-box.top)*bounds.h/box.height;
    const p={x,y}, reach=Math.max(40,(e.pointerType==='touch'?24:16)/scale);
    let hit=null, best=reach;
    for(const g of guns){
      const d=distance(g,p);
      if(d<best){ hit=g; best=d; }
    }
    return hit || clampPoint(x,y,bounds,rules.shot);
  }
  function controls(g){
    const el=g.button;
    el.addEventListener('pointerdown',e=>{
      if(drag || nextRound || !e.isPrimary || e.button!==0 || (g.side==='neutral' && !selected)) return;
      el.setPointerCapture(e.pointerId);
      drag={g,id:e.pointerId,x:e.clientX,y:e.clientY};
    });
    function move(e){
      if(drag?.g!==g || drag.id!==e.pointerId || g.side==='neutral') return;
      if(!drag.to && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6) return;
      if(!drag.to) pick(g);
      drag.to=targetAt(e);
      if(!running) draw();
    }
    el.addEventListener('pointermove',move);
    el.addEventListener('pointerup',e=>{
      if(drag?.g!==g || drag.id!==e.pointerId) return;
      move(e);
      const to=drag.to;
      drag=null;
      if(to){ order(g,to); draw(); }
      else tap(g);
    });
    el.addEventListener('lostpointercapture',e=>{
      if(drag?.g===g && drag.id===e.pointerId){ cancel(); draw(); }
    });
    // Pointer gestures finish on pointerup. Keyboard and assistive clicks have no pointer.
    el.addEventListener('click',e=>{
      if(!e.detail && !nextRound && !drag) tap(g);
    });
  }
  lane.addEventListener('click',e=>{
    if(!selected || drag || e.target.closest('.turret')) return;
    order(selected,targetAt(e));
    draw();
  });
  lane.addEventListener('keydown',e=>{
    if(e.key==='Escape'){ cancel(); draw(); }
  });

  function automatic(g){
    g.manual=0;
    const choices=guns.filter(t=>t.side!==g.side);
    choices.sort((a,b)=>distance(g,a)-distance(g,b));
    // Vary the bots' focus so both sides don't shoot the same neutral forever.
    g.target=choices[Math.random()<.23 && choices.length>1?1:0];
    g.rethink=time+1900+Math.random()*2900;
  }
  function fire(g,spec){
    const a=g.angle+(Math.random()*2-1)*spec.spreadDeg*rad;
    const to={x:g.x+Math.cos(a),y:g.y+Math.sin(a)};
    const ball=aimShot(g,to,rules.spawn,spec.speed,g.id);
    const offset=g.kind==='machinegun'?(g.alternate?-1:1)*rules.offset:0;
    g.alternate=!g.alternate;
    shots.push({ball,kind:g.kind,side:g.side,offset});
    g.delay=spec.fireMs;
    g.kick=time+(offset?70:110);
    fx.fire(g,offset);
  }
  function hit(g,s){
    const previous=g.side;
    const {state,flipped,reduced}=applyCaptureHit(g,s.side,threshold(g),rules[s.kind].damage);
    if(reduced && previous===s.side) fx.heal(g);
    else fx.hit(s);
    if(!flipped){
      g.progress=state.progress; g.attacker=state.attacker;
      if(g.attacker) g.button.style.setProperty('--challenger','var(--'+g.attacker+')');
      g.button.style.setProperty('--progress',100*g.progress/threshold(g));
      return;
    }
    if(selected===g || drag?.g===g) cancel();
    own(g,state.side);
    fx.capture(g,previous);
    score();
    if(!still) cheer(g.side);
    if(guns.every(t=>t.side===g.side)){
      nextRound=time+2800;
      cancel();
      result.hidden=false;
      result.textContent=names[g.side]+' wins!';
      shots.length=0;
    }
  }
  function update(dt){
    time+=dt;
    fx.step(dt);
    if(nextRound){
      if(time>=nextRound) restart();
      return;
    }
    for(const g of guns){
      if(g.side==='neutral') continue;
      const spec=rules[g.kind];
      g.delay=Math.max(0,g.delay-dt);
      if(drag?.g===g && drag.to) continue;
      if(g.manual && (time>=g.manual || g.target.side!==g.orderedSide)) g.manual=0;
      if(!g.manual && (!g.target || g.target.side===g.side || time>=g.rethink)) automatic(g);
      if(!g.target) continue;
      const a=aimAngle(g,g.target);
      g.angle=turnToward(g.angle,a,spec.turn*rad*dt/1000);
      if(!g.delay && Math.abs(angleDelta(g.angle,a))<=rules.tolerance*rad) fire(g,spec);
    }
    // No walls on the strip. Test every tower along the path, including allies.
    for(let i=shots.length-1;i>=0;i--){
      const s=shots[i], b=s.ball, spec=rules[s.kind];
      const steps=Math.ceil(spec.speed*dt/8000);
      for(let j=0;j<steps;j++){
        const secs=dt/(steps*1000);
        b.x+=b.vx*secs; b.y+=b.vy*secs;
        b.travelled+=spec.speed*secs;
        const touched=guns.find(g=>g.id!==b.ownerId && distance(b,g)<=rules.radius+rules.shot);
        if(touched || b.travelled>=spec.range || b.x<0 || b.y<0 || b.x>bounds.w || b.y>bounds.h){
          shots.splice(i,1);
          if(touched) hit(touched,s);
          if(nextRound) return;
          break;
        }
      }
    }
  }

  function draw(){
    const preview=drag?.to;
    const focus=preview || selected?.target;
    for(const g of guns){
      const active=selected===g, target=active && preview?preview:g.target;
      const marked=active || g.manual>time;
      const a=active && preview && target!==g?aimAngle(g,target):g.angle;
      const kick=still?0:Math.max(0,g.kick-time)/22;
      const transform='rotate('+ (a/rad) +') translate('+(-kick)+' 0)';
      if(g.transform!==transform){
        g.barrels.forEach(part=>part.setAttribute('transform',transform));
        g.transform=transform;
      }
      g.art.style.scale=still?'1':capturePopScale(time-g.flip);
      g.fill.style.transform='scaleX('+Math.max(0,1-g.delay/rules[g.kind].fireMs)+')';
      g.button.classList.toggle('selected',active);
      g.button.classList.toggle('targeted',focus===g && !active);
      g.button.classList.toggle('ordered',!!g.manual);
      if(g.button.getAttribute('aria-pressed')!==String(active)) g.button.setAttribute('aria-pressed',String(active));
      g.path.classList.toggle('manual',marked);
      const line=target && target!==g && !nextRound?'M'+g.x+' '+g.y+' L'+target.x+' '+target.y:'';
      if(g.line!==line){
        g.path.setAttribute('d',line);
        g.line=line;
      }
    }
    reticle.style.display=focus && focus!==selected?'':'none';
    if(focus){
      reticle.setAttribute('cx',focus.x);
      reticle.setAttribute('cy',focus.y);
      reticle.setAttribute('r',focus.button?46:12);
    }
    fx.draw(guns,shots,time);
  }
  function tick(now){
    frame=requestAnimationFrame(tick);
    if(now-last<(lite?32:15)) return;
    update(Math.min(80,now-last));
    last=now;
    draw();
  }
  function sync(active,paused){
    cancelAnimationFrame(frame);
    running=active && !paused;
    still=root.dataset.motion==='reduce' || root.dataset.fx==='off';
    lite=root.dataset.fx!=='full';
    if(!active || paused) cancel();
    const config=[root.dataset.theme,root.dataset.fx,still].join('/');
    if(config!==quality){ fx.quality(); quality=config; }
    if(!active) return;
    if(!guns.length) layout();
    draw();
    if(running){
      last=performance.now();
      frame=requestAnimationFrame(tick);
    }
  }
  let quality;
  new ResizeObserver(()=>{ if(guns.length) layout(); }).observe(lane);
  return {sync};
}
