'use strict';

// Atlas order matches the Unity texture IDs in extract.py. All additive
// particles, including the horizontal ground planes, share one draw call.
const SWIRL=0,FLAME=1,SNOW=2,ARC=3,STAR=4,SPOT=5,EMBER=6,HALO=7,
      RING=8,DUST=9,BOLT=10,FORK=11,CORE=12,GLOW=15;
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
let sprites=0,batch=fxGeo;
function mote(tile,x,y,w,h,color,alpha,angle=0,z=-.54,ground=false){
  if(sprites>=capacity||alpha<=.005||w===0||h===0)return;
  const c=Math.cos(angle),s=Math.sin(angle),u=tile%4*.25,v=1-(tile>>2)*.25;
  const {position,uv,rgba}=batch.attributes;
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
    const age=run.time-item.born;
    obj.rotation.y=t*2;
    for(let i=0;i<50;i++){
      const u=i<30?age:age-(i-30)/20;
      if(u<0||i<30&&u>=1)continue;
      const f=u%1,d=.27*(1-f),r=.4+f*1.5;
      mote(STAR,x+r*Math.sin(i*23),y+r*Math.cos(i*23),d,d,0xffe676,1-f,i+f*5,-.65);
    }
    mote(EMBER,x,y,4,5,white,1,.6*t,.5);
    mote(STAR,x,y,2.5,2.5,0xffe544,.65+.3*Math.sin(t*5),t,-1);
    return;
  }
  const age=run.time-item.born;
  obj.material.uniforms.flash.value=age<.2?1-.535*age:Math.max(0,.893*(1-age)/.8);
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
    run.shots.push({kind:k,rank,x,y,ox:x,oy:y,dir,power,victims,age:0,duration,radius,
      turns:k==='LIGHTNING'?[{x,y,t:0}]:null,vx:dir*speed*Math.cos(angle),vy:speed*Math.sin(angle),delay:speed?.065:0});
  }
  if(k==='GRASS')add(.43);
  if(k==='FIRE')add([.15,.2,.25,.3][rank],18);
  if(k==='ICE')for(let i=-rank;i<=rank;i++)add([1,1,.3,.5][rank],47,0,i);
  if(k==='LIGHTNING')for(const angle of fanAngles[rank])add(1.5,40,angle*Math.PI/180);
  if(k==='EARTH')add(.51,0,0,0,[4,5.4,6.75,8.37][rank]);
  if(k==='GOLD')add(1/3,0,0,0,3.17);
}
// The original lightning body is a radius .2 sphere with restitution 1,
// no gravity and no friction. Sweep in each collider's local XY frame.
// Check rounded corners separately so grazing hits don't reverse abruptly.
function boltContact(b,seconds){
  let first=seconds,nx=0,ny=0,target=null;
  function box(cx,cy,w,h,c,s,r,enemy){
    const dx=b.x-cx,dy=b.y-cy,x=dx*c+dy*s,y=dy*c-dx*s;
    const vx=b.vx*c+b.vy*s,vy=b.vy*c-b.vx*s;
    if(Math.abs(x)>w+r+Math.abs(vx)*first||Math.abs(y)>h+r+Math.abs(vy)*first)return;
    function accept(t,a,d){
      first=t;nx=a*c-d*s;ny=a*s+d*c;target=enemy;
    }
    const ax=x-clamp(x,-w,w),ay=y-clamp(y,-h,h);
    if(ax*ax+ay*ay<r*r){
      if(enemy)accept(0,0,0);
      else if(ax*vx+ay*vy<0){
        const len=Math.hypot(ax,ay);accept(0,ax/len,ay/len);
      }
      return;
    }
    const sx=vx>0?-1:1,sy=vy>0?-1:1;
    const tx=(sx*(w+r)-x)/vx,ty=(sy*(h+r)-y)/vy;
    if(tx>=0&&tx<=first&&Math.abs(y+vy*tx)<=h)accept(tx,sx,0);
    if(ty>=0&&ty<=first&&Math.abs(x+vx*ty)<=w)accept(ty,0,sy);
    const v2=vx*vx+vy*vy;
    for(let i=-1;i<=1;i+=2)for(let j=-1;j<=1;j+=2){
      const u=x-i*w,v=y-j*h,p=u*vx+v*vy,disc=p*p-v2*(u*u+v*v-r*r);
      if(p>=0||disc<=0)continue;
      const t=(-p-Math.sqrt(disc))/v2;
      if(t>=0&&t<=first&&(u+vx*t)*i>=0&&(v+vy*t)*j>=0)
        accept(t,(u+vx*t)/r,(v+vy*t)/r);
    }
  }
  for(const solid of run.stage.solids)box(...solid,.2,null);
  for(const a of run.enemies){
    if(a.hp>0&&!b.victims.has(a))box(a.x,a.y+.92,.37,.73,1,0,.2,a);
  }
  return {first,nx,ny,target};
}
function stepBolt(b,dt,t){
  if(b.ended)return t-b.ended<.25;
  let left=Math.min(t,b.duration)-Math.max(0,t-dt);
  for(let i=0;i<5&&left>0;i++){
    const hit=boltContact(b,left);
    b.x+=b.vx*hit.first;b.y+=b.vy*hit.first;left-=hit.first;
    if(hit.target){
      damage(hit.target,b.power,Math.sign(b.vx));b.victims.add(hit.target);
      b.ended=t;break;
    }
    if(!hit.nx&&!hit.ny)break;
    const dot=2*(hit.nx*b.vx+hit.ny*b.vy);
    b.vx-=dot*hit.nx;b.vy-=dot*hit.ny;
    b.turns.push({x:b.x,y:b.y,t:t-left});
    b.x+=hit.nx*.001;b.y+=hit.ny*.001;
  }
  if(t>=b.duration)b.ended=t;
  if(b.ended)impact(b);
  return true;
}
function drawBolt(b,t){
  // Retain bends as the tail passes a wall. Only the tip vanishes on impact.
  let x=b.x,y=b.y,remaining=10-Math.max(0,t-(b.ended??t))*40;
  const angle=Math.atan2(b.vy,b.vx);
  if(!b.ended)mote(CORE,x,y,.91,.17,white,1,angle);
  else mote(EMBER,x,y,2.6,2,0xffcd71,1.45-(t-b.ended)*8);
  for(let i=b.turns.length-1;i>=0&&remaining>0;i--){
    const p=b.turns[i],dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
    if(d<.001)continue;
    const len=Math.min(remaining,d),a=Math.atan2(dy,dx);
    const cx=x-dx*.5*len/d,cy=y-dy*.5*len/d;
    const fade=Math.min(1,remaining*.24);
    mote(BOLT,cx,cy,len,.86,0xffc957,.69*fade,a);
    mote(FORK,cx,cy,len,.76*Math.sin(t*54+i),0xffcb58,.36*fade,a);
    if(i&&t-p.t<.1)mote(EMBER,p.x,p.y,1.5,1.5,white,.8-(t-p.t)*7);
    remaining-=len;x=p.x;y=p.y;
  }
}
function advanceShot(b,dt){
  b.age+=dt;
  if(b.age<=b.delay)return true;
  const t=b.age-b.delay;
  if(b.turns)return stepBolt(b,dt,t);
  if(b.kind==='FIRE'&&t>(b.ended||b.duration))return t<.2+[.2,.4,.6,.7][b.rank];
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
  if(b.ended&&b.kind==='ICE')impact(b);
  return true;
}
function impact(b){
  run.impacts.push({x:b.x,y:b.y,ice:b.kind==='ICE',born:run.time});
}
function drawImpacts(){
  const list=run.impacts;
  let n=0;
  for(const hit of list){
    const {x,y,ice}=hit,t=run.time-hit.born;
    if(t>=.5)continue;
    list[n++]=hit;
    const fade=1-2*t;
    mote(SPOT,x,y,5,5,white,1-t/(ice?.3:.2));
    for(let i=0;i<(ice?20:30);i++){
      const a=i*2.4,d=t*(ice?5:10)*(.45+seed(i)*.55);
      mote(ice?SNOW:STAR,x+d*Math.cos(a),y+d*Math.sin(a),ice?.28:.38,ice?.28:.15,
        ice?white:0xffde74,fade,a+t*4);
    }
  }
  list.length=n;
}
function drawShot(b){
  const {x,y,dir,kind}=b,t=b.age-b.delay;
  if(t<=0)return;
  if(b.turns){drawBolt(b,t);return}
  const fade=b.ended?1-(t-b.ended)/.24:1;
  if(fade<=0&&kind!=='FIRE')return;
  if(kind==='GRASS'){
    for(let i=0;i<7;i++){
      const f=(t-.018*i)/.32;
      if(f<=0||f>=1)continue;
      const d=.65+1.9*f;
      mote(14,x+dir*(.65+2.67*f+.45*Math.sin(i*24)),y+.46*Math.cos(i*17+f*4)+f*.58,
        d,d*(.64+.35*Math.sin(i*6.7)),0x77ff33,.69*(1-f*f),5*f+i);
    }
  }else if(kind==='EARTH'){
    const f=Math.min(1,t/.167),r=b.radius*(.17+.83*f);
    // A ring texture has a transparent center and corners. The gradient
    // used for a line trail would illuminate the entire rectangular plane.
    // Each of Cole's four upgrade prefabs adds one concentric ring.
    for(let j=0;j<=b.rank;j++){
      const width=2*r*(1-.17*j);
      mote(RING,x,y+.015,width,width,white,Math.min(t/.017,(.167-t)/.15),t,0,true);
    }
    for(let i=0;i<20;i++){
      const u=i/20,a=t-u*.125;
      if(a<0)continue;
      const d=1.23+a*4.6;
      const px=x+(i%2?1:-1)*(u*b.radius+.72*a);
      mote(DUST,px,y+.26+a*(2.5+Math.sin(i*7)),d,d,0xffdbb5,(.19+.81*u)*(1.02-2.79*a),i+a*4,.35);
      mote(EMBER,px,y+.14,1.05,1.05,0xffc883,u*(.49-4*a),0,.32);
    }
  }else if(kind==='GOLD'){
    const glow=5*Math.max(0,1-3*t);
    mote(SPOT,x,y,glow,glow,0xffdf60,.92);
    for(let j=0;j<2;j++){
      const peak=j?.017:.033,end=j?.167:.25;
      const f=t/end,alpha=(j?.669:.994)*Math.min(t/peak,(end-t)/(end-peak));
      const d=j?3.4+6.6*f:1.35+7.65*f;
      mote(HALO,x,y,d,d,0xffad0b,alpha,j-t*2);
      mote(GLOW,x,y,d*.97,d*.97,0xffc41a,alpha*.6,t*3);
    }
  }else if(kind==='FIRE'){
    const life=[.2,.4,.6,.7][b.rank],size=[2.5,3,4,6][b.rank];
    for(let i=0;i<5;i++){
      const age=t-i/20;
      if(age<0||age>=life)continue;
      const f=age/life,r=size*(1-.42*f);
      const px=b.ox+dir*(20*age+.27*Math.sin(i*7)),py=b.oy+.5*Math.cos(i*17)+f*.7;
      mote(FLAME,px,py,r,r,0xffd480,1-f,i+age*6);
      mote(EMBER,px,py,r*.77,r*.77,0xffcd79,.67*(1-f));
    }
  }else{
    const length=Math.min(5,Math.abs(x-b.ox)),cx=x-dir*length*.5;
    mote(CORE,cx,y,length*1.3,.047,white,.66*fade);
    mote(SPOT,cx,y,length*1.6,.22,0xc3faff,.95*fade);
    mote(CORE,x,y,1.21,.196,white,fade);
    mote(SPOT,x,y,1.8,.94,0xd7ffff,.7*fade);
    for(let i=0;i<10;i++){
      const f=(t*3+i/10)%1,d=.06+.18*(1-f);
      mote(SNOW,x-dir*length*f,y+.32*Math.sin(i*49+t*5),d,d,white,fade*(1-f),i+t*6);
    }
  }
}
function drawEffects(dt){
  sprites=0;batch=fxGeo;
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
  drawImpacts();drawAmbient();
  finishBatch(fx,sprites);
}
