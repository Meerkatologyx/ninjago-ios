"""Check the executable, platform, permissions and resource inventory without an SDK."""
from pathlib import Path
import plistlib
import struct
import sys
import zipfile

path=Path(sys.argv[1] if len(sys.argv)>1 else 'build/FinalBattle-arm64.ipa')
with zipfile.ZipFile(path) as ipa:
    assert ipa.testzip() is None
    base='Payload/FinalBattle.app/'
    names=ipa.namelist()
    assert len(names)==len(set(names)) and all(n.startswith(base) and '..' not in n for n in names)
    info=plistlib.loads(ipa.read(base+'Info.plist'))
    assert info['MinimumOSVersion']=='15.0'
    binary=base+info['CFBundleExecutable']
    assert (ipa.getinfo(binary).external_attr>>16)&0o111==0o111
    data=ipa.read(binary)
    magic,cpu,subtype,kind,count,size,flags=struct.unpack_from('<7I',data)
    assert (magic,cpu,kind)==(0xfeedfacf,0x0100000c,2)
    assert flags&0x200000
    commands={}
    libs=[]
    p=32
    for _ in range(count):
        cmd,length=struct.unpack_from('<II',data,p)
        assert length>=8 and p+length<=len(data)
        commands[cmd]=data[p:p+length]
        if cmd==12:
            offset=struct.unpack_from('<I',data,p+8)[0]
            libs.append(data[p+offset:p+length].split(b'\0')[0].decode())
        p+=length
    assert p==32+size and 0x80000028 in commands # LC_MAIN
    assert struct.unpack_from('<II',commands[0x32],8)==(2,15<<16) # iOS device
    assert all(any(l.endswith('/'+name) for l in libs) for name in ['UIKit','WebKit','Foundation'])
    assert any('/AVFoundation.framework/' in lib or '/AVFAudio.framework/' in lib for lib in libs)
    assert b'_AVAudioSessionCategoryPlayback' in data and b'setCategory:withOptions:error:' in data
    assert 'audio' not in info.get('UIBackgroundModes',[])
    assert not any(n.endswith(('.dll','.assets','.ipa','.mobileprovision')) or 'iTunesMetadata' in n for n in names)
    web=base+'www/'
    for asset in ['index.html','audio.js','motion.js','effects.js','ambient.js','sounds.js','sheets.js','game.js','style.css','ui.js','render.js','textures.js','actors.js','three.min.js']+['stage%d.js'%i for i in range(6)]:
        assert len(ipa.read(web+asset))>0
    print(path.name,info['CFBundleIdentifier'],'ARM64 iOS 15+',len(names),'entries, no provisioning profile')
