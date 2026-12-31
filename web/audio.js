'use strict';

// Use one game audio graph. An HTML media element makes even a paused
// soundtrack eligible for the iOS Now Playing controls.
let audioCtx=null,bgm=null,introVoice=null;
const decoded=new Map(),pending=new Map(),voices=new Set();

function decodeCue(id){
  if(decoded.has(id))return Promise.resolve(decoded.get(id));
  if(pending.has(id))return pending.get(id);
  if(!audioCtx||!cues[id])return Promise.resolve(null);
  const bytes=unpack(cues[id],Uint8Array);
  const job=audioCtx.decodeAudioData(bytes.buffer).then(buffer=>{
    if(!id.startsWith('Ninjago_')){
      decoded.set(id,buffer);
      delete cues[id];
    }
    return buffer;
  }).catch(()=>null).finally(()=>pending.delete(id));
  pending.set(id,job);
  return job;
}
function primeEffects(){
  if(audioCtx){
    if(audioCtx.state!=='running')audioCtx.resume().catch(()=>{});
    return;
  }
  if(!window.AudioContext)return;
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
  try{audioCtx=new AudioContext()}catch{return}
  audioCtx.resume().catch(()=>{});
  const queue=Object.keys(cues).filter(id=>!id.startsWith('Ninjago_'));
  function next(){
    if(queue.length)decodeCue(queue.shift()).then(()=>setTimeout(next,8));
  }
  next();
}
function playBuffer(buffer,gain,loop=false,offset=0){
  const source=audioCtx.createBufferSource(),volume=audioCtx.createGain();
  source.buffer=buffer;source.loop=loop;volume.gain.value=gain;
  source.connect(volume);volume.connect(audioCtx.destination);
  source.onended=()=>{
    voices.delete(source);
    if(introVoice?.source===source)introVoice=null;
    source.disconnect();volume.disconnect();
  };
  source.start(0,offset);
  return source;
}
// Keep the selected song only. Save the loop offset on pause, and discard
// stale asynchronous decode results when the player has changed screens.
function pauseMusic(){
  if(!bgm)return;
  bgm.paused=true;
  if(!bgm.source)return;
  bgm.offset=(bgm.offset+audioCtx.currentTime-bgm.started)%bgm.buffer.duration;
  bgm.source.stop();bgm.source=null;
}
async function music(track){
  if(bgm?.track!==track){
    pauseMusic();
    bgm={track,source:null,paused:true,offset:0,buffer:null};
  }
  if(!save.music||document.hidden||!audioCtx){pauseMusic();return}
  const song=bgm;
  song.paused=false;
  if(song.source)return;
  const buffer=song.buffer||await decodeCue('Ninjago_'+track);
  if(!buffer||bgm!==song||song.paused||song.source||document.hidden||!save.music)return;
  song.buffer=buffer;song.started=audioCtx.currentTime;
  song.source=playBuffer(buffer,track==='Battle_01'?.5:.7,true,song.offset);
}
function stopIntro(){
  introVoice?.source?.stop();
  introVoice=null;
}
function stopEffects(){
  shieldAudio(false);
  stopIntro();
  for(const voice of voices)voice.stop();
  voices.clear();
}
async function sfx(id){
  if(!audioCtx||!save.sounds||document.hidden)return;
  const intro=id.startsWith('intro_');
  if(intro)stopIntro();
  const ticket=intro?(introVoice={id,source:null}):null;
  const clip=decoded.get(id)||await decodeCue(id);
  if(!clip||!save.sounds||document.hidden)return;
  if(intro){
    if(introVoice===ticket)ticket.source=playBuffer(clip,.6);
    return;
  }
  if(voices.size>=14){
    const first=voices.values().next().value;voices.delete(first);first.stop();
  }
  const gain=id.includes('footstep')?.35:id.endsWith('_attack')?.48:.7;
  voices.add(playBuffer(clip,gain));
}

// The aura owns its loop independently of the one-shot voice limit.
let shieldVoice=null;
async function shieldAudio(enabled){
  shieldVoice?.source?.stop();
  shieldVoice=null;
  if(!enabled||!audioCtx||!save.sounds||document.hidden)return;
  const ticket=shieldVoice={};
  const clip=decoded.get('force_field')||await decodeCue('force_field');
  if(clip&&shieldVoice===ticket&&mode==='play'&&run?.p.kind==='SENSEI')
    ticket.source=playBuffer(clip,.42,true);
}
