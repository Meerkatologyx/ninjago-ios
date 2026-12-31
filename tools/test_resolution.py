"""Exercise the installed web payload at iPhone pixel density in file-origin WebKit."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

with TemporaryDirectory(dir='build') as tmp, sync_playwright() as pw:
    with ZipFile('build/FinalBattle-arm64.ipa') as ipa:
        ipa.extractall(tmp)
    browser=pw.webkit.launch(executable_path=pw.webkit.executable_path)
    page=browser.new_page(viewport={'width':844,'height':390},has_touch=True,
                          is_mobile=True,device_scale_factor=3)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto((Path(tmp)/'Payload/FinalBattle.app/www/index.html').resolve().as_uri())
    def wait(expr):
        for _ in range(250):
            if page.evaluate(expr):return
            page.wait_for_timeout(80)
        raise AssertionError((expr,errors))
    def tap(action):
        page.locator(f'[data-action="{action}"]').last.tap()
    def check(mode,width,height):
        actual=page.evaluate('[save.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight]')
        print('Mode and 3D buffer',actual,flush=True)
        assert actual==[mode,width,height],(actual,errors)
        assert page.evaluate('!gl.isContextLost() && gl.getError()===gl.NO_ERROR')
    check('Auto',1110,513)
    tap('menu')
    tap('options')
    tap('resolution')
    check('High',2532,1170)
    page.reload()
    check('High',2532,1170)
    page.set_viewport_size({'width':932,'height':430})
    wait('canvas.width===2796')
    check('High',2796,1290)
    # Render real geometry at High, then simulate sustained slow frames.
    page.evaluate("save.learned=true;selected=0;start(false);pause()")
    wait("[...textureCache.values()].every(t=>t.image?.width)")
    page.evaluate("for(let i=0;i<90;i++)adaptResolution(.05);view(0)")
    assert page.evaluate("renderer.info.render.triangles>100 && observed===0")
    check('High',2796,1290)
    tap('options')
    tap('resolution')
    check('Low',778,358)
    tap('resolution')
    check('Auto',1111,512)
    page.evaluate("for(let i=0;i<22;i++)adaptResolution(.05)")
    check('Auto',778,358)
    # Simulate an upgrade from 1.0.7 with a saved Low preference and progress.
    page.evaluate("save={xp:73,lowResolution:true};persist()")
    page.reload()
    check('Low',778,358)
    assert page.evaluate("save.xp===73")
    assert not errors,errors
    browser.close()
