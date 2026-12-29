"""Render the original BloodCut sticker set. Requires Pillow."""
from pathlib import Path
from math import cos, sin, pi
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent
S = 1024
CORAL = "#ff665d"
CREAM = "#fff0d8"
BLUE = "#6bd6dc"
INK = "#332332"
LILAC = "#ad91ef"

def canvas():
    im = Image.new("RGBA", (S, S))
    return im, ImageDraw.Draw(im)

def poly(d, points, fill):
    d.polygon([(round(x*S), round(y*S)) for x, y in points], fill=fill)

def line(d, points, fill, width):
    d.line([(round(x*S), round(y*S)) for x, y in points], fill=fill, width=round(width*S), joint="curve")

def ellipse(d, bounds, fill=None, outline=None, width=.03):
    d.ellipse(tuple(round(v*S) for v in bounds), fill=fill, outline=outline, width=round(width*S))

def save(im, name):
    im.resize((512, 512), Image.Resampling.LANCZOS).save(OUT / (name + ".png"))

im, d = canvas()
poly(d, [(0.08,.41),(.61,.41),(.48,.22),(.55,.15),(.92,.50),(.55,.85),(.48,.78),(.61,.59),(.08,.59)], INK)
poly(d, [(.10,.43),(.66,.43),(.52,.23),(.56,.20),(.88,.5),(.56,.80),(.52,.77),(.66,.57),(.10,.57)], CORAL)
save(im, "arrow")

im, d = canvas()
ellipse(d, (.13,.13,.87,.87), outline=INK, width=.095)
ellipse(d, (.13,.13,.87,.87), outline=BLUE, width=.055)
ellipse(d, (.45,.45,.55,.55), fill=CREAM)
save(im, "target")

im, d = canvas()
points = []
for i in range(24):
    a = -pi/2 + i*pi/12
    r = .43 if i % 2 == 0 else .23
    points.append((.5+cos(a)*r, .5+sin(a)*r))
poly(d, points, INK)
poly(d, [(.5+(x-.5)*.88,.5+(y-.5)*.88) for x,y in points], CORAL)
ellipse(d, (.43,.43,.57,.57), fill=CREAM)
save(im, "burst")

im, d = canvas()
for x,y,r in [(.39,.48,.30),(.75,.23,.13),(.75,.74,.11)]:
    pts=[(x+cos(-pi/2+i*pi/4)*(r if i%2==0 else r*.30),
          y+sin(-pi/2+i*pi/4)*(r if i%2==0 else r*.30)) for i in range(8)]
    poly(d, pts, LILAC if r>.2 else BLUE)
save(im, "spark")

im, d = canvas()
poly(d, [(.12,.19),(.88,.19),(.88,.70),(.48,.70),(.26,.87),(.29,.70),(.12,.70)], INK)
poly(d, [(.15,.22),(.85,.22),(.85,.66),(.46,.66),(.30,.80),(.33,.66),(.15,.66)], CREAM)
for x in (.32,.50,.68):
    ellipse(d, (x-.035,.40,x+.035,.47), fill=CORAL)
save(im, "bubble")

im, d = canvas()
line(d, [(.16,.53),(.40,.76),(.85,.23)], INK, .15)
line(d, [(.16,.50),(.40,.73),(.85,.20)], BLUE, .095)
save(im, "check")

im, d = canvas()
line(d, [(.10,.62),(.33,.55),(.58,.53),(.89,.56)], INK, .085)
line(d, [(.10,.59),(.33,.52),(.58,.50),(.89,.53)], CORAL, .05)
line(d, [(.23,.72),(.51,.64),(.77,.64)], LILAC, .035)
save(im, "underline")
