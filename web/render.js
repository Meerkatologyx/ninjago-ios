'use strict';
const T=THREE, canvas=document.querySelector('canvas');
const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
const scene=new T.Scene(), camera=new T.PerspectiveCamera(47,1,.3,1800);
const world=new T.Group();
world.scale.z=-1;
scene.add(world);
const sunlight=new T.DirectionalLight(0xfff3df,2.1);
sunlight.position.set(-5,9,5);
scene.add(sunlight,new T.HemisphereLight(0xfffaff,0xb7a8cd,2.15));
// Keep the HUD at device resolution. Limit the 3D backing store separately.
const resolutionModes=['Auto','High','Low'];
const gl=renderer.getContext();
const maxViewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
const maxBuffer=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
let renderScale=1,frameCost=0,observed=0,settled=0;
function setResolution(mode){
  save.resolution=mode;
  renderScale=mode==='Low'?.7:1;
  frameCost=observed=settled=0;
  resize();
}
function adaptResolution(dt){
  if(save.resolution!=='Auto'||dt<=0||dt>.25)return;
  frameCost+=Math.min(.07,dt);observed++;
  // React within a burst of combat. Wait for sustained headroom before
  // growing the backing buffer again, since resizing itself costs a frame.
  if(observed<22)return;
  const avg=frameCost/observed;
  frameCost=observed=0;
  const old=renderScale;
  if(avg>.0205){renderScale=avg>.032?.7:Math.max(.7,renderScale-.15);settled=0}
  else if(avg<.0176){
    if(++settled>=18){renderScale=Math.min(1,renderScale+.15);settled=0}
  }else settled=0;
  if(old!==renderScale)resize();
}
function resize(){
  const w=innerWidth,h=innerHeight;
  if(!w||!h)return;
  // High maps each display pixel to a 3D pixel, subject to WebGL's limits.
  const nativeRatio=Math.min(devicePixelRatio,Math.min(maxViewport[0],maxBuffer)/w,
                             Math.min(maxViewport[1],maxBuffer)/h);
  const ratio=save.resolution==='High'?nativeRatio:
    Math.min(nativeRatio,1.6,1180/w,Math.sqrt(570000/(w*h)))*renderScale;
  renderer.setDrawingBufferSize(w,h,ratio);
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
}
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
    a.anisotropy=1;
    textureCache.set(key,a);
  }
  return textureCache.get(key);
}
let environment;
function stageView(j){
  if(environment){
    clearDebris(true);
    for(const pool of enemyPool.values())for(const fig of pool)fig.dispose();
    enemyPool.clear();
    environment.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}});
    world.remove(environment);
    for(const t of textureCache.values())t.dispose();
    textureCache.clear();
    for(const key in paintCache){paintCache[key].dispose();delete paintCache[key]}
  }
  environment=new T.Group();
  environment.stageIndex=j;world.add(environment);
  scene.background=new T.Color([0xf1ac6b,0xffcca4,0x89bad8,0x201622,0x92b38d,0xe89048][j]);
  const stage=window['stage'+j],nodes=makeStageRig(stage);
  const fog=stage.fog;
  scene.fog=null;
  if(fog){
    const color=new T.Color().setRGB(...fog.rgb,T.SRGBColorSpace);
    scene.fog=fog.density?new T.FogExp2(color,fog.density):new T.Fog(color,fog.near,fog.far);
  }
  for(const b of stage.draw){
    const g=new T.BufferGeometry(),data=new T.InterleavedBuffer(unpack(b.v),7);
    g.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0));
    g.setAttribute('uv',new T.InterleavedBufferAttribute(data,2,3));
    g.setAttribute('uv1',new T.InterleavedBufferAttribute(data,2,5));
    g.setIndex(new T.BufferAttribute(unpack(b.ix,Uint32Array),1));
    const m=new T.MeshBasicMaterial({map:texture(b.tex,b.uv,false,b.anchor),side:T.DoubleSide,alphaTest:.25});
    if(b.tint)m.color.fromArray(b.tint);
    if(b.lm){
      m.lightMap=texture(b.lm,undefined,true);
      m.lightMap.channel=1;
      if(j===2)iceLight(m);
      // Account for the original gamma-space lighting in the two bright
      // outdoor arenas. Leave the sky and non-lightmapped objects unchanged.
      m.lightMapIntensity=j===0?3.7:j===4?4.4:6.4;
    }
    if(/shaft|flame|cloud|water|transparent|acid|Overcast|skyplane|BGMountains|BG_Monastery/i.test(b.name)){
      if(/skyplane/i.test(b.name))m.fog=false;
      m.transparent=true;m.alphaTest=.02;m.depthWrite=false;
      if(/shaft|flame/i.test(b.name))m.blending=T.AdditiveBlending;
    }
    const object=new T.Mesh(g,m);object.name=b.name;
    // Reject distant forest fragments behind the opaque walkways and trees.
    if(j===4&&!m.transparent){
      if(b.name.startsWith('platform_'))object.renderOrder=-3;
      if(b.name==='pineTree_wood')object.renderOrder=-2;
    }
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
// Group skinned limbs by material. A joint can have several bind matrices,
// so identify each palette entry by joint AND inverse bind transform.
const palettes=new Map();
function skinBatches(kind,nodes){
  if(palettes.has(kind))return palettes.get(kind);
  const groups=new Map();
  for(const n of nodes){
    const name=JSON.stringify(n.mat);
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(n);
  }
  const batches=[];
  for(const group of groups.values()){
    const ids=[],inv=[],palette=new Map(),parts=[],indices=[];
    const attrs={position:[],normal:[],uv:[],skinIndex:[],skinWeight:[]};
    for(const n of group){
      const geo=shape(n.mesh),offset=attrs.position.length/3;
      const remap=n.bones.map((id,i)=>{
        const m=actors.meshes[n.mesh].bind[i],key=id+':'+m;
        if(!palette.has(key)){
          palette.set(key,ids.length);ids.push(id);inv.push(new T.Matrix4().set(...m));
        }
        return palette.get(key);
      });
      for(const [key,dst] of Object.entries(attrs)){
        for(const v of geo.attributes[key].array)dst.push(key==='skinIndex'?remap[v]:v);
      }
      for(const v of geo.index.array)indices.push(offset+v);
      // A broken piece moves rigidly with its dominant bone at impact.
      const weights=new Float32Array(n.bones.length);
      geo.attributes.skinIndex.array.forEach((b,i)=>weights[b]+=geo.attributes.skinWeight.array[i]);
      const joint=remap[weights.indexOf(Math.max(...weights))];
      parts.push({joint,geo});
    }
    const geometry=new T.BufferGeometry();
    for(const [k,a] of Object.entries(attrs)){
      const Type=k==='skinIndex'?Uint16Array:Float32Array;
      geometry.setAttribute(k,new T.BufferAttribute(new Type(a),shape(group[0].mesh).attributes[k].itemSize));
    }
    geometry.setIndex(indices);
    batches.push({geometry,mat:group[0].mat,ids,inv,parts});
  }
  palettes.set(kind,batches);return batches;
}
const enemyPool=new Map();
class Figure{
  constructor(kind){
    if(kind.startsWith('ENEMY')||kind.startsWith('BOSS')){
      if(!enemyPool.has(kind))enemyPool.set(kind,[]);
      this.pool=enemyPool.get(kind);
      const recycled=this.pool.pop();
      if(recycled){
        recycled.pooled=false;
        recycled.root.visible=true;
        world.add(recycled.root);
        if(recycled.ribbon)world.add(recycled.ribbon);
        recycled.play('idle');recycled.mixer.update(0);
        return recycled;
      }
    }
    const joints={},skins=[];
    const build=(n,base=false)=>{
      const obj=new T.Bone();
      joints[n.id]=obj;obj.name=n.name;
      if(!base){
        obj.position.fromArray(n.p);
        obj.quaternion.fromArray(n.q);
        obj.scale.fromArray(n.s);
      }
      if(n.bones)skins.push(n);
      else if(n.mesh)obj.add(new T.Mesh(shape(n.mesh),paint(n.mat)));
      for(const child of n.kids)obj.add(build(child));
      return obj;
    };
    this.root=build(actors.rigs[kind],true);
    this.skeletons=skinBatches(kind,skins).map(batch=>{
      const part=new T.SkinnedMesh(batch.geometry,paint(batch.mat));
      part.frustumCulled=false;part.pieces=batch.parts;
      const sk=new T.Skeleton(batch.ids.map(id=>joints[id]),batch.inv);
      part.bind(sk,new T.Matrix4());this.root.add(part);return sk;
    });
    if(kind==='GOLD')this.root.traverse(part=>{
      if(part.isMesh){
        const original=part.material,key='gold:'+original.uuid;
        if(!paintCache[key]){
          const mat=original.clone();mat.emissive.set(0xffba00);mat.emissiveIntensity=.59;
          paintCache[key]=mat;
        }
        part.material=paintCache[key];
      }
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
    if(this.pooled)return;
    if(!this.pool||this.pool.length>=6){this.dispose();return}
    this.mixer.stopAllAction();
    this.motion=null;this.action=null;
    world.remove(this.root);
    if(this.lit)this.root.traverse(part=>{if(part.basePaint)part.material=part.basePaint});
    this.lit=false;
    if(this.ribbon){
      this.ribbon.visible=false;this.samples.length=0;world.remove(this.ribbon);
    }
    this.pooled=true;this.pool.push(this);
  }
  dispose(){
    this.mixer.stopAllAction();this.mixer.uncacheRoot(this.root);
    this.skeletons.forEach(s=>s.dispose());
    if(this.ribbon){
      world.remove(this.ribbon);this.ribbon.geometry.dispose();this.ribbon.material.dispose();
    }
    world.remove(this.root);
  }
}
