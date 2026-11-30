# Generuje prosty plik STEP z prostopadłościanem (do testów): python3 scripts/gen-step-box.py X Y Z plik.step
import sys
W,D,H = map(float, sys.argv[1:4]); out=sys.argv[4]
ents=[]; 
def e(s):
    ents.append(s); return len(ents)
V=[(x,y,z) for z in (0,H) for y in (0,D) for x in (0,W)]
vp=[]
for p in V:
    cp=e(f"CARTESIAN_POINT('',({p[0]:.1f},{p[1]:.1f},{p[2]:.1f}))"); vp.append(e(f"VERTEX_POINT('',#{cp})"))
edges={}
def edge(a,b):
    k=(min(a,b),max(a,b))
    if k not in edges:
        pa,pb=V[k[0]],V[k[1]]
        d=[pb[i]-pa[i] for i in range(3)]; L=sum(x*x for x in d)**.5; d=[x/L for x in d]
        cp=e(f"CARTESIAN_POINT('',({pa[0]:.1f},{pa[1]:.1f},{pa[2]:.1f}))")
        dr=e(f"DIRECTION('',({d[0]:.1f},{d[1]:.1f},{d[2]:.1f}))")
        vec=e(f"VECTOR('',#{dr},1.0)")
        ln=e(f"LINE('',#{cp},#{vec})")
        edges[k]=e(f"EDGE_CURVE('',#{vp[k[0]]},#{vp[k[1]]},#{ln},.T.)")
    return edges[k], (a==k[0])
faces_def=[([0,2,3,1],(0,0,-1)),([4,5,7,6],(0,0,1)),([0,1,5,4],(0,-1,0)),([2,6,7,3],(0,1,0)),([0,4,6,2],(-1,0,0)),([1,3,7,5],(1,0,0))]
faces=[]
for loop,n in faces_def:
    oes=[]
    for i in range(4):
        ec,same=edge(loop[i],loop[(i+1)%4])
        oes.append(e(f"ORIENTED_EDGE('',*,*,#{ec},{'.T.' if same else '.F.'})"))
    el=e("EDGE_LOOP('',("+",".join(f"#{x}" for x in oes)+"))")
    fb=e(f"FACE_OUTER_BOUND('',#{el},.T.)")
    p=V[loop[0]]
    cp=e(f"CARTESIAN_POINT('',({p[0]:.1f},{p[1]:.1f},{p[2]:.1f}))")
    nd=e(f"DIRECTION('',({n[0]:.1f},{n[1]:.1f},{n[2]:.1f}))")
    ref=(1,0,0) if n[0]==0 else (0,1,0)
    rd=e(f"DIRECTION('',({ref[0]:.1f},{ref[1]:.1f},{ref[2]:.1f}))")
    ax=e(f"AXIS2_PLACEMENT_3D('',#{cp},#{nd},#{rd})")
    pl=e(f"PLANE('',#{ax})")
    faces.append(e(f"ADVANCED_FACE('',(#{fb}),#{pl},.T.)"))
sh=e("CLOSED_SHELL('',("+",".join(f"#{x}" for x in faces)+"))")
br=e(f"MANIFOLD_SOLID_BREP('Block',#{sh})")
o=e("CARTESIAN_POINT('',(0.0,0.0,0.0))"); dz=e("DIRECTION('',(0.0,0.0,1.0))"); dx=e("DIRECTION('',(1.0,0.0,0.0))")
ax=e(f"AXIS2_PLACEMENT_3D('',#{o},#{dz},#{dx})")
lu=e("( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )")
au=e("( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )")
su=e("( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )")
un=e(f"UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),#{lu},'distance_accuracy_value','')")
ctx=e(f"( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#{un})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#{lu},#{au},#{su})) REPRESENTATION_CONTEXT('','') )")
rep=e(f"ADVANCED_BREP_SHAPE_REPRESENTATION('',(#{ax},#{br}),#{ctx})")
appc=e("APPLICATION_CONTEXT('automotive design')")
pc=e(f"PRODUCT_CONTEXT('',#{appc},'mechanical')")
prod=e(f"PRODUCT('Block','Block','',(#{pc}))")
pdfc=e(f"PRODUCT_DEFINITION_CONTEXT('part definition',#{appc},'design')")
pdf=e(f"PRODUCT_DEFINITION_FORMATION('','',#{prod})")
pd=e(f"PRODUCT_DEFINITION('design','',#{pdf},#{pdfc})")
pds=e(f"PRODUCT_DEFINITION_SHAPE('','',#{pd})")
e(f"SHAPE_DEFINITION_REPRESENTATION(#{pds},#{rep})")
with open(out,'w') as f:
    f.write("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nFILE_NAME('block.step','2026-11-30',(''),(''),'','','');\nFILE_SCHEMA(('AUTOMOTIVE_DESIGN'));\nENDSEC;\nDATA;\n")
    for i,s in enumerate(ents,1): f.write(f"#{i}={s};\n")
    f.write("ENDSEC;\nEND-ISO-10303-21;\n")
