'use strict';
const ui=document.querySelector('#ui');
const medalNames=['','Bronze','Silver','Gold'];
const imageTag=(src,cls='')=>'<img alt="" class="'+cls+'" src="'+src+'.png">';
const button=(action,text,icon='',cls='btn',disabled=false)=>'<button aria-label="'+text+'" data-action="'+action+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+(icon?imageTag(icon):'')+(cls==='icon'?'':text)+'</button>';
const icon=(name,label,src)=>button(name,label,src,'icon');
const xpBar=()=>'<div class="bar"><div style="width:'+100*progress().xp/progress().next+'%"></div></div>';
function choose(){
  closeGallery();mode='menu';clearRun();
  let stage=actors.levels[selected],open=unlocked(selected),m=medal(selected);
  const medals=['bronzeIcon','silverIcon','goldMedal'].map((name,j)=>'<span>'+imageTag(name,m>j?'':'dim')+stage.targets[j]+'</span>').join('');
  ui.innerHTML='<main id="menu">'+imageTag('ninjagoTitle','title')+
    '<div class="corner level">Level '+progress().level+xpBar()+'</div>'+
    '<div class="corner other row">'+icon('stats','Stats','statisticsIcon')+icon('options','Options','optionsIcon')+'</div>'+
    '<div id="select"><button class="nav" data-action="prev" aria-label="Previous stage">'+imageTag('arrowIcon','flip')+'</button>'+
    '<button id="card" class="'+(open?'':'lock')+'" data-action="'+(open?'play':'locked')+'"><h2>'+stage.name+'</h2>'+imageTag('level'+(selected+1),'thumbnail')+(open?'':imageTag('lockedIcon','lockmark'))+
    '<div class="row medals">'+medals+'</div></button>'+
    '<button class="nav" data-action="next" aria-label="Next stage">'+imageTag('arrowIcon')+'</button></div>'+
    '<div class="dots">'+actors.levels.map((_,i)=>'<i class="'+(i===selected?'on':'')+'"></i>').join('')+'</div>'+
    '<div class="row footer">'+button('upgrade','Upgrades'+(progress().points?' +'+progress().points:''),'upgradeCharacterIcon')+
    button(open?'play':'locked',open?'Play':'Locked',open?'playIcon':'lockedIcon','btn green')+icon('help','How to play','helpIcon')+button('clips','Animations','replayIcon')+'</div></main>';
  if(bgm)music('Theme_02');
}
function dialog(title,html,actions){
  document.querySelector('.overlay')?.remove();
  ui.insertAdjacentHTML('beforeend','<section class="overlay"><div class="panel"><h1>'+title+'</h1>'+html+'<div class="row">'+actions+'</div></div></section>');
}
function upgrades(changed=-1){
  let spare=progress().points;
  let rows=['Damage','Lives','Speed'].map((label,i)=>{
    let rank=save.stats[i],can=rank<3&&spare>0;
    return '<div class="row stat"><span>'+imageTag(label==='Lives'?'lifeIconMain':label.toLowerCase()+'IconMain')+label+'</span><span>'+
      [1,2,3].map(j=>'<b class="'+(j<=rank?'on':'')+'"></b>').join('')+
      '</span>'+button('buy'+i,'+','','btn green',!can)+'</div>';
  }).join('');
  dialog('Ninja upgrades','<p>Level '+progress().level+' &nbsp; • &nbsp; '+spare+' points to spend</p>'+rows,button('back','Back','backIcon'));
  document.querySelectorAll('.stat').forEach((row,i)=>{
    if(save.stats[i]===3)sheetFX(row.children[1],'fullUpgradeBar',true);
    if(i===changed)sheetFX(row.querySelectorAll('b')[save.stats[i]-1],'upgradePip');
  });
}
function stats(){
  dialog('Statistics','<p>'+actors.levels[selected].name+' &nbsp; • &nbsp; '+save.kills[selected]+' defeated</p><p>Total enemies defeated &nbsp; '+save.kills.reduce((a,b)=>a+b,0)+
    '<br>Best run &nbsp; '+save.best+'<br>Elements collected &nbsp; '+save.items+'<br>Time played &nbsp; '+Math.floor(save.time/60)+'m '+Math.floor(save.time%60)+'s</p>',button('back','Back','backIcon'));
}
function help(){
  dialog('How to play','<p>Hold the arrows to run. Tap jump twice to double jump. Run into a wall in midair to climb it.</p><p>Hold attack to swing your sword. Pick up an element to change ninja and fire ranged attacks.</p><p>Collect all four elements to reveal Golden Lloyd above the arena. Ten pickups summon Sensei Wu. Earn bronze to open the next arena.</p>',button('back','Got it','','btn green'));
}
function options(){
  dialog('Options','<div class="row">'+button('music','Music '+(save.music?'on':'off'),'musicIcon')+button('sounds','Sound '+(save.sounds?'on':'off'),'soundIcon')+'</div>',button('back','Back','backIcon'));
}
function titleScreen(){
  mode='title';
  ui.innerHTML='<main id="intro">'+imageTag('ninjagoTitle')+
    '<div class="introRail"><button data-action="menu" aria-label="Start">'+imageTag('playIcon')+'</button></div></main>';
}
function showHUD(){
  const c=key=>'<button data-key="'+key+'" aria-label="'+key+'">'+imageTag(key)+'</button>';
  ui.innerHTML='<div id="hud"><div id="panel"></div><div id="powers"></div>'+
    '<button id="pause" aria-label="Pause" data-action="pause">'+imageTag('pauseButtonBG')+imageTag('pauseButtonIcon')+'</button>'+
    '<div class="pad row">'+c('left')+c('right')+'</div><div class="pad right row">'+c('attack')+c('jump')+'</div><div id="toast"></div></div>';
  hud();
}
function digits(n,cls){
  return '<span class="digits '+cls+'" aria-label="'+n+'">'+Array.from(String(n),d=>imageTag('digit'+d)).join('')+'</span>';
}
function hud(){
  const p=run.p,info=progress();
  const badge={GRASS:'LloydLeafIcon',GOLD:'goldenBell',SENSEI:'scrollOff'}[p.kind]||p.kind.toLowerCase()+'_active';
  const hearts=Array.from({length:2+save.stats[1]},(_,i)=>imageTag(i>=2+save.stats[1]-p.hp?'hudHeart':'emptyHeart')).join('');
  document.getElementById('panel').innerHTML=
    imageTag('characterHUDPanel','plate')+imageTag(heroes[p.kind][1]+'profileHUD','face')+
    '<div class="ribbon"></div>'+imageTag('characterHUDswirl','flourish')+
    imageTag(badge,'badge '+p.kind)+'<img class="name" src="name'+p.kind+'.png" alt="'+heroes[p.kind][0]+'">'+
    '<div class="experience"><div style="width:'+info.xp/info.next*100+'%"></div></div>'+
    digits(info.level,'current')+digits(info.level+1,'next')+digits(run.kills,'kills')+
    '<div class="hearts" aria-label="'+p.hp+' health">'+hearts+'</div>';
  const sensei=p.kind==='SENSEI';
  const fill=sensei?1:run.scroll/10;
  document.getElementById('powers').innerHTML=imageTag('holsterBG','wheel')+
    '<div class="meter" style="--fill:'+fill*145+'deg"></div>'+
    imageTag(sensei?'scrollOn':'scrollOff','scroll')+
    elements.map(k=>imageTag(k.toLowerCase()+(run.got.has(k)?'_active':'_inactive'),k)).join('');
  document.getElementById('hud').classList.toggle('hasBell',run.bell);
  if(sensei||run.scroll>=8)sheetFX(document.getElementById('powers'),'sparklesAtlas',true);
}
function pause(){
  if(!run)return;
  mode='pause';clearInput();persist();bgm?.pause();
  dialog('Paused','<p>'+actors.levels[selected].name+' &nbsp; • &nbsp; '+run.kills+' defeated</p><div class="row">'+icon('help','Help','helpIcon')+icon('options','Options','optionsIcon')+'</div>',
    button('end','End run')+button('resume','Resume','playIcon','btn green'));
}
function finish(){
  mode='results';clearInput();persist();music('Theme_02');
  const m=medal(selected),next=m>0&&selected<5;
  const goals=actors.levels[selected].targets;
  dialog(actors.levels[selected].name,
    '<p class="gold">'+(m>run.firstMedal?medalNames[m]+' medal earned!'+(next&&!run.firstMedal?' New stage unlocked!':''):'Battle results')+
    '</p><p>Enemies defeated &nbsp; '+run.kills+'<br>Elements collected &nbsp; '+run.count+'<br>XP earned &nbsp; '+(save.xp-run.startXP)+
    '<br>Upgrade points earned &nbsp; '+(progress().level-run.startLevel)+'</p><p>'+
    (m<3?save.kills[selected]+' / '+goals[m]+' defeats for '+medalNames[m+1]:'Gold medal complete')+'</p>',
    button('menu','Menu')+button('play','Replay','replayIcon','btn green')+(next?button('advance','Next','playIcon'):''));
}
const pointers=new Map(),keys=new Set();
function updateInput(){
  pad.clear();
  for(const k of [...pointers.values(),...keys])if(k)pad.add(k);
  document.querySelectorAll('[data-key]').forEach(b=>b.classList.toggle('held',pad.has(b.dataset.key)));
}
function clearInput(){pointers.clear();keys.clear();wantsJump=queuedAttack=false;updateInput()}
function tap(k){
  teach(k);
  if(k==='jump')wantsJump=true;
  if(k==='attack')queuedAttack=true;
}
let swipe=null,suppress=false;
ui.addEventListener('pointerdown',e=>{
  const b=e.target.closest('[data-key]');
  if(mode==='play'&&b){
    e.preventDefault();b.setPointerCapture(e.pointerId);
    const k=b.dataset.key;pointers.set(e.pointerId,k);tap(k);updateInput();
  }else if(mode==='menu'&&e.target.closest('#card')){swipe=e.clientX;suppress=false}
});
ui.addEventListener('pointermove',e=>{
  if(!pointers.has(e.pointerId))return;
  const k=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-key]')?.dataset.key;
  if(k!==pointers.get(e.pointerId)){pointers.set(e.pointerId,k);tap(k);updateInput()}
});
function release(e){
  if(pointers.delete(e.pointerId))updateInput();
  if(swipe!==null&&e.type==='pointerup'&&Math.abs(e.clientX-swipe)>35){
    suppress=true;action(e.clientX<swipe?'next':'prev');setTimeout(()=>suppress=false,180);
  }
  swipe=null;
}
ui.addEventListener('pointerup',release);ui.addEventListener('pointercancel',release);
ui.addEventListener('click',e=>{
  const cmd=e.target.closest('[data-action]')?.dataset.action;
  if(cmd&&!suppress)action(cmd);
});
function action(cmd){
  if(cmd==='fast'){
    if(mode==='intro'){run.introSpeed=5;document.querySelector('#fly').classList.add('fast')}
    return;
  }
  if(!bgm&&cmd!=='play')music('Theme_02');
  if(cmd!=='play')sfx(cmd==='next'||cmd==='prev'?'gui_navigate':cmd==='back'?'gui_back':'gui_select');
  switch(cmd){
    case 'dismiss':finishLesson();break;
    case 'clips':clipRoom();break;
    case 'clipPrev':clipRoom(-1);break;
    case 'clipNext':clipRoom(1);break;
    case 'clipCast':clipRoom(0,1);break;
    case 'clipPause':{
      gallery.playing=!gallery.playing;
      const b=ui.querySelector('[data-action=clipPause]');
      b.ariaLabel=gallery.playing?'Pause':'Resume';b.innerHTML=imageTag(gallery.playing?'pauseButtonIcon':'playIcon');
      break;
    }
    case 'play':if(unlocked(selected))start();break;
    case 'next':case 'prev':selected=(selected+(cmd==='next'?1:5))%6;choose();break;
    case 'advance':if(selected<5&&unlocked(selected+1)){selected++;choose()}break;
    case 'locked':dialog('Stage locked','<p>Earn bronze in '+actors.levels[selected-1].name+' to unlock this stage.</p><p>'+save.kills[selected-1]+' / '+actors.levels[selected-1].targets[0]+' enemies defeated</p>',button('back','Back','backIcon'));break;
    case 'pause':pause();break;
    case 'resume':mode='play';document.querySelector('.overlay')?.remove();music('Battle_01');break;
    case 'end':finish();break;
    case 'menu':choose();break;
    case 'back':if(mode==='pause')pause();else choose();break;
    case 'stats':stats();break;
    case 'help':help();break;
    case 'options':options();break;
    case 'music':case 'sounds':save[cmd]=!save[cmd];persist();if(mode==='menu')music('Theme_02');options();break;
    case 'upgrade':upgrades();break;
    case 'buy0':case 'buy1':case 'buy2':{
      const i=Number(cmd.slice(-1));
      if(progress().points&&save.stats[i]<3){save.stats[i]++;sfx('gui_spend_point');persist();upgrades(i)}
    }
  }
}
const bindings={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'jump',KeyW:'jump',ArrowUp:'jump',KeyX:'attack',KeyJ:'attack'};
addEventListener('keydown',e=>{
  if(e.repeat)return;
  if(mode==='intro'&&e.code!=='Escape'){action('fast');return}
  if(e.code==='Escape'){if(mode==='play')pause();else if(mode==='pause')action('resume');else choose()}
  const k=bindings[e.code];
  if(k&&mode==='play'){e.preventDefault();keys.add(k);tap(k);updateInput()}
});
addEventListener('keyup',e=>{keys.delete(bindings[e.code]);updateInput()});
addEventListener('blur',()=>{clearInput();if(mode==='play')pause()});
document.addEventListener('visibilitychange',()=>{
  lastFrame=performance.now();
  if(document.hidden){
    if(mode==='play')pause();
    if(mode==='intro')soundBank.get(run.stage.intro.sound)?.pause();
    bgm?.pause();persist()
  }else if(mode==='intro'&&save.sounds&&run.started)soundBank.get(run.stage.intro.sound)?.play().catch(()=>{});
  else if((mode==='menu'||mode==='gallery')&&bgm)music('Theme_02');
});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(mode==='play')pause()});
titleScreen();
addEventListener('resize',()=>{if(mode==='play'&&innerHeight>innerWidth)pause()});
