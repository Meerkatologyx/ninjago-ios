"""Package the locally recovered resources with an ARM64 app, ready for personal signing."""
from pathlib import Path
from shutil import copyfile
from subprocess import run
import os, platform, plistlib, sys, zipfile

root=Path('build')
www=root/'www'
binary=root/'FinalBattle'
def build_linux():
    # Limit the linker to this list of iOS imports. No private Apple binaries or SDK files.
    stubs={
        'UIKit':['_UIApplicationMain']+['_OBJC_'+prefix+'CLASS_$_'+name for prefix in ('','META') for name in ('UIWindow','UIScreen','UIViewController','UIResponder')],
        'Foundation':['_OBJC_CLASS_$_NSBundle','_OBJC_METACLASS_$_NSObject'],
        'WebKit':['_OBJC_CLASS_$_WKWebView','_OBJC_CLASS_$_WKWebViewConfiguration'],
        'CoreFoundation':['___CFConstantStringClassReference'],
        'libobjc.A':['__objc_empty_cache']+['_objc_'+fn for fn in ('autoreleasePoolPop','autoreleasePoolPush','storeStrong','retainAutoreleasedReturnValue','unsafeClaimAutoreleasedReturnValue','release','msgSend','alloc')],
        'libSystem.B':['dyld_stub_binder']
    }
    paths=[]
    for name,symbols in stubs.items():
        install='/usr/lib/'+name+'.dylib' if name.startswith('lib') else '/System/Library/Frameworks/'+name+'.framework/'+name
        path=root/(name+'.tbd')
        path.write_text(f"""--- !tapi-tbd
tbd-version: 4
targets: [ arm64-ios ]
install-name: '{install}'
exports:
  - targets: [ arm64-ios ]
    symbols: [ {', '.join(symbols)} ]
...
""")
        paths.append(path)
    run([sys.executable,'-m','ziglang','cc','-target','aarch64-ios.15.0','-fobjc-arc','-Os','-c','native/main.m','-o',root/'mobile.o'],check=True)
    run([os.environ.get('LD64','ld64.lld-19'),'-arch','arm64','-platform_version','ios','15.0','18.0','-pie','-no_adhoc_codesign','-o',binary,root/'mobile.o',*paths],check=True)

if platform.system()=='Darwin':
    run(['xcrun','--sdk','iphoneos','clang','-target','arm64-apple-ios15.0','-Os','-fobjc-arc','native/main.m','-framework','Foundation','-framework','UIKit','-framework','WebKit','-o',binary],check=True)
else:build_linux()
orient=['UIInterfaceOrientationLandscapeLeft','UIInterfaceOrientationLandscapeRight']
info=dict(CFBundleIdentifier='org.meerkatologyx.finalbattle',CFBundlePackageType='APPL',
          CFBundleName='FinalBattle',CFBundleExecutable='FinalBattle',CFBundleDisplayName='Ninjago',
          CFBundleVersion='1',CFBundleShortVersionString='1.0',CFBundleInfoDictionaryVersion='6.0',
          CFBundleDevelopmentRegion='en',CFBundleSupportedPlatforms=['iPhoneOS'],LSRequiresIPhoneOS=True,
          MinimumOSVersion='15.0',UIDeviceFamily=[1,2],UIRequiredDeviceCapabilities=['arm64'],
          UISupportedInterfaceOrientations=orient,UIRequiresFullScreen=True,UILaunchScreen={},
          UIStatusBarHidden=True,UIViewControllerBasedStatusBarAppearance=True,
          CFBundleIcons={'CFBundlePrimaryIcon':{'CFBundleIconFiles':['AppIcon60x60']}})
info['CFBundleIcons~ipad']={'CFBundlePrimaryIcon':{'CFBundleIconFiles':['AppIcon76x76','AppIcon83.5x83.5']}}
(root/'Info.plist').write_bytes(plistlib.dumps(info))
if not (www/'actors.js').exists():sys.exit('Run tools/extract.py first.')
three=Path(os.getenv('THREE_ROOT','node_modules/three'))
copyfile(three/'build/three.min.js',www/'three.min.js')
copyfile(three/'LICENSE',www/'Three-LICENSE.txt')
for path in Path('web').iterdir():
    if path.is_file():copyfile(path,www/path.name)
prefix='Payload/FinalBattle.app/'
with zipfile.ZipFile(root/'FinalBattle-arm64.ipa','w',zipfile.ZIP_DEFLATED) as z:
    for path in (binary,root/'Info.plist'):z.write(path,prefix+path.name)
    for n,file in zip([120,180,152,167],['60x60@2x','60x60@3x','76x76@2x~ipad','83.5x83.5@2x~ipad']):
        z.write(root/f'Icon{n}.png',prefix+'AppIcon'+file+'.png')
    for p in sorted(www.iterdir()):
        if p.is_file() and p.name!='check.html':z.write(p,prefix+'www/'+p.name)
