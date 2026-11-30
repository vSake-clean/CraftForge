#!/usr/bin/env python3
"""Generator modelu hulajnogi elektrycznej (styl Kukirin G2). 1 j = 1 mm, oś Z w górę, X do przodu.
Każda część -> osobny plik STL (we wspólnym układzie, więc po imporcie składają się w całość)
oraz wszystko razem w hulajnoga.obj (osobne obiekty)."""
import math, os, struct

OUT = os.path.dirname(os.path.abspath(__file__))
parts = {}  # nazwa -> lista trójkątów

def add(name, tris): parts.setdefault(name, []).extend(tris)

def quad(a, b, c, d): return [(a, b, c), (a, c, d)]

def box(x0, x1, y0, y1, z0, z1):
    p = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    t = []
    for a, b, c, d in f: t += quad(p[a], p[b], p[c], p[d])
    return t

def sub(a, b): return (a[0]-b[0], a[1]-b[1], a[2]-b[2])
def cross(a, b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def norm(a):
    l = math.sqrt(sum(c*c for c in a)); return tuple(c/l for c in a)

def frame(axis):
    w = norm(axis); h = (1,0,0) if abs(w[0]) < 0.9 else (0,1,0)
    u = norm(cross(w, h)); v = cross(w, u); return u, v

def cyl(p0, p1, r, n=32, r1=None):
    """Walec/stożek między punktami p0 i p1 (zamknięty)."""
    r1 = r if r1 is None else r1
    u, v = frame(sub(p1, p0))
    ring = lambda p, rr: [tuple(p[k] + rr*(math.cos(2*math.pi*i/n)*u[k] + math.sin(2*math.pi*i/n)*v[k]) for k in range(3)) for i in range(n)]
    a, b = ring(p0, r), ring(p1, r1); t = []
    for i in range(n):
        j = (i+1) % n
        t += quad(a[i], a[j], b[j], b[i])
        t.append((p0, a[j], a[i])); t.append((p1, b[i], b[j]))
    return t

def torus(c, R, r, a0=0, a1=2*math.pi, n=64, m=20, axis='y'):
    """Torus wokół osi Y (koło) – opcjonalnie wycinek kątowy (błotnik)."""
    def P(t, s):
        x = (R + r*math.cos(s))*math.cos(t); z = (R + r*math.cos(s))*math.sin(t); y = r*math.sin(s)
        return (c[0]+x, c[1]+y, c[2]+z)
    tris = []
    for i in range(n):
        t0 = a0 + (a1-a0)*i/n; t1 = a0 + (a1-a0)*(i+1)/n
        for j in range(m):
            s0 = 2*math.pi*j/m; s1 = 2*math.pi*(j+1)/m
            tris += quad(P(t0,s0), P(t1,s0), P(t1,s1), P(t0,s1))
    return tris

def arc_shell(c, R0, R1, w, a0, a1, n=40):
    """Błotnik: wycinek grubej rury (pierścień o szerokości w wzdłuż Y)."""
    t = []
    for i in range(n):
        b0 = a0+(a1-a0)*i/n; b1 = a0+(a1-a0)*(i+1)/n
        pts = lambda a, R, y: (c[0]+R*math.cos(a), c[1]+y, c[2]+R*math.sin(a))
        for (Ra, ya), (Rb, yb) in [((R1,-w),(R1,w)), ((R0,w),(R0,-w)), ((R0,-w),(R1,-w)), ((R1,w),(R0,w))]:
            t += quad(pts(b0,Ra,ya), pts(b1,Ra,ya), pts(b1,Rb,yb), pts(b0,Rb,yb))
    for a in (a0, a1):
        t += quad(*[(c[0]+R*math.cos(a), c[1]+y, c[2]+R*math.sin(a)) for R, y in ((R0,-w),(R1,-w),(R1,w),(R0,w))])
    return t

# ---------------- wymiary ----------------
RW = 127          # promień koła 10"
WR, WF = 0, 1000  # oś koła tylnego / przedniego (X)
Zc = RW
top = (900, 0, 1160)

# Koła (opona + felga w jednym), tylne z silnikiem w piaście
add("kolo_tylne", torus((WR,0,Zc), RW-38, 38) + cyl((WR,-48,Zc), (WR,48,Zc), 80, 48))
add("kolo_przednie", torus((WF,0,Zc), RW-38, 38) + cyl((WF,-34,Zc), (WF,34,Zc), 70, 48))

# Podest i elektronika
add("podest", box(160, 820, -110, 110, 150, 185))
add("akumulator", box(220, 760, -85, 85, 100, 150))
add("sterownik", box(170, 215, -60, 60, 105, 150))

# Wahacz tylny (dwa ramiona) i widelec (korona + dwie goleni)
add("wahacz_tylny", sum((cyl((WR,y,Zc), (200,y,160), 14, 20) for y in (62,-62)), []))
add("widelec", box(915, 985, -75, 75, 245, 285) + sum((cyl((WF,y,Zc), (950,y,250), 14, 20) for y in (62,-62)), []))

# Kolumna i kierownica
add("glowka_ramy", cyl((800,0,175), (950,0,300), 28, 24))
add("kolumna", cyl((965,0,260), top, 24, 32))
add("kierownica", cyl((top[0],-300,top[2]), (top[0],300,top[2]), 13, 24))

# Błotniki
add("blotnik_tylny", arc_shell((WR,0,Zc), RW+12, RW+16, 55, math.radians(30), math.radians(150)))
add("blotnik_przedni", arc_shell((WF,0,Zc), RW+12, RW+16, 50, math.radians(20), math.radians(140)))

# ---------------- zapis ----------------
def write_stl(path, tris):
    with open(path, "wb") as f:
        f.write(b"hulajnoga".ljust(80, b" ")); f.write(struct.pack("<I", len(tris)))
        for a, b, c in tris:
            n = cross(sub(b,a), sub(c,a)); l = math.sqrt(sum(x*x for x in n)) or 1
            f.write(struct.pack("<12fH", *(x/l for x in n), *a, *b, *c, 0))

os.makedirs(os.path.join(OUT, "czesci"), exist_ok=True)
with open(os.path.join(OUT, "hulajnoga.obj"), "w") as obj:
    obj.write("# hulajnoga elektryczna, mm, Z w gore\n"); vi = 1
    for name, tris in parts.items():
        write_stl(os.path.join(OUT, "czesci", name + ".stl"), tris)
        obj.write(f"o {name}\n")
        for t in tris:
            for p in t: obj.write("v %.3f %.3f %.3f\n" % p)
            obj.write(f"f {vi} {vi+1} {vi+2}\n"); vi += 3
print(len(parts), "części")

# Wersja do samodzielnego składania: każda część przesunięta tak, by środek jej obwiedni był w (0,0,0).
# Pozycje docelowe (gdzie część stoi w gotowej hulajnodze) -> pozycje.csv
os.makedirs(os.path.join(OUT, "czesci_do_skladania"), exist_ok=True)
with open(os.path.join(OUT, "pozycje.csv"), "w") as csv:
    csv.write("czesc;x_mm;y_mm;z_mm;dl_x;szer_y;wys_z\n")
    for name, tris in parts.items():
        pts = [p for t in tris for p in t]
        lo = [min(p[k] for p in pts) for k in range(3)]; hi = [max(p[k] for p in pts) for k in range(3)]
        c = [(lo[k]+hi[k])/2 for k in range(3)]
        moved = [tuple(tuple(p[k]-c[k] for k in range(3)) for p in t) for t in tris]
        write_stl(os.path.join(OUT, "czesci_do_skladania", name + ".stl"), moved)
        csv.write("%s;%.1f;%.1f;%.1f;%.1f;%.1f;%.1f\n" % (name, *c, *(hi[k]-lo[k] for k in range(3))))
