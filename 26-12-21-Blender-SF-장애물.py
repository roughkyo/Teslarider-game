"""Build Teslarider's 14 original GLBs with Blender 5.3 via a local stdio MCP tool.
Python with mcp >=1.26: run this script for a staged export, or use 'serve' for MCP.
No Blender user preferences, startup scene or network listener are required.
"""
import os, sys, subprocess, asyncio
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STAGE = ROOT / "26-12-21-SF검증"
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
    def build_obstacles() -> str:
        """Export just this game's obstacle kit to a staging area using Blender."""
        STAGE.mkdir(exist_ok=True)
        if STAGE.resolve().parent != ROOT or STAGE.is_symlink() or STAGE.is_junction():
            raise ValueError("Unsafe staging directory")
        env = dict(os.environ, BLENDER_USER_RESOURCES=str(STAGE / "blender"))
        env.pop("PYTHONPATH", None)
        run = subprocess.run([blender, "--background", "--factory-startup", "--python-exit-code", "1",
                              "--python-expr", f"import runpy;runpy.run_path({Path(__file__).name!r})"],
                              cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, encoding="utf8", errors="replace", timeout=75)
        if run.returncode:
            raise RuntimeError(run.stdout[-1500:])
        return "\n".join(x for x in run.stdout.splitlines() if x.startswith("GLB "))

    async def main():
        config = StdioServerParameters(command=sys.executable, args=["-B", str(Path(__file__).resolve()), "serve"], env=dict(os.environ))
        async with stdio_client(config) as streams, ClientSession(*streams) as client:
            session = await client.initialize()
            print(session.serverInfo.name, session.protocolVersion, [t.name for t in (await client.list_tools()).tools])
            for tool in (["blender_info"] if "info" in sys.argv else ["blender_info","build_obstacles"]):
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

# Blender uses XY for the road, +Z up. GLTF export converts to Y up.
import bpy, bmesh, math, random
from math import sin, cos, pi, tau
from mathutils import Vector, Euler, Matrix
import numpy as np
random.seed(73)
bpy.ops.wm.read_factory_settings(use_empty=True)
mats={}
def mat(name, rgb, metal=.65, rough=.32, emission=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    col=tuple((v/255)**2.2 for v in bytes.fromhex(rgb))+(1,)
    bs.inputs['Base Color'].default_value=col
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    if emission:
        bs.inputs['Emission Color'].default_value=col
        bs.inputs['Emission Strength'].default_value=emission
    mats[name]=m
    return m

carbon=mat('Graphite','293443',.72,.42)
dark=mat('Rubber','151a20',.05,.76)
steel=mat('Machined','a4b4be',.91,.24)
ti=mat('BrushedTi','758697',.8,.34)
ivory=mat('Ceramic','e2e5df',.24,.32)
copper=mat('Copper','bc6937',.83,.31)
orange=mat('Rescue','ea5217',.38,.38)
gold=mat('Safety','ffb11f',.37,.36)
ice=mat('Ion','3aeaff',.22,.24,2)
hot=mat('Warning','ff4c0b',.22,.24,2.2)
lamp=mat('Phosphor','ffe69b',.16,.25,2.4)
blue=mat('Cobalt','1957a1',.49,.29)
panel=mat('Obsidian','202d3d',.54,.26)
violet=mat('Plasma','c16cff',.26,.23,1.8)
# Pack a small directional grain with linear scratches into the titanium base colour.
rng=np.random.default_rng(31)
grain=rng.normal(.0,.038,(128,128))+rng.normal(0,.04,(128,1))
for _ in range(45):
    r,x=rng.integers(0,128,2)
    grain[r,x:x+int(rng.integers(2,23))]+=rng.uniform(-.17,.21)
pixels=np.ones((128,128,4),dtype=np.float32)
pixels[:,:,:3]=np.clip(np.array([.46,.52,.59])+grain[:,:,None],0,1)
im=bpy.data.images.new('TitaniumGrain',128,128,alpha=False)
im.pixels.foreach_set(pixels.ravel())
im.pack()
tex=ti.node_tree.nodes.new('ShaderNodeTexImage')
tex.image=im
ti.node_tree.links.new(tex.outputs['Color'],ti.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])

parts={}
origins={}
part='Body'
def group(name='Body',origin=(0,0,0)):
    global part
    part=name
    origins[name]=Vector(origin)

def mesh(m,verts,faces,bevel=0):
    v,f,materials=parts.setdefault(part,([],[],[]))
    if bevel:
        bm=bmesh.new()
        pts=[bm.verts.new(x) for x in verts]
        for face in faces: bm.faces.new([pts[j] for j in face])
        bm.normal_update()
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bevel,segments=1,affect='EDGES',clamp_overlap=True)
        bm.verts.index_update()
        verts=[tuple(t.co) for t in bm.verts]
        faces=[[t.index for t in q.verts] for q in bm.faces]
        bm.free()
    base=len(v)
    v.extend(verts)
    for face in faces:
        f.append([base+j for j in face])
        materials.append(m)

def box(m,pos,dims,b=.012,rot=(0,0,0)):
    matrix=Euler(rot).to_matrix()
    pts=[Vector(pos)+matrix@Vector((x*dims[0]/2,y*dims[1]/2,z*dims[2]/2))
         for z in [-1,1] for x,y in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    mesh(m,pts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],min(b,min(dims)*.32))

def extrude(m,pts,y,depth,b=0):
    n=len(pts)
    vert=[(x,h,z) for h in [y-depth/2,y+depth/2] for x,z in pts]
    faces=[list(range(n)),list(reversed(range(n,n*2)))]+[(j,(j+n),n+(j+1)%n,(j+1)%n) for j in range(n)]
    mesh(m,vert,faces,b)

def lathe(m,profile,pos=(0,0,0),axis='z',n=32):
    # Closed radial cross-section, optionally hollow.
    verts=[];faces=[]
    for radius,h in profile:
        for j in range(n):
            a=tau*j/n
            x,y=radius*cos(a),radius*sin(a)
            p=(x,y,h) if axis=='z' else (h,x,y) if axis=='x' else (x,h,-y)
            verts.append(Vector(p)+Vector(pos))
    for i in range(len(profile)):
        a=i*n;c=((i+1)%len(profile))*n
        for j in range(n):
            k=(j+1)%n
            faces.append((a+j,a+k,c+k,c+j))
    mesh(m,verts,faces)

def ring(m,r,z,h,inner=0,xy=(0,0),axis='z',n=28,b=.009):
    lo,hi=z-h/2,z+h/2
    b=min(b,h*.28,(r-inner)*.25)
    p=[(max(.0001,inner),lo),(r-b,lo),(r,lo+b),(r,hi-b),(r-b,hi),(max(.0001,inner),hi)]
    pos=(xy[0],xy[1],0) if axis=='z' else (0,*xy) if axis=='x' else (xy[0],0,xy[1])
    lathe(m,p,pos,axis,n)

def bolts(radius,z,n=8,r=.036,axis='z',center=(0,0)):
    for j in range(n):
        a=tau*j/n
        xy=(center[0]+radius*cos(a),center[1]+radius*sin(a))
        ring(steel,r,z,.023,r*.44,xy,axis,6,.003)

def radial(m,r,z,size,count,skew=0,tilt=0):
    for j in range(count):
        a=tau*j/count
        box(m,(r*cos(a),r*sin(a),z),size,.004,(tilt,0,a+skew))

def finish(name):
    for label,(vs,fs,ms) in parts.items():
        origin=origins.get(label,Vector((0,0,0)))
        data=bpy.data.meshes.new(label)
        data.from_pydata([Vector(p)-origin for p in vs],[],fs)
        slots=list(dict.fromkeys(ms))
        for m in slots:data.materials.append(m)
        for poly,m in zip(data.polygons,ms):poly.material_index=slots.index(m)
        bm=bmesh.new();bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
        for face in bm.faces: face.smooth=True
        for edge in bm.edges: edge.smooth=edge.is_manifold and edge.calc_face_angle() < math.radians(28)
        bm.to_mesh(data);bm.free();data.update()
        if ti in slots:
            uv=data.uv_layers.new(name="Machining")
            for poly in data.polygons:
                a=max(range(3),key=lambda k:abs(poly.normal[k]))
                for k in poly.loop_indices:
                    p=data.vertices[data.loops[k].vertex_index].co
                    uv.data[k].uv=(p[1 if a==0 else 0]*.85,p[1 if a==2 else 2]*1.8)
        obj=bpy.data.objects.new(label,data)
        bpy.context.collection.objects.link(obj)
        obj.location=origin
    path=STAGE/('obs-'+name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_yup=True,export_animations=False,export_cameras=False,export_lights=False)
    print('GLB',name,path.stat().st_size,flush=True)
    for obj in list(bpy.context.scene.objects):bpy.data.objects.remove(obj,do_unlink=True)
    parts.clear();origins.clear();group()

def chamfer(x,z,w,h,c):
    a=x-w/2;b=x+w/2;d=z-h/2;e=z+h/2
    return [(a+c,d),(b-c,d),(b,d+c),(b,e-c),(b-c,e),(a+c,e),(a,e-c),(a,d+c)]

# Reverse barrier: separate rigid armour, embedded lamps and a tiled fracture surface.
for side in (-1,1):
    group('Rail_'+str(side),(0,0,.61+side*.516))
    z=.61+side*.516
    box(carbon,(0,0,z),(1.67,.39,.182),.036)
    box(ti,(0,0,z+side*.061),(1.38,.42,.053))
    for face in (-1,1):
        box(dark,(0,face*.198,z),(1.4,.025,.102))
        for sx in (-1,1):
            for j in range(3):
                box(orange,(sx*(.5+j*.062),face*.215,z),(.036,.014,.084),.002,(0,sx*.41,0))
        if side==-1:
            for j in range(9):box(steel,((j-4)*.076,face*.215,z),(.039,.012,.047),0)
    group('Strut_'+str(side),(.772*side,0,.61))
    extrude(carbon,chamfer(.768*side,.61,.213,1.20,.058),0,.45,.022)
    for face in (-1,1):
        extrude(ti,chamfer(.777*side,.61,.159,.86,.034),face*.229,.034,.008)
        box(dark,(.777*side,face*.254,.61),(.075,.025,.55))
        box(hot,(.777*side,face*.271,.61),(.027,.011,.425),.002)
        for z in (.11,.274,.948,1.1):ring(steel,.037,face*.247,.042,.016,(.777*side,z),'y',6)
for j in range(3):
    x=(j-1)*.26
    group('Cell_'+str(j),(x,0,1.13))
    for face in (-1,1):
        box(lamp,(x,face*.218,1.13),(.201,.018,.045),.005)
    box(hot,(x,0,1.221),(.198,.126,.01),.002)

def clip(poly,a,b):
    def d(p):return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
    out=[]
    for p,q in zip(poly,poly[1:]+poly[:1]):
        dp,dq=d(p),d(q)
        if dp>=0:out.append(p)
        if (dp>=0)!=(dq>=0):
            f=dp/(dp-dq)
            out.append(tuple(x+(y-x)*f for x,y in zip(p,q)))
    return out

rim=[(-.68,.18),(-.32,.18),(.19,.18),(.48,.18),(.68,.18),(.68,.57),(.68,.84),(.68,1.04),(.32,1.04),(-.11,1.04),(-.43,1.04),(-.68,1.04),(-.68,.76),(-.68,.51)]
hub=(-.117,.574)
for j,(a,b) in enumerate(zip(rim,rim[1:]+rim[:1])):
    tri=[hub,a,b]
    mid=tuple(sum(c)/3 for c in zip(*tri))
    group('Shard_%02d'%j,(mid[0],0,mid[1]))
    extrude(panel,tri,0,.313)
    for f in (-1,1):
        for x in (-.29,.056,.402):
            for sign in (-1,1):
                poly=[(-f*(x+dx),.61+dz*sign) for dx,dz in [(-.235,0),(-.056,0),(.16,.277),(-.02,.277)]]
                for u,v in zip(tri,tri[1:]+tri[:1]):poly=clip(poly,u,v)
                if len(poly)>=3:extrude(hot if x>.3 else lamp,poly,f*.162,.009)
    stage=1 if j in (0,3,5,8,10,13) else 2
    group('Crack_'+str(stage))
    start=Vector(hub);end=Vector(a);delta=end-start
    norm=Vector((-delta.y,delta.x)).normalized()
    line=[start+delta*(k/7)+norm*(random.uniform(-.035,.035) if 0<k<7 else 0) for k in range(8)]
    def crack(p,q,size):
        direction=q-p
        normal=Vector((-direction.y,direction.x)).normalized()
        for f in [-1,1]:
            for material,width,y in [(dark,size,.174),(ice if stage==1 else hot,size*.35,.181)]:
                extrude(material,[tuple(v) for v in (p-normal*width,q-normal*width*.66,q+normal*width*.66,p+normal*width)],f*y,.005)
    for k in range(7):
        crack(line[k],line[k+1],(.022 if stage==1 else .028)*(1-k*.09))
    branch=line[3]+delta*.083+norm*.09
    crack(line[3],branch,.009);crack(branch,branch+delta*.155+norm*.046,.005)
finish('reverse')

# Spring-loaded deflector and servo bollard
ring(dark,.99,.115,.23)
ring(ti,.94,.26,.12)
ring(carbon,.88,.55,.62)
ring(mat('BumperNeon','fa581c',.1,.25,.75),1.01,.57,.105,.83)
for z in [.397,.743]:
    ring(dark,1.065,z,.202,.85,b=.047)
    ring(steel,1.076,z,.022,1.04)
ring(ti,.94,.886,.118)
ring(carbon,.72,.972,.105)
ring(orange,.76,1.032,.035,.65)
ring(dark,.61,1.043,.052)
ring(hot,.435,1.075,.034,.377)
ring(steel,.32,1.082,.073,0,n=8)
ring(carbon,.225,1.118,.048,0,n=8)
bolts(.82,.951,12)
radial(steel,.53,1.08,(.092,.033,.022),24)
finish('bumper')

ring(carbon,.478,.114,.216,b=.04)
ring(ti,.433,.248,.079)
ring(dark,.328,.585,.67)
for z in [.353,.455,.557,.659,.761]:ring(steel,.353,z,.044,.29)
ring(carbon,.413,1.075,.6,b=.045)
for z in [.865,1.298]:ring(orange,.42,z,.074,.36)
radial(ti,.397,1.08,(.061,.135,.261),10)
ring(ice,.37,1.403,.13)
ring(ti,.417,1.55,.166,b=.046)
ring(carbon,.34,1.65,.055)
ring(ice,.224,1.69,.037,.152)
bolts(.269,1.685,6,.028)
finish('pin')

# Retractable cone with retroreflective bands and a rubber foot
box(dark,(0,0,.066),(.86,.86,.132),.047)
box(ti,(0,0,.138),(.726,.726,.044))
ring(carbon,.36,.197,.104)
for lo,hi,m in [(.233,.425,orange),(.425,.54,ivory),(.54,.776,orange),(.776,.908,ivory),(.908,1.166,orange)]:
    def diameter(z):return .382-.248*z
    a,b=diameter(lo),diameter(hi)
    lathe(m,[(.057,lo),(a,lo),(b,hi),(.057,hi)])
ring(dark,.095,1.18,.062,.045)
ring(hot,.099,1.229,.04,.045)
radial(steel,.321,.237,(.045,.052,.04),12)
for x in (-.33,.33):
    for y in (-.33,.33):ring(steel,.035,.166,.022,.012,(x,y),n=6)
finish('cone')

# Variable-length hydraulic sweep arms (their local X axis remains the reach axis).
for single in [False,True]:
    ring(carbon,.55,.119,.238,b=.048)
    ring(ti,.454,.262,.065)
    bolts(.39,.302,8)
    ring(dark,.247,.81,1.13)
    ring(orange,.32,.41,.148)
    ring(ti,.33,1.092,.34,b=.027)
    radial(carbon,.32,1.1,(.058,.092,.218),12)
    ring(carbon,.37,1.31,.122)
    ring(hot,.285,1.44,.156)
    ring(steel,.33,1.56,.11)
    ring(carbon,.26,1.635,.062)
    ring(hot,.182,1.677,.036,.117)
    armLed=mat('RotorPlasma'+('S' if single else 'D'),'ff4c0b',.15,.3,.68)
    group('Rotor_Arm_Unit',(0,0,.68))
    for side in ([1] if single else [-1,1]):
        box(carbon,(side*.532,0,.68),(.952,.3,.304),.034)
        box(ti,(side*.48,0,.835),(.83,.247,.035))
        for face in [-1,1]:
            box(armLed,(side*.519,.156*face,.69),(.82,.017,.055),.003)
            for k in range(5):
                box(gold,(side*(.24+.119*k),face*.168,.605),(.047,.012,.088),.002,(0,.32*side,0))
        box(dark,(side*.95,0,.68),(.138,.391,.42),.038)
        box(orange,(side*.945,0,.68),(.08,.405,.435))
    finish('rotor-single' if single else 'rotor')

# Finishing chicane with twin shock absorbers
extrude(carbon,chamfer(0,.62,2,.94,.15),0,.45,.03)
for face in (-1,1):
    extrude(ti,chamfer(0,.64,1.8,.68,.1),.234*face,.04,.01)
    extrude(dark,chamfer(0,.64,1.58,.46,.08),.264*face,.035,.008)
    for j in range(7):
        box(orange,((j-3)*.19,face*.297,.64),(.104,.043,.345),.009,(0,-.435,0))
    for z in [.237,1.049]:box(lamp,(0,.24*face,z),(1.472,.033,.036),.004)
for sx in (-1,1):
    box(dark,(sx*.865,0,.612),(.267,.666,1.07),.065)
    box(ti,(sx*.865,0,1.159),(.24,.53,.103),.028)
    for z in [.357,.892]:box(hot,(sx*.865,0,z),(.271,.684,.052))
finish('gate')

# Pressure spike: titanium lance, warning collar and machined fixings
ring(dark,.542,.067,.13,n=8)
ring(ti,.47,.155,.071,n=8)
ring(orange,.39,.198,.028,.315)
ring(carbon,.286,.224,.109)
ring(hot,.197,.294,.053,.116)
lathe(steel,[(.005,.30),(.138,.30),(.125,.49),(.005,1.025)],n=10)
bolts(.39,.218,8,.032)
finish('tack')

# Pneumatic tyre, staggered tread, hollow alloy split-spoke rim
lathe(dark,[(.545,-.274),(.752,-.3),(.88,-.268),(.921,-.207),(.921,.207),(.88,.268),(.752,.3),(.545,.274)],axis='x',n=48)
for j in range(30):
    a=tau*j/30
    for side in [-1,1]:
        box(dark,(.123*side,.936*cos(a),.936*sin(a)),(.224,.071,.151),.012,(a,.241*side,0))
for side in (-1,1):
    ring(orange,.815,side*.302,.014,.776,axis='x',n=48)
    ring(steel,.608,side*.255,.086,.518,axis='x',n=40)
    ring(carbon,.49,side*.093,.086,.244,axis='x')
    ring(copper,.435,side*.143,.019,.305,axis='x')
    for j in range(9):
        a=tau*j/9
        box(ti,(side*.218,.349*cos(a),.349*sin(a)),(.1,.428,.083),.016,(a+.194,0,0))
    ring(carbon,.205,side*.253,.116,axis='x')
    ring(steel,.126,side*.306,.057,.045,axis='x',n=6)
    bolts(.163,side*.313,6,.022,'x')
finish('tire')

# Side-facing ducted turbine with independently animated swept blades
box(carbon,(0,0,.15),(1.8,.666,.299),.046)
for side in (-1,1):
    box(ti,(side*.58,0,.51),(.203,.417,.872),.035,(0,side*.32,0))
for m,r,y,h,inner in [(carbon,1.661,0,.54,1.387),(ti,1.588,-.273,.115,1.399),(orange,1.62,.265,.067,1.452),(ice,1.429,.288,.04,1.39)]:
    ring(m,r,y,h,inner,(0,1.849),'y',48,.022)
bolts(1.516,.308,20,.05,'y',(0,1.849))
bolts(1.49,-.337,20,.046,'y',(0,1.849))
ring(ice,1.432,-.336,.024,1.4,(0,1.849),'y',48)
group('Fan_Blades_Unit',(0,0,1.849))
for j in range(11):
    a=tau*j/11
    def blade(r,b):return (r*cos(a+b),1.849+r*sin(a+b))
    extrude(ti,[blade(.264,0),blade(1.343,.298),blade(1.354,.522),blade(.754,.317),blade(.248,.315)],0,.093,.013)
    extrude(orange,[blade(1.17,.274),blade(1.328,.301),blade(1.331,.489),blade(1.16,.429)],.052,.011)
    extrude(orange,[blade(1.17,.274),blade(1.328,.301),blade(1.331,.489),blade(1.16,.429)],-.052,.011)
ring(carbon,.39,0,.511,0,(0,1.849),'y')
ring(steel,.31,.271,.083,.12,(0,1.849),'y')
ring(ice,.105,.314,.037,0,(0,1.849),'y')
ring(steel,.31,-.271,.083,.12,(0,1.849),'y')
ring(ice,.105,-.314,.037,0,(0,1.849),'y')
finish('windfan')

# Induction coin, recessed lightning emblem
for m,r,y,h,inner in [(carbon,.847,0,.249,0),(ti,.866,0,.178,.803),(blue,.744,0,.295,.62),(ice,.733,0,.308,.697),(panel,.619,0,.292,0)]:
    ring(m,r,y,h,inner,(0,.52),'y',44)
for face in [-1,1]:
    bolts(.787,.133*face,12,.026,'y',(0,.52))
    extrude(gold,[(.055,1.08),(-.382,.47),(-.058,.47),(-.191,-.045),(.38,.654),(.06,.654),(.274,1.08)],face*.168,.086,.014)
    extrude(lamp,[(.049,1.011),(-.311,.506),(-.007,.506),(-.10,.136),(.297,.611),(.005,.611),(.218,1.011)],face*.215,.019)
finish('roster-bolt')

# A flexible yellow four-leaf slip trap, tapered peel and mechanical central valve
for j in range(4):
    a=j*pi/2+.14*j
    path=[(.054,.38,.086),(.176,.196,.131),(.307,.089,.175),(.522,.048,.158),(.757,.063,.109),(.858,.141,.052),(.899,.202,.009)]
    for i,((r,z,w),(r2,z2,w2)) in enumerate(zip(path,path[1:])):
        def v(r,z,t):return (cos(a)*r-sin(a)*t,sin(a)*r+cos(a)*t,z)
        pts=[v(r,z,-w),v(r2,z2,-w2),v(r2,z2,w2),v(r,z,w)]
        mesh(gold,pts+[(x,y,h-.042) for x,y,h in pts],[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],.006)
        if i in (2,4):
            box(carbon,v(r,z+.014,0),(.042,w*1.77,.013),.002,(0,0,a))
ring(carbon,.169,.331,.192,n=8)
ring(steel,.183,.437,.05,n=8)
lathe(gold,[(.005,.463),(.127,.463),(.062,.738),(.008,.763)],n=12)
ring(dark,.082,.755,.067,n=8)
ring(hot,.152,.512,.044)
finish('banana')

# Helical turbulent ribbons, suspended debris and filament discharges
for black in [False,True]:
    tag='SuperTornado' if black else 'Vortex'
    mantle=mat(tag+('Slate' if black else 'BlueMist'),'414058' if black else '4badd7',.16,.56)
    core=mat(tag+'Core','191826' if black else '1b75a6',.13,.41)
    rim=mat(tag+('Rim' if black else 'White'),'c277ff' if black else 'a2f4ff',.2,.31,.75)
    height=4.46 if black else 3.95
    def funnel(t,a,r):
        w=(.112+1.48*t**1.61+.155*sin(t*8)**2)*(1.11 if black else 1)
        return (.14*sin(6*t)+cos(a)*w*r,.124*cos(8*t)+sin(a)*w*r,height*t)
    for j in range(16):
        phase=j*2.4
        strip=[];faces=[]
        start=random.uniform(0,.55) if j>6 else .008
        end=random.uniform(.82,1.0)
        for i in range(53):
            u=i/52;t=start+u*(end-start)
            a=phase+12*t+sin(t*9+j)*.18
            radius=.68+j*.027
            half=(.59 if j<7 else .24 if j<12 else .041)*(.03+sin(pi*u)**.5)
            strip.extend([funnel(t,a-half,radius),funnel(t,a+half,radius+.04)])
            if i:faces.append((2*i-2,2*i-1,2*i+1,2*i))
        mesh(core if j<7 else mantle if j<12 else rim,strip,faces)
    for i in range(42):
        t=random.uniform(.08,.96);a=random.random()*tau
        box(steel if i%4 else rim,funnel(t,a,1.18),(.044,.112,.034),0,(a,t,a))
    finish('tornado-black' if black else 'tornado-blue')
