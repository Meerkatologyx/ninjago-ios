"""Convert local Unity 4 game data for the offline player. No executable code is imported."""
import base64, collections, functools, hashlib, io, json, os, re, struct, sys, zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image
import UnityPy
from UnityPy.helpers.MeshHelper import MeshHandler

root = Path('build')
src = root/'data'
out = root/'www'
src.mkdir(parents=True,exist_ok=True)
out.mkdir(exist_ok=True)
ipa = Path(sys.argv[1])
if hashlib.sha256(ipa.read_bytes()).hexdigest()!='5c4f0a03179d88c28c717cd7ee248f1069aa5ef7e0e5380989e7a8ed69324f24':
    sys.exit('Expected the tested v1.0 ARMv7 release. Other builds need their object IDs checked.')
with zipfile.ZipFile(ipa) as z:
    for p in z.namelist():
        if re.fullmatch(r'Payload/thefinalbattle_appstore.app/Data/(level[0-5]|resources.assets|sharedassets[0-6]\.assets(\.resS)?|unity default resources)',p):
            (src/Path(p).name).write_bytes(z.read(p))
    icon=Image.open(io.BytesIO(z.read('iTunesArtwork'))).convert('RGB')
    for dim in [120,180,152,167]:
        icon.resize((dim,dim),Image.Resampling.LANCZOS).save(root/f'Icon{dim}.png')
env=UnityPy.load(str(src))
files={Path(p).name:f for p,f in env.files.items() if hasattr(f,'objects')}
def shared(k):return f'sharedassets{k}.assets'
S=shared(1)
R='resources.assets'
def objects(f,t):
    return (x for x in files[f].objects.values() if x.type.name==t)
@functools.lru_cache(None)
def read(f,i):return files[f].objects[i].read()
def key(p):
    a=p.deref()
    return Path(a.assets_file.name).name,a.path_id
def get(p):return read(*key(p))
def vec(v):return [round(getattr(v,i),7) for i in 'xyzw' if hasattr(v,i)]
def encode(a,fmt='<f'):
    return base64.b64encode(np.asarray(a,dtype=fmt).tobytes()).decode()
def write(n,a):
    (out/(n+'.js')).write_text('window.'+n+'='+json.dumps(a,separators=(',',':'),allow_nan=False)+';')
def components(t):
    return {p.deref().type.name:get(p) for _,p in get(t.m_GameObject).m_Component if p.deref().type.name in ('MeshFilter','MeshRenderer','SkinnedMeshRenderer','BoxCollider')}
def label(t):return get(t.m_GameObject).m_Name

@functools.lru_cache(None)
def texture(f,i):
    name=f.split('.')[0]+'_'+str(i)
    a=read(f,i).image
    b=io.BytesIO()
    a.save(b,'PNG')
    tex[name]='data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
    return name
def material(p):
    a=get(p)
    for prop,t in a.m_SavedProperties.m_TexEnvs:
        if prop.name=='_MainTex' and t.m_Texture.m_PathID:
            return [a.m_Name,texture(*key(t.m_Texture)),vec(t.m_Scale)+vec(t.m_Offset)]
    return [a.m_Name,None,[1,1,0,0]]
@functools.lru_cache(None)
def geom(f,i):
    a=read(f,i)
    h=MeshHandler(a)
    h.process()
    return h,h.get_triangles()

tex={}
rigs={}
meshes={}
def node(t,top=False):
    n=dict(name=label(t),id=t.object_reader.path_id,p=vec(t.m_LocalPosition),q=vec(t.m_LocalRotation),s=vec(t.m_LocalScale))
    c=components(t)
    sk=c.get('SkinnedMeshRenderer')
    mr=sk or c.get('MeshRenderer')
    if mr and mr.m_Enabled and (sk or 'MeshFilter' in c):
        ref=(sk or c['MeshFilter']).m_Mesh
        if ref.m_PathID:
            k=key(ref)
            tag=k[0]+str(k[1])
            if tag not in meshes:
                h,faces=geom(*k)
                d=dict(p=encode(h.m_Vertices),uv=encode(h.m_UV0),ix=encode(faces[0],'<H'))
                if sk:
                    d.update(bi=encode(h.m_BoneIndices,'<H'),bw=encode(h.m_BoneWeights),
                             bind=[[getattr(b,f'e{row}{col}') for row in range(4) for col in range(4)] for b in h.src.m_BindPose])
                meshes[tag]=d
            n['mesh']=tag
            n['mat']=material(mr.m_Materials[0])
            if sk:n['bones']=[p.m_PathID for p in sk.m_Bones]
    n['kids']=[node(get(p)) for p in t.m_Children if get(get(p).m_GameObject).m_IsActive]
    return n
for f in [S,R,shared(2)]:
    for x in objects(f,'Transform'):
        t=read(f,x.path_id)
        if not t.m_Father.m_PathID and label(t).startswith('Character_'):
            rigs[label(t)[10:]]=node(t,True)
clips={}
for f in [S,R]:
    for x in objects(f,'AnimationClip'):
        a=x.read()
        if not any(k.path=='root' for k in a.m_RotationCurves):continue
        name='enemyRun' if f==R and a.m_Name=='run' else a.m_Name
        clips[name]=[[k.path.split('/')[-1],field,[[round(v.time,5)]+vec(v.value) for v in k.curve.m_Curve]]
                     for field,curves in [('quaternion',a.m_RotationCurves),('position',a.m_PositionCurves)]
                     for k in curves]
texts={x.read().m_Name:x.read().m_Script for f in [S,R] for x in objects(f,'TextAsset')}
levels=[dict(name=x.get('value').title(),targets=[int(c.get('value')) for c in x])
        for x in ET.fromstring(texts['LevelData'])[0]]
# controls_MOVE and controls_ATTACKJUMP reference the round glyphs.
# The iOs_ textures belong to the animated help tabs.
for i in [27,31,40,71,41,47,48,50,57,60,72,74,77,73]:
    a=read(S,i)
    im=a.image
    if i==77:im=im.crop(im.getbbox())
    im.save(out/(a.m_Name+'.png'))
for i in [33,44,61]:
    a=read(S,i)
    im=a.image
    for line in texts[a.m_Name].splitlines():
        name,_,x,y,w,h=line.split()
        x,y,w,h=map(int,(x,y,w,h))
        if re.fullmatch(r'\w+',name):
            im.crop((x,y,x+w,y+h)).save(out/(name+'.png'))
# Decode the original packed distance-field font for the gameplay labels.
atlas=read(S,54).image
chars={chr(int(c.get('id'))):c for c in ET.fromstring(texts['bebasNeue_distance']).find('chars')}
def hud_label(label,colour,filename):
    alpha=Image.new('L',(max(960,len(label)*145),155))
    pen=24
    for glyph in label:
        c=chars[glyph]
        x,y,w,h,dx,dy,advance=[round(float(c.get(k))) for k in ('x','y','width','height','xoffset','yoffset','xadvance')]
        channel={'1':'B','2':'G','4':'R','8':'A'}[c.get('chnl')]
        mask=atlas.crop((x,y,x+w,y+h)).getchannel(channel).point(lambda v:(v-121)*20)
        alpha.paste(255,(pen+dx,dy),mask)
        pen+=advance+2
    alpha=alpha.crop(alpha.getbbox())
    rgba=Image.new('RGBA',alpha.size,colour)
    rgba.putalpha(alpha)
    rgba.save(out/(filename+'.png'))
for digit in '0123456789':
    hud_label(digit,'white','digit'+digit)
for tag,display_name in dict(GRASS='LLOYD',FIRE='KAI',EARTH='COLE',LIGHTNING='JAY',ICE='ZANE',SENSEI='SENSEI WU',GOLD='GOLDEN LLOYD').items():
    tint=dict(GRASS="#b9ef61",ICE="#c2faff",LIGHTNING="#5bcdfb",FIRE="#ff7959",EARTH="#f2da4e")
    hud_label(display_name,tint.get(tag,"#f6d485"),"name"+tag)
# Original packed font, including the end-of-run screen labels.
for i,result_text in enumerate(['ENEMIES DEFEATED','ELEMENTS COLLECTED','UPGRADE POINTS EARNED',
                          'NEW STAGE UNLOCKED!','UPGRADE POINTS TO SPEND','PLAY NOW!','SPEND NOW!',
                          *[level['name'].upper() for level in levels]]):
    hud_label(result_text,'white' if i in (5,6) else '#ffdb65','result'+str(i))
print('Rigs',list(rigs),'Clips',list(clips))
bell=node(read(S,2735))
write('actors',dict(bell=bell,rigs=rigs,meshes=meshes,clips=clips,levels=levels))
music=(src/(S+'.resS')).read_bytes()
hud_label('POINTS TO SPEND','#ffdb65','pointsToSpend')
for i in [3,4]:
    a=read(shared(0),i)
    a.image.save(out/(a.m_Name+'.png'))
for x in [*objects(S,'AudioClip'),*objects(shared(0),'AudioClip')]:
    raw=x.get_raw_data()
    size=int.from_bytes(raw[:4],'little')
    name=raw[4:4+size].decode()
    if not re.fullmatch(r'\w+',name):continue
    data=raw[4+((size+3)//4)*4:]
    length=int.from_bytes(data[16:20],'little')
    if data[20:24]==b'RIFF':
        (out/(name+'.wav')).write_bytes(data[20:20+length])
    elif name.startswith('Ninjago_'):
        start=int.from_bytes(data[20:24],'little')
        (out/(name+'.mp3')).write_bytes(music[start:start+length])

# Compose the Unity hierarchy before projecting colliders onto the gameplay plane.
@functools.lru_cache(None)
def world(f,i):
    t=read(f,i)
    x,y,z,w=vec(t.m_LocalRotation)
    m=np.eye(4)
    m[:3,:3]=np.array([[1-2*y*y-2*z*z,2*x*y-2*w*z,2*x*z+2*w*y],
                        [2*x*y+2*w*z,1-2*x*x-2*z*z,2*y*z-2*w*x],
                        [2*x*z-2*w*y,2*y*z+2*w*x,1-2*x*x-2*y*y]])@np.diag(vec(t.m_LocalScale))
    m[:3,3]=vec(t.m_LocalPosition)
    if t.m_Father.m_PathID:m=world(*key(t.m_Father))@m
    return m

# Each stage stores a world-space camera start and a LevelController sound cue.
# Keep animated transforms separate from the static mesh batches.
def stage_motion(f):
    tracks={}
    for ref in objects(f,'Animation'):
        anim=ref.read()
        if not anim.m_PlayAutomatically:continue
        owner=get(get(anim.m_GameObject).m_Component[0][1])
        for a in anim.m_Animations:
            if not a.m_PathID:continue
            clip=get(a)
            if clip.m_WrapMode!=2:continue
            for field,curves in [('q',clip.m_RotationCurves),('p',clip.m_PositionCurves),
                                 ('s',clip.m_ScaleCurves),('material',clip.m_FloatCurves)]:
                for curve in curves:
                    prop=field
                    if field=='material':
                        prop={'_MainTex.offset.x':'u','_MainTex.offset.y':'v','_TintColor.a':'alpha'}.get(curve.attribute)
                        if not prop:continue
                    t=owner
                    for part in filter(None,curve.path.split('/')):
                        t=next((get(child) for child in t.m_Children if label(get(child))==part),None)
                        if t is None:break
                    if t is None:continue
                    frames=curve.curve.m_Curve
                    if not frames:continue
                    keys=[]
                    for v in frames:
                        value=vec(v.value) if field!='material' else [v.value]
                        if field=='q' and keys and np.dot(keys[-1][1:],value)<0:
                            value=[-n for n in value]
                        keys.append([round(v.time,6),*value])
                    i=t.object_reader.path_id
                    tracks.setdefault(i,{})[prop]=keys
    nodes={}
    def register(i):
        if not i or i in nodes:return
        t=read(f,i)
        parent=t.m_Father.m_PathID
        register(parent)
        nodes[i]=dict(id=i,parent=parent,name=label(t),p=vec(t.m_LocalPosition),
                      q=vec(t.m_LocalRotation),s=vec(t.m_LocalScale),tracks=tracks.get(i,{}))
    for i in tracks:register(i)
    return tracks,list(nodes.values())

# Arrange original UI animation frames in playback order for a CSS sprite sheet.
sheets={}
for asset,cols,clip_id in [(29,8,202),(36,8,208),(67,6,204),(52,4,203)]:
    atlas=read(S,asset)
    src_image=atlas.image
    rows=sorted(texts[atlas.m_Name].splitlines())
    for number,row in enumerate(rows):
        _,_,x,y,w,h=row.split()
        x,y,w,h=map(int,(x,y,w,h))
        if number==0:
            sheet=Image.new('RGBA',(w*cols,h*((len(rows)+cols-1)//cols)))
        sheet.paste(src_image.crop((x,y,x+w,y+h)),(number%cols*w,number//cols*h))
    sheet.save(out/(atlas.m_Name+'.png'))
    duration=read(S,clip_id).m_FloatCurves[0].curve.m_Curve[-1].time
    sheets[atlas.m_Name]=dict(cols=cols,count=len(rows),duration=round(duration,5))
write('sheets',sheets)
# Keep the pickup sphere map separate from the flat HUD artwork.
tex['elements']=tex[texture(R,33)]
tex['trail']=tex[texture(S,28)]
# One atlas for additive effects. Unity's additive RGB-only rings store zero alpha.
tiles=[(R,54),(R,53),(S,59),(R,32),(S,45),(S,32),(R,58),(R,34),
       (S,53),(S,25),(R,55),(R,56),(S,64),(shared(6),16),(shared(2),15),(R,61)]
atlas=Image.new('RGBA',(1024,1024))
for index,(f,i) in enumerate(tiles):
    tile=read(f,i).image.convert('RGBA')
    if not tile.getchannel('A').getbbox():
        tile.putalpha(255)
    if (f,i)==(S,25):
        tile=tile.crop((0,128,512,896))
    atlas.paste(tile.resize((252,252),Image.Resampling.LANCZOS),(index%4*256+2,index//4*256+2))
buf=io.BytesIO()
atlas.save(buf,'PNG')
tex['vfx']='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()

# Straight-alpha stage particles and the human character's shadow projector.
def pack(name,image):
    buf=io.BytesIO()
    image.save(buf,'PNG')
    tex[name]='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()

ambient=Image.new('RGBA',(512,512))
for i,(file,path) in enumerate([(S,63),(shared(2),20),(S,59),(shared(3),33),(shared(4),17),
                                (shared(4),23),(shared(5),16),(R,45),(S,25)]):
    im=read(file,path).image.convert('RGBA')
    if i==7:
        mask=im.convert('L').point(lambda x:255-x)
        im=Image.new('RGBA',im.size,'black')
        im.putalpha(mask)
    if i==8:im=im.crop((0,128,512,896))
    ambient.paste(im.resize((126,126),Image.Resampling.LANCZOS),(128*(i%4)+1,128*(i//4)+1))
pack('ambient',ambient)
cookies={x.read().m_Name:x for x in objects(shared(3),'Texture2D')}
light=Image.new('L',(1024,512))
for i in range(32):
    frame=cookies[f'save.{i+1:02d}'].read().image.getchannel('A')
    light.paste(frame.resize((128,128)),(128*(i%8),128*(i//8)))
pack('caustics',light)

def emitters(f):
    for ref in objects(f,'ParticleSystem'):
        ps=ref.read()
        go=get(ps.m_GameObject)
        if go.m_Name.lower().startswith('shockwave'):continue
        transform=key(go.m_Component[0][1])
        m=world(*transform)
        init,shape=ps.InitialModule,ps.ShapeModule
        box=components(read(*transform)).get('BoxCollider')
        data=dict(name=go.m_Name,p=m[:3,3].round(4).tolist(),axis=m[:3,2].round(5).tolist(),
                  spread=(np.abs(m[:3,:3])@[shape.boxX,shape.boxY,shape.boxZ]).round(4).tolist(),
                  life=init.startLifetime.scalar,speed=init.startSpeed.scalar,size=init.startSize.scalar,
                  rate=ps.EmissionModule.rate.scalar,limit=init.maxNumParticles,auto=ps.playOnAwake)
        if box and box.m_IsTrigger:
            center=m@[*vec(box.m_Center),1]
            half=np.abs(m[:3,:3])@vec(box.m_Size)/2
            data.update(trigger=np.r_[center[:2],half[:2]].round(4).tolist(),count=ps.EmissionModule.cnt0)
        yield data

for j in range(6):
    f='level'+str(j)
    stage=collections.defaultdict(list)
    stage['emitters']=list(emitters(f))
    settings=next(objects(f,'RenderSettings')).read()
    if settings.m_Fog:
        c=settings.m_FogColor
        stage['fog']=dict(rgb=[c.r,c.g,c.b],density=settings.m_FogDensity if settings.m_FogMode==3 else 0,
                          near=settings.m_LinearFogStart,far=settings.m_LinearFogEnd)
    tints={}
    controller=next(x for x in objects(f,'MonoBehaviour') if read(f,struct.unpack_from('<I',x.get_raw_data(),4)[0]).m_Name.startswith('LevelController_'))
    raw=controller.get_raw_data()
    stage['fall'],count=struct.unpack_from('<fI',raw,24)
    stage['wave']=struct.unpack_from('<'+'I'*count,raw,32)
    stage['rate']=struct.unpack_from('<4f',raw,32+4*count)
    hump,length=struct.unpack_from('<fI',raw,52+4*count)
    sound=raw[60+4*count:60+4*count+length].decode()
    assert sound.startswith('intro_') and (out/(sound+'.wav')).exists()
    tracks,stage['nodes']=stage_motion(f)
    groups=collections.defaultdict(list)
    lm=next(texture(shared(j+1),x.path_id) for x in objects(shared(j+1),'Texture2D') if x.read().m_Name=='LightmapFar-0')
    for tr in objects(f,'Transform'):
        t=read(f,tr.path_id)
        g=get(t.m_GameObject)
        n=g.m_Name
        if not g.m_IsActive:continue
        m=world(f,tr.path_id)
        if n=='CamIntroStartPos':
            stage['intro']=dict(p=m[:3,3].tolist(),q=vec(t.m_LocalRotation),hump=hump,sound=sound)
        if n in ['EnemySpawner','PlayerRespawn','ElementSpawner','BellSpawner']:
            stage[n].append(m[:2,3].round(3).tolist())
        comp=components(t)
        box=comp.get('BoxCollider')
        # Preserve both faces of solid stage colliders for reflected shots.
        if box and box.m_Enabled and not box.m_IsTrigger and g.m_Layer==8:
            center=m@[*vec(box.m_Center),1]
            dx,dy,dz=(m[:3,:3]@np.diag(vec(box.m_Size))).T/2
            if abs(center[2])<abs(dz[2])+.15:
                w,h=np.linalg.norm(dx[:2]),np.linalg.norm(dy[:2])
                if min(w,h)>.001:
                    stage['solids'].append(np.r_[center[:2],w,h,dx[:2]/w].round(5).tolist())
        if box and box.m_Enabled and n in ['L','R','LB','RB','C','Ground']:
            center=m@[*vec(box.m_Center),1]
            dx,dy,dz=(m[:3,:3]@np.diag(vec(box.m_Size))).T/2
            if abs(center[2])<abs(dz[2])+.15:
                left,right=sorted([center[:2]+dy[:2]+sign*dx[:2] for sign in (1,-1)],key=lambda p:p[0])
                if abs(dy[1])>5:stage['walls'].append(float(center[0]-np.sign(center[0]-stage.get('PlayerRespawn',[[0]])[0][0])*abs(dx[0])))
                elif right[0]-left[0]>.9 and left[1]<23:stage['floors'].append(np.r_[left,right].round(3).tolist())
        mr=comp.get('MeshRenderer')
        if not mr or not mr.m_Enabled or 'MeshFilter' not in comp:continue
        ref=comp['MeshFilter'].m_Mesh
        if not ref.m_PathID or ref.m_PathID>10000:continue
        anchor=tr.path_id
        while anchor and anchor not in tracks:
            anchor=read(f,anchor).m_Father.m_PathID
        subs=mr.m_SubsetIndices
        for sub,mp in enumerate(mr.m_Materials):
            if not mp.m_PathID:continue
            mn=get(mp).m_Name
            if mn.startswith(('projectile','ring','ScreenBorder','InvisWalls','ReflectionMaterial')):continue
            if mn.startswith('platform_'):
                for field,c in get(mp).m_SavedProperties.m_Colors:
                    if field.name=='_Color':tints[mn]=[c.r,c.g,c.b]
            mat=material(mp)
            if not mat[1]:continue
            h,faces=geom(*key(ref))
            if not h.m_UV0:continue
            idx=subs[sub] if subs and sub<len(subs) else sub
            if idx>=len(faces):continue
            sel,tri=np.unique(np.array(faces[idx]).ravel(),return_inverse=True)
            if not len(sel):continue
            v=np.asarray(h.m_Vertices)[sel]
            if not subs:v=v@m[:3,:3].T+m[:3,3]
            if anchor:
                base=world(f,anchor)
                v=(v-base[:3,3])@np.linalg.inv(base[:3,:3]).T
            uv=np.asarray(h.m_UV0)[sel]
            lit=mr.m_LightmapIndex==0 and bool(h.m_UV1)
            uv2=np.asarray(h.m_UV1)[sel] if lit else uv
            if lit and not subs:
                scale=vec(mr.m_LightmapTilingOffset)
                uv2=uv2*scale[:2]+scale[2:]
            groups[(mn,mat[1],tuple(mat[2]),lit,anchor)].append((np.c_[v,uv,uv2],tri))
    for (name,url,uv,lit,anchor),batches in groups.items():
        offsets=np.cumsum([0]+[len(x[0]) for x in batches])
        ix=np.concatenate([a[1]+off for a,off in zip(batches,offsets)])
        stage['draw'].append(dict(anchor=anchor,name=name,tint=tints.get(name),tex=url,uv=uv,lm=lm if lit else None,
                                  v=encode(np.concatenate([x[0] for x in batches])),ix=encode(ix,'<I')))
    print('Arena',j+1,'has',len(stage['floors']),'floors and',len(stage['wave']),'enemy entries')
    write('stage'+str(j),stage)
write('textures',tex)
