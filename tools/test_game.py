"""Exercise the exact web payload inside the IPA over loopback with headless Chromium."""
import functools
import shutil
import tempfile
import threading
import zipfile
from pathlib import Path
from time import monotonic
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

with tempfile.TemporaryDirectory(dir='build') as tmp, sync_playwright() as pw:
    with zipfile.ZipFile('build/FinalBattle-arm64.ipa') as ipa:
        assert ipa.testzip() is None
        ipa.extractall(tmp)
    web=Path(tmp)/'Payload/FinalBattle.app/www'
    http=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(QuietHandler,directory=web))
    threading.Thread(target=http.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport=dict(width=844,height=390),has_touch=True)
    errors=[]
    page.on('pageerror',lambda exc:errors.append(str(exc)))
    page.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.goto(f'http://127.0.0.1:{http.server_port}/index.html')
    def wait(expr):
        limit=monotonic()+30
        while not page.evaluate(expr):
            assert monotonic()<limit,(expr,errors)
            page.wait_for_timeout(50)
    def press(action):
        assert not errors,errors
        print('Testing',action,flush=True)
        page.locator('[data-action="'+action+'"]').last.tap()
    def check(expr):
        assert page.evaluate(expr), (expr,errors)
    check('mode==="title" && !!document.querySelector("#intro")')
    press('menu')
    press('options')
    check("save.resolution==='Auto'")
    press('resolution')
    check("save.resolution==='High' && document.querySelector('[data-action=resolution]').textContent.endsWith('High')")
    press('resolution')
    check("save.resolution==='Low' && renderScale===.7")
    press('resolution')
    check("save.resolution==='Auto' && renderScale===1")
    press('back')
    press('clips')
    check('mode==="gallery" && galleryClips.length===10')
    press('clipNext')
    press('clipCast')
    press('clipPause')
    check('!gallery.playing && gallery.index===1 && gallery.cast===1')
    press('clipPrev')
    press('menu')
    press('next')
    press('locked')
    check('document.body.innerText.includes("0 / 5")')
    press('back')
    press('prev')
    press('play')
    wait("run.started")
    page.evaluate("if(mode==='intro')action('fast')")
    wait("mode==='play' && run.p.ground")
    check('''Array.from(document.querySelectorAll('[data-key]')).length===4 &&
        Array.from(document.querySelectorAll('[data-key]')).every(b=>
         b.firstChild.getAttribute('src')===b.dataset.key+'.png' && (b.classList.contains('hint')||Number(getComputedStyle(b).opacity)<0.5))''')
    check('document.querySelectorAll(".hearts img").length===run.p.hp')
    check('run.lesson===1')
    page.locator('[data-key=right]').tap()
    check('run.lesson===2')
    page.locator('[data-key=jump]').tap()
    wait('run.p.y>8')
    page.locator('[data-key=attack]').tap()
    wait('run.p.combo>0')
    check('save.learned && !run.lesson')
    press('pause')
    check('mode==="pause"')
    press('resume')
    check('mode==="play"')
    # Advance the same fixed-step simulation synchronously for deterministic checks.
    check("""() => {
        start(false);
        for(let i=0;i<60*25 && mode==='play';i++) tick(1/60);
        if(mode!=='dying'||run.p.hp!==0||run.p.figure.root.visible||!run.effects.length)return false;
        const clock=run.time;
        for(let i=0;i<20;i++)deathView(.1);
        if(mode!=='dying'||Math.abs(run.time-clock-.2)>.001||Math.abs(camera.position.z-7)>.001)return false;
        for(let i=0;i<9;i++)deathView(.1);
        return mode==='results'&&document.querySelectorAll('.results .statline').length===3;

    }""")
    wait("camera.position.z>24 && [...document.querySelectorAll('.statline')].every(e=>e.offsetHeight>15)")
    press('play')
    check("mode==='play' && !run.introTime")
    wait("run.p.ground")
    check("""() => {
        start(false);
        for(let i=0;i<5;i++){
            spawnEnemy();
            let enemy=run.enemies.pop();
            enemy.x=run.p.x+1;enemy.y=run.p.y;
            run.enemies.push(enemy);
            strike(run.p);tick(1/60);
        }
        return run.effects.some(e=>e.part)&&run.kills===5&&unlocked(1)&&!unlocked(2);
    }""")
    check("""() => {
        for(let k of elements){
            let i=run.items.findIndex(b=>b.kind===k);
            collect(run.items.splice(i,1)[0]);view(0.1);
            if(run.p.figure.motion!=='spin')return false;
            strike(run.p);tick(1/60);view(.05);
            if(!run.shots.some(b=>b.kind===k))return false;
            if(run.p.kind!==k || !document.querySelector('#panel .badge').src.endsWith(k.toLowerCase()+'Logo.png') ||
               !document.querySelector('#panel .name').src.endsWith('name'+k+'.png') ||
               !document.querySelector('#powers .'+k).src.endsWith(k.toLowerCase()+'_active.png'))return false;
        }
        if(!run.bellDue||run.bell)return false;
        for(let i=0;i<32&&run.bellView==null;i++)tick(1/60);
        if(!run.bell||run.bellView!==0)return false;
        const clock=run.time;
        bellCamera(.65);
        if(Math.abs(camera.position.z-10)>.001||run.time!==clock)return false;
        bellCamera(1.35);
        if(run.bellView!==null||run.time!==clock||run.items.at(-1).kind!=='GOLD')return false;
        collect(run.items.pop());view(.1);
        if(run.p.kind!=='GOLD')return false;
        strike(run.p);
        if(!run.shots.some(s=>s.kind==='GOLD'&&s.radius===3.17&&!s.vx)||run.p.move==='spin')return false;
        run.scroll=9;collect(run.items.pop());view(.1);
        return run.p.kind==='SENSEI'&&run.scroll===0&&!!run.shield&&run.special===15;
    }""")
    press('pause')
    press('end')
    press('menu')
    press('upgrade')
    check('document.querySelectorAll(".cast div").length===5')
    press('buy0')
    check('save.stats[0]===0 && save.grades[0]===1')
    page.evaluate("xp(100);for(let i=0;i<4;i++)action('buy0')")
    check('save.stats[0]===1 && save.grades[0]===0')
    page.reload()
    check('save.stats[0]===1 && save.kills[0]===5')
    for j in range(6):
        page.evaluate("""j=>{
          selected=j;start();
          if(!stageTracks.length)throw Error('Missing stage animation');
          run.started=true;
          introView(.1);
          const startPos=camera.position.clone();
          introView(2.5);
          if(camera.position.distanceTo(startPos)<.1)throw Error('Camera did not move');
          introView(1.4);
          run.p.inv=100;
          for(let i=0;i<240;i++)tick(1/60);
          view(.1);
        }""",j)
        wait('Array.from(textureCache.values()).every(t=>t.image&&t.image.width>0)')
        check('mode==="play"&&run.p.ground&&run.enemies.length>0&&renderer.info.render.triangles>100')
        page.screenshot(path=f'build/arena-{j+1}.jpg')
        print('Arena',j+1,'OK')
    check("""() => {
      for(let k of Object.keys(actors.rigs)){
        let fig=new Figure(k);fig.play('run');fig.mixer.update(.2);
        renderer.render(scene,camera);fig.remove();
      }
      return renderer.getContext().getError()===0
    }""")
    check("""() => {
      selected=4;start(false);
      for(let i=0;i<20;i++)tick(1/60);
      if(run.warnings.length!==1||run.enemies.length||!run.puffs.some(p=>p.warning))return false;
      for(let i=0;i<55;i++)tick(1/60);
      if(run.warnings.length||run.enemies.length!==1)return false;
      const p=run.p,e=run.triggers[0];
      p.x=e.trigger[0];p.y=21;wallEntry(p);wallEntry(p);
      if(run.leaves.length!==1||e.count!==10)return false;
      p.x=0;p.y=run.stage.fall-1;p.vy=-5;
      const hp=p.hp;
      tick(1/60);view(.01);
      if(!run.falling||p.hp!==hp-1||p.figure.root.visible)return false;
      for(let i=0;i<92;i++)tick(1/60);
      if(run.falling||p.face!==1||p.inv<=0||Math.abs(p.x-run.stage.PlayerRespawn[0][0])>.1)return false;
      if(run.stage.emitters.length!==2)return false;
      p.hp=1;p.y=run.stage.fall-1;p.vy=-5;
      tick(1/60);
      if(mode!=='dying'||run.effects.length)return false;
      deathView(1.01);
      return mode==='results';
    }""")
    # Exercise every upgrade and both directions. Test the weapon trail
    # with a slow render step and make sure the leftover geometry expires.
    check("""() => {
      const savedRank=save.stats[0];
      selected=0;start(false);run.next=100;
      const p=run.p;
      for(let rank=0;rank<=3;rank++){
        save.stats[0]=rank;
        for(const dir of [-1,1]){
          p.face=dir;change('LIGHTNING');run.shots=[];strike(p);
          if(run.shots.length!==rank+1||run.shots.some(b=>dir*b.vx<=0)||
            Math.abs(run.shots.reduce((n,b)=>n+b.vy,0))>.001)return false;
          change('ICE');run.shots=[];strike(p);
          if(run.shots.length!==rank*2+1||run.shots.some(b=>b.vy!==0||b.vx!==dir*47))return false;
          change('FIRE');run.shots=[];strike(p);
          if(Math.abs(run.shots[0].duration-(.15+.05*rank))>.001)return false;
        }
      }
      save.stats[0]=0;
      // Send Jay's bolt towards an actual wall and check the returning
      // shot, then test a grazing slope, an underside and an enemy hit.
      change('LIGHTNING');run.shots=[];p.face=1;strike(p);
      const bolt=run.shots[0];
      bolt.x=14.5;bolt.y=7;
      advanceShot(bolt,.1);
      if(bolt.vx>=0||bolt.turns.length!==2||Math.abs(bolt.vx+40)>.001)return false;
      bolt.x=0;bolt.y=1.8;bolt.vx=0;bolt.vy=-40;
      advanceShot(bolt,.045);
      if(bolt.vy<=0||bolt.vx>=0||Math.abs(Math.hypot(bolt.vx,bolt.vy)-40)>.01)return false;
      bolt.x=-3;bolt.y=5;bolt.vx=0;bolt.vy=40;
      advanceShot(bolt,.02);
      if(bolt.vy>=0)return false;
      bolt.x=0;bolt.y=7;bolt.vx=40;bolt.vy=0;
      run.enemies=[body('ENEMY2',1,6,2),body('ENEMY2',1.7,6,2)];
      advanceShot(bolt,.06);
      if(!bolt.ended||run.enemies[0].hp!==1||run.enemies[1].hp!==2||advanceShot(bolt,.3))return false;
      for(const a of run.enemies)a.figure.remove();
      run.enemies=[];
      save.stats[0]=savedRank;
      change('EARTH');run.shots=[];p.spin=0;p.face=1;
      run.enemies=[-3,3,9].map(dx=>body('ENEMY1',p.x+dx,p.y,1));
      strike(p);animate(p,.095);
      if(!p.figure.ribbon.visible||p.figure.samples.length<4)return false;
      for(let i=0;i<7;i++)advanceShot(run.shots[0],1/60);
      if(run.enemies.map(a=>a.hp>0).join()!=='false,false,true')return false;
      p.attack=0;animate(p,.31);
      if(p.figure.ribbon.visible)return false;
      change('SENSEI');run.shots=[];p.spin=0;
      run.enemies[2].x=p.x-2;tick(1/60);
      if(run.enemies.length||!run.pulse||run.shots.length)return false;
      clearRun();mode='test';
      return !fx.visible;
    }""")
    for w,h in [(1024,768),(667,375),(932,430)]:
        page.set_viewport_size(dict(width=w,height=h))
        page.evaluate("choose()")
        check("Array.from(document.querySelectorAll('button')).every(b=>{let r=b.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth})")
    browser.close()
    http.shutdown()
    assert not errors,errors
    print('Inputs, combat, defeat, replay, forms, medals, upgrades, saves and layouts OK')
