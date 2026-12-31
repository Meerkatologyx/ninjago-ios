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
  const target=stage.targets[Math.min(m,2)],points=progress().points;
  const cmd=open?'play':'locked',symbol=open?'playIcon':'lockedIcon';
  const border=['TL','TC','TL','ML','','ML','BL','BC','BL'].map((part,i)=>
    part?imageTag('levelBox_'+part,i%3===2?'flip':''):'<i></i>').join('');
  ui.innerHTML='<main id="menu">'+
    '<div class="corner row">'+icon('help','How to play','helpIcon')+'</div>'+
    '<div class="corner other row">'+button('clips','Animations','replayIcon')+'</div>'+
    '<div id="select"><button class="nav" data-action="prev" aria-label="Previous stage">'+imageTag('arrowIcon','flip')+'</button>'+
    '<button id="card" class="'+(open?'':'lock')+'" aria-label="'+stage.name+'" data-action="'+cmd+'">'+
    imageTag('level'+(selected+1),'thumbnail')+'<div class="levelFrame">'+border+'</div>'+
    '<h2>'+imageTag('result'+(7+selected))+'</h2>'+
    (open?'<div class="row score">'+imageTag('enemiesDefeatedIcon')+digits(save.kills[selected],'count')+
      imageTag('forwardSlash')+digits(target,'goal')+'</div>':'')+
    (m?imageTag(['','bronzeIcon','silverIcon','goldMedal'][m],'stageMedal'):'')+
    '<div class="launch">'+imageTag(symbol)+'</div></button>'+
    '<button class="nav" data-action="next" aria-label="Next stage">'+imageTag('arrowIcon')+'</button></div>'+
    '<div class="dots">'+actors.levels.map((_,i)=>'<i class="'+(i===selected?'on':'')+'"></i>').join('')+'</div>'+
    '<div class="resultRail row stageRail">'+icon('stats','Stats','statisticsIcon')+icon('options','Options','optionsIcon')+
    icon('upgrade','Upgrades','upgradeCharacterIcon')+(points?'<b class="pending">'+points+'</b>':'')+'</div></main>';
  if(bgm)music('Theme_02');
}
function dialog(title,html,actions){
  document.querySelector('.overlay')?.remove();
  if(title!=='Paused')sfx('message_popup');
  ui.insertAdjacentHTML('beforeend','<section class="overlay"><div class="panel"><h1>'+title+'</h1>'+html+'<div class="row">'+actions+'</div></div></section>');
}
function trim(side){
  return '<div class="trim '+side+'">'+['Corner','Middle','Middle','Corner'].map((part,i)=>
    imageTag(side+part+'_Upgrade',i>=2?'flip':'')).join('')+'</div>';
}
function upgrades(changed=-1){
  const spare=progress().points;
  const rows=[0,2,1].map(i=>{
    const label=['Damage','Lives','Speed'][i],rank=save.stats[i],can=rank<3&&spare>0;
    const symbols=Array.from({length:3},(_,j)=>imageTag(['blueDamage','blueLife','blueSpeed'][i],(j<rank?'':'dim ')+(i===1?'life':'skill'))).join('');
    const grade=Array.from({length:5},(_,j)=>'<b class="'+(j<save.grades[i]?'on':'')+'"></b>').join('');
    return '<div class="row stat" data-stat="'+i+'"><span>'+imageTag(label==='Lives'?'lifeIconMain':label.toLowerCase()+'IconMain')+symbols+
      '</span><span class="grades">'+(rank<3?grade:'MAX')+'</span>'+
      '<button aria-label="Upgrade '+label+'" data-action="buy'+i+'" '+(can?'':'disabled')+'></button></div>';
  }).join('');
  const cards=['GreenLloyd','Jay','Kai','Cole','Zane'].map((name,i)=>
    '<div>'+imageTag((i?name.toLowerCase():'lloyd')+'Title')+imageTag('profileCard'+name)+'</div>').join('');
  ui.innerHTML='<main id="menu" class="upgradeScreen"><div class="scoreboard">'+trim('top')+trim('bottom')+
    '<h2>'+imageTag('upgradeCharacterIcon')+'</h2>'+imageTag('senseiWuStand','mentor')+
    '<div class="cast">'+cards+'</div><div class="points">'+imageTag('pointsToSpend')+digits(spare,'spare')+'</div>'+
    '<div class="ranks">'+rows+'</div></div><div class="resultRail row">'+icon('back','Back','backIcon')+'</div></main>';
  if(changed>=0){
    const row=ui.querySelector('[data-stat="'+changed+'"] .grades');
    if(!save.grades[changed])sheetFX(row,'fullUpgradeBar');
    else sheetFX(row.querySelectorAll('b')[save.grades[changed]-1],'upgradePip');
  }
}
function stats(){
  dialog('Statistics','<p>'+actors.levels[selected].name+' &nbsp; • &nbsp; '+save.kills[selected]+' defeated</p><p>Total enemies defeated &nbsp; '+save.kills.reduce((a,b)=>a+b,0)+
    '<br>Best run &nbsp; '+save.best+'<br>Elements collected &nbsp; '+save.items+'<br>Time played &nbsp; '+Math.floor(save.time/60)+'m '+Math.floor(save.time%60)+'s</p>',button('back','Back','backIcon'));
}
function help(){
  dialog('How to play','<p>Hold the arrows to run. Tap jump twice to double jump. Run into a wall in midair to climb it.</p><p>Hold attack to swing your sword. Pick up an element to change ninja and fire ranged attacks.</p><p>Collect all four elements to reveal Golden Lloyd above the arena. Ten pickups summon Sensei Wu. Earn bronze to open the next arena.</p>',button('back','Got it','','btn green'));
}
const resolutionLabel=()=>'3D resolution · '+save.resolution;
function options(){
  dialog('Options','<div class="row">'+button('music','Music '+(save.music?'on':'off'),'musicIcon')+button('sounds','Sound '+(save.sounds?'on':'off'),'soundIcon')+'</div>'+
    button('resolution',resolutionLabel()),button('back','Back','backIcon'));
  const panel=ui.querySelector('.panel');panel.classList.add('settings');
  for(const top of [true,false]){
    const side=top?'TopCorner':'BottomCorner',mid=top?'TopMiddle':'MiddleBottom';
    panel.insertAdjacentHTML('beforeend','<div class="edges '+(top?'top':'bottom')+'">'+
      [side,mid,mid,side].map((key,i)=>imageTag('optionBox'+key,i>1?'flip':'')).join('')+'</div>');
  }
}
function titleScreen(){
  mode='title';
  ui.innerHTML='<main id="intro">'+imageTag('ninjagoTitle')+
    '<div class="resultRail row"><button class="icon" data-action="menu" aria-label="Start">'+imageTag('playIcon')+'</button></div></main>';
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
  const badge={GRASS:'LloydLeafIcon',GOLD:'goldenBell',SENSEI:'scrollOff'}[p.kind]||p.kind.toLowerCase()+'Logo';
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
  const age=run.time-run.pulseAt;
  if(age<.5){
    const all=!!run.bellDue;
    (all?elements:[run.pulseKind]).forEach((kind,i)=>{
      const el=document.querySelector('#powers .'+kind);
      el.animate([{transform:'scale('+(all?4:2)+')',zIndex:2},{transform:'scale(1)',zIndex:2}],
        {duration:350,delay:50*i-age*1000,easing:'ease-out'});
    });
  }
  if(sensei||run.scroll>=8)sheetFX(document.getElementById('powers'),'sparklesAtlas',true);
}
function pause(){
  if(!run)return;
  mode='pause';shieldAudio(false);clearInput();persist();pauseMusic();
  dialog('Paused','<p>'+actors.levels[selected].name+' &nbsp; • &nbsp; '+run.kills+' defeated</p><div class="row">'+icon('help','Help','helpIcon')+icon('options','Options','optionsIcon')+'</div>',
    button('end','End run')+button('resume','Resume','playIcon','btn green'));
}
function finish(){
  mode='results';shieldAudio(false);clearInput();persist();if(bgm?.paused)music('Battle_01');
  const m=medal(selected),level=progress(),earned=m>run.firstMedal;
  const next=m>0&&!run.firstMedal&&selected<5;
  const label=i=>imageTag('result'+i);
  const result=(i,value)=>'<div class="statline">'+label(i)+digits(value,'value')+'</div>';
  const action=next?'advance':'spend';
  const cta=next||level.points?'<div class="notice">'+(next?'':digits(level.points,'spare'))+label(next?3:4)+'</div>'+
    '<button class="offer" data-action="'+action+'" aria-label="'+(next?'Play now':'Spend now')+'">'+
    ['TL','TC','TR','ML','MC','MR','BL','BC','BR'].map(k=>imageTag('buttonUp_'+k)).join('')+
    label(next?5:6)+'</button>':'';
  ui.innerHTML='<section class="results"><div class="scoreboard">'+trim('top')+trim('bottom')+
    '<h2 aria-label="'+actors.levels[selected].name+'">'+label(7+selected)+'</h2>'+
    '<div class="scorecard">'+imageTag('level'+(selected+1))+'</div>'+
    '<div class="totals"><div class="levelProgress">'+digits(level.level,'start')+
    '<div><i style="width:'+100*level.xp/level.next+'%"></i></div>'+digits(level.level+1,'end')+'</div>'+
    result(0,run.kills)+result(1,run.count)+result(2,level.level-run.startLevel)+'</div>'+cta+'</div>'+
    '<div class="resultRail row">'+icon('menu','Menu','backIcon')+icon('play','Replay','replayIcon')+'</div></section>';
  const card=ui.querySelector('.scorecard');
  function stamp(){
    if(!card.isConnected)return;
    const medal=document.createElement('div');
    medal.className='award';medal.innerHTML=imageTag(['','bronzeIcon','silverIcon','goldMedal'][m]);
    card.append(medal);
    if(earned){
      medal.classList.add('stamp');sheetFX(medal,'newMedalAtlas');
    }
  }
  if(earned)setTimeout(stamp,1500);
  else if(m)stamp();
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
  primeEffects();
  if(cmd==='fast'){
    if(mode==='intro'){run.introSpeed=5;document.querySelector('#fly').classList.add('fast')}
    return;
  }
  if(!bgm&&cmd!=='play')music('Theme_02');
  if(!cmd.startsWith('buy'))sfx(cmd==='next'||cmd==='prev'?'gui_navigate':cmd==='back'?'gui_back':'gui_select');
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
    case 'play':if(unlocked(selected))start(mode!=='results');break;
    case 'next':case 'prev':selected=(selected+(cmd==='next'?1:5))%6;choose();break;
    case 'advance':if(selected<5&&unlocked(selected+1)){selected++;start()}break;
    case 'spend':clearRun();mode='menu';music('Theme_02');upgrades();break;
    case 'locked':dialog('Stage locked','<p>Earn bronze in '+actors.levels[selected-1].name+' to unlock this stage.</p><p>'+save.kills[selected-1]+' / '+actors.levels[selected-1].targets[0]+' enemies defeated</p>',button('back','Back','backIcon'));break;
    case 'pause':pause();break;
    case 'resume':mode='play';shieldAudio(run.p.kind==='SENSEI');document.querySelector('.overlay')?.remove();music('Battle_01');break;
    case 'end':finish();break;
    case 'menu':choose();break;
    case 'back':if(mode==='pause')pause();else choose();break;
    case 'stats':stats();break;
    case 'help':help();break;
    case 'options':options();break;
    case 'resolution':{
      const next=(resolutionModes.indexOf(save.resolution)+1)%resolutionModes.length;
      setResolution(resolutionModes[next]);persist();
      const control=ui.querySelector('[data-action=resolution]');
      control.textContent=resolutionLabel();
      control.setAttribute('aria-label',resolutionLabel());
      if(mode==='pause')view(0);
      break;
    }
    case 'music':case 'sounds':save[cmd]=!save[cmd];persist();
      if(!save.sounds)stopEffects();
      if(mode==='menu')music('Theme_02');
      options();break;
    case 'upgrade':upgrades();break;
    case 'buy0':case 'buy1':case 'buy2':{
      const i=Number(cmd.slice(-1));
      if(progress().points&&save.stats[i]<3){
        save.spent++;save.grades[i]++;
        if(save.grades[i]===5){save.stats[i]++;save.grades[i]=0;sfx('gui_level_up')}
        sfx('gui_spend_point');persist();upgrades(i);
      }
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
    // Freeze the entire graph, including a running intro, while locked.
    audioCtx?.suspend().catch(()=>{});
    persist();
  }else{
    audioCtx?.resume().catch(()=>{});
    if(bgm&&mode!=='title'&&mode!=='pause'&&(mode!=='intro'||run.musicStarted))music(bgm.track);
  }
});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(mode==='play')pause()});
function startup(){
  titleScreen();
  primeEffects();music('Battle_LoadingLoop');
  const boot=document.createElement('div');
  boot.id='boot';boot.innerHTML=imageTag('ninjagoTitleLogo')+'<div>'+imageTag('loaderBar_fill')+'</div>';
  ui.append(boot);
  const bar=boot.querySelector('div img');
  const files=['level1','playIcon','arrowIcon','optionsIcon','statisticsIcon','ninjagoTitle','lvlSelectBackdrop'];
  let loaded=0;
  const ready=Promise.all(files.map(name=>{
    const img=new Image();img.src=name+'.png';
    return img.decode().catch(()=>{}).then(()=>{bar.style.width=(++loaded*100/files.length)+'%'});
  }));
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  Promise.race([Promise.all([ready,delay(800)]),delay(2200)]).then(()=>{
    if(bgm?.track==='Battle_LoadingLoop'){pauseMusic();bgm=null}
    boot.remove();
  });
}
startup();
addEventListener('resize',()=>{if(mode==='play'&&innerHeight>innerWidth)pause()});
