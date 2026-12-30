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
function persist(){try{localStorage.setItem(saveKey,JSON.stringify(save))}catch{}}
function progress(){
  let xp=save.xp,level=1;
  while(xp>=level+9){xp-=level+9;level++}
  return {level,xp,next:level+9,points:Math.max(0,level-1-save.stats.reduce((a,b)=>a+b,0))};
}
function medal(j){return actors.levels[j].targets.filter(n=>save.kills[j]>=n).length}
function unlocked(j){return !j||medal(j-1)>0}
let mode='menu',selected=save.stage,run=null,toastEnd=0;
const pad=new Set();
let wantsJump=false,queuedAttack=false;
const soundBank=new Map();
let bgm=null;
function music(track){
  if(bgm&&bgm.dataset.name!==track){bgm.pause();bgm=null}
  if(!bgm){bgm=new Audio('Ninjago_'+track+'.mp3');bgm.dataset.name=track;bgm.loop=true;bgm.volume=.35}
  if(save.music&&!document.hidden)bgm.play().catch(()=>{});else bgm.pause();
}
function sfx(id){
  if(!save.sounds||document.hidden)return;
  if(!soundBank.has(id))soundBank.set(id,new Audio(id+'.wav'));
  const a=soundBank.get(id);a.volume=.55;
  if(!a.paused)a.currentTime=0;
  a.play().catch(()=>{});
}
function toast(msg,seconds=1.5){
  const t=document.querySelector('#toast');
  if(t){t.textContent=msg;t.style.opacity=1;toastEnd=run.time+seconds}
}
function xp(n){
  const last=progress().level;
  save.xp+=n;
  if(progress().level>last){sfx('gui_level_up');toast('Level up!  +1 upgrade point')}
  persist();
}
const spriteCache={};
function billboard(image,size){
  if(!spriteCache[image]){
    const tex=loader.load(textures[image]);tex.colorSpace=T.SRGBColorSpace;
    spriteCache[image]=new T.SpriteMaterial({map:tex,transparent:true,depthWrite:false});
  }
  const obj=new T.Sprite(spriteCache[image]);obj.scale.setScalar(size);world.add(obj);return obj;
}
const cube=new T.BoxGeometry(.13,.13,.13),sphere=new T.SphereGeometry(.25,10,7);
const trail=new T.RingGeometry(.74,1,32,1,0,Math.PI*1.25);
const colors={};
function fx(geometry,color,x,y,ttl,dx=0,dy=0,size=1){
  const mat=colors[color]??=new T.MeshBasicMaterial({color,side:T.DoubleSide});
  const obj=new T.Mesh(geometry,mat);world.add(obj);obj.position.set(x,y,-.45);
  obj.scale.setScalar(size);run.effects.push({obj,ttl,dx,dy,size,life:ttl});
  return obj;
}
function burst(x,y,color,count=13){
  for(let i=0;i<count;i++)fx(cube,color,x,y,.25+Math.random()*.38,(Math.random()-.5)*11,Math.random()*9,1+Math.random());
}
function body(kind,x,y,hp){
  const figure=new Figure(kind);
  const boss=kind.startsWith('BOSS');
  const actor={kind,x,y,hp,boss,figure,face:1,vx:0,vy:0,ground:false,inv:0,stun:0,attack:0,combo:0,jumps:0,cool:0,wall:0,climb:0,freeze:0};
  figure.root.scale.setScalar(boss?1.25:1);
  return actor;
}
function animate(a,dt){
  const fig=a.figure,root=fig.root;
  root.position.set(a.x,a.y+.03,a===run.p?-.12:.12);
  root.rotation.y=a.face*Math.PI/2;
  root.visible=a.inv<=0||Math.floor(a.inv*14)%3!==1;
  let motion='idle';
  if(a.attack>0)motion=a.move;
  else if(a.wall)motion='wall_cling';
  else if(!a.ground)motion=a.vy>0?'jump_up':'jump_down';
  else if(Math.abs(a.vx)>.2)motion=a===run.p?'run':'enemyRun';
  fig.play(motion);
  fig.mixer.update(a.freeze>0?0:dt*(motion==='run'?1.3:1));
}
function change(kind){
  const a=run.p;
  a.figure.remove();a.figure=new Figure(kind);a.kind=kind;
  a.attack=0;a.inv=.55;
  run.special=kind==='SENSEI'||kind==='GOLD'?12:0;
  burst(a.x,a.y+1,heroes[kind][3],28);toast(heroes[kind][0]);hud();
}
function spawnItem(i,kind){
  let [x,y]=kind==='GOLD'?run.stage.BellSpawner[0]:run.stage.ElementSpawner[i];
  let obj;
  if(kind==='GOLD'){
    const bell=actors.bell;
    obj=new T.Mesh(shape(bell.mesh),paint(bell.mat));obj.scale.fromArray(bell.s);
    world.add(obj);
  }else obj=billboard(kind.toLowerCase()+'_active',1.18);
  obj.position.set(x,y,-.22);
  run.items.push({obj,kind,i,x,y});
}
function collect(item){
  const g=run;
  g.count++;save.items++;world.remove(item.obj);
  if(item.kind==='GOLD'){
    g.got.clear();g.bell=false;sfx('pickup_golden_bell');change('GOLD');xp(20);
  }else{
    g.scroll++;g.got.add(item.kind);
    g.respawn.push({i:item.i,time:g.time+5.5});
    if(g.scroll===10){g.scroll=0;change('SENSEI');sfx('pickup_scroll')}
    else{change(item.kind);sfx('pickup_'+item.kind.toLowerCase()+'_blade')}
    if(g.got.size===4&&!g.bell){g.bell=true;spawnItem(-1,'GOLD');sfx('gold_bell_appears');toast('Golden bell above!')}
    xp(1);
  }
  hud();
}
function spawnEnemy(){
  const g=run,d=g.stage;
  const type=d.wave[g.wave%d.wave.length],points=d.EnemySpawner;
  const [x,y]=points[(g.wave*7+Math.floor(g.wave/points.length))%points.length];
  g.wave++;
  const a=body(['','ENEMY1','ENEMY2','ENEMY3','BOSS1','BOSS2'][type],x,y,[0,1,2,3,5,10][type]);
  g.enemies.push(a);
  burst(x,y,0xbbb3a0);sfx('enemy_spawn_short');
  const [slow,fast,delay,ramp]=d.rate;
  g.next=g.time+(g.special>0?1:slow+(fast-slow)*clamp((g.time-delay)/ramp,0,1));
}
function start(){
  clearRun();mode='play';pad.clear();wantsJump=queuedAttack=false;
  stageView(selected);
  const stage=window['stage'+selected];
  const [x,y]=stage.PlayerRespawn[0];
  run={stage,p:body('GRASS',x,y,2+save.stats[1]),enemies:[],items:[],effects:[],shots:[],respawn:[],
    wave:0,next:1.1,time:0,count:0,kills:0,scroll:0,special:0,got:new Set(),bell:false,shake:0,
    walls:stage.walls?[Math.min(...stage.walls)+.38,Math.max(...stage.walls)-.38]:[-12.2,12.2],
    cx:x,cy:y+1,firstMedal:medal(selected),startXP:save.xp,startLevel:progress().level};
  save.stage=selected;persist();
  for(let i=0;i<stage.ElementSpawner.length;i++)spawnItem(i,elements[(i+selected)%4]);
  showHUD();music('Battle_01');sfx('gui_start');
  toast(actors.levels[selected].name,1.6);
  animate(run.p,.12);view(0);
}
function clearRun(){
  if(!run)return;
  for(let a of [run.p,...run.enemies])a.figure.remove();
  for(let a of [...run.items,...run.shots,...run.effects])world.remove(a.obj);
  run=null;
}
function physics(a,dx,dt,human){
  const g=run,old=a.y;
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
  if(a.ground){a.vy=0;a.y=floor;a.jumps=0;a.climb=0}
  if(a.y>22.5){a.y=22.5;a.vy=Math.min(a.vy,0)}
  a.stun-=dt;a.inv-=dt;a.cool-=dt;a.attack-=dt;a.freeze-=dt;
}
function hurts(a){
  const g=run,p=g.p;
  if(p.inv>0||g.special>0||mode!=='play')return;
  p.hp--;p.inv=1.65;p.stun=.2;p.vx=a?Math.sign(p.x-a.x)*9:0;p.vy=6;
  g.shake=.27;burst(p.x,p.y+1,0xff6633);sfx('pl_take_hit');hud();
  if(p.hp<=0){sfx('pl_die');finish()}
}
function damage(a,amount,dir){
  if(a.hp<=0)return;
  const g=run;
  a.hp-=amount;a.stun=.19;a.drop=0;a.vx=dir*6;a.vy=4;a.attack=0;a.wind=0;
  burst(a.x,a.y+1,heroes[g.p.kind][3]);
  if(a.hp>0){sfx(a.boss?'garmadon_take_hit_01':'take_hit_01');return}
  a.figure.remove();g.kills++;
  let before=medal(selected);
  save.kills[selected]++;save.best=Math.max(g.kills,save.best);
  sfx('enemy_die_0'+(1+(g.kills%8)));xp(a.boss?5:1);hud();
  let now=medal(selected);
  if(now>before){toast(now===1&&selected<5?'Stage unlocked!':medalNames[now]+' medal!',2.4);sfx('level_up')}
}
function strike(p){
  const g=run,col=heroes[p.kind][3];
  p.move=g.special?'spin':'attack_0'+(1+p.combo++%3);
  p.attack=motions[p.move].duration;p.cool=p.attack+.045;
  sfx(heroes[p.kind][2]+'_attack');
  const power=1+save.stats[0]*.55;
  const arc=fx(trail,col,p.x+p.face*.6,p.y+1.1,.2,0,0,g.special?3:1.48);
  arc.rotation.z=p.face>0?-1.8:1.6;
  const victims=new Set();
  for(const a of g.enemies){
    const dx=(a.x-p.x)*p.face;
    if(Math.abs(a.y-p.y)<(g.special?4:1.95)&&dx>-(g.special?5:.75)&&dx<(g.special?5:2.8)){
      damage(a,g.special?6:power,p.face);victims.add(a);
    }
  }
  if(p.kind==='GRASS')return;
  for(const dir of g.special?[1,-1]:[p.face]){
    const obj=new T.Mesh(sphere,colors[col]);world.add(obj);
    obj.position.set(p.x,p.y+1,-.25);
    const kind=p.kind;
    if(kind==='EARTH')obj.scale.set(1.8,3.4,1);
    g.shots.push({obj,kind,dir,power:g.special?5:power,life:kind==='EARTH'?.62:1.1,victims});
  }
}
function enemy(a,dt){
  const p=run.p,dx=p.x-a.x,dy=p.y-a.y,dist=Math.abs(dx);
  if(a.freeze>0){a.freeze-=dt;return}
  let speed=0;
  if(a.stun<=0){
    if(a.wind>0){
      a.wind-=dt;
      if(a.wind<=0){
        a.attack=.32;a.move='attack_01';sfx('enemy_attack_01');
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
  if(a.y<run.stage.fall-1){[a.x,a.y]=run.stage.EnemySpawner[0];a.vy=0}
}
function tick(dt){
  const g=run,p=g.p;
  g.time+=dt;save.time+=dt;
  if(g.time>toastEnd)document.getElementById('toast').style.opacity=0;
  if(g.special>0&&(g.special-=dt)<=0){change('GRASS');sfx('special_char_end')}
  if(g.time>=g.next&&g.enemies.length<9)spawnEnemy();
  let dir=Number(pad.has('right'))-Number(pad.has('left'));
  if(dir)p.face=dir;
  if(wantsJump&&p.stun<=0&&(p.ground||p.jumps<2||p.wall)){
    if(p.wall){p.vx=-p.face*8;p.face*=-1;p.stun=.22;p.jumps=0}
    p.jumps++;p.vy=18;p.ground=false;sfx(p.jumps===1?'pl_jump_01':'pl_jump_extended');
  }
  wantsJump=false;
  physics(p,dir*(7+save.stats[2]),dt,true);
  if(p.y<g.stage.fall){
    hurts(null);[p.x,p.y]=g.stage.PlayerRespawn[0];p.vy=p.vx=0;p.jumps=0;
    if(mode!=='play')return;
  }
  if((pad.has('attack')||queuedAttack)&&p.cool<=0&&p.stun<=0){strike(p);queuedAttack=false}
  if(g.special<=0){
    for(let i=g.items.length-1;i>=0;i--){
      let item=g.items[i];
      if(Math.abs(item.x-p.x)<.93&&Math.abs(item.y-p.y-.9)<1.35){g.items.splice(i,1);collect(item);break}
    }
    while(g.respawn.length&&g.respawn[0].time<g.time){
      const {i}=g.respawn.shift();spawnItem(i,elements[Math.floor(Math.random()*4)]);
    }
  }
  g.shots=g.shots.filter(b=>{
    b.life-=dt;let pos=b.obj.position;pos.x+=dt*b.dir*(b.kind==='EARTH'?12:18);
    for(let a of g.enemies){
      if(a.hp<=0||b.victims.has(a)||Math.abs(pos.x-a.x)>.85||Math.abs(pos.y-a.y-1)>1.35)continue;
      damage(a,b.power,b.dir);b.victims.add(a);
      if(b.kind==='ICE')a.freeze=1.5;
      if(b.kind==='FIRE'||b.kind==='ICE'){b.life=0;break}
    }
    if(b.life<=0)world.remove(b.obj);
    return b.life>0;
  });
  g.enemies=g.enemies.filter(a=>a.hp>0);
  for(const a of g.enemies){enemy(a,dt);if(mode!=='play')return}
  g.effects=g.effects.filter(e=>{
    e.ttl-=dt;
    if(e.ttl<=0){world.remove(e.obj);return false}
    e.obj.position.x+=e.dx*dt;e.obj.position.y+=e.dy*dt;
    if(e.obj.geometry===cube){e.dy-=21*dt;e.obj.rotation.x+=dt*9;e.obj.rotation.z+=dt*6}
    e.obj.scale.setScalar(e.size*Math.min(1,e.ttl/e.life*2));
    return true;
  });
  g.shake=Math.max(0,g.shake-dt);
}
function view(dt){
  const g=run,p=g.p;
  for(let a of [p,...g.enemies])animate(a,dt);
  for(let i of g.items){
    i.obj.position.y=i.y+.14*Math.sin(g.time*3+i.x);
    if(i.kind==='GOLD')i.obj.rotation.y=g.time*2;
  }
  const distance=clamp(30/camera.aspect,14,20);
  const mid=(g.walls[0]+g.walls[1])/2,range=Math.max(0,mid-g.walls[0]-distance*camera.aspect*.33);
  const ease=1-Math.exp(-6*dt);
  g.cx+=(clamp(p.x+p.face*.8,mid-range,mid+range)-g.cx)*ease;
  g.cy+=(Math.max(p.y+1.65,4.7)-g.cy)*ease;
  camera.position.set(g.cx+g.shake*(Math.random()-.5),g.cy+2.3,distance);
  camera.lookAt(g.cx,g.cy,0);
  renderer.render(scene,camera);
}
let lastFrame=0,acc=0;
function frame(now){
  const dt=Math.min(.1,(now-lastFrame)*.001);lastFrame=now;
  if(mode==='play'&&!document.hidden){
    acc+=dt;
    while(acc>=1/60&&mode==='play'){tick(1/60);acc-=1/60}
    view(dt);
  }else acc=0;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
