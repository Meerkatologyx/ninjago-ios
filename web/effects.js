'use strict';

// Atlas order matches the Unity texture IDs in extract.py. All additive
// particles, including the horizontal ground planes, share one draw call.
const SWIRL=0,FLAME=1,SNOW=2,ARC=3,STAR=4,SPOT=5,EMBER=6,HALO=7,
      RING=8,DUST=9,BOLT=10,FORK=11,CORE=12,WAVE=13,GLOW=15;
const white=0xffffff,capacity=512;
const fxGeo=new T.BufferGeometry(),fxIndices=[];
for(let i=0;i<capacity*4;i+=4)fxIndices.push(i,i+1,i+2,i,i+2,i+3);
fxGeo.setIndex(fxIndices);
for(const [name,size] of [['position',3],['uv',2],['rgba',4]]){
  fxGeo.setAttribute(name,new T.BufferAttribute(new Float32Array(capacity*4*size),size).setUsage(T.DynamicDrawUsage));
}
const fx=new T.Mesh(fxGeo,new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  uniforms:{atlas:{value:loader.load(textures.vfx)}},
  vertexShader:`attribute vec4 rgba; varying vec4 tint; varying vec2 coord;
    void main(){tint=rgba;coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D atlas; varying vec4 tint; varying vec2 coord;
    void main(){gl_FragColor=texture2D(atlas,coord)*tint;}`
}));
// Prevent mip levels from bleeding adjacent tiles into thin, foreshortened rings.
fx.material.uniforms.atlas.value.generateMipmaps=false;
fx.material.uniforms.atlas.value.minFilter=T.LinearFilter;
fx.material.forceSinglePass=true;
fx.visible=false;fx.frustumCulled=false;fx.renderOrder=4;world.add(fx);
let sprites=0;
function mote(tile,x,y,w,h,color,alpha,angle=0,z=-.54,ground=false){
  if(sprites>=capacity||alpha<=.005||w===0||h===0)return;
  const c=Math.cos(angle),s=Math.sin(angle),u=tile%4*.25,v=1-(tile>>2)*.25;
  const {position,uv,rgba}=fxGeo.attributes;
  for(let i=0;i<4;i++){
    const right=i===1||i===2,top=i>=2,j=sprites*4+i;
    const a=(right?.5:-.5)*w,b=(top?.5:-.5)*h,d=a*s+b*c;
    position.setXYZ(j,x+a*c-b*s,ground?y:y+d,ground?z+d:z);
    uv.setXY(j,u+(right?.247:.003),v-(top?.003:.247));
    rgba.setXYZW(j,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,alpha);
  }
  sprites++;
}
function burst(x,y,color,count=10){
  for(let i=0;i<count&&run.sparks.length<100;i++){
    const life=.18+Math.random()*.31;
    run.sparks.push({x,y,color,life,ttl:life,dx:(Math.random()-.5)*10,dy:Math.random()*8,size:.15+Math.random()*.43});
  }
}
function updateSparks(dt){
  let n=0;
  for(const e of run.sparks){
    e.ttl-=dt;if(e.ttl<=0)continue;
    e.x+=dt*e.dx;e.y+=dt*e.dy;e.dy-=21*dt;
    const d=e.size*Math.min(1,2*e.ttl/e.life);
    mote(e.size>.4?STAR:SPOT,e.x,e.y,d,d,e.color,e.ttl/e.life,e.ttl*6);
    run.sparks[n++]=e;
  }
  run.sparks.length=n;
}

// Map the four strips of ElementTextures onto the camera-facing side of
// a sphere. The emblem in each strip is centered a quarter of the way across.
const orbGeo=new T.SphereGeometry(.51,24,16),orbMap=loader.load(textures.elements);
function orb(kind){
  const m=new T.ShaderMaterial({
    uniforms:{art:{value:orbMap},row:{value:{FIRE:.875,EARTH:.625,ICE:.375,LIGHTNING:.125}[kind]},flash:{value:1}},
    vertexShader:`varying vec3 n;
      void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 n; uniform sampler2D art; uniform float row,flash;
      void main(){
        vec3 p=normalize(n);
        vec2 uv=vec2(.25,row)+vec2(.146,.076)*asin(clamp(p.xy,vec2(-1.),vec2(1.)));
        vec3 base=texture2D(art,uv).rgb;
        float shine=pow(max(dot(p,normalize(vec3(-.4,.58,.72))),0.),24.);
        float rim=pow(1.-max(p.z,0.),3.);
        gl_FragColor=vec4(mix(base*(.87+.13*p.z)+.44*shine+.18*rim,vec3(1.),flash),1.);
      }`
  });
  const obj=new T.Mesh(orbGeo,m);world.add(obj);return obj;
}
function removeItem(item){
  world.remove(item.obj);
  if(item.kind!=='GOLD')item.obj.material.dispose();
}
function floatItem(item){
  const t=2*(run.time-item.born)+item.phase;
  item.obj.position.set(item.x+.2*Math.sin(t),item.y+.2*Math.sin(t*1.07+2),-.22+.2*Math.sin(t*.93+4));
}
function drawItem(item){
  const {kind,obj}=item,{x,y}=obj.position,t=run.time+item.phase;
  if(kind==='GOLD'){
    obj.rotation.y=t*2;
    mote(EMBER,x,y,4,5,white,1,.6*t,.5);
    mote(STAR,x,y,2.5,2.5,0xffe544,.65+.3*Math.sin(t*5),t,-1);
    return;
  }
  obj.material.uniforms.flash.value=clamp((1-run.time+item.born)*1.1,0,1);
  if(Math.abs(x-run.cx)>camera.aspect*7+2||Math.abs(y-run.cy)>8)return;
  mote(SPOT,x,y,2.3,2.3,heroes[kind][3],.65,0,.6);
  if(kind==='FIRE'){
    for(let j=0;j<9;j++){
      const f=(t*1.8+j/9)%1;
      mote(FLAME,x+.22*Math.sin(j*51+f*3),y+f*1.35,.92-f*.42,1.45,0xffe474,1.6*(1-f),j*.2-f,.23);
    }
  }else if(kind==='LIGHTNING'){
    for(let j=0;j<3;j++)mote(ARC,x,y,1.6,1.6,white,.84,Math.floor(t*14)*1.9+j*2,.13);
  }else if(kind==='ICE'){
    for(let j=0;j<9;j++){
      const f=(t*.93+j/9)%1,d=.14+.09*Math.sin(j*41);
      mote(SNOW,x+.43*Math.cos(j*46+f),y-f*1.32,d,d,white,1-f,t+j);
    }
  }else{
    for(let j=0;j<3;j++)mote(SWIRL,x,y,1.65,.8+.42*j,0xffda87,.85,t*3+j,.35);
  }
}

// Preserve the launch origin so rings stay centered and traveling attacks
// leave a trail, even after the player changes direction or transforms.
const fanAngles=[[0],[-10,10],[-14,0,14],[-15,-5,5,15]];
function launch(p,power,victims){
  const k=p.kind,rank=save.stats[0],dir=p.face;
  function add(duration,speed=0,angle=0,row=0,radius=0){
    const x=p.x+(speed?dir*(.85-.83*Math.abs(row)):0),y=p.y+(k==='EARTH'?.08:1)+row*.5;
    run.shots.push({kind:k,x,y,ox:x,oy:y,dir,power,victims,age:0,duration,radius,
      vx:dir*speed*Math.cos(angle),vy:speed*Math.sin(angle),angle:dir*angle,delay:speed?.065:0});
  }
  if(k==='GRASS')add(.43);
  if(k==='FIRE')add([.15,.2,.25,.3][rank],18);
  if(k==='ICE')for(let i=-rank;i<=rank;i++)add([1,1,.3,.5][rank],47,0,i);
  if(k==='LIGHTNING')for(const angle of fanAngles[rank])add(1.5,40,angle*Math.PI/180);
  if(k==='EARTH')add(.51,0,0,0,[4,5.4,6.75,8.37][rank]);
  if(k==='GOLD')add(.30,0,0,0,3.17);
}
function advanceShot(b,dt){
  b.age+=dt;
  if(b.age<=b.delay)return true;
  const t=b.age-b.delay;
  if(t>b.duration+(b.vx?.24:0))return false;
  if(b.ended)return t-b.ended<.24;
  if(b.kind==='GRASS')return true;
  if(b.radius&&t>(b.kind==='EARTH'?.101:.16))return true;
  if(b.vx&&t>b.duration){b.ended=t;return true}
  const prev=b.x;
  b.x=b.ox+b.vx*t;b.y=b.oy+b.vy*t;
  const wall=b.dir>0?run.walls[1]+.5:run.walls[0]-.5;
  if(b.vx&&(b.x-wall)*b.dir>=0){b.x=wall;b.ended=t;burst(b.x,b.y,white,6)}
  for(const a of run.enemies){
    if(a.hp<=0||b.victims.has(a))continue;
    const dy=Math.abs(a.y+1-b.y);
    if(b.radius){
      const r=b.radius*Math.min(1,t/(b.kind==='EARTH'?.1:.15));
      if(b.kind==='GOLD'?Math.hypot(a.x-b.x,dy)>r+.45:Math.abs(a.x-b.x)>r+.4||dy>1.55)continue;
    }else if(dy>1.18||a.x<Math.min(prev,b.x)-.78||a.x>Math.max(prev,b.x)+.78)continue;
    damage(a,b.power,b.radius?Math.sign(a.x-b.x):b.dir);b.victims.add(a);
    if(b.kind==='ICE')a.freeze=1.5;
    if(b.kind==='FIRE'||b.kind==='ICE'){b.ended=t;break}
  }
  return true;
}
function drawShot(b){
  const {x,y,dir,kind,angle}=b,t=b.age-b.delay;
  if(t<=0)return;
  const fade=b.ended?1-(t-b.ended)/.24:1;
  if(fade<=0)return;
  if(kind==='GRASS'){
    for(let i=0;i<7;i++){
      const f=(t-.018*i)/.32;
      if(f<=0||f>=1)continue;
      const d=.65+1.9*f;
      mote(SWIRL,x+dir*(.65+2.67*f+.45*Math.sin(i*24)),y+.46*Math.cos(i*17+f*4)+f*.58,
        d,d*(.64+.35*Math.sin(i*6.7)),0x77ff33,.69*(1-f*f),5*f+i);
    }
  }else if(kind==='EARTH'){
    const f=Math.min(1,t/.12),r=b.radius*f;
    mote(WAVE,x,y,2*r,2*r,0xfff6d7,1.55-t*4,t,0,true);
    mote(RING,x,y+.06,1.68*r,.155*r,white,1.45-t*4.2,0,-.65);
    for(let i=0;i<20;i++){
      const u=i/20,a=t-u*.15;
      if(a<0)continue;
      const d=.89+a*4.3;
      const px=x+(i%2?1:-1)*(u*b.radius+.72*a);
      mote(DUST,px,y+.26+a*(2.5+Math.sin(i*7)),d,d,0xffdbb5,(.15+.85*u)*(.83-2.3*a),i+a*4,.35);
      mote(EMBER,px,y+.14,1.05,1.05,0xffc883,u*(.49-4*a),0,.32);
    }
  }else if(kind==='GOLD'){
    for(let j=0;j<2;j++){
      const f=(t-j*.036)/.27;
      if(f<=0||f>=1)continue;
      const d=1.65+f*(j?6.2:8.4);
      mote(HALO,x,y,d,d,0xffad0b,1.52*(1-f*f),j-t*2);
      mote(GLOW,x,y,d*.97,d*.97,0xffc41a,.72*(1-f),t*3);
    }
  }else if(kind==='FIRE'){
    for(let i=0;i<23;i++){
      const lag=i*.007;
      if(lag>t)break;
      const age=lag+(b.ended?t-b.ended:0),r=1.1+age*5;
      const px=x-dir*lag*13+.45*Math.sin(i*7),py=y+.57*Math.cos(i*17)+1.8*age;
      mote(FLAME,px,py,r,r,0xffd480,1.08-age*3.7,i+age*6);
      if(i%3===0)mote(EMBER,px,py,r,r,0xffcd79,.85-age*3);
    }
  }else{
    const ice=kind==='ICE',length=Math.min(ice?5:11,Math.abs(x-b.ox)/Math.cos(angle));
    const dx=dir*Math.cos(angle),dy=dir*Math.sin(angle),cx=x-dx*length*.5,cy=y-dy*length*.5;
    if(ice){
      mote(CORE,cx,cy,length*1.3,.047,white,.66*fade,angle);
      mote(SPOT,cx,cy,length*1.6,.22,0xc3faff,.95*fade,angle);
    }else{
      mote(BOLT,cx,cy,length,1.1*Math.sign(Math.sin(t*71)),0xffc860,.89*fade,angle);
      mote(FORK,cx,cy,length,1.35*Math.cos(t*46),0xffda65,.62*fade,angle);
    }
    mote(CORE,x,y,ice?1.21:.90,.196,white,fade,angle);
    mote(SPOT,x,y,1.8,.94,ice?0xd7ffff:0xffce61,.7*fade,angle);
    for(let i=0;i<10;i++){
      const f=(t*3+i/10)%1,d=.06+.18*(1-f);
      mote(ice?SNOW:EMBER,x-dx*length*f,y-dy*length*f+.32*Math.sin(i*49+t*5),
        d,d,white,fade*(1-f),i+t*6);
    }
  }
}
function drawEffects(dt){
  sprites=0;
  const {p,time,shield}=run;
  for(const b of run.shots)drawShot(b);
  if(p.spin>0){
    const f=1-p.spin/motions.spin.duration,c=heroes[p.kind][3];
    for(let j=0;j<4;j++){
      const u=(f+j*.25)%1,d=2.4+u*2;
      mote(RING,p.rx,p.ry-.55+u*3.88,d,d*.31,c,Math.sin(u*Math.PI),.12*Math.sin(time*9+j),-.94);
    }
    for(let j=0;j<18;j++){
      const u=(f+j/18)%1,d=.19+.49*Math.sin(u*Math.PI);
      mote(STAR,p.rx+1.46*Math.sin(j*39+u*6),p.ry-1+u*4,d,d,c,1,time*3+j,-1);
    }
  }
  if(p.kind==='GOLD'&&p.spin>0){
    mote(EMBER,p.rx,p.ry+1,5,7,0xffd642,.87,0,.3);
    mote(STAR,p.rx,p.ry,3.2,3.2,0xffcf32,.88,time*4);
  }
  if(shield?.visible){
    const d=shield.scale.x*2;
    mote(SWIRL,p.rx,p.ry+1,d,d,0xb7eaff,.35,time*2,-1.4);
    mote(SWIRL,p.rx,p.ry+1,d,d,0xe2ebff,.29,-time*3,-1.5);
    if(run.pulse>0)mote(CORE,p.rx,p.ry+1,d*1.35,d*1.35,white,run.pulse*6,0,-1.6);
  }
  for(const item of run.items)drawItem(item);
  updateSparks(dt);
  fx.visible=sprites>0;fxGeo.setDrawRange(0,sprites*6);
  if(sprites)for(const attribute of Object.values(fxGeo.attributes))attribute.needsUpdate=true;
}
