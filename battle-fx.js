import { rules, colours, LIGHT, GLOW, PATCH_FALLOFF, overlayAt, gatherLights, patchFor,
  ParticlePool, FADE_LATE, CAPTURE_BURST, decayLook, bakeFxTextures, FX_TEX, TEX,
  HALO_TEX, TRAIL_TEX } from './battle-game.js';

const R = rules.radius, TAU = 2*Math.PI;
const warm = 0xfff4d2, white = 0xffffff, neutral = 0xc4ab8c;
const colour = side => colours[side];
const hex = n => '#'+n.toString(16).padStart(6,'0');
const {spark:SPARK, glow:GLOWING, ring:RING, chip:CHIP, smoke:SMOKE, plus:PLUS}=TEX;

// The game paints white textures on small canvases. Keep the ones used here
// and tint each once, the first time either team needs it.
function textures(){
  const base=new Map(), tinted=new Map();
  const used=[SPARK,GLOWING,RING,CHIP,SMOKE,PLUS].map(i=>FX_TEX[i]).concat(HALO_TEX,TRAIL_TEX);
  bakeFxTextures({
    exists:key=>!used.includes(key),
    createCanvas(key,w,h){
      const canvas=document.createElement('canvas');
      canvas.width=w; canvas.height=h;
      base.set(key,canvas);
      return {context:canvas.getContext('2d'),refresh(){}};
    }
  });
  return (name,tint)=>{
    const key=name+'/'+tint;
    if(!tinted.has(key)){
      const original=base.get(name), tile=original.cloneNode();
      const ctx=tile.getContext('2d');
      ctx.drawImage(original,0,0);
      ctx.globalCompositeOperation='source-in';
      ctx.fillStyle=hex(tint);
      ctx.fillRect(0,0,tile.width,tile.height);
      tinted.set(key,tile);
    }
    return tinted.get(key);
  };
}

// Bake a small copy of the battle's ambient grade once. Lights erase the
// darkness, tint the floor, then add their smaller, brighter cores.
function ambientGrade(){
  const c = document.createElement('canvas');
  c.width=96; c.height=32;
  const ctx=c.getContext('2d');
  const pixels=ctx.createImageData(c.width,c.height);
  for(let y=0;y<c.height;y++) for(let x=0;x<c.width;x++){
    const {rgb,a}=overlayAt(x/(c.width-1),y/(c.height-1));
    pixels.data.set([...rgb,a*255],(y*c.width+x)*4);
  }
  ctx.putImageData(pixels,0,0);
  return c;
}

export function effects(lane){
  const floor=lane.querySelector('.battle-lights').getContext('2d');
  const ink=lane.querySelector('.battle-action').getContext('2d');
  const grade=ambientGrade(), pool=new ParticlePool(240), texture=textures();
  const flashes=[], lights=[], stamps=new Map();
  let full, moving, dark, width, height;

  function quality(){
    const {fx,motion,theme}=document.documentElement.dataset;
    dark=theme==='dark' || (!theme && matchMedia('(prefers-color-scheme: dark)').matches);
    moving=fx!=='off' && motion!=='reduce';
    full=moving && fx==='full';
    clear();
  }
  function clear(){
    pool.clear();
    flashes.length=0;
  }
  function resize(w,h,scale){
    width=w; height=h;
    const dpr=Math.min(devicePixelRatio,2);
    for(const ctx of [floor,ink]){
      const ratio=ctx===floor ? 1/LIGHT.sharpScale : scale*dpr;
      ctx.canvas.width=Math.ceil(w*ratio);
      ctx.canvas.height=Math.ceil(h*ratio);
      ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/h,0,0);
    }
    clear();
  }

  // Cache tinted falloff stamps. No full-size gradients or DOM nodes per frame.
  function spot(ctx,x,y,r,tint,opacity,stops=LIGHT.falloff){
    if(opacity<.004) return;
    const key=stops===PATCH_FALLOFF ? 'patch' : tint;
    let stamp=stamps.get(key);
    if(!stamp){
      stamp=document.createElement('canvas');
      stamp.width=stamp.height=96;
      const brush=stamp.getContext('2d'), g=brush.createRadialGradient(48,48,0,48,48,48);
      for(const [offset,a] of stops) g.addColorStop(offset,hex(tint)+Math.round(a*255).toString(16).padStart(2,'0'));
      brush.fillStyle=g;
      brush.fillRect(0,0,96,96);
      stamps.set(key,stamp);
    }
    ctx.globalAlpha=Math.min(1,opacity);
    ctx.drawImage(stamp,x-r,y-r,r*2,r*2);
  }
  function illuminate(guns,shots,time){
    floor.clearRect(0,0,width,height);
    if(!moving) return;
    floor.save();
    if(full){
      gatherLights(guns,shots,flashes,colour,neutral,time,lights);
      if(dark){
        floor.drawImage(grade,0,0,width,height);
        floor.globalCompositeOperation='destination-out';
        for(const l of lights) spot(floor,l.x,l.y,l.r,0,l.a);
        floor.globalCompositeOperation='source-over';
      }
      for(const l of lights) spot(floor,l.x,l.y,l.r*.9,l.colour,Math.min(1,l.a)*LIGHT.tint*(dark?1:.56));
      if(dark){
        for(const g of guns) spot(floor,g.x,g.y,LIGHT.patch.r,0,LIGHT.patch.a*patchFor(colour(g.side)),PATCH_FALLOFF);
        floor.globalCompositeOperation='lighter';
        for(const l of lights) spot(floor,l.x,l.y,l.r*GLOW.size,l.colour,l.a*GLOW.k*(l.g??(l.sh?1:GLOW.small)));
      }
    }
    for(const g of guns){
      const free=g.side==='neutral', tint=free?neutral:colour(g.side);
      const breath=full ? Math.sin(time/600+g.index) : 0;
      const swell=Math.sin(Math.PI*Math.min(1,(time-g.flip)/520));
      const size=R*5*(1+.45*swell);
      floor.save();
      floor.translate(g.x,g.y);
      floor.globalAlpha=Math.min(1,.5+.1*breath+.35*swell);
      floor.drawImage(texture(FX_TEX[GLOWING],tint),-size/2,-size/2,size,size);
      if(full){
        floor.rotate(time/4200+g.index);
        floor.globalAlpha=(free ? .22 : .3)+.07*breath+.3*swell;
        floor.drawImage(texture(HALO_TEX,tint),-size*.525,-size*.525,size*1.05,size*1.05);
      }
      floor.restore();
    }
    floor.restore();
  }

  function flash(x,y,tint,r0,r1,a,ms,sh=false){
    if(full) flashes.push({x,y,colour:tint,r0,r1,a,ms,left:ms,sh});
  }
  function glow(x,y,size0,size1,alpha,tint,lifeMs,tex=GLOWING){
    if(moving) pool.spawn({x,y,size0,size1,alpha,tint,lifeMs,tex});
  }
  // The two weapons use Cannon Capture's distinct flash radii and timings.
  function fire(g,offset){
    if(!moving) return;
    const mg=g.kind==='machinegun', tint=colour(g.side), a=g.angle;
    const tip=rules[g.kind].tip+(mg?3:4);
    const x=g.x+Math.cos(a)*tip-Math.sin(a)*offset, y=g.y+Math.sin(a)*tip+Math.cos(a)*offset;
    flash(x,y,tint,mg?70:150,mg?110:250,mg ? .3 : 1,mg?80:150,!mg);
    glow(x,y,mg?16:24,mg?26:36,.95,warm,mg?60:95);
    glow(x,y,mg?26:40,mg?34:54,.45,tint,mg?80:130);
    if(full && (!mg || Math.random()<.25)){
      for(let i=0;i<(mg?1:2);i++){
        const speed=30+Math.random()*30, dir=a+(Math.random()-.5)*.8;
        pool.spawn({x,y,vx:Math.cos(dir)*speed,vy:Math.sin(dir)*speed-6,drag:.25,
          lifeMs:520+Math.random()*260,size0:mg?10:14,size1:mg?22:32,alpha:.32,tint:0x8c7b6b,tex:SMOKE});
      }
    }
  }
  function hit({ball:{x,y},kind,side}){
    if(!moving) return;
    const mg=kind==='machinegun', tint=colour(side);
    flash(x,y,tint,mg?50:90,mg?80:160,mg ? .425 : .85,mg?100:170);
    glow(x,y,mg?14:22,mg?26:42,.8,tint,mg?110:160);
    glow(x,y,mg?6:10,mg?10:16,.9,white,80);
    for(let i=0;i<(full?(mg?2:4):1);i++){
      const a=Math.random()*TAU, speed=150+Math.random()*110, size=mg?12:18;
      pool.spawn({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,drag:.02,lifeMs:160+Math.random()*120,
        size0:size,size1:size*.5,alpha:.95,tint:i%3===2?white:tint,tex:SPARK,stretch:1.4});
    }
  }
  function heal({x,y,side}){
    if(!moving) return;
    for(let i=0;i<(full?3:1);i++){
      pool.spawn({x:x+(Math.random()-.5)*R*2,y:y-R*.5,vy:-65-Math.random()*40,
        lifeMs:560,size0:14,size1:10,alpha:1,tint:i?colour(side):white,tex:PLUS,fade:FADE_LATE});
    }
  }
  function capture({x,y,side},previous){
    if(!moving) return;
    const tint=colour(side), old=previous==='neutral'?neutral:colour(previous);
    flash(x,y,tint,R*4,R*22,1.5,750,true);
    flash(x,y,tint,R*7,R*8.5,.65,3000);
    glow(x,y,R*2.6,R*4.6,.38,tint,320);
    glow(x,y,R*1.1,R*1.6,.55,white,110);
    glow(x,y,R*1.1,R*3.4,1,white,210,RING);
    glow(x,y,R*1.5,R*7.5,.95,tint,560,RING);
    function burst(count,r,speed,variation,particle){
      const turn=Math.random()*Math.PI;
      for(let i=0;i<count;i++){
        const a=turn+i/count*TAU, dx=Math.cos(a),dy=Math.sin(a),v=speed+Math.random()*variation;
        pool.spawn({x:x+dx*r,y:y+dy*r,vx:v*dx,vy:v*dy,...particle(i)});
      }
    }
    if(full){
      burst(CAPTURE_BURST.streaks,R*1.1,430,110,()=>({drag:.06,lifeMs:200+Math.random()*60,
        size0:30,size1:12,alpha:1,tint:white,tex:SPARK,stretch:4}));
      burst(CAPTURE_BURST.shards,R*.9,150,150,()=>({drag:.07,lifeMs:560+Math.random()*240,
        size0:15+Math.random()*6,size1:9,alpha:1,tint:old,tex:CHIP,rot:Math.random()*TAU,
        spin:(Math.random()-.5)*16,fade:FADE_LATE}));
    }
    burst(full?16:6,R,140,150,i=>({drag:.04,lifeMs:420+Math.random()*240,
      size0:18,size1:8,alpha:.95,tint:i%4===0?white:tint,tex:SPARK,stretch:1.6}));
  }
  function step(dt){
    pool.step(dt);
    for(let i=flashes.length-1;i>=0;i--) if((flashes[i].left-=dt)<=0) flashes.splice(i,1);
  }
  function projectile({kind,side,ball:b,offset}){
    const spec=rules[kind], mg=kind==='machinegun', tint=colour(side);
    const past=rules.spawn+b.travelled-spec.tip;
    if(past<(mg?0:-rules.shot)) return;
    const {a,k}=decayLook(b.travelled/spec.range);
    ink.save();
    ink.translate(b.x,b.y);
    ink.rotate(Math.atan2(b.vy,b.vx));
    ink.translate(0,offset*Math.max(0,1-b.travelled/90));
    ink.scale(k,k);
    if(moving){
      const tail=Math.min(mg?24:68,past);
      if(tail>0){
        ink.globalAlpha=a*.8;
        ink.drawImage(texture(TRAIL_TEX,tint),-tail,mg?-2:-4,tail,mg?4:8);
      }
      spot(ink,0,0,mg?10:22,tint,a*(mg ? .4 : .75));
    }
    ink.globalAlpha=a;
    ink.beginPath(); ink.ellipse(0,0,mg?7:rules.shot,mg?3.3:rules.shot,0,0,TAU);
    ink.fillStyle=hex(tint); ink.fill();
    ink.strokeStyle=dark?hex(warm):'#573225'; ink.lineWidth=1.6; ink.stroke();
    ink.restore();
  }
  function draw(guns,shots,time){
    illuminate(guns,shots,time);
    ink.clearRect(0,0,width,height);
    shots.forEach(projectile);
    for(let i=0;i<pool.capacity;i++){
      if(!pool.alive[i]) continue;
      const tex=pool.tex[i], size=pool.size(i), tint=pool.tint[i], a=pool.opacity(i);
      ink.save();
      ink.translate(pool.x[i],pool.y[i]);
      if(dark && tex!==CHIP && tex!==SMOKE) ink.globalCompositeOperation='lighter';
      ink.globalAlpha=a;
      const sprite=texture(FX_TEX[tex],tint);
      const w=size*(pool.stretch[i] || 1), h=size*sprite.height/sprite.width;
      ink.rotate(pool.stretch[i]?Math.atan2(pool.vy[i],pool.vx[i]):pool.rot[i]);
      ink.drawImage(sprite,-w/2,-h/2,w,h);
      ink.restore();
    }
  }
  return {quality,clear,resize,fire,hit,heal,capture,step,draw};
}
