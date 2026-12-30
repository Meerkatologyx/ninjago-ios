"""Compare the render cost of local builds. This measures WebKit on the host,
including GPU readback, and does not predict an iPhone's frame rate.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import sys
from playwright.sync_api import sync_playwright

setup = """j=>{
  save.learned=true;save.sounds=save.music=false;selected=j;start(false);
  mode='still';run.time=8;run.p.y=6;run.p.x=0;run.cx=0;run.cy=7;
  for(let i=0;i<6;i++){
    spawnEnemy();const a=run.enemies[i];
    a.x=(i-2.5)*2;a.y=6;a.ground=true;a.vx=2;
  }
  run.effects.forEach(e=>world.remove(e.obj));run.effects=[];
  if(run.sparks)run.sparks.length=0;
  burst(0,7,0xff5500,48);
  view(.02);
}"""
measure = """()=>{
  const gl=renderer.getContext(),buf=new Uint8Array(4),times=[];
  for(let i=0;i<14;i++){
    const t=performance.now();
    view(.01667);
    gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buf);
    if(i>3)times.push(performance.now()-t);
  }
  times.sort((a,b)=>a-b);
  return {width:canvas.width,height:canvas.height,calls:renderer.info.render.calls,
          median_ms:Math.round((times[4]+times[5])*5)/10};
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
            for arena in [0,4,5]:
                page.evaluate(setup,arena)
                for _ in range(100):
                    if page.evaluate("[...textureCache.values()].every(t=>t.image?.width)"):
                        break
                    page.wait_for_timeout(50)
                else:
                    raise RuntimeError('Scene textures failed to load')
                print(arena+1,page.evaluate(measure),flush=True)
            page.close()
    browser.close()
