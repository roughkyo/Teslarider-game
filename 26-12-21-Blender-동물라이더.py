"""Build Teslarider's animal drivers and matching portraits with Blender 5.3 via a local stdio MCP tool.
Python with mcp >=1.26: run this script for a staged export, or use 'serve' for MCP.
No Blender user preferences, startup scene or network listener are required.
"""
import os, sys, subprocess, asyncio
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STAGE = ROOT / "26-12-21-라이더검증"
if "bpy" not in sys.modules:
    from mcp.server.fastmcp import FastMCP
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client
    app = FastMCP("Teslarider Blender")
    blender = os.environ.get("BLENDER_EXE", r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe")

    @app.tool()
    def blender_info() -> str:
        """Identify the local Blender used to build this kit."""
        return subprocess.check_output([blender, "--version"], text=True).splitlines()[0]

    @app.tool()
    def build_riders() -> str:
        """Export just this game's driver kit to a staging area using Blender."""
        STAGE.mkdir(exist_ok=True)
        if STAGE.resolve().parent != ROOT or STAGE.is_symlink() or STAGE.is_junction():
            raise ValueError("Unsafe staging directory")
        env = dict(os.environ, BLENDER_USER_RESOURCES=str(STAGE / "blender"))
        env.pop("PYTHONPATH", None)
        run = subprocess.run([blender, "--background", "--factory-startup", "--python-exit-code", "1",
                              "--python-expr", f"import runpy;runpy.run_path({Path(__file__).name!r})"],
                              cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, encoding="utf8", errors="replace", timeout=1200)
        if run.returncode:
            raise RuntimeError(run.stdout[-2200:])
        return "\n".join(x for x in run.stdout.splitlines() if x.startswith("GLB "))

    async def main():
        config = StdioServerParameters(command=sys.executable, args=["-B", str(Path(__file__).resolve()), "serve"], env=dict(os.environ))
        async with stdio_client(config) as streams, ClientSession(*streams) as client:
            session = await client.initialize()
            print(session.serverInfo.name, session.protocolVersion, [t.name for t in (await client.list_tools()).tools])
            for tool in (["blender_info"] if "info" in sys.argv else ["blender_info","build_riders"]):
                response = await client.call_tool(tool, {})
                print(response.content[0].text, flush=True)
                if response.isError:
                    raise RuntimeError("Blender export failed")
    if __name__ == "__main__":
        if "serve" in sys.argv:
            app.run(transport="stdio")
        else:
            asyncio.run(main())
    sys.exit(0)

# Model in game coordinates (X right, Y up, Z nose), then convert to Blender Z-up.
import bpy, math, re, time, random
from mathutils import Vector, Euler
from math import sin,cos,pi,tau,sqrt
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.max_bounces=4
scene.cycles.use_denoising=True
scene.render.resolution_x=512
scene.render.resolution_y=512
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=95
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new("Softbox")
scene.world.color=(.38,.43,.56)
def xyz(p):return Vector((p[0],-p[2],p[1]))
def place(o,p):
    o.location=xyz(p)
    scene.collection.objects.link(o)
    return o
def orient(o,target):o.rotation_euler=(xyz(target)-o.location).to_track_quat('-Z','Y').to_euler()
def area(p,power,size,col):
    a=bpy.data.lights.new('Studio','AREA');a.energy=power;a.shape='DISK';a.size=size;a.color=col
    ob=place(bpy.data.objects.new('Area',a),p);orient(ob,(0,.4,0))
area((-2.7,3.3,3.6),325,3.3,(1,.87,.77))
area((2,1.15,2.7),115,2.3,(.67,.84,1))
area((1.9,2.5,-1.45),470,2.3,(.68,.89,1))
area((-2.1,1.6,-1.8),330,2,(1,.62,.32))
cam=place(bpy.data.objects.new('Portrait',bpy.data.cameras.new('Lens')),(0,.6,6))
scene.camera=cam;cam.data.type='ORTHO'
def lin(c):
    return tuple((k/255)**2.2 for k in bytes.fromhex(c.strip('#')))+(1,)
def mat(name,c,rough=.52,metal=0,glow=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    sh=m.node_tree.nodes.get('Principled BSDF')
    for inp,val in [('Base Color',lin(c)),('Roughness',rough),('Metallic',metal),('Emission Color',lin(c)),('Emission Strength',glow)]:sh.inputs[inp].default_value=val
    m.diffuse_color=lin(c)
    return m
white=mat('Porcelain','fff8e9')
midnight=mat('SuitDark','121931',.31,.24)
pupil=mat('EyeObsidian','0c0919',.19)
nose=mat('NoseGloss','281929',.24)
ink=mat('Brow','271621',.64)
cream=mat('Cream','ffebc7')
mouth=mat('Mouth','441725')
pink=mat('InnerEar','ff927e')
tongue=mat('Candy','ff6272',.32)
gold=mat('ChromePartGold','ffb632',.27,.54)
aqua=mat('GoggleLensBlue','1976ae',.19,.52)
spark=mat('EyeSpark','fffdf4',.23,0,1.2)
leaf=mat('Leaf','55934a')
orange=mat('Tangerine','ff7a14')
green=mat('Jade','66dfa8',.27)
counter=0
groups={}
def group(name,loc=(0,0,0),parent=None):
    global current
    groups[name]=(Vector(loc),parent,[],[],[])
    current=name
def add(m,v,f):
    _,_,verts,faces,mats=groups[current]
    b=len(verts)
    verts.extend(v)
    faces.extend([tuple(i+b for i in face) for face in f]);mats.extend([m]*len(f))
def orb(m,x,y,z,a,b=None,c=None,angle=0,n=14,tilt=0):
    b=b or a;c=c or a
    vert=[];faces=[];layers=max(5,n//2)
    R=Euler((tilt,0,angle)).to_matrix()
    for i in range(1,layers):
        phi=pi*i/layers
        for j in range(n):
            th=tau*j/n
            vert.append(Vector((x,y,z))+R@Vector((a*sin(phi)*cos(th),b*cos(phi),c*sin(phi)*sin(th))))
    for i in range(layers-2):
        for j in range(n):
            k=i*n+j;l=i*n+(j+1)%n
            faces.append((k,l,l+n,k+n))
    top=len(vert)
    vert.extend([Vector((x,y,z))+R@Vector((0,h,0)) for h in (b,-b)])
    for j in range(n):
        k=(j+1)%n
        faces.extend([(top,k,j),(top+1,top-n+j,top-n+k)])
    add(m,vert,faces)
def tube(m,pts,r,n=8,steps=3):
    # Catmull-Rom centreline, smoothly tapered sections
    path=list(map(Vector,pts));rs=r if type(r) in [tuple,list] else [r]*len(path)
    curve=[];sizes=[]
    for j in range(len(path)-1):
        a,b,c,d=path[max(j-1,0)],path[j],path[j+1],path[min(j+2,len(path)-1)]
        for k in range(steps):
            t=k/steps
            curve.append((b*2+(c-a)*t+(a*2-b*5+c*4-d)*t*t+(-a+b*3-c*3+d)*t*t*t)*.5)
            sizes.append(rs[j]*(1-t)+rs[j+1]*t)
    curve.append(path[-1]);sizes.append(rs[-1])
    verts=[];faces=[];ref=Vector((0,0,1))
    for i,p in enumerate(curve):
        axis=(curve[min(i+1,len(curve)-1)]-curve[max(0,i-1)]).normalized()
        if abs(ref.dot(axis))>.97:ref=Vector((0,1,0))
        u=axis.cross(ref).normalized();ref=u.cross(axis).normalized()
        for j in range(n):
            angle=tau*j/n
            verts.append(p+max(.002,sizes[i])*(u*cos(angle)+ref*sin(angle)))
            if i:
                k=i*n+j;l=i*n+(j+1)%n
                faces.append((k-n,k,l,l-n))
    faces.extend([tuple(range(n)),tuple(reversed(range(len(verts)-n,len(verts))))])
    add(m,verts,faces)
def loop(m,x,y,z,rx,ry,r,angle=0):
    points=[]
    for j in range(29):
        a=tau*j/28;u=rx*cos(a);v=ry*sin(a)
        points.append((x+u*cos(angle)-v*sin(angle),y+v*cos(angle)+u*sin(angle),z))
    tube(m,points,r,8,1)
def make(name):
    origin,parent,v,f,ms=groups[name]
    if not v:ob=bpy.data.objects.new(name,None)
    else:
        data=bpy.data.meshes.new(name)
        data.from_pydata([xyz(Vector(p)-origin) for p in v],[],f)
        unique=list(dict.fromkeys(ms))
        for m in unique:data.materials.append(m)
        for face,material in zip(data.polygons,ms):
            face.material_index=unique.index(material);face.use_smooth=True
        data.update()
        ob=bpy.data.objects.new(name,data)
    place(ob,origin-(groups[parent][0] if parent else Vector((0,0,0))))
    if parent:ob.parent=objects[parent]
    objects[name]=ob
    return ob

# Width, height, jaw taper, brow, cheek fullness, muzzle projection and chin drop.
# Positive taper narrows the jaw. The same contours guide the helmet and markings.
PROFILES = [
    (.86,1.10,.06,-.06,.16,.025,.02), # rabbit
    (1.08,1.01,-.10,.11,.04,.075,.018), # tiger
    (1.04,.93,.19,.03,.14,.125,.025), # raccoon
    (.99,1.05,-.08,.04,.09,.085,.012), # bear
    (1.02,.94,.32,.09,.03,.015,.00), # cat
    (.95,1.10,.21,.05,.04,.155,.056), # husky
    (1.03,.99,-.04,.01,.095,.025,.00), # panda
    (.98,1.01,.43,.12,.025,.206,.074), # fox
    (.99,1.08,-.13,.08,.025,.104,.035), # lion
    (.96,.94,.04,.05,.18,.016,.01), # koala
    (.85,1.15,-.09,-.105,.10,.036,.01), # penguin
    (.99,.97,.21,.01,.12,.086,.032), # shiba
    (.935,1.12,.29,.08,.035,.217,.081), # wolf
    (.808,1.209,.231,.018,.008,.00,.00), # deer, sculpted bridge below
    (.89,1.17,.185,.092,.025,.02,.027), # elephant
    (1.096,.85,-.09,-.065,.082,.054,.00), # frog
    (.92,1.095,.13,.035,.018,.104,.031), # monkey
    (.96,.94,-.08,-.07,.145,.01,.00), # hamster
    (1.04,.91,.135,-.04,.106,.112,.036), # corgi
    (.915,1.10,.205,.04,.015,.11,.034), # cheetah
    (.91,1.13,.074,.04,.015,.156,.04), # polar bear
    (1.03,.92,.18,.075,.094,.075,.014), # red panda
    (1.01,.93,.015,-.12,.136,.102,.016), # duck
    (.91,1.064,.24,.129,.025,.067,.02), # owl
    (.97,1.00,-.075,-.045,.087,.085,.035), # pig
    (.84,1.185,.205,.048,.02,.102,.071), # sheep
    (.86,1.18,.018,.088,.036,.164,.098), # cow
    (.82,1.005,.345,.10,.01,.155,.057), # mouse
    (.77,1.225,.114,-.04,.016,.156,.09), # alpaca
    (.815,1.19,.285,.077,.012,.193,.097), # kangaroo
    (1.026,.929,.038,-.053,.126,.077,.012), # otter
    (.975,1.11,-.062,.01,.045,.198,.05), # dinosaur
    (1.045,.93,.105,.019,.081,.117,.02), # turtle
]

def ease(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)

def sculpt_head(i,headsets):
    w,h,taper,brow,cheek,reach,drop=PROFILES[i]
    def shape(p):
        x,y,z=p
        jaw=ease((.08-y)/.48)
        side=1-taper*jaw+brow*ease((y-.01)/.31)+cheek*max(0,1-((y+.138)/.32)**2)**2
        # Blend the bridge into the skull. Keep the upper face and goggles clear.
        snout=ease((z-.24)/.285)*ease((.056-y)/.126)*ease((.365-abs(x))/.224)
        # Keep ear tips and the roots of antlers in frame.
        yy=y+(h-1)*min(.53,y)-drop*snout
        return Vector((x*w*side,yy,z+reach*snout))
    verts=groups['Driver_Head_Pivot'][2]
    # The ear cups are rigid, even when the cheeks are much fuller than the temples.
    for start,end,center in headsets:
        shift=shape(center)-center
        for p in verts[start:end]:
            p+=shift
    for idx,p in enumerate(verts):
        if not any(a<=idx<b for a,b,_ in headsets):
            p[:]=shape(p)
    # Preserve the curvature of the eyeballs, and blink about the new eye centres.
    for lid in ('Lid_L','Lid_R'):
        old,parent,verts,faces,mats=groups[lid]
        new=shape(old)
        new.z+=min(.05,reach*.27)
        for p in verts:
            delta=p-old
            p[:]=new+Vector((delta.x*(.48+.52*w),delta.y*(.77+.23*h),delta.z))
        groups[lid]=(new,parent,verts,faces,mats)
    # Seat the jaw at the collar rather than stretching into the suit.
    return .42+(h-1)*(.546 if i in [13,23,28,29] else .49)

def deer_muzzle(coat):
    # Cross-sections from the bridge between the eyes to the dark nose pad.
    rings=[(.425,.0,.185,.192),(.486,-.058,.164,.155),
           (.568,-.144,.167,.128),(.666,-.201,.186,.112),(.723,-.218,.151,.083)]
    verts=[];faces=[];n=24
    for j,(z,y,rx,ry) in enumerate(rings):
        for a in range(n):
            th=a*tau/n
            verts.append(Vector((rx*cos(th),y+ry*sin(th),z)))
            if j:
                k=j*n+a;l=j*n+(a+1)%n
                faces.append((k-n,l-n,l,k))
    faces.append(tuple(range(len(verts)-n,len(verts))))
    add(coat,verts,faces)
    # Continuous underjaw from the cheeks to the lip, also visible in profile.
    orb(cream,0,-.275,.475,.295,.142,.24,n=24)
    orb(cream,0,-.28,.637,.26,.142,.117,n=22)
    orb(mouth,0,-.318,.713,.132,.059,.051,n=18)
    orb(tongue,.006,-.346,.749,.065,.022,.019,n=14)
    for k in [-1,1]:
        orb(cream,k*.085,-.265,.712,.12,.065,.065,n=16)
    orb(nose,0,-.203,.733,.15,.077,.071,n=24)
    for k in [-1,1]:
        orb(pupil,.074*k,-.207,.793,.024,.012,.011,-.36*k)

def character(i,coat,dark,paint,stripe):
    global current
    group('Rider')
    group('Body',(0,0,0),'Rider')
    orb(midnight,0,-.364,-.034,.42,.406,.343,n=20)
    orb(paint,0,-.343,.041,.39,.29,.316,n=18)
    orb(midnight,0,-.104,0,.442,.114,.371)
    orb(stripe,0,-.121,0,.449,.056,.378)
    for k in [-1,1]:
        tube(stripe,[(.335*k,-.18,.192),(.196*k,-.3,.313),(.128*k,-.566,.232)],.023)
        group('Driver_Arm_'+('L' if k<0 else 'R'),(.412*k,-.231,.033),'Rider')
        orb(paint,.419*k,-.238,.021,.187,.16,.184)
        tube(midnight,[(.435*k,-.24,.1),(.448*k,-.343,.31),(.297*k,-.294,.502)],[.135,.123,.098],12)
        orb(stripe,.39*k,-.323,.406,.13,.132,.06,-.2*k)
        orb(midnight,.3*k,-.292,.496,.128,.139,.124)
        orb(paint,.297*k,-.27,.582,.109,.093,.046)
        for j in range(3):orb(stripe,k*(.241+j*.056),-.219,.593,.013,.032,.016,n=8)
    group('Driver_Head_Pivot',(0,0,0),'Rider')
    frog=i==15;bird=i in [10,22,23];turtle=i==32;dino=i==31
    feline=i in [1,4,8,19];dog=i in [5,7,11,12,18,21]
    wide=i in [3,6,14,15,17,20,24,30,31,32]
    rx=.655 if wide else .60
    ry=.472 if i in [15,30,32] else .546 if i in [13,23,28,29] else .515
    fur=coat
    if i==5:fur=dark
    if i in [25,28]:fur=mat('WoolFace','e6b597' if i==25 else 'f3cc98')
    orb(fur,0,0,0,rx,ry,.508,n=32)
    def skin(x,y):return .508*sqrt(max(.001,1-(x/rx)**2-(y/ry)**2))
    def stripe_on(m,pts,widths):
        tube(m,[(x,y,skin(x,y)-.006) for x,y in pts],widths,9,3)
    # The rear shell and comms leave the entire forehead and muzzle clear.
    orb(paint,0,.025,-.158,rx+.024,ry+.026,.477,n=24)
    headsets=[]
    for k in [-1,1]:
        start=len(groups[current][2])
        for m,s,x in [(midnight,.201,.585),(paint,.171,.634),(stripe,.112,.683),(midnight,.076,.697)]:
            orb(m,k*x,-.091,-.051,.067,s,s,n=12)
        headsets.append((start,len(groups[current][2]),Vector((k*.60,-.091,-.051))))
    if i in [0,3,6,10,13,14,15,17,20,22,24,25,26,27,28,30,32]:
        for k in [-1,1]:
            orb(cream if i not in [6,20,10] else white,.165*k,-.207,.343,.29,.204,.134,n=16)
    # Cheeks, spots and asymmetric coats
    if i in [2,6,21,23,26,16,5,12,7,18,11,10]:
        for k in [-1,1]:
            if i==26 and k==1:continue
            shade=dark if i in [2,6,21,26] else cream if i in [16,18,11] else white
            orb(shade,.246*k,.044,.386,.238 if i!=2 else .313,.242 if i!=10 else .33,.112,-k*(.5 if i in [2,6,21] else .27),20)
    if i in [2,5,11,12,18,21,26]:
        stripe_on(cream if i!=12 else white,[(0,.49),(-.012,.38),(0,.255),(0,.115),(0,-.084)],[.014,.073,.051,.046,.08])
    if i in [1,4,19]:
        for k in [-1,1]:
            orb(white if i==1 else cream,.393*k,-.146,.301,.19,.135,.131,-k*.35,16)
            for h in range(3):
                y=.14-h*.1
                if i!=19:
                    stripe_on(dark,[(.565*k,y+.015),(.517*k,y-.053),(.442*k,y-.084),(.374*k,y-.094)],[.01,.044,.04,.004])
            if i==19:
                for x,y in [(.42,.22),(.478,.12),(.53,.014),(.38,.305),(.29,.37),(.154,.31),(.06,.412),(.515,-.11),(.405,-.163)]:
                    orb(dark,x*k,y,skin(x,y),.038,.044,.034,n=10)
                tube(ink,[(.292*k,.021,.518),(.313*k,-.081,.494),(.243*k,-.218,.51),(.18*k,-.26,.5)],[.026,.034,.026,.006])
        if i!=19:
            for j in [-1,0,1]:
                stripe_on(dark,[(j*.208,.44-abs(j)*.044),(j*.171,.37),(j*.114,.291),(j*.092,.18+abs(j)*.085)],[.019,.059,.04,.002])
    if i in [7,12,21,1,8,18]:
        for k in [-1,1]:
            m=white if i!=8 else cream
            for t in range(2):
                tube(m,[(k*.313,-.166,.33),(k*.479,-.167-t*.089,.284),(k*(.711-t*.085),-.084-t*.142,.163)],[.121,.114-t*.024,.006],11)
            if i==1:
                for j in range(2):
                    tube(ink,[(.671*k,-.083-j*.135,.182),(.553*k,-.137-j*.109,.377),(.397*k,-.188-j*.068,.456)],[.004,.033,.003])
            if i==21:orb(white,.281*k,.256,.338,.124,.054,.06,-k*.25)
    if i==8:
        for j in range(20):
            a=tau*j/20
            m=dark if j%2 else mat('Mane'+str(j),'bd5124')
            tube(m,[(.51*cos(a),.44*sin(a),.02),(.635*cos(a),.551*sin(a),.068),(.808*cos(a+.125),.735*sin(a+.125),.0)],[.154,.167,.01],10)
    if i in [13,24,29]:
        for k in [-1,1]:
            for x,y in [(.35,.264),(.43,.207),(.443,.104)]:
                orb(cream,x*k,y,skin(x,y),.034,.029,.036,n=9)
    if i==23:
        for k in [-1,1]:
            for j in range(3):
                tube(cream,[(.142*k,.193,.405),(.353*k,.299,.325),((.667-j*.046)*k,.513-j*.107,.087)],[.019,.057,.005])
    if i in [25,28]:
        for j in range(14):
            a=tau*j/14
            if sin(a)<-.38:continue
            orb(coat,.501*cos(a),.461*sin(a),.107,.162,.15,.159)
        for j in range(5):
            orb(white if i==25 else coat,(j-2)*.149,.417+.058*cos(j*2.8),.278,.139,.153,.136)
    if i==31:
        for j in range(6):
            t=.55*j
            tube(orange,[(0,.427*cos(t),-.492*sin(t)),(0,.745*cos(t),-.75*sin(t))],[.153,.011],10)
        for k in [-1,1]:
            for x,y in [(.413,.179),(.483,.013),(.42,-.045),(.176,.347)]:
                orb(leaf,k*x,y,skin(x,y),.059,.049,.044,n=10)
    # Real ear silhouettes, folded tips, antlers, feathers, and shell plates.
    if i==13:antler=mat('ChestnutAntler','ad6842',.64)
    for k in [-1,1]:
        if i in [0,28,29]:
            high=1.022 if i==0 else .86
            tip=(k*(.407 if i==0 else .588),high-(.155 if k==1 and i==0 else 0),-.095)
            tube(coat,[(.253*k,.289,-.097),(.297*k,.568,-.091),(.377*k,.768,-.088),tip],[.105,.146,.117,.018],14)
            tube(pink,[(.285*k,.467,.023),(.333*k,.668,.052),(.381*k,tip[1]-.085,-.022)],[.047,.071,.007])
        elif i in [4,5,7,11,12,18,21,24,26]:
            tipheight={4:.755,5:.834,7:.879,18:.885,21:.681,24:.552,26:.437}.get(i,.739)
            tx=.704 if i in [7,18,24,26] else .568
            if i==24:tx=.739
            outer=dark if i in [5,12,7,26] else white if i==21 else coat
            tube(outer,[(.323*k,.263,-.074),(.441*k,.406,-.059),(.506*k,.557 if i not in [24,26] else .444,-.074),(tx*k,tipheight,-.068)],[.17,.217,.147,.036],14)
            tube(pink if i not in [12,7] else cream,[(.366*k,.363,.091),(.472*k,.474,.117),((tx-.037)*k,tipheight-.059,-.004)],[.077,.111,.01],12)
        elif i==14:
            orb(coat,.592*k,.024,-.09,.323,.457,.149,-.14*k,22)
            orb(pink,.639*k,.025,.018,.217,.324,.064,-.13*k,18)
        elif i==13:
            orb(coat,.63*k,.292,-.039,.305,.124,.109,.38*k)
            orb(pink,.648*k,.299,.021,.229,.078,.069,.38*k)
            tube(antler,[(.281*k,.389,-.124),(.347*k,.599,-.12),(.542*k,.738,-.13),(.614*k,.928,-.129)],[.078,.063,.056,.025])
            tube(antler,[(.372*k,.621,-.118),(.274*k,.753,-.121),(.273*k,.87,-.113)],[.055,.045,.019])
            tube(antler,[(.52*k,.73,-.124),(.703*k,.753,-.128),(.749*k,.856,-.128)],[.049,.036,.018])
        elif i not in [10,15,22,23,31,32]:
            r={1:.162,2:.162,3:.179,6:.208,8:.127,9:.29,16:.231,17:.151,20:.155,25:.145,27:.303,30:.128}.get(i,.16)
            x=.449 if i not in [9,16,25,30] else .577
            y=.406 if i not in [9,16,25,30] else .184
            orb(dark if i in [1,6,8] else coat,x*k,y,-.064,r,r,.127,n=20)
            orb(coat if i==6 else pink,x*k,y,.012,r*.672,r*.683,.067,n=16)
            if i==9:
                for j in range(8):orb(coat,x*k+.222*cos(j*pi/4),y+.222*sin(j*pi/4),-.018,.099,n=9)
        if i==26:tube(cream,[(.283*k,.342,-.103),(.367*k,.551,-.087),(.506*k,.688,-.11)],[.102,.072,.011])
        if i==25:
            for j in range(11):
                a=j*.41
                orb(gold if j%2 else dark,k*(.566+.123*cos(a)),.247+.128*sin(a),.24,.076,n=10)
    if i in [10,16,17,22,27,30,3,20]:
        for j in range(3):
            tube(dark if i==16 else coat,[(-.167+.136*j,.355,.11),(-.104+.127*j,.53,.103),(.053+.12*j,.685-.044*j,.016)],[.099,.091,.006],10)
    if i==32:
        # The amber rim and inset scales remain visible from the rear chase camera.
        orb(gold,0,-.106,-.423,.766,.677,.356,n=26)
        orb(leaf,0,-.097,-.445,.719,.634,.369,n=26)
        for j in range(7):
            x=.446*cos(j*pi/3) if j<6 else 0
            y=.391*sin(j*pi/3) if j<6 else 0
            orb(dark,x,y-.111,-(.698 if j<6 else .782),.218,.202,.089,n=12)
        for k in [-1,1]:
            for x,y in [(.434,.128),(.498,.039),(.426,-.039)]:
                orb(dark,k*x,y,skin(x,y),.043,.039,.046,n=10)
    # Pilot goggles, a bandana or a medal, chosen by species.
    if i in [0,3,5,10,12,15,20,22,29,32]:
        gy=.519 if not frog else .604
        for k in [-1,1]:
            x=.166*k
            orb(midnight,x,gy,.214,.192,.136,.076,n=18)
            orb(aqua,x,gy,.252,.155,.105,.068,n=18)
            loop(gold if i in [3,10,32] else stripe,x,gy,.282,.161,.111,.021)
            orb(white,x-.036,gy+.033,.322,.061,.012,.008,.53)
            tube(midnight,[(.313*k,gy,.184),(.485*k,.345,.17),(.604*k,.077,.003)],.038)
        tube(gold,[(-.044,gy,.294),(0,gy+.015,.305),(.044,gy,.294)],.019)
    if i in [1,7,11,18,19,21]:
        band=mat('Bandana','da2439' if i in [1,7,18] else '08baba')
        tube(band,[(-.413,.323,-.301),(-.28,.476,-.125),(0,.526,-.044),(.31,.438,-.123),(.49,.254,-.277)],.051)
        for j in [-1,1]:
            tube(band,[(.431,.318,-.151),(.615,.402,-.15),(.851,.48+j*.131,-.25)],[.043,.081,.007])

    if i in [4,9,13,21,25,28]:
        # An asymmetric three-petal flower clipped to the ear.
        for j in range(5):
            a=j*tau/5
            orb(tongue if i!=21 else gold,.389+.083*cos(a),.39+.083*sin(a),.267,.068,.061,.042,n=10)
        orb(lamp,.389,.39,.303,.057,n=10)
    if i in [8,23]:
        for k in [-1,0,1]:
            tube(gold,[(k*.143,.456,.163),(k*.197,.676-.062*abs(k),.158)],[.094,.02])
            orb(gold,k*.197,.685-.062*abs(k),.158,.042)
        orb(tongue,0,.508,.251,.045,.062,.032)
    # Eye whites and luminous double catchlights are grouped for runtime blinking.
    iris=mat('EyeIris',('fca32b','50bd8e','5bcaff','a183ee')[i%4] if i not in [1,4,5,8,11,19,23,32] else {1:'ffc22f',4:'27d9a6',5:'36bfff',8:'f7a64e',11:'ae653e',19:'4dd1d6',23:'ffc52e',32:'29b77a'}[i],.28)
    for k in [-1,1]:
        ex=.232 if i not in [15,23,31,32] else .274
        ey=.065 if i not in [15,23,31,32,17] else {15:.245,23:.063,31:.115,32:.082,17:.082}[i]
        ez=skin(ex,ey)+.013
        if frog:
            orb(coat,k*ex,ey,.23,.223,.215,.211,n=20)
            ez=.396
        if i==23:ez=.453
        if i in [6,2,5,7,10,11,12,16,18,21,26]:ez=.477
        size=.155 if i==23 else .131 if i in [4,15,17,27,32] else .118
        if i in [17,27,30,3,20]:size*=.92
        if i==23:loop(gold,ex*k,ey,ez+.025,.195,.201,.018)
        group('Lid_'+('L' if k<0 else 'R'),(k*ex,ey,ez),'Driver_Head_Pivot')
        orb(white,ex*k,ey,ez,size*1.06,size*1.22,.093,n=18)
        cx=ex*k-.012*k
        orb(iris,cx,ey+.005,ez+.066,size*.877,size*1.043,.042,n=18)
        orb(pupil,cx,ey+.013,ez+.083,size*(.365 if i==4 else .646),size*.874,.041,n=16)
        orb(spark,cx-.03,ey+.062,ez+.119,.032,.036,.014,n=10)
        orb(spark,cx+.034,ey-.027,ez+.12,.014,n=9)
        current='Driver_Head_Pivot'
        a=.082 if i in [1,8,12,19,31] else .027 if i in [4,5,7,11,21,23] else -.026
        if i in [2,4,16,21,30,32] and k==1:a=-.041
        if i not in [15,23,25,28]:
            tube(ink,[(k*(ex-.114),ey+size*1.31-a,ez+.051),(ex*k,ey+size*1.4,ez+.032),(k*(ex+.134),ey+size*1.32+a,ez-.022)],[.027,.035,.009])
        if i in [4,13,21,27]:
            for j in range(2):tube(ink,[(k*(ex+size*.85),ey+.066+j*.028,ez+.046),(k*(ex+size*1.37),ey+.114+j*.047,ez+.023)],[.014,.003])
        if i in [0,4,9,13,14,15,16,17,20,22,24,25,27,28,30,32]:
            orb(pink,k*.358,-.107,.445,.068,.035,.022,k*.14,n=12)
    # Distinct snouts and open grins
    if i in [10,22,23]:
        if i==23:
            tube(gold,[(0,.016,.528),(0,-.057,.59),(0,-.17,.56)],[.065,.094,.005],11)
        else:
            b=.265 if i==22 else .153
            orb(mouth,0,-.151,.552,b*.9,.072,.14)
            orb(orange,0,-.202,.532,b*.89,.057,.15)
            orb(gold,0,-.106,.548,b,.068,.185,n=18)
            for k in [-1,1]:orb(dark,k*.056,-.056,.653,.012,.009,.02,n=8)
    elif i==13:
        deer_muzzle(coat)
    elif i==14:
        tube(coat,[(0,-.052,.462),(0,-.178,.56),(-.044,-.332,.684),(-.182,-.345,.808),(-.256,-.253,.865)],[.105,.118,.087,.086,.106],14)
        for k in [-1,1]:
            tube(cream,[(k*.155,-.188,.469),(k*.2,-.28,.579),(k*.22,-.248,.714)],[.053,.04,.003])
            orb(dark,-.255+k*.034,-.232,.924,.022,.028,.017)
    elif frog or turtle or dino:
        m=cream if turtle else leaf if dino else coat
        orb(m,0,-.164,.41,.394,.214,.192,n=22)
        orb(mouth,0,-.211,.567,.198,.085,.048,n=18)
        orb(tongue,.024,-.248,.599,.103,.039,.021)
        orb(coat,0,-.108,.489,.34,.112,.152,n=22)
        for k in [-1,1]:
            orb(dark,.096*k,-.089,.632,.025,.015,.014)
            if dino:tube(white,[(k*.146,-.183,.606),(k*.134,-.246,.624)],[.032,.004])
        if turtle:tube(cream,[(-.236,-.15,.579),(0,-.176,.655),(.236,-.15,.579)],[.008,.041,.008])
    elif i in [24,26]:
        orb(mouth,0,-.242,.514,.156,.084,.066)
        orb(tongue,.038,-.28,.563,.078,.037,.022)
        orb(pink,0,-.118,.49,.212 if i==24 else .276,.144,.139,n=20)
        for k in [-1,1]:orb(ink,k*.089,-.111,.621,.035,.054,.015,-k*.25)
    else:
        cheeks=.162 if feline or i in [17,30,3,6] else .127
        reach=.544 if dog or i in [3,20,29,8] else .492
        if i==17:
            for k in [-1,1]:orb(cream,.362*k,-.149,.362,.217,.182,.156,n=18)
        if dog:
            orb(cream,0,-.118,.47,.216,.154,.15)
        if i in [28,25]:cheeks=.142
        if i in [0,17,27]:cheeks=.119
        orb(mouth,0,-.218,reach+.013,.169,.104,.063,n=18)
        orb(tongue,.017,-.271,reach+.063,.092,.046,.027,n=12)
        for k in [-1,1]:
            orb(white if i in [0,1,5,6,4,20,30] else cream,k*cheeks*.685,-.133,reach,cheeks,.114,.102,n=16)
            if i in [1,4,7,8,12,19]:
                tube(white,[(k*.11,-.212,reach+.077),(k*.097,-.295,reach+.077)],[.033 if i==1 else .021,.002],9)
            if i in [0,17,27]:
                orb(white,k*.032,-.239,reach+.075,.031,.046,.016,n=10)
            if i in [1,4,8,19,27,30]:
                for j in range(3):
                    tube(ink if i!=1 else cream,[(k*.18,-.126-j*.033,reach+.062),(k*.415,-.102-j*.068,.465),(k*(.722-j*.037),-.082-j*.111,.397)],[.009,.012,.002])
                    orb(ink,k*(.119+.033*j),-.145-(j%2)*.027,reach+.101,.009,n=7)
        if i in [5,11,18,29]:
            orb(tongue,.061,-.31,reach+.086,.082,.094,.041,.23)
        if i==9:
            orb(nose,0,-.045,.568,.129,.174,.093,n=18)
        else:
            sn=.06 if i in [0,4,25,28] else .112 if i in [3,6,12,20] else .088
            orb(tongue if i in [0,4,17,27] else nose,0,-.068,reach+.104,sn,sn*.724,.059,n=16)
    if i in [0,3,6,11,13,17,21,27,30]:
        # Accessories sit below the jaw so they stay visible when the driver turns.
        current='Body'
        for k in [-1,1]:
            orb(stripe,.116*k,-.156,.371,.113,.071,.047,k*.4)
        orb(paint,0,-.149,.409,.066)
    return headsets

lamp=mat('Lemon','ffe753',.38)
def portrait(i,accent):
    # Frame the whole silhouette (including ear tips), with a little shoulder room.
    head=objects['Driver_Head_Pivot']
    head.rotation_euler[1]=(.063,-.087,.032,.081,-.039)[i%5]
    horizontal=(.17,-.21,-.09,.235)[i%4]
    cam.location=xyz((horizontal*5,.767,5))
    orient(cam,(0,.487,0))
    bpy.context.view_layer.update()
    inv=cam.matrix_world.inverted()
    coords=[inv@ob.matrix_world@v.co for ob in objects.values() if ob.type=='MESH' for v in ob.data.vertices]
    x0=min(p.x for p in coords);x1=max(p.x for p in coords)
    y1=max(p.y for p in coords)
    span=max((x1-x0)*1.094,(y1+.78)*1.075)
    cam.data.ortho_scale=span
    cam.location+=cam.rotation_euler.to_matrix()@Vector(((x0+x1)/2,y1-span*.454,0))
    # A softly lit seamless background, individually colour matched.
    tint=lin(accent)
    bg=mat('Backdrop',accent,.99)
    sh=bg.node_tree.nodes.get('Principled BSDF')
    sh.inputs['Base Color'].default_value=tuple(.033+v*.39 for v in tint[:3])+(1,)
    bpy.ops.mesh.primitive_plane_add(size=24,location=(0,2,.4),rotation=(pi/2,0,0))
    backdrop=bpy.context.object;backdrop.data.materials.append(bg)
    scene.render.filepath=str(STAGE/f'driver-{i}.jpg')
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(backdrop,do_unlink=True)
def build(i,palette):
    global objects
    livery,accent,coat,dark=palette
    groups.clear();objects={}
    headsets=character(i,mat('Coat',coat),mat('Contrast',dark),mat('HelmetPaint',livery,.265,.46),mat('SuitNeon',accent,.28,.23,.45))
    pivot_height=sculpt_head(i,headsets)
    for k in groups:make(k)
    head=objects['Driver_Head_Pivot'];head.location.z=pivot_height
    bpy.context.view_layer.update()
    p=STAGE/f'driver-{i}.glb'
    bpy.ops.export_scene.gltf(filepath=str(p),export_format='GLB',export_yup=True,export_animations=False,export_cameras=False,export_lights=False)
    portrait(i,livery)
    for obj in objects.values():bpy.data.objects.remove(obj,do_unlink=True)
    print('GLB',i,p.stat().st_size,flush=True)
source=(ROOT/'src/engine/tracks.ts').read_text(encoding='utf-8')
colors=re.findall(r"livery: '(#\w+)', accent: '(#\w+)', coat: '(#\w+)', dark: '(#\w+)'",source)
assert len(colors)==len(PROFILES), 'Add a face profile for each driver'
for i in map(int,os.environ.get('RIDER_IDS',','.join(map(str,range(len(colors))))).split(',')):
    assert 0 <= i < len(colors)
    build(i,colors[i])
