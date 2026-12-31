"""Package the locally recovered resources with an ARM64 app, ready for personal signing."""
from pathlib import Path
from shutil import copyfile
from subprocess import run
import base64, json, os, platform, plistlib, sys, zipfile, stat

root=Path('build')
www=root/'www'
binary=root/'FinalBattle'
def build_linux():
    # Limit the linker to this list of iOS imports. No private Apple binaries or SDK files.
    stubs={
        'UIKit':['_UIApplicationMain']+['_OBJC_'+prefix+'CLASS_$_'+name for prefix in ('','META') for name in ('UIWindow','UIScreen','UIViewController','UIResponder')],
        'Foundation':['_OBJC_CLASS_$_NSBundle','_OBJC_METACLASS_$_NSObject'],
        'AVFoundation':['_OBJC_CLASS_$_AVAudioSession','_AVAudioSessionCategoryPlayback'],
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

if os.getenv('IOS_HOST'):
    copyfile(os.environ['IOS_HOST'],binary)
    assert binary.read_bytes()[:8]==bytes.fromhex('cffaedfe0c000001')
elif platform.system()=='Darwin':
    run(['xcrun','--sdk','iphoneos','clang','-target','arm64-apple-ios15.0','-Os','-fobjc-arc','native/main.m','-framework','Foundation','-framework','UIKit','-framework','AVFoundation','-framework','WebKit','-o',binary],check=True)
else:build_linux()
orient=['UIInterfaceOrientationLandscapeLeft','UIInterfaceOrientationLandscapeRight']
info=dict(CFBundleIdentifier='org.meerkatologyx.finalbattle',CFBundlePackageType='APPL',
          CFBundleName='FinalBattle',CFBundleExecutable='FinalBattle',CFBundleDisplayName='Ninjago',
          CFBundleVersion='8',CFBundleShortVersionString='1.0.7',CFBundleInfoDictionaryVersion='6.0',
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
binary.chmod(0o755)
# Package only runtime resources. Keep unrelated files and unused media out.
images=set('''LloydLeafIcon arrowIcon backIcon bronzeIcon damageIconMain emptyHeart
enemiesDefeatedIcon goldMedal helpIcon hudHeart lifeIconMain lockedIcon lvlSelectBackdrop
musicIcon ninjagoTitle optionsIcon pauseButtonBG pauseButtonIcon playIcon replayIcon
silverIcon soundIcon speedIconMain statisticsIcon upgradeCharacterIcon'''.split())
images.update(x+'profileHUD' for x in ['greenLloydi','goldenLloyd','senseiWu','jay','kai','zane','cole'])
images.update(e+'_'+state for e in ('earth','lightning','fire','ice') for state in ('active','inactive'))
images.update('''left right attack jump goldenBell characterHUDPanel characterNameBGslice characterHUDswirl
holsterBG scrollBarFull scrollOn scrollOff xpBar xpBarHoleFill earthLogo fireLogo iceLogo lightningLogo'''.split())
images.update('sparklesAtlas newMedalAtlas upgradePip fullUpgradeBar iOs_attack iOs_jump iOs_left iOs_right skipIcon'.split())
images.update('ninjagoTitleLogo loaderWheel4 loaderBgCircle blueSpeed blueDamage blueLife senseiWuStand'.split())
images.update('''loaderBar_fill loaderBar_bg pointsToSpend pointFull addPointsButtonOff addPointsButtonOver
ratingbarBgEnd ratingbarBgSlice upgradeTitleStripEnd upgradeTitleStripSlice
profileCardGreenLloyd profileCardJay profileCardKai profileCardCole profileCardZane
lloydTitle jayTitle kaiTitle coleTitle zaneTitle'''.split())
images.update('''bottomBarBtn bottomBarBtn_Over levelBox_TL levelBox_TC levelBox_ML levelBox_BL levelBox_BC noticeIconBg forwardSlash
optionBoxTopCorner optionBoxTopMiddle optionBoxBottomCorner optionBoxMiddleBottom
pagination_Edge pagination_Slice panelBGStretch bgSideHighlight lifeSlot iconBgSplash'''.split())
images.update('result'+str(i) for i in range(13))
images.update('''topCorner_Upgrade topMiddle_Upgrade bottomCorner_Upgrade bottomMiddle_Upgrade
footerBar_Center footerBar_Side xpBarBG textStripEnd textStripSlice
buttonUp_TL buttonUp_TC buttonUp_TR buttonUp_ML buttonUp_MC buttonUp_MR buttonUp_BL buttonUp_BC buttonUp_BR'''.split())
images.update('digit'+str(d) for d in range(10))
images.update('name'+k for k in ('GRASS','FIRE','EARTH','LIGHTNING','ICE','SENSEI','GOLD'))
images.update('level'+str(i+1) for i in range(6))
sounds=set('''enemy_attack_01 enemy_spawn_short garmadon_take_hit_01 gold_bell_appears gui_level_up
gui_navigate gui_select gui_spend_point gui_start level_up pickup_earth_blade pickup_fire_blade
pickup_golden_bell pickup_ice_blade pickup_lightning_blade pickup_scroll pl_die pl_jump_01
pl_jump_extended pl_take_hit special_char_end take_hit_01'''.split())
sounds.update('enemy_die_0'+str(i+1) for i in range(8))
sounds.update(x+'_attack' for x in ('jay','kai','cole','zane','lloyd','gold','senseiwu'))
sounds.update('''intro_monastery intro_desert intro_ice intro_cave_with_drill intro_forest intro_temple
pl_roll pl_land pl_footstep_01 pl_footstep_02 pl_footstep_03 pl_footstep_04 pl_jump_02 pl_jump_03
enemy_die_09 enemy_die_10 element_pickup_spawn_short force_field gui_back message_popup'''.split())
sounds.update('enemy_attack_0'+str(i) for i in range(2,10))
sounds.update(prefix+str(i) for prefix in ['garmadon_take_hit_0','take_hit_0'] for i in range(2,5))
resources={'sheets.js','motion.js','effects.js','ambient.js','Three-LICENSE.txt','three.min.js','textures.js','actors.js','index.html','style.css',
           'ui.js','game.js','render.js','audio.js'}
resources.update('stage'+str(i)+'.js' for i in range(6))
resources.update(i+'.png' for i in images)
# Embed the original compressed songs and WAV cues for file-origin Web Audio.
# Avoid media elements and network requests even for the intro sequences.
sounds.update(['pickup_green_blade','Ninjago_Battle_LoadingLoop'])
clips={i:base64.b64encode((www/(i+'.wav')).read_bytes()).decode()
       for i in sorted(sounds)}
for track in ('Ninjago_Battle_01','Ninjago_Theme_02'):
    clips[track]=base64.b64encode((www/(track+'.mp3')).read_bytes()).decode()
(www/'sounds.js').write_text('window.cues='+json.dumps(clips,separators=(',',':'))+';')
resources.add('sounds.js')
prefix='Payload/FinalBattle.app/'
with zipfile.ZipFile(root/'FinalBattle-arm64.ipa','w',zipfile.ZIP_DEFLATED) as z:
    for path in (binary,root/'Info.plist'):z.write(path,prefix+path.name)
    for n,file in zip([120,180,152,167],['60x60@2x','60x60@3x','76x76@2x~ipad','83.5x83.5@2x~ipad']):
        z.write(root/f'Icon{n}.png',prefix+'AppIcon'+file+'.png')
    for filename in sorted(resources):
        z.write(www/filename,prefix+'www/'+filename)
    for entry in z.infolist():
        entry.external_attr=(stat.S_IFREG|(0o755 if entry.filename==prefix+binary.name else 0o644))<<16
