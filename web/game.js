'use strict';
const elements=['FIRE','LIGHTNING','ICE','EARTH'];
const heroes={
  GRASS:['Lloyd','greenLloydi','lloyd',0x95ff44],FIRE:['Kai','kai','kai',0xff5911],
  LIGHTNING:['Jay','jay','jay',0x43b5ff],ICE:['Zane','zane','zane',0x92ffff],
  EARTH:['Cole','cole','cole',0xba7441],SENSEI:['Sensei Wu','senseiWu','senseiwu',0xf9f8ee],
  GOLD:['Golden Lloyd','goldenLloyd','gold',0xffd020]
};
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const saveKey='final-battle-v1';
let save={xp:0,stats:[0,0,0],kills:[0,0,0,0,0,0],items:0,time:0,best:0,stage:0,music:true,sounds:true};
try{Object.assign(save,JSON.parse(localStorage.getItem(saveKey)||'{}'))}catch{}
// Migrate the old on/off toggle without resetting progress.
setResolution(resolutionModes.includes(save.resolution)?save.resolution:(save.lowResolution?'Low':'Auto'));
delete save.lowResolution;
addEventListener('resize',resize);
// Retain ranks and the original point cost for already upgraded 1.0.2 saves.
save.grades??=[0,0,0];
save.spent??=save.stats.reduce((a,b)=>a+b,0);
function persist(){try{localStorage.setItem(saveKey,JSON.stringify(save))}catch{}}
function progress(){
  let xp=save.xp,level=1;
  while(xp>=level+9){xp-=level+9;level++}
  return {level,xp,next:level+9,points:Math.max(0,Math.min(level-1-save.spent,save.stats.reduce((n,v,i)=>n+(3-v)*5-save.grades[i],0)))};
}
function medal(j){return actors.levels[j].targets.filter(n=>save.kills[j]>=n).length}
function unlocked(j){return !j||medal(j-1)>0}
let mode='menu',selected=save.stage,run=null,toastEnd=0;
const pad=new Set();
let wantsJump=false,queuedAttack=false;
function toast(msg,seconds=1.5){
  const t=document.querySelector('#toast');
  if(t){t.textContent=msg;t.style.opacity=1;toastEnd=run.time+seconds}
}
function xp(n){
  const last=progress().level;
  save.xp+=n;
  if(progress().level>last){sfx('gui_level_up');toast('Level up!  +1 upgrade point')}
  if(run)run.pendingSave=true;else persist();
}
const hitWhite=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide});
function body(kind,x,y,hp){
  const figure=new Figure(kind);
  const boss=kind.startsWith('BOSS');
  const actor={kind,x,y,hp,boss,figure,face:1,vx:0,vy:0,ground:false,inv:0,stun:0,attack:0,combo:0,jumps:0,cool:0,wall:0,climb:0,freeze:0,spin:0,launch:0,landing:0,apex:y,step:0};
  figure.root.scale.setScalar(boss?1.25:1);
  return actor;
}
// Smooth the interval between fixed physics steps on variable-refresh screens.
function renderPoint(a,t){
  const smooth=a.prevX!==undefined&&Math.abs(a.prevX-a.x)<1&&Math.abs(a.prevY-a.y)<1;
  a.rx=smooth?a.prevX+(a.x-a.prevX)*t:a.x;
  a.ry=smooth?a.prevY+(a.y-a.prevY)*t:a.y;
}
function animate(a,dt,t=1){
  renderPoint(a,t);
  const fig=a.figure,root=fig.root;
  root.position.set(a.rx,a.ry+.03,a===run.p?-.12:.12);
  root.rotation.y=a.face*Math.PI/2;
  root.visible=a.spin>0||a.inv<=0||Math.floor(a.inv*14)%3!==1;
  let motion='idle';
  if(a.spin>0)motion='spin';
  else if(a.attack>0)motion=a.move;
  else if(a.wall)motion='wall_cling';
  else if(!a.ground)motion=a.launch>0?'jump_launch':a.vy>0?'jump_up':a.vy<-19?'falling':'jump_down';
  else if(a.landing>0)motion=a.landingMove;
  else if(Math.abs(a.vx)>.2)motion=a===run.p?'run':a.boss?'villain_run':'enemyRun';
  if(motion==='run'){
    a.step-=dt;
    if(a.step<=0){sfx('pl_footstep_0'+(1+Math.floor(Math.random()*4)));a.step=.22}
  }
  fig.play(motion);
  if(a.flash>0||fig.lit){
    fig.lit=a.flash>0;
    root.traverse(part=>{
      if(!part.isMesh)return;
      part.basePaint??=part.material;part.material=fig.lit?hitWhite:part.basePaint;
    });
  }
  const step=a.freeze>0?0:dt*(motion==='run'?1.3:1);
  if(a.attack>0||a.spin>0||fig.samples?.length)bladeTrail(a,step);
  else fig.mixer.update(step);
}
function change(kind){
  const a=run.p;
  if(a.kind===kind)return;
  a.figure.remove();a.figure=new Figure(kind);a.kind=kind;
  a.spin=motions.spin.duration;a.vy=13.5;a.ground=false;a.stun=0;a.cool=0;
  a.attack=0;a.inv=.55;
  run.special=kind==='SENSEI'||kind==='GOLD'?15:0;
  setShield(a);
  shieldAudio(kind==='SENSEI');puff(a.x,a.y+1);
  burst(a.x,a.y+1,heroes[kind][3],28);hud();
}
function spawnItem(i,kind){
  let [x,y]=kind==='GOLD'?run.stage.BellSpawner[0]:run.stage.ElementSpawner[i];
  let obj;
  if(kind==='GOLD'){
    const bell=actors.bell;
    const enamel=paint(bell.mat);
    enamel.emissiveMap=enamel.map;enamel.emissive.setRGB(.79,.75,.15);
    obj=new T.Mesh(shape(bell.mesh),enamel);obj.scale.fromArray(bell.s);
    world.add(obj);
  }else{obj=orb(kind);puff(x,y)}
  const item={obj,kind,i,x,y,born:run.time,phase:Math.random()*Math.PI*2};
  floatItem(item);run.items.push(item);
}
function collect(item){
  const g=run;
  const first=!g.got.has(item.kind);
  g.count++;save.items++;removeItem(item);
  if(item.kind==='GOLD'){
    g.got.clear();g.bell=false;sfx('pickup_golden_bell');change('GOLD');xp(20);
  }else{
    g.scroll++;
    g.respawn.push({i:item.i,time:g.time+5.5});
    if(g.scroll===10){g.scroll=0;change('SENSEI');sfx('pickup_scroll')}
    else{
      change(item.kind);sfx('pickup_'+item.kind.toLowerCase()+'_blade');
      if(first){
        g.got.add(item.kind);
        g.pulseAt=g.time;g.pulseKind=item.kind;
        if(g.got.size===4&&!g.bell)g.bellDue=g.time+.5;
      }
    }
    xp(1);
  }
  hud();
}
function revealBell(){
  const g=run;
  g.bellDue=null;g.bell=true;g.bellView=0;
  spawnItem(-1,'GOLD');sfx('gold_bell_appears');hud();
}
function bellCamera(dt){
  // Independent camera clock. Preserve the pose, simulation and spawn timers.
  run.bellView=Math.min(2,run.bellView+dt);
  view(0);
  if(run.bellView>=2)run.bellView=null;
}
function nextEnemy(){
  const g=run,d=g.stage,type=d.wave[g.wave%d.wave.length],points=d.EnemySpawner;
  const top=Math.max(...points.map(p=>p[1]));
  const options=points.filter(p=>type>=4?p[1]>=top-2:p!==g.lastSpawn);
  const point=options[(g.wave*7+Math.floor(g.wave/points.length))%options.length]||points[0];
  g.lastSpawn=point;g.wave++;
  const [slow,fast,delay,ramp]=d.rate;
  g.next=g.time+(g.special>0?1:slow+(fast-slow)*clamp((g.time-delay)/ramp,0,1));
  return {type,point,due:g.time+1};
}
function warnEnemy(){
  const entry=nextEnemy(),[x,y]=entry.point;
  run.warnings.push(entry);
  puff(x,y+1,true);sfx('enemy_spawn_short');
}
function spawnEnemy({type,point:[x,y]}=nextEnemy()){
  const a=body(['','ENEMY1','ENEMY2','ENEMY3','BOSS1','BOSS2'][type],x,y,[0,1,2,3,5,10][type]);
  run.enemies.push(a);puff(x,y+1);
}
// Warm the enemy atlas, instancing shader, hit flash and trail while the
// loader is up. Keep these materials alive through replay in this arena.
function prepareCombat(){
  if(environment.ready)return;
  environment.ready=true;
  const a=body('ENEMY1',run.p.x,run.p.y,1);
  a.attack=.15;a.move='attack_01';animate(a,.08);
  scatter(a);displayDebris();
  const flash=new T.Mesh(orbGeo,hitWhite);
  flash.position.copy(a.figure.root.position);world.add(flash);
  const old=camera.position.clone(),q=camera.quaternion.clone();
  camera.position.set(a.x,a.y+1,12);camera.lookAt(a.x,a.y+1,0);
  renderer.setScissor(0,0,2,2);renderer.setScissorTest(true);
  renderer.render(scene,camera);
  renderer.setScissorTest(false);
  camera.position.copy(old);camera.quaternion.copy(q);
  world.remove(flash);
  run.effects.length=0;clearDebris();a.figure.remove();
}
function start(withIntro=true){
  clearRun();mode='play';pad.clear();wantsJump=queuedAttack=false;
  if(environment?.stageIndex!==selected)stageView(selected);else stageTime=0;
  const stage=window['stage'+selected];
  const [x,y]=stage.PlayerRespawn[0];
  toastEnd=0;
  run={stage,p:body('GRASS',x,y,2+save.stats[1]),enemies:[],items:[],sparks:[],effects:[],shots:[],respawn:[],
    puffs:[],warnings:[],leaves:[],impacts:[],triggers:stage.emitters.filter(e=>e.trigger),
    wave:0,next:.1,time:0,count:0,kills:0,scroll:0,special:0,got:new Set(),bell:false,shake:0,pulse:0,
    walls:stage.walls?[Math.min(...stage.walls)+.38,Math.max(...stage.walls)-.38]:[-12.2,12.2],
    cx:x,cy:y+1,firstMedal:medal(selected),startXP:save.xp,startLevel:progress().level};
  save.stage=selected;persist();
  run.loadAt=performance.now();
  if(withIntro)flyIn();
  else{prepareCombat();enterArena()}
}
function clearRun(){
  if(!run)return;
  if(run.pendingSave)persist();
  stopIntro();
  for(let a of [run.p,...run.enemies])a.figure.remove();
  for(const item of run.items)removeItem(item);
  clearDebris();
  if(run.shield)world.remove(run.shield);
  fx.visible=mist.visible=false;shieldAudio(false);
  run=null;
}
function physics(a,dx,dt,human){
  const g=run,old=a.y,airborne=!a.ground;
  a.prevX=a.x;a.prevY=a.y;
  if(a.stun<=0)a.vx=dx;
  a.x=clamp(a.x+a.vx*dt,...g.walls);
  a.wall=human&&((a.x===g.walls[0]&&dx<0)||(a.x===g.walls[1]&&dx>0))&&!a.ground&&a.stun<=0;
  if(a.wall){a.climb+=dt;a.vy=a.climb<2&&a.y<19?7:-2.6}
  else a.vy-=36*dt;
  a.y+=a.vy*dt;
  let floor=-Infinity;
  if(a.vy<=0)for(const [l,y,r,end] of g.stage.floors){
    if(a.x<l-.19||a.x>r+.19)continue;
    const h=y+(a.x-l)*(end-y)/(r-l);
    if(old>=h-(a.ground?.22:.04)&&a.y<=h+(a.ground?.15:0)&&h>floor)floor=h;
  }
  a.ground=Number.isFinite(floor);
  a.spin-=dt;a.launch-=dt;a.landing-=dt;
  a.apex=Math.max(a.apex,a.y);
  if(a.ground){
    if(human&&airborne&&a.vy<-5){
      const roll=Math.abs(dx)>0&&a.apex-floor>3.5;
      a.landingMove=roll?'roll':'jump_land';
      a.landing=motions[a.landingMove].duration;
      sfx(roll?'pl_roll':'pl_land');
    }
    a.apex=floor;a.vy=0;a.y=floor;a.jumps=0;a.climb=0}
  if(a.y>22.5){a.y=22.5;a.vy=Math.min(a.vy,0)}
  wallEntry(a);
  a.stun-=dt;a.inv-=dt;a.cool-=dt;a.attack-=dt;a.freeze-=dt;
}
function hurts(a){
  const g=run,p=g.p;
  if(g.falling||p.inv>0||g.special>0||mode!=='play')return;
  p.hp--;p.inv=1.65;p.stun=.2;p.vx=a?Math.sign(p.x-a.x)*9:0;p.vy=6;
  g.scroll=Math.max(0,g.scroll-1);hud();
  if(p.hp<=0){sfx('pl_die');beginDeath();return}
  g.shake=.27;burst(p.x,p.y+1,0xff6633);sfx('pl_take_hit');
}
function damage(a,amount,dir){
  if(a.hp<=0)return;
  const g=run;
  a.hp-=amount;a.flash=.085;a.stun=.19;a.drop=0;a.vx=dir*6;a.vy=4;a.attack=0;a.wind=0;
  burst(a.x,a.y+1,heroes[g.p.kind][3]);
  if(a.hp>0){sfx((a.boss?'garmadon_':'')+'take_hit_0'+(1+Math.floor(Math.random()*4)));return}
  scatter(a);a.figure.remove();g.kills++;
  let before=medal(selected);
  save.kills[selected]++;save.best=Math.max(g.kills,save.best);
  sfx('enemy_die_'+String(1+(g.kills%10)).padStart(2,'0'));xp({ENEMY1:1,ENEMY2:2,ENEMY3:3,BOSS1:10,BOSS2:20}[a.kind]);g.refreshHUD=true;
  let now=medal(selected);
  if(now>before){medalFX(now);toast(now===1&&selected<5?'Stage unlocked!':medalNames[now]+' medal!',2.4);sfx('level_up')}
}
function strike(p){
  const g=run;
  p.move='attack_0'+(1+p.combo++%3);
  p.attack=motions[p.move].duration;p.cool=p.attack+.045;
  sfx(heroes[p.kind][2]+'_attack');
  const power=g.special?6:1+save.stats[0]*.55;
  const victims=new Set();
  for(const a of g.enemies){
    const dx=(a.x-p.x)*p.face;
    if(Math.abs(a.y-p.y)<1.95&&dx>-.75&&dx<2.8){
      damage(a,power,p.face);victims.add(a);
    }
  }
  launch(p,power,victims);
}
function enemy(a,dt){
  const p=run.p,dx=p.x-a.x,dy=p.y-a.y,dist=Math.abs(dx);
  if(a.freeze>0){a.freeze-=dt;return}
  let speed=0;
  if(a.stun<=0){
    if(a.wind>0){
      a.wind-=dt;
      if(a.wind<=0){
        a.move=a.boss?'villain_runSwipe':'attack_0'+(1+a.combo++%3);
        a.attack=motions[a.move].duration;sfx('enemy_attack_0'+(1+Math.floor(Math.random()*9)));
        if(dist<2.15&&Math.abs(dy)<1.85)hurts(a);
      }
    }else if(a.attack<=0){
      if(dist>.1)a.face=Math.sign(dx);
      if(dist<1.7&&Math.abs(dy)<1.3){
        if(a.cool<=0){a.wind=.27;a.cool=1.4}
      }else{
        if(a.ground&&dy< -1.6){
          const floor=run.stage.floors.find(([l,y,r])=>a.x>=l-.21&&a.x<=r+.21&&Math.abs(y-a.y)<1.3);
          if(floor){
            const [l,,r]=floor;
            if(p.x>=l&&p.x<=r)a.face=a.x<(l+r)/2?-1:1;
            if(l<run.walls[0])a.face=1;
            if(r>run.walls[1])a.face=-1;
            a.drop=a.face;
          }
        }
        if(!a.ground&&a.drop&&a.vy>-7)a.face=a.drop;
        else if(dy>=-1.6)a.drop=0;
        speed=a.face*(a.boss?3.9:3.3+selected*.2);
        if(a.ground&&dy>1.4&&dist<10){a.vy=18;a.ground=false}
        if(!a.ground&&dy>1.5&&a.vy<1&&!a.jumps){a.vy=16;a.jumps++}
      }
    }
  }
  physics(a,speed,dt,false);
  if(a.y<run.stage.fall){a.hp=0;a.figure.remove()}
}
function tick(dt){
  const g=run,p=g.p;
  g.time+=dt;save.time+=dt;
  if(g.lesson&&!g.hintShown&&g.time>=2){g.hintShown=true;tutorialStep()}
  if(toastEnd&&g.time>toastEnd){document.getElementById('toast').style.opacity=0;toastEnd=0}
  if(g.special>0&&(g.special-=dt)<=0){change('GRASS');sfx('special_char_end')}
  if(g.bellDue&&g.time>=g.bellDue){revealBell();return}
  if(!g.lesson&&g.time>=g.next&&g.enemies.length+g.warnings.length<9)warnEnemy();
  while(g.warnings.length&&g.warnings[0].due<=g.time)spawnEnemy(g.warnings.shift());
  if(g.falling){
    if(g.time>=g.falling-.5)[p.x,p.y]=g.stage.PlayerRespawn[0];
    if(g.time>=g.falling){
      g.falling=0;p.face=1;p.inv=1.65;p.apex=p.y;p.climb=0;
      p.prevX=p.x;p.prevY=p.y;
      puff(p.x,p.y+1);sfx('pickup_'+(p.kind==='GRASS'?'green':p.kind.toLowerCase())+'_blade');
    }
  }
  if(!g.falling){
    const dir=Number(pad.has('right'))-Number(pad.has('left'));
    if(dir)p.face=dir;
    if(wantsJump&&p.spin<=0&&p.stun<=0&&(p.ground||p.jumps<2||p.wall)){
      if(p.wall){p.vx=-p.face*8;p.face*=-1;p.stun=.22;p.jumps=0}
      p.jumps++;p.vy=18;p.ground=false;p.launch=motions.jump_launch.duration;
      sfx(p.jumps===1?'pl_jump_0'+(1+Math.floor(Math.random()*3)):'pl_jump_extended');
    }
    wantsJump=false;
    physics(p,dir*(7+save.stats[2]),dt,true);
    if(p.y<g.stage.fall){
      sfx('gui_start');clearInput();g.falling=g.time+1.5;
      if(g.special>0)change('GRASS');
      p.attack=p.vy=p.vx=p.spin=p.stun=p.jumps=0;p.ground=false;
      p.figure.root.visible=false;
      if(p.figure.ribbon){p.figure.ribbon.visible=false;p.figure.samples.length=0}
      if(!g.lesson)p.hp--;
      g.shake=.27;hud();
      if(p.hp<=0)beginDeath()
      return;
    }
    if((pad.has('attack')||queuedAttack)&&p.spin<=0&&p.cool<=0&&p.stun<=0){strike(p);queuedAttack=false}
    for(const item of g.items)floatItem(item);
    if(!g.lesson&&g.special<=0&&p.spin<=0){
      for(let i=g.items.length-1;i>=0;i--){
        const item=g.items[i],pos=item.obj.position;
        if(Math.abs(pos.x-p.x)<.93&&Math.abs(pos.y-p.y-.9)<1.35){g.items.splice(i,1);collect(item);break}
      }
      while(g.respawn.length&&g.respawn[0].time<g.time){
        const {i}=g.respawn.shift();const choices=elements.filter(k=>k!==p.kind);
        spawnItem(i,choices[Math.floor(Math.random()*choices.length)]);sfx('element_pickup_spawn_short');
      }
    }
  }
  g.pulse=Math.max(0,g.pulse-dt);
  for(const a of g.enemies){
    if(a.hp<=0)continue;
    if(a.flash>0)a.flash-=dt;
    if(p.kind==='SENSEI'&&a.hp>0&&Math.hypot(a.x-p.x,a.y-p.y)<2.55&&!(a.flash>0)){
      damage(a,6,Math.sign(a.x-p.x));g.pulse=.23;
    }
  }
  g.shots=g.shots.filter(b=>advanceShot(b,dt));
  g.enemies=g.enemies.filter(a=>a.hp>0);
  for(const a of g.enemies){enemy(a,dt);if(mode!=='play')return}
  for(let i=g.enemies.length-1;i>=0;i--)if(g.enemies[i].hp<=0)g.enemies.splice(i,1);
  stepDebris(dt);
  g.shake=Math.max(0,g.shake-dt);
}
function view(dt,alpha=1){
  moveStage(dt);displayDebris();
  const g=run,p=g.p;
  if(g.pendingSave){g.pendingSave=false;persist()}
  if(g.refreshHUD){g.refreshHUD=false;hud()}
  if(g.falling)renderPoint(p,1);else animate(p,dt,alpha);
  for(const e of g.enemies){
    if(e.hp<=0)continue;
    const visible=Math.abs(e.x-p.x)<camera.aspect*7+5&&Math.abs(e.y-p.y)<12;
    e.figure.root.visible=visible;
    if(visible)animate(e,dt,alpha);
  }
  // The reference keeps the player about one sixth of the picture high.
  const distance=clamp(16.2/camera.aspect,10.8,13.4);
  const mid=(g.walls[0]+g.walls[1])/2,range=Math.max(0,mid-g.walls[0]-distance*camera.aspect*.21);
  const ease=1-Math.exp(-6*dt);
  g.cx+=(clamp(p.rx+p.face*.32,mid-range,mid+range)-g.cx)*ease;
  g.cy+=(Math.max(p.ry+1.15,1.4)-g.cy)*ease;
  const settle=Math.min(1,g.time/.92);
  const blend=settle*settle*(3-2*settle);
  const [sx,sy]=g.stage.PlayerRespawn[0];
  camera.position.set(sx+(g.cx-sx)*blend+g.shake*(Math.random()-.5),sy+(g.cy+.35-sy)*blend,25+(distance-25)*blend);
  const focus=new T.Vector3(camera.position.x,sy+(g.cy-sy)*blend,0);
  if(g.shield){
    const zoom=Math.sin(Math.PI*clamp(p.spin/motions.spin.duration,0,1));
    g.shield.visible=p.kind==='SENSEI';
    g.shield.position.set(p.rx,p.ry+1,-.1);
    g.shield.scale.setScalar(2.35+.12*Math.sin(g.time*6)+zoom*.32+g.pulse*1.1);
    camera.position.lerp(new T.Vector3(p.rx,p.ry-1.8,distance*.65),zoom);
    focus.lerp(g.shield.position,zoom);
  }
  if(g.bellView!=null){
    const [x,y]=g.stage.BellSpawner[0];
    const t=clamp(Math.min(g.bellView,2-g.bellView)*2,0,1),f=t*t*(3-2*t);
    camera.position.lerp(new T.Vector3(x,y,10),f);
    focus.lerp(new T.Vector3(x,y,0),f);
  }
  drawEffects(dt);
  camera.lookAt(focus);
  renderer.render(scene,camera);
}
// Character.Start sets 0.1x for two real seconds. EndLevel schedules
// results after one scaled second, then retargets the respawn point.
function beginDeath(){
  const g=run,p=g.p;
  clearInput();mode='dying';g.death=0;
  g.deathCamera=camera.position.clone();
  if(g.falling){p.x=g.cx;p.y=g.cy-1}
  g.deathTarget=new T.Vector3(p.x,p.y+1,0);
  p.attack=p.spin=0;g.shake=0;
  if(!g.falling)scatter(p);
  p.figure.root.visible=false;
  if(p.figure.ribbon)p.figure.ribbon.visible=false;
  if(g.shield)g.shield.visible=false;
  document.getElementById('hud').classList.add('inactive');
  persist();
}
function deathView(real){
  const g=run,p=g.p;
  const end=g.falling?1:2.8;
  const slow=g.falling?0:Math.min(real,Math.max(0,2-g.death));
  const dt=real-.9*slow;
  g.death+=real;g.time+=dt;
  stepDebris(dt);moveStage(dt);
  for(const a of g.enemies){
    if(a.hp<=0)continue;
    if(a.flash>0)a.flash-=dt;
    physics(a,a.attack>0?0:a.vx,dt,false);
    animate(a,dt);
  }
  for(const item of g.items)floatItem(item);
  for(const shot of g.shots)shot.age+=dt;
  g.shots=g.shots.filter(b=>b.age<b.duration+b.delay);
  const t=g.falling?0:Math.min(1,g.death/.28),f=t*(2-t);
  camera.position.copy(g.deathCamera);
  camera.position.x+=(p.x-camera.position.x)*f;
  camera.position.y+=(p.y+1.25-camera.position.y)*f;
  camera.position.z+=(7-camera.position.z)*f;
  if(g.death>=end&&mode==='dying')finish();
  if(g.death>=end){
    const u=1-Math.exp(-(g.death-end)*13);
    const [x,y]=g.stage.PlayerRespawn[0];
    camera.position.lerp(new T.Vector3(x,y,25),u);
    camera.lookAt(p.x+(x-p.x)*u,p.y+1+(y-p.y-1)*u,0);
  }else camera.lookAt(g.deathTarget);
  displayDebris();drawEffects(dt);renderer.render(scene,camera);
}
let lastFrame=0,acc=0;
function frame(now){
  const elapsed=(now-lastFrame)*.001;lastFrame=now;
  const dt=Math.min(.1,elapsed);
  if(mode==='gallery'&&!document.hidden)galleryView(dt);
  if(mode==='intro'&&!document.hidden){introView(Math.min(.5,elapsed));acc=0}
  if(!document.hidden&&(mode==='dying'||(mode==='results'&&run?.death&&run.death<(run.falling?1.85:3.65))))deathView(dt);
  if(mode==='play'&&!document.hidden){
    if(run.bellView!=null){bellCamera(dt);acc=0;requestAnimationFrame(frame);return}
    if(run.time>1)adaptResolution(elapsed);
    const step=run.special>0&&run.p.spin>0?dt*.2:dt;
    acc+=step;
    while(acc>=1/60&&mode==='play'&&run.bellView==null){tick(1/60);acc-=1/60}
    if(run.bellView!=null){acc=0;bellCamera(0)}
    else if(mode==='play')view(step,acc*60);
    else if(mode==='dying')deathView(0);
  }else acc=0;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
