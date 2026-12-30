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
    page.goto((Path(tmp)/'Payload/FinalBattle.app/www/index.html').resolve().as_uri())

    def wait(condition):
        limit=monotonic()+20
        while not page.evaluate(condition):
            assert monotonic()<limit,(condition,errors)
            page.wait_for_timeout(75)

    page.locator('[data-action=menu]').tap()
    page.locator('[data-action=play]').last.tap()
    wait('mode==="intro" && run.started && run.introTime>0 && soundBank.get(run.stage.intro.sound)?.readyState>=2')
    page.locator('[data-action=fast]').tap()
    wait('run.p.ground && renderer.info.render.triangles>100')
    wait('run.lesson===1 && !run.items.length && document.querySelectorAll(".hint").length===2')
    wait('decoded.has("lloyd_attack") && decoded.has("pl_land")')
    wait('bgm.readyState>=2 && !bgm.paused')
    page.locator('[data-action=dismiss]').tap()
    wait('!run.lesson && save.learned')
    wait('Object.keys(spriteCache).length===4 && Object.values(spriteCache).every(s=>s.map.image?.width>0)')
    page.locator('[data-key=jump]').tap()
    wait('run.p.y>8')
    page.locator('[data-action=pause]').tap()
    page.locator('[data-action=end]').tap()
    page.locator('[data-action=play]').tap()
    wait('mode==="play" && run.time>0 && localStorage.getItem(saveKey)!==null')
    wait('!run.lesson && !run.introTime')
    assert not errors,errors
    browser.close()
    print('Offline WebKit rendering, pickups, music playback state, jumping, restart and storage OK')
