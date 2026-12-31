"""Exercise file-origin WebKit behavior, including local WebGL texture restrictions."""
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
import zipfile
from playwright.sync_api import sync_playwright

with TemporaryDirectory(dir='build') as tmp, sync_playwright() as pw:
    with zipfile.ZipFile('build/FinalBattle-arm64.ipa') as ipa:
        ipa.extractall(tmp)
    browser=pw.webkit.launch(executable_path=pw.webkit.executable_path)
    page=browser.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
    page.add_init_script('''window.mediaPlayers=0;
        window.Audio=new Proxy(window.Audio,{construct(target,args){
          window.mediaPlayers++;
          return Reflect.construct(target,args);
        }});''')
    page.goto((Path(tmp)/'Payload/FinalBattle.app/www/index.html').resolve().as_uri())

    def wait(condition):
        limit=monotonic()+20
        while not page.evaluate(condition):
            assert monotonic()<limit,(condition,errors)
            page.wait_for_timeout(75)

    assert page.evaluate("!navigator.audioSession || navigator.audioSession.type==='playback'")
    page.locator('[data-action=menu]').tap()
    wait('bgm?.track==="Theme_02" && bgm?.source?.loop && audioCtx.state==="running"')
    page.locator('[data-action=options]').tap()
    page.locator('[data-action=music]').tap()
    wait('!save.music && !bgm.source && bgm.paused')
    page.locator('[data-action=music]').tap()
    wait('save.music && !!bgm.source && !bgm.paused')
    page.locator('[data-action=back]').tap()
    page.locator('[data-action=play]').last.tap()
    wait('mode==="intro" && run.started && run.introTime>0 && introVoice?.source?.buffer?.duration>0 && introVoice.id===run.stage.intro.sound')
    page.locator('[data-action=fast]').tap()
    wait('run.p.ground && renderer.info.render.triangles>100')
    wait('run.lesson===1 && !run.items.length && document.querySelectorAll(".hint").length===2')
    wait('decoded.has("lloyd_attack") && decoded.has("pl_land")')
    wait('bgm.track==="Battle_01" && bgm.source?.loop && !bgm.paused && !introVoice')
    wait('bgm.buffer.duration>100 && audioCtx.currentTime>bgm.started+.1')
    page.locator('[data-action=dismiss]').tap()
    wait('!run.lesson && save.learned')
    wait('orbMap.image?.width===512 && fx.material.uniforms.atlas.value.image?.width===1024 && new Set(run.items.filter(i=>i.obj.geometry===orbGeo).map(i=>i.kind)).size===4')
    page.locator('[data-key=jump]').tap()
    wait('run.p.y>8')
    page.locator('[data-action=pause]').tap()
    wait('bgm.paused && !bgm.source && bgm.offset>0')
    offset=page.evaluate('bgm.offset')
    page.locator('[data-action=resume]').tap()
    wait('!bgm.paused && !!bgm.source')
    assert page.evaluate('bgm.offset')==offset
    page.locator('[data-action=pause]').tap()
    page.locator('[data-action=end]').tap()
    page.locator('[data-action=play]').tap()
    wait('mode==="play" && run.time>0 && localStorage.getItem(saveKey)!==null')
    wait('!run.lesson && !run.introTime')
    page.evaluate("change('SENSEI')")
    wait("!!shieldVoice?.source?.loop")
    page.evaluate("pause()")
    wait("!shieldVoice && bgm.paused")
    page.evaluate("action('resume')")
    wait("!!shieldVoice?.source?.loop")
    page.evaluate("change('GOLD')")
    wait("!shieldVoice")
    page.evaluate('''() => {
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    }''')
    wait("audioCtx.state==='suspended' && mode==='pause' && bgm.paused")
    page.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    wait("audioCtx.state==='running' && bgm.paused")
    assert page.evaluate('mediaPlayers===0 && !document.querySelector("audio,video")')
    assert not errors,errors
    browser.close()
    print('Offline WebKit rendering, pickups, music playback state, jumping, restart and storage OK')
