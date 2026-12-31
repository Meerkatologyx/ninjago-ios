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
    if(!environment.ready){prepareCombat();return}
    if(performance.now()-g.loadAt<690)return;
    if(![...textureCache.values()].every(t=>t.image?.width)&&performance.now()-g.loadAt<3500)return;
    // Initialize only the combat textures missing from the camera fly-in.
    // Upload at most one per frame while the loading panel is still visible.
    if(!g.warmTextures)g.warmTextures=[mist.material.uniforms.atlas.value,orbMap,trailMap,fx.material.uniforms.atlas.value,
      ...new Set(Object.values(paintCache).map(m=>m.map))];
    if(g.warmTextures.length){
      const map=g.warmTextures.pop();
      if(map?.image?.width)renderer.initTexture(map);
      return;
    }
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
  sprites=0;drawAmbient();finishBatch(fx,sprites);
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
  puff(g.p.x,g.p.y+1);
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

// Sample at least 60 poses per second during a slash. Smooth both moving
// edges separately so a slow frame never cuts a chord through the blade.
const trailMap=loader.load(textures.trail),maxSamples=40,subdivisions=4;
function makeTrail(a){
  const f=a.figure,rows=maxSamples*subdivisions;
  f.base=f.root.getObjectByName('SwordBase');f.tip=f.root.getObjectByName('SwordTip');
  const geometry=new T.BufferGeometry(),indices=[];
  for(let i=0;i<2*(rows-1);i+=2)indices.push(i,i+1,i+2,i+2,i+1,i+3);
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(rows*6),3));
  geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(rows*4),2));
  const mat=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{stripes:{value:trailMap},tint:{value:new T.Color(heroes[a.kind]?.[3]??0xffd4c3)}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec3 tint; uniform sampler2D stripes; varying vec2 st;
      void main(){
        float grain=texture2D(stripes,vec2(st.x,.12+.72*st.y)).r;
        float edge=smoothstep(.89,.99,st.y);
        float fade=pow(st.x,1.9)*smoothstep(.05,.5,st.y);
        gl_FragColor=vec4(mix(tint,vec3(1.),.42*edge),fade*(.12+.51*grain+.47*edge));
      }`
  });
  mat.forceSinglePass=true;
  f.ribbon=new T.Mesh(geometry,mat);f.ribbon.frustumCulled=false;f.ribbon.renderOrder=2;
  f.samples=[];world.add(f.ribbon);
}
const trailPoint=new T.Vector3();
function bladeTrail(a,dt){
  const f=a.figure,active=a.attack>0||a.spin>0;
  if(!f.ribbon)makeTrail(a);
  const samples=f.samples,geo=f.ribbon.geometry;
  for(const s of samples)s.age+=dt;
  while(samples.length&&samples[0].age>.30)samples.shift();
  const steps=active?Math.max(1,Math.ceil(dt*60)):1;
  for(let i=1;i<=steps;i++){
    f.mixer.update(dt/steps);
    if(!active)continue;
    const tip=f.tip.getWorldPosition(trailPoint);
    if(samples.length&&tip.distanceToSquared(samples[samples.length-1].ends[1])<.0025)continue;
    if(samples.length>=maxSamples)samples.shift();
    samples.push({age:dt*(1-i/steps),ends:[f.base.getWorldPosition(new T.Vector3()),tip.clone()]});
  }
  const last=samples.length-1;
  f.ribbon.visible=last>0;
  if(!f.ribbon.visible)return;
  const {position,uv}=geo.attributes;
  let n=0;
  for(let i=0;i<last;i++){
    const prev=samples[Math.max(0,i-1)],a=samples[i],b=samples[i+1],next=samples[Math.min(last,i+2)];
    for(let j=0;j<subdivisions+(i===last-1?1:0);j++){
      const t=j/subdivisions,u=t*t,v=u*t;
      const age=a.age+(b.age-a.age)*t;
      for(let k=0;k<2;k++){
        trailPoint.copy(a.ends[k]).multiplyScalar(1-2.5*u+1.5*v)
          .addScaledVector(prev.ends[k],u-.5*(t+v))
          .addScaledVector(b.ends[k],.5*t+2*u-1.5*v)
          .addScaledVector(next.ends[k],.5*(v-u));
        position.setXYZ(n,trailPoint.x,trailPoint.y,-trailPoint.z);
        uv.setXY(n++,Math.max(0,1-age/.3),k);
      }
    }
  }
  position.needsUpdate=uv.needsUpdate=true;geo.setDrawRange(0,3*(n-2));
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

// Share each rigid fragment across defeats. Never read back skinned vertices
// or allocate and upload new vertex buffers during a hit.
const fragments=new Map(),mirrorZ=new T.Matrix4().makeScale(1,1,-1);
// Instances share one centered mesh for each matching part and material.
// Reuse these buffers across fights and replays in the same arena.
const debris=new Map();
function pieceBatch(geo,mat){
  const key=geo.id+':'+mat.id;
  if(!debris.has(key)){
    const batch=new T.InstancedMesh(geo,mat,32);
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.count=0;batch.frustumCulled=false;batch.visible=false;
    world.add(batch);debris.set(key,batch);
  }
  return debris.get(key);
}
function clearDebris(dispose=false){
  for(const batch of debris.values()){
    batch.visible=false;batch.count=0;
    if(dispose){world.remove(batch);batch.dispose()}
  }
  if(dispose)debris.clear();
}
function displayDebris(){
  clearDebris();
  for(const e of run.effects){
    const b=e.batch;
    if(b.count>=b.instanceMatrix.count)continue;
    e.obj.updateMatrix();b.setMatrixAt(b.count++,e.obj.matrix);
  }
  for(const b of debris.values())if(b.count){
    b.instanceMatrix.needsUpdate=true;b.visible=true;
  }
}
function stepDebris(dt){
  let n=0;
  for(const e of run.effects){
    e.ttl-=dt;if(e.ttl<=0)continue;
    const p=e.obj.position;
    p.x+=e.dx*dt;p.y+=e.dy*dt;p.z+=e.dz*dt;
    e.dy-=21*dt;e.obj.rotation.x+=dt*e.rx;e.obj.rotation.z+=dt*e.rz;
    e.obj.scale.copy(e.size).multiplyScalar(Math.min(1,e.ttl/e.life*3));
    run.effects[n++]=e;
  }
  run.effects.length=n;
}
function scatter(a){
  const player=a===run.p;
  const root=a.figure.root;
  root.position.set(a.x,a.y,.12);
  root.updateWorldMatrix(true,true);
  function eject(source,material,transform){
    if(!player&&run.effects.length>=125)return;
    if(!fragments.has(source)){
      const geo=source.clone();
      geo.computeBoundingBox();
      const pivot=geo.boundingBox.getCenter(new T.Vector3());
      geo.center();fragments.set(source,{geo,pivot});
    }
    const {geo,pivot}=fragments.get(source);
    const obj=new T.Object3D(),batch=pieceBatch(geo,material);
    obj.matrix.multiplyMatrices(mirrorZ,transform);
    obj.matrix.decompose(obj.position,obj.quaternion,obj.scale);
    obj.position.copy(pivot).applyMatrix4(obj.matrix);
    const life=player?1.75:.7+Math.random()*.45;
    run.effects.push({obj,batch,life,ttl:life,part:true,size:obj.scale.clone(),
      dx:a.vx*.48+(Math.random()-.5)*(player?4:10),dy:player?1+Math.random()*3:3+Math.random()*7,
      dz:Math.random()*4-2,rx:player?Math.random()*5:9,rz:player?Math.random()*8-4:6});
  }
  const matrix=new T.Matrix4();
  root.traverse(part=>{
    if(!part.isMesh)return;
    if(!part.pieces)return eject(part.geometry,part.basePaint||part.material,part.matrixWorld);
    const sk=part.skeleton;
    for(const {joint,geo} of part.pieces)
      eject(geo,part.basePaint||part.material,matrix.multiplyMatrices(sk.bones[joint].matrixWorld,sk.boneInverses[joint]));
  });
}
