'use strict';
const T=THREE, canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
const scene=new T.Scene(), camera=new T.PerspectiveCamera(47,1,.3,1800);
const world=new T.Group();
world.scale.z=-1;
scene.add(world);
const sunlight=new T.DirectionalLight(0xfff3df,2.1);
sunlight.position.set(-5,9,5);
scene.add(sunlight,new T.HemisphereLight(0xfffaff,0xb7a8cd,2.15));
function resize(){
  renderer.setPixelRatio(Math.min(2,devicePixelRatio,1700/innerWidth));
  renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
}
resize();
addEventListener('resize',resize);
function unpack(data,Type=Float32Array){
  const raw=atob(data), b=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)b[i]=raw.charCodeAt(i);
  return new Type(b.buffer);
}
const textureCache=new Map(),shapeCache={},paintCache={},loader=new T.TextureLoader();
function texture(id,uv=[1,1,0,0],light=false,instance=0){
  let key=id+'_'+uv+'_'+instance;
  if(!textureCache.has(key)){
    const a=loader.load(textures[id]);
    if(!light)a.colorSpace=T.SRGBColorSpace;
    a.wrapS=a.wrapT=T.RepeatWrapping;
    a.repeat.fromArray(uv);
    a.offset.fromArray(uv,2);
    a.anisotropy=2;
    textureCache.set(key,a);
  }
  return textureCache.get(key);
}
let environment;
function stageView(j){
  if(environment){
    environment.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});
    world.remove(environment);
    for(const t of textureCache.values())t.dispose();
    textureCache.clear();
    for(const m of Object.values(shotMaterials))m.dispose();
    shotMaterials={};
    for(const key in paintCache){paintCache[key].dispose();delete paintCache[key]}
  }
  environment=new T.Group();
  world.add(environment);
  scene.background=new T.Color([0xf1ac6b,0xffcca4,0x89bad8,0x201622,0x92b38d,0xe89048][j]);
  const stage=window['stage'+j],nodes=makeStageRig(stage);
  for(const b of stage.draw){
    const g=new T.BufferGeometry(),data=new T.InterleavedBuffer(unpack(b.v),7);
    g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0));
    g.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,3));
    g.setAttribute('uv1',new T.InterleavedBufferAttribute(data,2,5));
    g.setIndex(new T.BufferAttribute(unpack(b.ix,Uint32Array),1));
    const m=new T.MeshBasicMaterial({map:texture(b.tex,b.uv,false,b.anchor),side:T.DoubleSide,alphaTest:.25});
    if(b.lm){
      m.lightMap=texture(b.lm,undefined,true);
      m.lightMap.channel=1;
      m.lightMapIntensity=6.4;
    }
    if(/shaft|flame|cloud|water|transparent|acid|Overcast|skyplane|BGMountains|BG_Monastery/i.test(b.name)){
      m.transparent=true;m.alphaTest=.02;m.depthWrite=false;
      if(/shaft|flame/i.test(b.name))m.blending=T.AdditiveBlending;
    }
    const object=new T.Mesh(g,m);object.name=b.name;
    nodes.get(b.anchor).add(object);
  }
}
function shape(key){
  if(!shapeCache[key]){
    const raw=actors.meshes[key],g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(unpack(raw.p),3));
    g.setAttribute('uv',new T.BufferAttribute(unpack(raw.uv),2));
    const ix=unpack(raw.ix,Uint16Array);
    for(let i=0;i<ix.length;i+=3){let t=ix[i];ix[i]=ix[i+2];ix[i+2]=t}
    g.setIndex(new T.BufferAttribute(ix,1));
    if(raw.bi){
      g.setAttribute('skinIndex',new T.BufferAttribute(unpack(raw.bi,Uint16Array),4));
      g.setAttribute('skinWeight',new T.BufferAttribute(unpack(raw.bw),4));
    }
    g.computeVertexNormals();
    shapeCache[key]=g;
  }
  return shapeCache[key];
}
function paint([name,img,uv]){
  let key=name+img+uv;
  return paintCache[key]??=new T.MeshPhongMaterial({map:texture(img,uv),side:T.DoubleSide,shininess:26,specular:0x333333});
}
const motions={};
for(const [k,tracks] of Object.entries(actors.clips)){
  motions[k]=new T.AnimationClip(k,-1,tracks.map(([joint,field,frames])=>{
    let Track=field==='quaternion'?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack;
    return new Track(joint+'.'+field,frames.map(f=>f[0]),frames.flatMap(f=>f.slice(1)));
  }));
}
class Figure{
  constructor(kind){
    const joints={},skins=[];
    const build=(n,base=false)=>{
      const obj=new T.Bone();
      joints[n.id]=obj;obj.name=n.name;
      if(!base){
        obj.position.fromArray(n.p);
        obj.quaternion.fromArray(n.q);
        obj.scale.fromArray(n.s);
      }
      if(n.mesh){
        const part=n.bones?new T.SkinnedMesh(shape(n.mesh),paint(n.mat)):new T.Mesh(shape(n.mesh),paint(n.mat));
        if(n.bones){skins.push([part,n]);part.frustumCulled=false}
        obj.add(part);
      }
      for(const child of n.kids)obj.add(build(child));
      return obj;
    };
    this.root=build(actors.rigs[kind],true);
    this.skeletons=skins.map(([part,n])=>{
      const bones=n.bones.map(id=>joints[id]);
      const inv=actors.meshes[n.mesh].bind.map(a=>new T.Matrix4().set(...a));
      const sk=new T.Skeleton(bones,inv);
      part.bind(sk,new T.Matrix4());
      return sk;
    });
    world.add(this.root);
    this.mixer=new T.AnimationMixer(this.root);
    this.play('idle');
    this.mixer.update(0);
  }
  play(k){
    if(k===this.motion)return;
    this.motion=k;
    if(this.action)this.action.fadeOut(.068);
    this.action=this.mixer.clipAction(motions[k]).reset().fadeIn(.068).play();
  }
  remove(){
    this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root);
    this.skeletons.forEach(s=>s.dispose());
    if(this.ribbon){
      world.remove(this.ribbon);this.ribbon.geometry.dispose();this.ribbon.material.dispose();
    }
    world.remove(this.root);
  }
}
