'use strict';

// The Unity light cookie is an alpha-only animation. Project it in stage
// space, sampling the 32 frames from one texture without replacing maps.
const iceFrame={value:0};
function iceLight(material){
  const cookie=texture('caustics',undefined,true);
  cookie.generateMipmaps=false;cookie.minFilter=T.LinearFilter;
  material.onBeforeCompile=shader=>{
    shader.uniforms.cookie={value:cookie};shader.uniforms.frameIndex=iceFrame;
    shader.vertexShader='varying vec2 iceUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n iceUV=(position.xy+vec2(.32,.54)*position.z)/12.;');
    shader.fragmentShader='varying vec2 iceUV;uniform sampler2D cookie;uniform float frameIndex;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 cell=vec2(mod(frameIndex,8.),3.-floor(frameIndex/8.));
        float ripple=texture2D(cookie,(cell+.005+.99*fract(iceUV))/vec2(8.,4.)).r;
        diffuseColor.rgb*=.89+vec3(.20,.29,.36)*ripple;`);
  };
}

// Ambient and additive sprites share the same quad writer, with independent
// vertex buffers so that snow cannot displace attacks from the combat batch.
const mist=new T.Mesh(fxGeo.clone(),fx.material.clone());
mist.material.blending=T.NormalBlending;
const ambientMap=loader.load(textures.ambient);
ambientMap.generateMipmaps=false;ambientMap.minFilter=T.LinearFilter;
mist.material.uniforms.atlas.value=ambientMap;
mist.material.forceSinglePass=true;
mist.visible=false;mist.frustumCulled=false;mist.renderOrder=1;world.add(mist);
function finishBatch(mesh,n){
  mesh.visible=n>0;mesh.geometry.setDrawRange(0,n*6);
  if(n)for(const a of Object.values(mesh.geometry.attributes)){
    a.clearUpdateRanges();a.addUpdateRange(0,n*4*a.itemSize);
    a.needsUpdate=true;
  }
}
const tilesByEmitter={Cloudemitter:0,DustSpawner:1,frontSnowEmitter:2,MountainParticles:3,
  shrapnel_ParticleSystem:4,'Dust_Particle System':5,doomParticles:5,WallEmitters:6,Fire:13};
function seed(n){
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function wallEntry(a){
  if(!run.triggers.length)return;
  let entered=null;
  for(const e of run.triggers){
    const [x,y,w,h]=e.trigger;
    if(Math.abs(a.x-x)<w+.4&&Math.abs(a.y+1-y)<h+1){entered=e;break}
  }
  if(entered&&entered!==a.inside)run.leaves.push({e:entered,time:run.time});
  a.inside=entered;
}
function emit(e,i,t){
  const tile=tilesByEmitter[e.name],f=t/e.life;
  const a=seed(7*i+1)-.5,b=seed(7*i+2)-.5,c=seed(7*i+3)-.5;
  const distance=e.speed*t;
  const z=e.p[2]+e.axis[2]*distance+e.spread[2]*c;
  let x=e.p[0]+e.axis[0]*distance+e.spread[0]*a;
  let y=e.p[1]+e.axis[1]*distance+e.spread[1]*b;
  const d=e.size*(.9+.45*c);
  if(tile===6||tile===2)x+=Math.sin(i+2*t)*.5;
  if(tile===4){y-=28*t*t;x+=distance*.4*c}
  if(mode!=='intro'){
    const h=(camera.position.z+z)*.46;
    if(h<.2||Math.abs(y-camera.position.y)>h+d+1||Math.abs(x-camera.position.x)>h*camera.aspect+d+1)return;
  }
  const angle=tile<2?c*.55:b*5+t*(.65+3*c);
  const fade=Math.min(1,8*f,4*(1-f));
  mote(tile,x,y,d,d,white,fade*(tile===13?.58:tile===0?.66:1),angle,z);
}
function shadow(p){
  let floor=-Infinity;
  for(const [l,y,r,end] of run.stage.floors){
    if(p.rx<l||p.rx>r)continue;
    const h=y+(p.rx-l)*(end-y)/(r-l);
    if(h<=p.ry+.2&&h>floor)floor=h;
  }
  if(p.ry-floor<5)mote(7,p.rx,floor+.045,2.3,1.46,white,1-(p.ry-floor)/5,0,-.1,true);
}
function puff(x,y,warning=false){
  run.puffs.push({x,y,born:run.time,warning});
}
function smoke(){
  const list=run.puffs;
  let live=0;
  for(const p of list){
    const age=run.time-p.born;
    if(age>(p.warning?1.5:.5))continue;
    list[live++]=p;
    for(let i=0;i<(p.warning?30:5);i++){
      const t=age-(p.warning?i/30:0);
      if(t<0||t>=.5)continue;
      const d=2.81*(.48+t),x=p.x+(seed(i+12)-.5)*(1.2+3*t);
      mote(8,x,p.y+5*t,d,d,p.warning?0x68616a:white,(1-2*t)*(p.warning?.45:.72),i*5+t,.26);
    }
  }
  list.length=live;
}
function drawAmbient(){
  iceFrame.value=Math.floor(stageTime*30)%32;
  let count=sprites;
  batch=mist.geometry;sprites=0;
  if(run.entered&&!run.falling&&run.p.hp>0)shadow(run.p);
  for(const e of run.stage.emitters){
    if(!e.auto)continue;
    const n=Math.min(e.limit,Math.ceil(e.life*e.rate));
    // Slots are reused only after their previous particle's lifetime.
    const period=Math.max(e.life,n/e.rate),clock=stageTime+period;
    const normalCount=sprites;
    if(e.name==='Fire'){batch=fxGeo;sprites=count}
    for(let i=0;i<n;i++){
      const t=clock-i/e.rate,age=t%period;
      if(age<e.life)emit(e,i+n*Math.floor(t/period),age);
    }
    if(e.name==='Fire'){count=sprites;batch=mist.geometry;sprites=normalCount}
  }
  for(let j=run.leaves.length-1;j>=0;j--){
    const {e,time}=run.leaves[j],t=run.time-time;
    if(t>=e.life){run.leaves.splice(j,1);continue}
    for(let i=0;i<e.count;i++)emit(e,i+Math.round(time*100),t);
  }
  smoke();finishBatch(mist,sprites);
  batch=fxGeo;sprites=count;
}
