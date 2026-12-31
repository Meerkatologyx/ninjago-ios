"""Compare the render cost of local builds. This measures WebKit on the host,
including GPU readback, and does not predict an iPhone's frame rate.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import sys
from playwright.sync_api import sync_playwright

setup = """j=>{
  let sceneSeed=501;
  Math.random=()=>((sceneSeed=sceneSeed*16807%2147483647)/2147483647);
  save.learned=true;save.sounds=save.music=false;selected=j;start(false);
  mode='still';run.time=8;run.p.y=6;run.p.x=0;run.cx=0;run.cy=7;
  for(let i=0;i<6;i++){
    spawnEnemy();const a=run.enemies[i];
    a.x=(i-2.5)*2;a.y=6;a.ground=true;a.vx=2;
  }
  run.effects.forEach(e=>world.remove(e.obj));run.effects=[];
  if(run.sparks)run.sparks.length=0;
  // Skip spawn effects for the steady-state comparison. Combat measures them separately.
  if(run.puffs)run.puffs.length=0;
  burst(0,7,0xff5500,48);
  view(.02);
}"""
measure = """()=>{
  const gl=renderer.getContext(),buf=new Uint8Array(4),times=[];
  for(let i=0;i<48;i++){
    const t=performance.now();
    view(.01667);
    gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buf);
    if(i>=12)times.push(performance.now()-t);
  }
  times.sort((a,b)=>a-b);
  return {width:canvas.width,height:canvas.height,calls:renderer.info.render.calls,
          median_ms:Math.round((times[17]+times[18])*5)/10};
}"""
# Stress the same six-enemy waves across builds. Hold render scale fixed to
# isolate workload changes and include spawn, impact and fragment cleanup.
combat = """()=>{
  const gl=renderer.getContext(),pixel=new Uint8Array(4),times=[];
  let seed=22,peakCalls=0,peakPieces=0;
  Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
  start(false);mode='still';
  run.time=5;run.p.y=6;run.p.x=run.cx=-2.95;run.cy=7;run.next=500;
  run.items.forEach(i=>i.x=35);run.p.inv=100;
  for(let i=-6;i<95;i++){
    mode='play';
    const startTime=performance.now();
    if(i>=0&&i%30===0){
      for(let j=0;j<6;j++){
        spawnEnemy();const a=run.enemies[run.enemies.length-1];a.x=run.p.x+.5+j*.32;a.y=6.1;
      }
    }
    if(i>=0&&i%30===3)strike(run.p);
    if(i>=0)tick(1/60);
    view(1/60);mode='still';
    gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
    if(i<0)continue;
    times.push(performance.now()-startTime);
    peakCalls=Math.max(peakCalls,renderer.info.render.calls);
    peakPieces=Math.max(peakPieces,run.effects.length);
  }
  times.sort((a,b)=>a-b);
  return {median_ms:times[47],p95_ms:times[90],peakCalls,peakPieces};
}"""
with sync_playwright() as playwright:
    browser=playwright.webkit.launch(executable_path=playwright.webkit.executable_path)
    for path in sys.argv[1:] or ['build/FinalBattle-arm64.ipa']:
        print(Path(path).name,flush=True)
        with TemporaryDirectory(dir='build') as tmp, ZipFile(path) as archive:
            archive.extractall(tmp)
            page=browser.new_page(viewport=dict(width=844,height=390),has_touch=True,
                                  is_mobile=True,device_scale_factor=3)
            page.goto((Path(tmp)/'Payload/FinalBattle.app/www/index.html').resolve().as_uri())
            page.wait_for_timeout(1100)
            for arena in [0,4,5]:
                page.evaluate(setup,arena)
                for _ in range(100):
                    if page.evaluate("[...textureCache.values()].every(t=>t.image?.width)"):
                        break
                    page.wait_for_timeout(50)
                else:
                    raise RuntimeError('Scene textures failed to load')
                print(arena+1,page.evaluate(measure),flush=True)
                if arena==0:
                    print('Combat',page.evaluate(combat),flush=True)
            page.close()
    browser.close()
