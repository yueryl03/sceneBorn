"""Paint Mosslight Hollow, the original SceneBorn sample. Run with Python + Pillow.

All strokes are placed on a 480 × 270 logical pixel grid and magnified 2×.
The same sprites used in the sample graph build the comparison illustration.
"""
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend/public/world"
W, H, SCALE = 480, 270, 2
rng = random.Random(70191)


def poly(d, points, color):
    d.polygon([(round(x), round(y)) for x, y in points], fill=color)


def box(d, x, y, w, h, color):
    d.rectangle((int(x), int(y), int(x + w - 1), int(y + h - 1)), fill=color)


def dot(d, x, y, color):
    d.point((round(x), round(y)), fill=color)


def line(d, pts, color, width=1):
    d.line([(round(x), round(y)) for x, y in pts], fill=color, width=width)


def ellipse(d, x, y, rx, ry, color):
    d.ellipse((round(x-rx), round(y-ry), round(x+rx), round(y+ry)), fill=color)


def lerp(a, b, t):
    return a + (b-a)*t


def rgb(hexval):
    return tuple(bytes.fromhex(hexval.lstrip('#')))


def sample(profile, x):
    for (lx, ly), (rx, ry) in zip(profile, profile[1:]):
        if lx <= x <= rx:
            return lerp(ly, ry, (x-lx)/(rx-lx))
    return profile[0 if x < profile[0][0] else -1][1]


def cloud(d, x, y, length, tall, colors):
    """Flat-base cloud banks with sculpted and broken sunward edges."""
    profile = []
    for i in range(0, length + 1, 2):
        rel = i / length
        envelope = math.sin(math.pi*rel)**.7
        waves = (.57 + .20*math.sin(13*rel-1) + .13*math.sin(26*rel) + .10*math.sin(57*rel))
        profile.append((x+i, y-tall*envelope*waves+rng.randrange(-1, 2)))
    poly(d, [(x-6,y+1)] + profile + [(x+length+5, y), (x+length-7,y+2),(x+length*.42,y+3),(x+4,y+2)], colors[0])
    for i in range(3, len(profile)-3):
        xx, yy = profile[i]
        if yy < y-2 and profile[i+1][1] <= yy+1:
            line(d, [(xx, yy), (xx+2, profile[i+1][1])], colors[1])
            if i % 4 == 0 and yy < y-3:
                box(d, xx-2, yy+1, 3, 1, colors[1])
    for _ in range(length//4):
        xx = rng.randint(x+3, x+length-3)
        yy = rng.randint(y-2,y+3)
        box(d, xx, yy, rng.randint(1,8), 1, rng.choice(colors[:2]))


def mountain(d, outline, base, shade, lit, detail):
    edge = []
    for (x,y), (xx,yy) in zip(outline, outline[1:]):
        for i in range(x,xx,2):
            edge.append((i, round(lerp(y, yy, (i-x)/(xx-x)) + rng.uniform(-1.8,1.8))))
    edge.append(outline[-1])
    poly(d, edge + [(W,165), (0,165)], base)
    for i in range(1,len(outline)-1):
        x,y = outline[i]
        if outline[i-1][1] <= y or outline[i+1][1] <= y:
            continue
        left, right = outline[i-1], outline[i+1]
        descent = rng.randint(25,45)
        offset = rng.randint(-4,6)
        # The irregular divide between the lit and cool faces follows the ridge.
        ridge = [(x,y+1),(x+2,y+5),(x+offset-1,y+9),(x+offset+3,y+12),
                 (x+offset+1,y+14),(x+offset+8,y+20),(x+offset+13,y+descent)]
        poly(d, [left, (x,y+1), *ridge[1:], (left[0]+3,y+descent+6)], lit)
        poly(d, [*ridge, (right[0]+8, y+descent+8), right], shade)
        for _ in range(17):
            f = rng.uniform(.06,.83)
            xx,yy = lerp(left[0],x,f), lerp(left[1],y,f)
            xx += rng.uniform(0,3)
            yy += rng.randint(2,10)
            line(d, [(xx,yy), (xx-rng.randint(1,4),yy+rng.randint(1,4))], detail)
        for step in range(2, min(14, right[0]-x), 3):
            f = step / max(1,right[0]-x)
            yy = lerp(y,right[1],f)
            line(d,[(x+step, yy+1),(x+step-1,yy+3),(x+step+2,yy+6)],base)
    return edge


def fir(d, x, ground, height, halfwidth, palette, detailed=True):
    """Irregular, layered fir boughs with a continuous shadowed silhouette."""
    x, ground, height, halfwidth = map(int, (x, ground, height, halfwidth))
    top = ground-height
    dark, mid, light, tip, trunk = palette
    trunkw = max(1,height//18)
    box(d,x-trunkw//2, top+height//2, trunkw, height//2+1, trunk)
    if detailed and trunkw > 2:
        box(d,x-trunkw//2+1,ground-int(height*.28),max(1,trunkw//3),int(height*.28),mid)
        line(d,[(x-trunkw//2+1,ground-4),(x-trunkw//2-2,ground)],trunk)
        line(d,[(x+trunkw//2-1,ground-4),(x+trunkw//2+3,ground)],trunk)
    tiers = max(4,min(13,height//6))
    for k in range(tiers):
        f = (k+1)/tiers
        yy = top + height*(.06+.78*f)
        apex = max(top, yy-height*(.28-.08*(1-f)))
        span = max(1,halfwidth*(.10+.90*f))
        lspan, rspan = span*rng.uniform(.89,1.07), span*rng.uniform(.85,1.06)
        branch = [(x-1,apex),(x-lspan*.33,lerp(apex,yy,.51)),(x-lspan*.43,lerp(apex,yy,.55)),
                  (x-lspan*.73,yy-height*.049),(x-lspan*.87,yy-height*.043),(x-lspan,yy-height*.018),
                  (x-lspan*.88,yy),(x-lspan*.70,yy-height*.015),(x-lspan*.73,yy+1),
                  (x-lspan*.42,yy-height*.010),(x-lspan*.38,yy+height*.022),
                  (x,yy-height*.011),(x+rspan*.35,yy+height*.022),(x+rspan*.34,yy),
                  (x+rspan*.80,yy+1),(x+rspan*.72,yy-height*.02),(x+rspan,yy-height*.01),
                  (x+rspan*.80,yy-height*.045),(x+rspan*.72,yy-height*.041),
                  (x+rspan*.46,lerp(apex,yy,.57)),(x+rspan*.32,lerp(apex,yy,.55))]
        poly(d,branch,dark)
        if detailed:
            poly(d, [(x-1,apex),(x-lspan*.38,lerp(apex,yy,.52)),(x-lspan*.82,yy-height*.04),
                     (x-lspan*.48,yy-height*.047),(x-lspan*.5,yy-height*.023),(x-1,yy-height*.065),
                     (x+lspan*.17,yy-height*.06),(x,yy-height*.12),(x+lspan*.08,yy-height*.14)], mid)
            for _ in range(max(1,int(span*.49))):
                p = rng.random()
                q = rng.uniform(.28,.92)
                px = x-lspan*q*p
                py = lerp(apex,yy,q)
                if py < yy-height*.033:
                    box(d,round(px),round(py),max(1,int(height*rng.uniform(.012,.035))),1,
                        rng.choice([mid, light, light, tip if p>.70 else mid]))
            if height > 45:
                line(d,[(x-lspan*.84,yy-height*.04),(x-lspan*.57,yy-height*.079)],light)

    if height >= 45 and detailed:
        # Needle sprays branch outward from the heart of each tier. On the
        # shaded side only a few blue-green flecks catch the valley light.
        brush = random.Random(x*137+height*53)
        for j in range(1,tiers+1):
            f=j/tiers
            yy=top+height*(.06+.78*f)
            span=halfwidth*(.08+.9*f)
            for side in (-1,1):
                for _ in range(max(2,int(span*.43))):
                    p=brush.uniform(.18,.93)
                    xx=x+side*span*p
                    end=yy-(1-p)*height*.081+brush.uniform(-height*.021,height*.003)
                    length=max(1,int(height*brush.uniform(.012,.037)))
                    tone=brush.choice([mid,light,light] if side<0 else [dark,dark,mid])
                    line(d,[(xx,end),(xx+side*length,end-1),(xx+side*(length+1),end-2)],tone)


def bank_edges(y):
    left=[(144,236),(151,230),(157,203),(163,195),(169,201),(177,213),(185,225),
          (193,243),(199,262),(207,292),(216,348),(227,380),(238,370),(251,352),(270,348)]
    right=[(144,239),(151,238),(157,219),(163,209),(169,218),(177,229),(185,243),
           (193,261),(199,283),(207,325),(216,393),(227,433),(238,422),(251,411),(270,424)]
    def get(p):
        raw = sample(p,y)
        return int(raw + math.sin(y*1.22)*.85 + math.sin(y*.43)*1.4)
    return get(left), get(right)


def meadow(d, image):
    lines=[(0,153),(34,151),(65,155),(95,152),(135,156),(170,158),(205,153),
           (233,147),(255,144),(289,144),(324,141),(355,136),(391,138),(435,132),(480,131)]
    poly(d,lines+[(480,270),(0,270)],'#78915c')
    # Broad sunlit meadow contours, broken with dry-brush-like pixel clusters.
    tiers=[
        ([(0,160),(67,165),(111,160),(171,165),(210,162),(255,151),(337,150),(417,142),(480,139)],'#a4a56b'),
        ([(0,178),(55,172),(125,176),(183,169),(242,168),(300,159),(381,157),(430,150),(480,152)],'#b4ad6f'),
        ([(0,185),(50,180),(102,179),(163,184),(223,175),(279,178),(328,165),(401,167),(480,154)],'#8e9a5e'),
        ([(0,189),(85,188),(146,190),(206,185),(251,181),(335,187),(396,178),(480,172)],'#baba75'),
        ([(0,203),(42,204),(86,198),(131,202),(168,196),(201,201),(262,191),(332,194),(402,187),(480,190)],'#a4aa64'),
        ([(0,215),(48,208),(103,218),(123,210),(170,213),(188,208),(211,204),(263,209),(302,202),(371,216),(440,204),(480,203)],'#95a360'),
        ([(0,226),(62,223),(122,230),(165,220),(211,228),(256,221),(308,230),(377,225),(439,222),(480,219)],'#739358'),
        ([(0,245),(42,234),(88,238),(116,234),(173,240),(213,236),(268,246),(314,235),(368,247),(429,232),(480,226)],'#5f8556'),
        ([(0,255),(57,244),(117,252),(164,244),(218,254),(258,249),(312,258),(370,250),(420,247),(480,237)],'#4c7851')]
    for points,color in tiers:
        edge=[]
        for x in range(0,482,3):
            edge.append((x,sample(points,x)+rng.choice([-1,0,0,1])))
        poly(d,edge+[(480,270),(0,270)],color)
    # Tufts and interlocking stretches of grass preserve the broad shapes.
    warm=['#c0ba77','#cfc78b','#d7cd94','#bec27b','#a7aa68']
    cool=['#73915a','#819b60','#6c8a53','#92a765','#577d50']
    for _ in range(7400):
        x,y=rng.randrange(W),rng.randrange(145,H)
        if y < sample(lines,x): continue
        c = image.getpixel((x,y))
        colors = warm if c[0] > 142 else cool
        if rng.random() < .26:
            colors = ['#989b60','#adac6f']
        w = rng.choices([1,2,3,4,5,8],[10,16,12,5,3,1])[0]
        box(d,x,y,w,1,rng.choice(colors))
        if y > 190 and rng.random()<.12:
            line(d,[(x,y),(x-1,y-2)],rng.choice(colors))
    # River bed, warm earthen lip, reeds, ripples, and lit bank ledges.
    for y in range(144,H):
        left,right=bank_edges(y)
        t=(y-144)/126
        wall= max(1,int(t*5))
        box(d,left-2,y,5,1,'#8b865a')
        box(d,left,y,wall+1,1,'#665f4b')
        box(d,left+wall,y,right-left-wall,1,'#4c9190' if y>168 else '#7fa99a')
        box(d,right-3,y,5,1,'#527761')
        if y%3:
            box(d,right+2,y,2,1,'#a2a16b')
        if (y//4)%3 != 0:
            box(d,left-2,y,2,1,'#c0b67b')
        for _ in range(max(1,(right-left)//4)):
            x=rng.randint(min(left+wall,right-1), right-1)
            colors=['#75b4a6','#62a399','#80b7a5','#a6cbb4','#5a9993','#4c8a87']
            box(d,x,y,min(rng.randint(1,7),right-x),1,rng.choice(colors))
    # A footpath reaches the cabin and traces the near side of the meadow.
    trail=[(39,271),(88,253),(111,245),(149,234),(164,230),(193,226),(219,220),
           (243,215),(262,206),(285,200),(301,194)]
    widths=[16,12,10,9,8,7,6,5,4,4,3]
    for i, ((x,y),(xx,yy)) in enumerate(zip(trail,trail[1:])):
        for k in range(0, round(math.hypot(xx-x,yy-y))+1):
            distance=max(1,math.hypot(xx-x,yy-y))
            p=k/distance
            px,py=lerp(x,xx,p),lerp(y,yy,p)
            rr=lerp(widths[i],widths[i+1],p)
            for _ in range(12):
                sx,sy=px+rng.uniform(-rr,rr),py+rng.uniform(-rr*.28,rr*.28)
                box(d,sx,sy,rng.randint(1,5),1,rng.choice(['#b1a06b','#c7b27c','#b7ac74','#b4a26b','#c5b67f']))

    # A short diagonal timber footbridge carries the footpath over the creek.
    foot, far=(259,207),(292,195)
    for i in range(12):
        t=i/11
        x,y=lerp(foot[0],far[0],t),lerp(foot[1],far[1],t)
        poly(d,[(x-2,y-3),(x+2,y-4),(x+5,y+1),(x+1,y+3)],'#725c45')
        poly(d,[(x-2,y-3),(x+1,y-4),(x+4,y+1),(x+1,y+2)],
             ['#b2996a','#a38b63','#c0a474'][i%3])
    for x,y in [(258,205),(274,199),(289,194)]:
        box(d,x,y-5,2,8,'#755f44')
        box(d,x,y-5,1,6,'#b29969')
    line(d,[(258,200),(273,195),(290,189)],'#796749')
    line(d,[(258,199),(273,194),(290,188)],'#c1aa79')


def stones(d,x,y,w):
    h=w*.45
    poly(d,[(x-w*.72,y),(x-w*.9,y+1),(x-1,y+2),(x+w*.36,y+2),(x+w*.58,y)],'#546e58')
    outline=[(x-w*.5,y-1),(x-w*.35,y-h*.8),(x-w*.04,y-h),(x+w*.19,y-h*.93),
             (x+w*.48,y-h*.32),(x+w*.51,y),(x+w*.23,y+1),(x-w*.25,y+1)]
    poly(d,outline,'#667872')
    poly(d,[outline[0],outline[1],outline[2],outline[3],(x+w*.13,y-h*.50),(x-w*.20,y-h*.28)],'#a3aba0')
    line(d,[outline[1],outline[2],(x+w*.10,y-h*.9)],'#c7c6a6')
    if w>9:
        line(d,[(x+w*.11,y-h*.6),(x+w*.21,y-2),(x+w*.4,y-1)],'#859389')


def tuft(d,x,y,size, colors):
    for i in range(4):
        h=rng.randint(max(1,size//2),size)
        dx=rng.randint(-size,size)
        line(d,[(x+dx*.4,y),(x+dx*.7,y-h*.75),(x+dx,y-h)],rng.choice(colors))


def flower(d,x,y,color,large=False):
    stem=rng.choice(['#4c754b','#5b8051','#72905a'])
    line(d,[(x,y),(x,y-3),(x+1,y-5)],stem)
    dot(d,x-1,y-2,stem)
    box(d,x,y-5,2,1,color)
    if large:
        dot(d,x+1,y-6,color)
        dot(d,x+1,y-5,'#e9c174')


def background():
    image=Image.new('RGB',(W,H))
    d=ImageDraw.Draw(image)
    sky=[(0,'#a19db4'),(24,'#d5acaf'),(52,'#f3bda3'),(78,'#ffd49f'),(105,'#ffdfb4'),(148,'#e5d4ac')]
    for y in range(151):
        for j,((lo,ca),(hi,cb)) in enumerate(zip(sky,sky[1:])):
            if lo<=y<=hi: break
        col=tuple(round(lerp(a,b,(y-lo)/(hi-lo))) for a,b in zip(rgb(ca),rgb(cb)))
        box(d,0,y,W,1,col)
    # Pale sun in the valley haze.
    ellipse(d,250,72,14,14,'#ffead0')
    for x,y,length,tall in [(7,38,73,13),(53,31,36,5),(120,42,57,9),(176,20,34,5),
                             (297,25,89,15),(365,38,43,7),(417,28,71,10),(203,60,28,4)]:
        cloud(d,x,y,length,tall,['#ebc5c0','#ffddd0'])
    for _ in range(35):
        x,y = rng.randrange(W),rng.randrange(43,86)
        box(d,x,y,rng.randrange(3,26),1,rng.choice(['#f3c5a8','#ffd2ae','#f5c7b3']))
    mountain(d,[(-5,67),(20,52),(38,61),(70,35),(91,49),(106,44),(139,68),(153,60),
                  (175,79),(200,75),(216,85),(246,78),(262,82),(299,51),(309,56),(346,30),
                  (359,43),(375,36),(394,48),(416,43),(448,63),(469,56),(488,60)],
             '#ad9ca6','#a093a3','#d6afa9','#e8bfb0')
    mountain(d,[(-5,61),(13,69),(31,60),(50,71),(83,54),(103,67),(129,58),(155,75),
                  (179,88),(201,83),(226,97),(259,85),(274,94),(308,75),(328,81),(354,64),
                  (377,72),(403,48),(426,67),(451,55),(475,69),(487,65)],
             '#9694a4','#868b9b','#b4a1a4','#c7aca6')
    mountain(d,[(-5,96),(26,79),(45,83),(68,76),(86,86),(106,78),(152,103),(181,100),
                  (206,109),(236,105),(259,115),(295,97),(312,100),(340,86),(363,95),
                  (385,79),(417,87),(452,68),(481,82)],
             '#84939a','#778e93','#a1a4a1','#b0aea6')
    # Soft bands of valley mist separate ranks of distant woods.
    for x in range(0,W,3):
        y=109+int(4*math.sin(x*.035)+4*math.sin(x*.012))
        box(d,x,y,3,40,'#b1b6a9')
    rows=[
      (115,8,5,('#97a6a0','#97a6a0','#97a6a0','#97a6a0','#97a6a0')),
      (128,13,6,('#7c9791','#88a197','#91a69a','#91a69a','#7c9791')),
      (142,22,9,('#62877e','#769586','#829f8a','#829f8a','#62877e')),
      (156,36,12,('#466f64','#5b8170','#709478','#7c967b','#4d7062'))]
    for k,(base,h0,wide,pal) in enumerate(rows):
        points=[]
        for x in range(-8,W+9,4):
            side=(abs(x-238)/238)**1.3
            yy=base-17*side + math.sin(x*.039+k*.8)*4 + math.sin(x*.011+k)*4
            points.append((x,round(yy)))
        poly(d,points+[(W+8,180),(-8,180)],pal[0])
        x=-8
        while x<W+10:
            h=round(h0*(.37+.65*(abs(x-237)/243)**.8)*rng.uniform(.7,1.35))
            fir(d,x,sample(points,x)+2,h,h*.25,pal,k>0)
            x+=rng.randint(2,wide)
    meadow(d,image)
    # Groups of meadow pines offset the single editable hero pine.
    for x,y,h in [(-3,162,67),(11,157,45),(26,163,53),(70,165,25),(86,163,25),(117,161,15),
                  (163,159,10),(332,155,19),(349,152,22),(374,154,27),(395,152,38),(414,149,49),
                  (428,151,39),(442,148,65),(453,149,43),(470,148,72),(488,152,85)]:
        fir(d,x,y,h,h*.244,('#345e53','#486f57','#62865e','#78916a','#4c6552'))
    for x,y,w in [(117,175,8),(125,175,5),(374,174,11),(384,174,5),(142,203,9),(136,205,4),
                  (280,182,8),(267,178,5),(357,216,10),(406,245,15),(414,247,7),
                  (338,263,15),(329,265,7),(34,241,20),(46,243,8),(304,232,6)]:
        stones(d,x,y,w)
    # Edge flora creates a foreground frame and scale without obscuring actors.
    for _ in range(445):
        x=rng.randint(0,W-1); y=rng.randint(165,H)
        left,right=bank_edges(y)
        if left-2 < x < right+2: continue
        if rng.random()< .52 and 120 < x < 344 and y<235: continue
        tuft(d,x,y,rng.randint(1,2 if y<195 else 4),['#6d8955','#899c5e','#a8b673','#567b50'])
    for cx,cy,spread,n in [(54,216,13,17),(91,231,17,25),(153,222,8,13),(190,197,10,11),
                            (257,238,15,19),(302,209,11,8),(424,220,19,19),(445,191,8,14),
                            (25,251,16,22),(134,252,18,23),(295,256,16,25)]:
        col=rng.choice(['#dad8ab','#d89e88','#bdb1d0','#e4c88d'])
        for _ in range(n):
            x=cx+int(rng.gauss(0,spread/2)); y=cy+int(rng.gauss(0,spread*.21))
            if bank_edges(y)[0]-1<x<bank_edges(y)[1]+1: continue
            flower(d,x,y,col,y>232)
    for x,y,h in [(-8,215,99),(8,192,65),(465,208,83),(486,233,130)]:
        fir(d,x,y,h,h*.265,('#224c45','#356550','#4b7955','#658a63','#3d5347'))
    # Dark foreground bushes, broad leaves and restrained gold rim light.
    for cx,cy,spread in [(-1,266,28),(12,271,20),(473,269,25),(459,277,20),(208,278,15)]:
        for _ in range(spread*3):
            x=int(rng.gauss(cx,spread*.57)); y=int(rng.gauss(cy,spread*.24))
            radius=rng.randint(1,5)
            ellipse(d,x,y,radius,radius*.76,rng.choice(['#305b49','#3c684c','#48754e','#587e52']))
            if rng.random()<.45: box(d,x-radius//2,y-radius*.7,radius,1,'#748e5d')
    for x,y,s in [(170,47,1),(178,43,.67),(185,47,.55),(293,59,.7)]:
        line(d,[(x-3*s,y-s),(x,y+s),(x+2*s,y-s),(x+4*s,y-s)],'#867986')
    return image


def cabin(image):
    d=ImageDraw.Draw(image)
    """Three-quarter timber-and-stone cottage, sun facing left."""
    # Contact shadow and lean-to woodshed.
    poly(d,[(244,191),(266,183),(342,182),(366,188),(350,193),(322,198),(286,200),(259,197)],'#788557')
    box(d,335,162,18,23,'#584e43')
    for x in range(337,352,3):
        box(d,x,165,1,19,'#78694c')
    for y in (178,182,186):
        for x in range(339+(y%3),352,4):
            ellipse(d,x,y,2,2,'#493f39')
            ellipse(d,x-1,y-1,1,1,'#ae8053')
    poly(d,[(326,156),(343,154),(358,163),(342,166),(326,162)],'#795d48')
    line(d,[(328,156),(343,154),(358,163)],'#b28d62',2)
    # Stone foundation, cream daub, honey timber gable and right wall.
    poly(d,[(259,152),(289,130),(309,159),(309,194),(284,198),(258,192)],'#796f5a')
    poly(d,[(308,151),(345,144),(345,186),(308,194)],'#6d6754')
    for _ in range(130):
        x=rng.randint(259,343); y=rng.randint(185,197)
        if (258<x<309 and y<194+(1-abs(x-284)/27)*3) or (309<=x<345 and y<194-(x-309)*.21):
            box(d,x,y,rng.randint(2,5),1,rng.choice(['#b4a786','#968e75','#756f61','#a39a7c']))
    front=[(259,157),(280,126),(309,157),(309,188),(283,192),(259,187)]
    poly(d,front,'#c5ae80')
    side=[(308,157),(344,147),(344,182),(308,189)]
    poly(d,side,'#b1986d')
    for _ in range(200):
        x=rng.randint(261,342); y=rng.randint(163,184)
        col = rng.choice(['#bcaa7d','#d2ba88','#c2a877']) if x<309 else rng.choice(['#b69d72','#a68f68'])
        box(d,x,y,rng.randint(1,3),1,col)
    for x,top,bottom in [(259,155,189),(279,131,192),(305,155,189),(330,152,184),(342,150,183)]:
        box(d,x,top,3,bottom-top+1,'#594f43')
        box(d,x,top,1,bottom-top+1,'#8c7252')
    line(d,[(260,159),(282,162),(307,158),(343,150)],'#665643',3)
    line(d,[(259,185),(283,191),(308,186),(343,179)],'#73614b',2)
    line(d,[(261,163),(275,184)],'#8c7655',2)
    line(d,[(307,184),(320,158)],'#79654b',2)
    # Tall chimney, its cap and irregular weathered stone.
    poly(d,[(315,133),(315,107),(326,105),(328,131)],'#736f68')
    poly(d,[(316,108),(322,107),(323,129),(316,134)],'#b4a48c')
    for _ in range(24):
        x,y=rng.randint(316,325),rng.randint(108,127)
        box(d,x,y,rng.randint(1,3),1,rng.choice(['#988a77','#c3ad8f','#847c70']))
    poly(d,[(313,105),(324,103),(329,105),(328,110),(322,111),(313,110)],'#7e7366')
    line(d,[(313,105),(324,103),(328,105)],'#ccb592',2)
    # Sloped slate shingles in autumnal copper, painted by tile rows.
    roof=[(278,119),(318,113),(350,149),(309,160)]
    shingle=Image.new('RGBA',(W,H))
    sd=ImageDraw.Draw(shingle)
    poly(sd,roof,'#a46447')
    for row in range(10):
        for col in range(-2,11):
            f=row/10
            xx=lerp(279,309,f)+col*5+(row%2)*2
            yy=lerp(119,157,f)-col*1.01
            sw=rng.randint(4,6)
            poly(sd,[(xx,yy),(xx+sw,yy-1),(xx+sw+3,yy+2),(xx+2,yy+4)],
                 rng.choice(['#b17b50','#b8794b','#bf8454','#c28b57','#a66b48','#c89360','#aa7951']))
            line(sd,[(xx+2,yy+4),(xx+sw+3,yy+2)],rng.choice(['#966345','#9f6a48','#9f704a']))
            if rng.random()<.65: line(sd,[(xx+1,yy),(xx+sw-1,yy-1)],'#d29c69')
    mask=Image.new('L',(W,H),0)
    poly(ImageDraw.Draw(mask),roof,255)
    image.paste(shingle,(0,0),mask)
    line(d,[(278,119),(318,113),(350,149)],'#d59d65',2)
    line(d,[(350,149),(310,160)],'#674d41',4)
    line(d,[(349,148),(309,157)],'#af7c51',2)
    # Timber-faced gable and extended eave.
    poly(d,[(251,158),(278,118),(313,158),(307,163),(279,131),(257,163)],'#6d513f')
    poly(d,[(258,157),(279,127),(305,157),(281,160)],'#b69a6d')
    for y in range(134,159,3):
        l=round(lerp(279,258,(y-127)/30)); r=round(lerp(279,305,(y-127)/30))
        line(d,[(l,y),(r,y)],rng.choice(['#a5855f','#c5a77b','#a18a66']))
    line(d,[(251,158),(278,118),(312,157)],'#b98555',5)
    line(d,[(251,157),(278,118),(312,157)],'#edb477',2)
    line(d,[(255,159),(279,126),(308,159)],'#77573e',2)
    line(d,[(280,133),(281,158)],'#685741',3)
    line(d,[(260,157),(280,158),(303,155)],'#6c5b46',3)
    line(d,[(270,146),(280,157),(289,145)],'#766148',2)
    # A small, warm attic window.
    box(d,275,143,9,10,'#635344')
    box(d,276,144,6,7,'#f6c681')
    box(d,279,144,1,7,'#93704d')
    box(d,276,147,6,1,'#967550')
    # Windows with pale amber panes, green shutters, muntins and sill.
    for x,y in [(265,166),(314,159),(331,155)]:
        box(d,x-3,y+1,3,12,'#627560')
        box(d,x+9,y+1,3,12,'#536b56')
        box(d,x,y,9,13,'#655442')
        box(d,x+1,y+1,7,10,'#e6b673')
        box(d,x+2,y+2,5,6,'#ffdb91')
        box(d,x+4,y+1,1,11,'#96744c')
        box(d,x+1,y+6,7,1,'#92754d')
        box(d,x-1,y+12,11,2,'#7d6850')
        for a in (y+3,y+6,y+9):
            box(d,x-3,a,2,1,'#879170')
    # Oak door with arched top and stone doorstep.
    poly(d,[(284,190),(284,172),(286,168),(291,166),(295,167),(299,171),(299,188)],'#685640')
    poly(d,[(286,189),(286,173),(288,170),(292,168),(296,170),(297,172),(297,188)],'#98734b')
    for x in (288,292,295):
        box(d,x,172,1,16,'#785e42')
    box(d,287,176,10,1,'#5e513e')
    box(d,295,181,2,2,'#e5c17e')
    poly(d,[(282,191),(297,188),(301,189),(299,192),(284,195),(280,194)],'#a6a18a')
    line(d,[(282,191),(297,188),(300,189)],'#d1c3a1')
    # Hanging brass lantern and ivy climbing the timber.
    box(d,300,168,3,1,'#514e40')
    box(d,302,168,1,3,'#514e40')
    box(d,300,171,4,5,'#6e5a44')
    box(d,301,172,2,3,'#f5c581')
    for x,y,n in [(261,181,17),(306,186,24),(338,183,21),(349,189,22)]:
        for _ in range(n):
            dx,dy=rng.randint(-4,4),rng.randint(-6,3)
            if abs(dx)*.7+abs(dy)*.4<5:
                box(d,x+dx,y+dy,rng.randint(1,3),1,rng.choice(['#748259','#87905e','#596f50','#9da16d']))
    for _ in range(28):
        x,y=rng.randint(247,350),rng.randint(192,196)
        if 280<x<304: continue
        tuft(d,x,y,rng.randint(1,3),['#8fa068','#7c905b','#a9aa6b'])


def hero_pine(d):
    ellipse(d,58,210,31,4,'#6c8659')
    fir(d,57,211,128,32,('#284f46','#386551','#54805a','#75935f','#514f40'))
    # Ivy, exposed roots, and small plants at the base of the sprite.
    line(d,[(53,208),(49,211),(46,212)],'#47543f',2)
    line(d,[(60,205),(64,209),(69,211)],'#4f5741',2)
    for x in range(36,79):
        if rng.random()<.73:
            tuft(d,x,rng.randint(210,213),rng.randint(1,4),['#74935d','#698257','#8d9b66','#536d4e'])
    for x in (40,46,66,70):
        flower(d,x,212,'#d6cb9d')


def wayfinder(d):
    ellipse(d,250,217,8,1,'#76875c')
    box(d,249,198,3,19,'#615441')
    box(d,249,197,1,19,'#a28658')
    poly(d,[(241,197),(252,195),(257,198),(254,201),(241,202)],'#685640')
    poly(d,[(241,196),(253,195),(257,197),(253,200),(241,201)],'#b69462')
    line(d,[(242,196),(253,195),(255,196)],'#e1bc7e')
    box(d,245,198,4,1,'#856b49')
    dot(d,252,197,'#705b42')
    poly(d,[(247,204),(258,204),(258,208),(247,208),(244,206)],'#8c7453')
    line(d,[(247,204),(258,204)],'#cbae7a')
    for x in (245,253,257):
        tuft(d,x,218,3,['#79915f','#9fa969'])


def star(d,x,y,color):
    line(d,[(x-2,y),(x+2,y)],color)
    line(d,[(x,y-2),(x,y+2)],color)


def amethyst(d):
    ellipse(d,172,228,10,2,'#71815c')
    stones(d,168,228,9)
    poly(d,[(167,223),(166,214),(169,209),(173,214),(173,224),(169,227)],'#6c5b87')
    poly(d,[(166,214),(169,210),(169,222),(168,224)],'#d8b9e6')
    poly(d,[(173,219),(171,208),(175,201),(180,207),(179,217),(175,225)],'#826899')
    poly(d,[(171,208),(175,202),(175,216),(173,221)],'#c19acb')
    poly(d,[(175,202),(179,207),(175,211)],'#efd3ed')
    poly(d,[(178,221),(181,214),(185,212),(186,217),(182,223),(177,226)],'#7a648c')
    poly(d,[(181,214),(185,212),(183,217),(179,223)],'#c9a8d5')
    star(d,165,207,'#f9e4c0')
    dot(d,182,201,'#f4dfc0')


def traveler(d):
    # Intentionally single-frame character: chestnut hair, teal tunic, red scarf.
    ellipse(d,221,223,8,2,'#73865c')
    # Brown boots, backpack and shadow outline.
    poly(d,[(213,199),(213,208),(216,212),(216,218),(215,222),(219,223),(221,221),
            (222,219),(224,223),(230,223),(230,221),(227,219),(227,210),
            (230,208),(229,203),(226,200),(227,196),(226,190),(221,188),(216,190),(214,193)],'#484843')
    box(d,212,202,4,8,'#936d4c')
    box(d,213,202,2,5,'#c19966')
    box(d,216,213,4,7,'#52616a')
    box(d,222,213,4,7,'#566977')
    box(d,216,219,4,3,'#6d523e')
    box(d,224,219,4,3,'#765541')
    box(d,215,221,4,1,'#a58259')
    box(d,225,221,4,1,'#aa855c')
    # Tunic, belt, shoulder, visible hand.
    poly(d,[(217,201),(224,200),(227,204),(226,210),(227,214),(216,214),(217,210),(215,208)],'#42666b')
    poly(d,[(218,201),(223,201),(224,205),(222,211),(217,211)],'#659497')
    box(d,218,205,2,5,'#80a9a1')
    box(d,216,211,11,2,'#755b44')
    box(d,222,211,2,2,'#dbb778')
    box(d,226,204,3,4,'#537f80')
    box(d,227,207,2,3,'#dfa77b')
    # Wind-blown scarf and neckband.
    poly(d,[(216,199),(221,201),(226,199),(226,202),(222,204),(216,202),(213,204),(208,203),
            (205,200),(210,201),(212,199)],'#a65845')
    line(d,[(206,200),(212,201),(215,199),(220,201),(225,199)],'#e18d5a',2)
    # Face in profile with a small nose, light on cheek and ear.
    poly(d,[(216,190),(223,190),(226,192),(226,195),(228,196),(226,197),(225,199),
            (220,200),(216,197)],'#d5a178')
    box(d,223,192,3,3,'#edc293')
    dot(d,225,194,'#494a45')
    box(d,223,197,3,1,'#efbd8b')
    box(d,217,195,2,2,'#efbf91')
    # Tousled hair and green travelling cap.
    poly(d,[(213,194),(213,191),(216,188),(223,187),(226,190),(227,192),(221,191),
            (220,194),(218,193),(217,196),(215,197)],'#685139')
    poly(d,[(212,191),(214,187),(218,185),(222,186),(225,188),(227,190),(221,189),(216,191)],'#55796b')
    line(d,[(214,188),(218,185),(222,186)],'#8ca28a')
    line(d,[(214,191),(219,189),(226,190)],'#b79861')
    line(d,[(215,188),(213,185),(212,184)],'#c99462')


def write_world():
    rng.seed(70191)
    OUT.mkdir(parents=True,exist_ok=True)
    base=background()
    render=base.convert('RGBA')
    def enlarge(im):
        return im.resize((im.width*SCALE,im.height*SCALE),Image.Resampling.NEAREST)
    def save(im, filename):
        enlarge(im).save(OUT/filename,optimize=True)
        return '/world/'+filename
    manifest={'width':W*SCALE,'height':H*SCALE,'title':'Mosslight Hollow',
              'background':save(base,'background.png'),'original':'/world/original.png',
              'walkable':{'x':18,'y':364,'width':924,'height':166},
              'objects':[]}
    items=[('cottage','Woodland cottage',cabin,(257,177,87,15)),
           ('pine','Forest pine',hero_pine,(52,202,11,9)),
           ('sign','Trail sign',wayfinder,None),('crystal','Aether crystal',amethyst,None),
           ('player','Traveler',traveler,None)]
    for i,(key,name,paint,collider) in enumerate(items,1):
        layer=Image.new('RGBA',(W,H))
        if key=='cottage':
            paint(layer)
        else:
            paint(ImageDraw.Draw(layer))
        bounds=layer.getchannel('A').getbbox()
        cropped=layer.crop(bounds)
        render.alpha_composite(cropped,bounds[:2])
        url=save(cropped,key+'.png')
        (OUT/'layers').mkdir(exist_ok=True)
        layer_url=save(layer,'layers/'+key+'.png')
        item={'id':key,'name':name,'asset':url,'layer':layer_url,'x':bounds[0]*SCALE,'y':bounds[1]*SCALE,
              'width':cropped.width*SCALE,'height':cropped.height*SCALE,'zIndex':i}
        if collider:
            x,y,w,h=collider
            item['collider']={'x':(x-bounds[0])*SCALE,'y':(y-bounds[1])*SCALE,
                              'width':w*SCALE,'height':h*SCALE}
        if key == 'player':
            manifest['spawn'] = {'x': item['x'] + item['width'] // 2, 'y': item['y'] + item['height']}
        manifest['objects'].append(item)
    save(render.convert('RGB'),'original.png')
    (OUT/'art.json').write_text(json.dumps(manifest,indent=2)+'\n')
    return manifest


if __name__=='__main__':
    print(json.dumps(write_world(),indent=2))
