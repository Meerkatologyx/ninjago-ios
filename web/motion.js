'use strict';

// The original camera interpolates Unity Euler angles and backs away 25 units.
// In the renderer the world, including the stage rigs, is reflected through Z.
function flyIn(){
  const g=run,cam=g.stage.intro;
  mode='intro';clearInput();
  pauseMusic();
  if(save.sounds)decodeCue(cam.sound);
  g.p.figure.root.visible=false;
  g.time=0;g.introTime=0;g.introSpeed=1;g.started=false;
  const [x,y,z,w]=cam.q;
  g.introRotation=new T.Euler().setFromQuaternion(new T.Quaternion(-x,-y,z,w),'YXZ');
  ui.innerHTML='<button id="fly" data-action="fast" aria-label="Speed up intro"><span>'+imageTag('skipIcon')+'</span></button>';
  ui.querySelector('#fly').insertAdjacentHTML('beforeend','<div id="loading">'+imageTag('ninjagoTitleLogo')+
    '<div>'+imageTag('loaderBgCircle')+imageTag('loaderWheel4')+'</div></div>');
  introView(0);
}
function introView(dt){
  const g=run;
  // Wait for the local textures before starting either the camera or its cue.
  if(!g.started){
    if(performance.now()-g.loadAt<690)return;
    if(![...textureCache.values()].every(t=>t.image?.width)&&performance.now()-g.loadAt<3500)return;
    document.querySelector('#loading')?.remove();
    g.started=true;sfx(g.stage.intro.sound);dt=0;
  }
  g.introTime=Math.min(4,g.introTime+dt*g.introSpeed);
  if(g.introTime>=3.25&&!g.musicStarted){g.musicStarted=true;music('Battle_01')}
  const f=Math.pow((1-Math.cos(Math.PI*g.introTime/4))*.5,2);
  const {p:[x,y,z],hump}=g.stage.intro, rot=g.introRotation;
  const [px,py]=g.stage.PlayerRespawn[0];
  camera.position.set(x+(px-x)*f,y+(py-y)*f+Math.sin(Math.PI*f)*hump,25*f-z*(1-f));
  camera.rotation.set(rot.x*(1-f),rot.y*(1-f),rot.z*(1-f),'YXZ');
  camera.fov=60-13*f;camera.updateProjectionMatrix();
  moveStage(dt);
  renderer.render(scene,camera);
  if(g.introTime>=4)enterArena();
}
function enterArena(){
  const g=run;
  if(g.entered)return;
  g.entered=true;
  if(g.introSpeed>1)stopIntro();
  camera.fov=47;camera.updateProjectionMatrix();
  mode='play';g.p.figure.root.visible=true;

  showHUD();music('Battle_01');
  if(save.learned===undefined&&save.time===0)save.learned=false;
  if(save.learned===false)g.lesson=1;
  else enableItems();
  sfx('pickup_green_blade');
  burst(g.p.x,g.p.y+1,heroes.GRASS[3],18);
  animate(g.p,.12);view(0);
}
function makeStageRig(stage){
  const nodes=new Map([[0,environment]]);
  stageTracks=[];stageTime=0;
  for(const node of stage.nodes){
    const bone=new T.Group();
    bone.name=node.name;
    bone.position.fromArray(node.p);bone.quaternion.fromArray(node.q);bone.scale.fromArray(node.s);
    nodes.get(node.parent).add(bone);nodes.set(node.id,bone);
    for(const [key,frames] of Object.entries(node.tracks)){
      const Track=key==='q'?T.QuaternionKeyframeTrack:frames[0].length===2?T.NumberKeyframeTrack:T.VectorKeyframeTrack;
      const track=new Track(key,frames.map(f=>f[0]),frames.flatMap(f=>f.slice(1)));
      stageTracks.push({bone,key,sample:track.createInterpolant(),period:frames[frames.length-1][0]});
    }
  }
  return nodes;
}
let stageTracks=[],stageTime=0;
function moveStage(dt){
  stageTime+=dt;
  for(const {key,bone,sample,period} of stageTracks){
    const frame=sample.evaluate(period?stageTime%period:0);
    if(key==='q')bone.quaternion.fromArray(frame).normalize();
    else if(key==='p')bone.position.fromArray(frame);
    else if(key==='s')bone.scale.fromArray(frame);
    else for(const mesh of bone.children){
      if(!mesh.isMesh||bone.name==='Monastery')continue;
      if(key==='alpha')mesh.material.opacity=frame[0];
      else mesh.material.map.offset[key==='u'?'x':'y']=frame[0];
    }
  }
}

// The CIN tracks contain root travel. Follow the travelling joint so longer
// moves stay in view, without changing the authored motion of the limbs.
let gallery=null;
const galleryClips=Object.keys(motions).filter(k=>k.startsWith('CIN_'));
const galleryCast=Object.keys(heroes).concat(['ENEMY1','ENEMY2','ENEMY3','BOSS1','BOSS2']);
function clipRoom(delta=0,cast=0){
  if(!gallery){
    clearRun();stageView(0);mode='gallery';camera.fov=43;camera.updateProjectionMatrix();
    gallery={index:0,cast:0,playing:true};
  }
  const g=gallery;
  g.index=(g.index+delta+galleryClips.length)%galleryClips.length;
  g.cast=(g.cast+cast+galleryCast.length)%galleryCast.length;
  const k=galleryClips[g.index],hero=galleryCast[g.cast];
  g.figure?.remove();
  g.figure=new Figure(hero);
  g.figure.play(k);g.figure.root.rotation.y=2.25;
  g.figure.root.position.set(-3,6.1,0);
  g.hip=g.figure.root.getObjectByName('root');
  g.playing=true;g.clock=0;
  const label=k.slice(4).replaceAll('_',' ');
  ui.innerHTML='<div class="gallery"><div class="row corner">'+icon('menu','Back','backIcon')+'</div>'+
    '<div class="clipTitle"><small>ANIMATIONS &nbsp; '+(g.index+1)+' / '+galleryClips.length+'</small><h2>'+label+'</h2></div>'+
    '<div class="corner other">'+icon('clipPause','Pause','pauseButtonIcon')+'</div>'+
    '<div class="row footer">'+icon('clipPrev','Previous','backIcon')+
    button('clipCast',heroes[hero]?.[0]||hero,'','btn green')+
    icon('clipNext','Next','arrowIcon')+'</div></div>';
  galleryView(.1);
}
function galleryView(dt){
  const g=gallery;
  if(!g.playing)dt=0;
  g.figure.mixer.update(dt);
  moveStage(dt);
  const hip=g.hip.getWorldPosition(new T.Vector3());
  const y=7.35+Math.max(0,hip.y-7.15)*.5;
  camera.position.set(hip.x,y+.42,hip.z+5.65);
  camera.lookAt(hip.x,y,hip.z);
  renderer.render(scene,camera);
}
function closeGallery(){
  if(!gallery)return;
  gallery.figure.remove();gallery=null;
  camera.fov=47;camera.updateProjectionMatrix();
}

// Frame indices and timing are taken from the GUI animations in the IPA.
function sheetFX(parent,id,repeat=false){
  if(!parent)return;
  const {cols,count,duration}=sheets[id],rows=Math.ceil(count/cols);
  const el=document.createElement('i');el.className='sheet '+id;
  el.style.backgroundImage='url('+id+'.png)';
  el.style.backgroundSize=cols*100+'% '+rows*100+'%';
  parent.appendChild(el);
  const frames=Array.from({length:count},(_,i)=>({
    offset:i/count,backgroundPosition:(100*(i%cols)/(cols-1))+'% '+(rows===1?0:100*Math.floor(i/cols)/(rows-1))+'%',
    easing:'steps(1,end)'
  }));
  frames.push({...frames[frames.length-1],offset:1});
  const animation=el.animate(frames,{duration:duration*1000,iterations:repeat?Infinity:1});
  animation.onfinish=()=>el.remove();
}
function medalFX(rank){
  const tag=document.createElement('div');tag.id='earned';
  tag.innerHTML=imageTag(['','bronzeIcon','silverIcon','goldMedal'][rank]);
  document.querySelector('#hud')?.append(tag);
  sheetFX(tag,'newMedalAtlas');
  setTimeout(()=>tag.remove(),1700);
}
function enableItems(){
  const next=elements.slice();
  for(let i=0;i<run.stage.ElementSpawner.length;i++){
    if(!next.length)next.push(...elements);
    spawnItem(i,next.splice(Math.floor(Math.random()*next.length),1)[0]);
  }
}
function tutorialStep(){
  document.getElementById('lesson')?.remove();
  document.querySelectorAll('.hint').forEach(e=>e.classList.remove('hint'));
  if(!run?.lesson||!run.hintShown)return;
  const keys=[null,['left','right'],['jump'],['attack']][run.lesson];
  for(const key of keys)document.querySelector('[data-key="'+key+'"]').classList.add('hint');
  const panel=document.createElement('div');
  panel.id='lesson';
  panel.innerHTML='<button data-action="dismiss" aria-label="Skip tutorial">'+imageTag('skipIcon')+'</button>';
  document.getElementById('hud').appendChild(panel);
}
function finishLesson(){
  if(!run?.lesson)return;
  run.lesson=0;run.next=run.time+1.1;save.learned=true;persist();tutorialStep();enableItems();
}
function teach(k){
  if(!run?.lesson||mode!=='play')return;
  if((run.lesson===1&&(k==='left'||k==='right'))||(run.lesson===2&&k==='jump')||
     (run.lesson===3&&k==='attack')){
    if(run.lesson===3)finishLesson();
    else{run.lesson++;run.hintShown=true;tutorialStep()}
  }
}

// Sample both ends of the actual animated weapon, in the reflected game world.
function bladeTrail(a,dt){
  const f=a.figure;
  if(!f.ribbon){
    if(a.attack<=0&&a.spin<=0)return;
    f.base=f.root.getObjectByName('SwordBase');f.tip=f.root.getObjectByName('SwordTip');
    const geometry=new T.BufferGeometry(),indices=[];
    for(let i=0;i<22;i+=2)indices.push(i,i+1,i+2,i+2,i+1,i+3);
    geometry.setIndex(indices);
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(72),3));
    geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(72),3));
    const mat=new T.MeshBasicMaterial({color:heroes[a.kind][3],vertexColors:true,transparent:true,
      side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false});
    f.ribbon=new T.Mesh(geometry,mat);f.ribbon.frustumCulled=false;
    f.samples=[];world.add(f.ribbon);
  }
  const samples=f.samples,geo=f.ribbon.geometry;
  for(const s of samples)s.age+=dt;
  while(samples.length&&(samples[0].age>.16||samples.length>=12))samples.shift();
  if(a.attack>0||a.spin>0)samples.push({age:0,ends:[f.base,f.tip].map(j=>j.getWorldPosition(new T.Vector3()))});
  f.ribbon.visible=samples.length>1;
  if(!f.ribbon.visible)return;
  const {position,color}=geo.attributes;
  samples.forEach(({age,ends},i)=>ends.forEach(({x,y,z},j)=>{
    const fade=(1-age/.16)*(j?.9:.15);
    position.setXYZ(i*2+j,x,y,-z);color.setXYZ(i*2+j,fade,fade,fade);
  }));
  position.needsUpdate=color.needsUpdate=true;geo.setDrawRange(0,6*(samples.length-1));
}

const shieldGeometry=new T.SphereGeometry(1,40,24);
const shields={};
function setShield(a){
  if(run.shield)world.remove(run.shield);
  run.shield=null;
  if(!run.special)return;
  const mat=shields[a.kind]??=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{tint:{value:new T.Color(heroes[a.kind][3])}},
    vertexShader:`varying float rim;
      void main(){
        vec4 point=modelViewMatrix*vec4(position,1.);
        rim=1.-max(0.,dot(normalize(-point.xyz),normalize(normalMatrix*normal)));
        gl_Position=projectionMatrix*point;
      }`,
    fragmentShader:`varying float rim;
      uniform vec3 tint;
      void main(){gl_FragColor=vec4(tint,.07+pow(rim,2.)*.94);}`
  });
  run.shield=new T.Mesh(shieldGeometry,mat);
  world.add(run.shield);
}

const shockRing=new T.RingGeometry(.89,1,64),shotPlane=new T.PlaneGeometry(1,1);
let shotMaterials={};
function projectile(p,dir){
  const obj=new T.Group(),kind=p.kind;
  const image=kind==='LIGHTNING'?'bolt':kind==='FIRE'?'flame':kind==='EARTH'?null:'flash';
  const mat=shotMaterials[kind]??=new T.MeshBasicMaterial({
    color:kind==='EARTH'?0xbcffff:kind==='LIGHTNING'||kind==='FIRE'?0xffffff:heroes[kind][3],
    map:image?texture(image):null,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
  });
  if(kind==='GOLD'){
    const glow=shotMaterials.goldRing??=new T.MeshBasicMaterial({color:0xffbd18,
      transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending});
    for(const scale of [1,1.5]){
      const ring=new T.Mesh(shockRing,glow);
      ring.scale.setScalar(scale);obj.add(ring);
    }
  }else if(kind==='EARTH'){
    const ring=new T.Mesh(shockRing,mat);
    ring.rotation.x=Math.PI*.5;ring.position.y=-.86;obj.add(ring);
  }else{
    const plane=new T.Mesh(shotPlane,mat);
    if(kind==='LIGHTNING'){plane.scale.set(6,2.4,1);plane.position.x=-dir*2.7}
    else plane.scale.setScalar(kind==='FIRE'?2.4:1.8);
    obj.add(plane);
    if(kind!=='LIGHTNING'){
      const col=heroes[kind][3],core=new T.Mesh(sphere,colors[col]??=new T.MeshBasicMaterial({color:col}));
      core.scale.x=1.45;obj.add(core);
    }
  }
  obj.position.set(p.x,p.y+1,-.25);world.add(obj);
  return obj;
}
function animateShot(b){
  const part=b.obj.children[0];
  if(b.kind==='GOLD'){
    b.obj.scale.setScalar(.6+Math.min(.9,(1.1-b.life)*4));
  }else if(b.kind==='LIGHTNING'){
    const length=Math.min(6,(1.1-b.life)*18);
    part.position.x=-b.dir*length*.48;
    part.scale.set(length,Math.sin(b.life*58)>0?2.5:-2,1);
  }else if(b.kind==='EARTH')part.scale.setScalar(.9+(.62-b.life)*4);
  else part.rotation.z=b.life*9;
}

// Share each rigid fragment across defeats. Never read back skinned vertices
// or allocate and upload new vertex buffers during a hit.
const fragments=new Map(),mirrorZ=new T.Matrix4().makeScale(1,1,-1);
function scatter(a){
  const root=a.figure.root;
  root.position.set(a.x,a.y,.12);
  root.updateWorldMatrix(true,true);
  function eject(source,material,transform){
    if(run.effects.length>=125)return;
    if(!fragments.has(source)){
      const geo=source.clone();
      geo.computeBoundingBox();
      const pivot=geo.boundingBox.getCenter(new T.Vector3());
      geo.center();fragments.set(source,{geo,pivot});
    }
    const {geo,pivot}=fragments.get(source);
    const obj=new T.Mesh(geo,material);
    obj.matrix.multiplyMatrices(mirrorZ,transform);
    obj.matrix.decompose(obj.position,obj.quaternion,obj.scale);
    obj.position.copy(pivot).applyMatrix4(obj.matrix);
    world.add(obj);
    const life=.7+Math.random()*.45;
    run.effects.push({obj,life,ttl:life,part:true,size:obj.scale.clone(),dx:a.vx*.48+(Math.random()-.5)*10,
      dy:3+Math.random()*7,dz:Math.random()*4-2});
  }
  const matrix=new T.Matrix4();
  root.traverse(part=>{
    if(!part.isMesh)return;
    if(!part.pieces)return eject(part.geometry,part.material,part.matrixWorld);
    const sk=part.skeleton;
    for(const {joint,geo} of part.pieces)
      eject(geo,part.material,matrix.multiplyMatrices(sk.bones[joint].matrixWorld,sk.boneInverses[joint]));
  });
}
