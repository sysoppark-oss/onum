import json, math, random
FONT="'Pretendard Variable', Pretendard, 'Noto Sans KR', -apple-system, 'Apple SD Gothic Neo', sans-serif"
GOLD='#EFCB73'
f=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
def T(x,y,w,s,wt,c,t,al='left',ls='-0.02em'):
    return f'<div style="position: absolute; left: {x}px; top: {y}px; width: {w}px; font-size: {s}px; font-weight: {wt}; letter-spacing: {ls}; line-height: 1.3; color: {c}; text-align: {al}">{t}</div>'
def piece(main,faint,top,bot,al='left',tx=22,ty=22,tw=190,fill=''):
    svg=(f'<g fill="none" stroke="{GOLD}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" opacity=".5">{faint}</g>'
         f'<g fill="none" stroke="{GOLD}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">{main}</g>'
         f'<g fill="{GOLD}">{fill}</g>')
    return f'''<div style="position: relative; width: 350px; height: 200px; border-radius: 18px; overflow: hidden; background: #0E0F11">
<svg aria-hidden="true" width="350" height="200" viewBox="0 0 350 200" style="position: absolute; left: 0; top: 0; display: block">{svg}</svg>
{T(tx,ty,tw,21,800,'#FFFFFF',top,al)}{T(tx,ty+ (60 if '<br>' in top else 32),tw,13,600,GOLD,bot,al,'0')}
</div>'''
def wl(y,amp,per,ph,x0=0,x1=350):
    return '<path d="M'+'L'.join(f'{x} {f(y+amp*math.sin((x/per)*2*math.pi+ph))}' for x in range(x0,x1+1,5))+'"/>'
def stars(seed,n,box,avoid=None):
    random.seed(seed); out=''
    for _ in range(n):
        x=random.randint(box[0],box[2]); y=random.randint(box[1],box[3])
        if avoid and avoid[0]<=x<=avoid[2] and avoid[1]<=y<=avoid[3]: continue
        r=random.choice([2,2.500,3.500])
        out+=f'<path d="M{x-r} {y}h{2*r}M{x} {y-r}v{2*r}"/>'
    return out
TXT=(16,14,206,84)  # 글자 자리

def ark():
    cx,cy=262,178
    arcs=''.join(f'<path d="M{cx-r} {cy}A{r} {r} 0 0 1 {cx+r} {cy}"/>' for r in (70,80,90,100,110))
    main=('<path d="M222 152h80l-12 22h-56z" fill="#0E0F11"/><path d="M227 160h70M231 167h62"/><rect x="238" y="134" width="48" height="18" fill="#0E0F11"/><path d="M232 134h60l-9-11h-42z" fill="#0E0F11"/>'
          '<rect x="245" y="139" width="7" height="8" rx="1"/><rect x="258.500" y="139" width="7" height="8" rx="1"/><rect x="272" y="139" width="7" height="8" rx="1"/>'
          +wl(176,2.500,44,0)+
          '<g transform="translate(150 96)"><path d="M0 8c6-10 16-12 24-6-4 0-6 2-7 5 6 0 10 3 12 8-8-3-16-2-22 3-2-4-5-7-7-10z" fill="#0E0F11"/><path d="M24 2l6-3M30 -1c4-4 9-3 11 0-4 3-8 3-11 0z"/></g>')
    return piece(main,arcs+wl(185,2.500,52,1.4)+wl(193,2,40,3),'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def star():
    cx,cy=276,46
    big=(f'<path d="M{cx} {cy-34}l5 29 29 5-29 5-5 29-5-29-29-5 29-5z"/><path d="M{cx-14} {cy-14}l28 28M{cx+14} {cy-14}l-28 28"/><circle cx="{cx}" cy="{cy}" r="3"/>')
    town=('<path d="M196 186v-26h18v-10h14v10h12v-18a13 13 0 0 1 26 0v18h14v-12h18v12h14v-18h16v18h22"/>'
          '<path d="M204 170v6M234 166v8M253 150v8M290 164v8M318 158v8M336 172v6"/>')
    def mage(x,y):
        return f'<g transform="translate({x} {y})"><path d="M-10 30c0-18 3-27 10-27s10 9 10 27"/><circle cx="0" cy="-3" r="5.500"/><path d="M-5-9l1.500-6 3.500 4 3.500-4 1.500 6"/><path d="M14 -6v36"/><rect x="-4" y="12" width="8" height="7" rx="1"/></g>'
    dune='<path d="M0 182c40-14 90-14 130-4s50 8 66 8h154"/>'
    main=big+town+mage(40,146)+mage(76,150)+mage(112,146)+dune
    faint=f'<path d="M{cx} {cy+38}v70"/><path d="M{cx-6} {cy+44}l-10 52M{cx+6} {cy+44}l10 52"/>'+stars(11,22,(10,8,340,120),(TXT[0],TXT[1],TXT[2],TXT[3]))
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def sheep(x,y,s=1,fl=1):
    return (f'<g transform="translate({x} {y}) scale({s*fl} {s})"><path d="M-13 3a6 6 0 0 1 3-10 7 7 0 0 1 12-3 6.500 6.500 0 0 1 10 6 5.500 5.500 0 0 1-2 10h-19a5 5 0 0 1-4-3z" fill="#0E0F11"/>'
            '<path d="M-6 8v7M5 8v7"/><ellipse cx="15" cy="-1" rx="5" ry="6" fill="#EFCB73" stroke="none"/><path d="M11 -7l-4-3"/></g>')
def lost():
    main=('<path d="M0 150c50-30 110-26 170-6s120 18 180-12"/>'
          +sheep(292,112,1.2,-1)+'<path d="M258 138V92c0-12 15-12 15 0"/>'
          '<circle cx="300" cy="44" r="16"/>'
          +sheep(34,176,.9)+sheep(66,184,.9,-1)+sheep(98,174,.9)+sheep(130,186,.9)+sheep(160,176,.9,-1))
    faint=('<path d="M0 124c60-22 120-16 180 2s110 10 170-10M0 172c70-16 150-8 220 4s90 6 130-6"/>'
           +''.join(f'<path d="M{f(300+22*math.cos(a))} {f(44+22*math.sin(a))}L{f(300+29*math.cos(a))} {f(44+29*math.sin(a))}"/>' for a in [i*math.pi/6 for i in range(12)]))
    return piece(main,faint,'오직 김은혜 님을<br>위한 온음','2026. 12. 17. · 박정근 드림',tw=210)

def cana():
    def jar(x):
        return (f'<g transform="translate({x} 100)"><path d="M-11 14C-24 26-26 52-18 72c3 8 6 12 8 14h20c2-2 5-6 8-14 8-20 6-46-7-58"/><path d="M-11 14V6h22v8"/><rect x="-15" y="0" width="30" height="6" rx="3"/>'
                '<path d="M-21 40c12 6 30 6 42 0" opacity=".5"/><path d="M-19 54c11 5 27 5 38 0" opacity=".5"/></g>')
    main=''.join(jar(50+i*50) for i in range(6))+'<path d="M10 188h330"/>'
    faint='<path d="M20 194h310"/>'
    return piece(main,faint,'강빛 · 주빛','함께 듣는 온음 · 2026. 12. 17.','center',20,20,310)

def loaves():
    def loaf(x,y): return f'<ellipse cx="{x}" cy="{y}" rx="19" ry="12.500"/><path d="M{x-9} {y-5}l5 9M{x-1} {y-6}l5 10M{x+7} {y-5}l4 8" opacity=".6"/>'
    def fish(x,y,fl=1): return f'<g transform="translate({x} {y}) scale({fl} 1)"><path d="M-26 0C-14-13 8-13 20 0 8 13-14 13-26 0z"/><path d="M20 0l13-10v20z"/><circle cx="-15" cy="-2" r="1.500"/><path d="M-5-7c4 4 4 10 0 14M4-6c3 3 3 9 0 12" opacity=".6"/></g>'
    basket=('<path d="M198 136h134l-12 42a8 8 0 0 1-8 6h-94a8 8 0 0 1-8-6z"/><rect x="190" y="127" width="150" height="9" rx="4.500"/>')
    weave=''.join(f'<path d="M{206+i*13} 138l{4 if i<5 else -4} 44"/>' for i in range(1,9))+'<path d="M201 148h128M204 160h122M207 172h116"/>'
    main=loaf(224,114)+loaf(266,110)+loaf(308,115)+loaf(245,93)+loaf(288,92)+fish(226,48)+fish(306,64,-1)+basket
    return piece(main,weave,'어머니,<br>고맙습니다','아들 정근 드림',ty=60,tw=170)

def mustard():
    def cloud(cx,cy,r,n=9,bump=.34):
        pts=[];
        d=f'M{f(cx+r)} {f(cy)}'
        for i in range(n):
            a1=(i+1)/n*2*math.pi
            x=cx+r*math.cos(a1); y=cy+r*math.sin(a1)
            d+=f'A{f(r*bump)} {f(r*bump)} 0 0 1 {f(x)} {f(y)}'
        return f'<path d="{d}z" fill="#0E0F11"/>'
    def bird(x,y,fl=1): return f'<g transform="translate({x} {y}) scale({fl} 1)"><path d="M-8 2c0-7 6-9 11-7l5-2-2 5c1 6-3 9-8 9s-6-2-6-5z"/></g>'
    trunk='<path d="M256 186c2-22 3-38 5-62M268 186c-1-20-1-34 0-56"/><path d="M262 140c10-8 18-18 24-32M262 134c-8-8-16-18-20-30M264 120c2-10 2-20 0-32"/>'
    main=trunk+cloud(264,72,40,11)+cloud(222,100,22,8)+cloud(306,100,22,8)+bird(232,60)+bird(300,56,-1)+bird(266,26)+'<path d="M150 186h200"/>'
    faint='<path d="M244 84c6-8 14-8 20 0M270 66c6-8 14-8 20 0M236 58c5-6 11-6 16 0"/><path d="M170 192h150"/>'
    return piece(main,faint,'선생님,<br>감사합니다','제자 일동 드림',ty=60,tw=170,fill='<circle cx="176" cy="182" r="2.500"/>')

def harp():
    strings=''.join(f'<path d="M{x} 52V{f(126+ (abs(x-262)**1.6)*.12)}"/>' for x in range(238,288,6))
    main=('<path d="M232 164c0-24 12-38 30-38s30 14 30 38z"/><path d="M224 164h76M228 172h68"/>'
          '<path d="M238 138C208 112 208 70 232 44"/><path d="M286 138C316 112 316 70 292 44"/>'
          '<path d="M220 52h84"/><circle cx="228" cy="40" r="5"/><circle cx="296" cy="40" r="5"/><path d="M246 152c8 6 24 6 32 0"/>'
          '<path d="M200 91V68c6 1 9 4 9 9M326 111V90M189 139V122"/>')
    fill='<ellipse cx="195.500" cy="92" rx="5" ry="3.600" transform="rotate(-20 195.500 92)"/><ellipse cx="321.500" cy="112" rx="5" ry="3.600" transform="rotate(-20 321.500 112)"/><ellipse cx="185" cy="140" rx="4.200" ry="3" transform="rotate(-20 185 140)"/>'
    return piece(main,strings,'김은혜 님의<br>온음','2026. 12. 17. · 박정근 드림',ty=60,tw=160,fill=fill)

def calm():
    main=('<path d="M196 138h88l-12 20h-64z"/><path d="M238 70v68"/><path d="M234 78v50h-36z"/><path d="M242 90v38h30z"/>'
          '<path d="M194 138A46 46 0 0 1 286 138" transform="translate(0 0)"/>'+wl(160,2.500,60,0)+wl(172,2.500,70,1.4))
    faint=(''.join(f'<path d="M{f(240+54*math.cos(a))} {f(138-54*math.sin(a))}L{f(240+66*math.cos(a))} {f(138-66*math.sin(a))}"/>' for a in [math.radians(d) for d in range(15,180,15)])
           +wl(183,2,54,3)+wl(192,2,48,4.4))
    return piece(main,faint,'어머니, 고맙습니다','아들 정근 드림')

def jonah():
    main=('<path d="M176 116c22-40 96-50 140-18 10 8 16 18 18 30-32 20-104 24-142 2-8-4-13-9-16-14z"/>'
          '<path d="M176 116c-12-4-22-14-22-28 10 2 18 8 22 16 2-10 10-18 22-20 0 12-8 24-22 32"/>'
          '<path d="M300 132c8-2 18-2 26 2"/><circle cx="302" cy="112" r="2.500"/>'
          '<path d="M262 78c-2-12-10-18-20-18M262 78c2-14 12-20 22-18M262 78V60"/>'
          +wl(162,3,48,0)+wl(174,3,56,1.2))
    faint='<path d="M214 120c20 10 50 12 80 6M226 132c18 6 40 7 62 3"/>'+wl(185,2.500,44,2.6)+wl(194,2,50,4)
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def ladder():
    x0,y0,x1,y1=196,182,296,40; dx,dy=18,6
    rungs=''.join(f'<path d="M{f(x0+(x1-x0)*t)} {f(y0+(y1-y0)*t)}l{dx} {dy}"/>' for t in [i/11 for i in range(1,11)])
    main=(f'<path d="M{x0} {y0}L{x1} {y1}M{x0+dx} {y0+dy}L{x1+dx} {y1+dy}"/>'+rungs+
          '<path d="M310 14l3 16 16 3-16 3-3 16-3-16-16-3 16-3z"/>'
          '<path d="M150 186c20-6 40-6 56 0M222 190c30-8 70-8 118 0"/><ellipse cx="170" cy="178" rx="16" ry="7"/>')
    faint=(''.join(f'<path d="M{f(310+26*math.cos(a))} {f(33+26*math.sin(a))}L{f(310+40*math.cos(a))} {f(33+40*math.sin(a))}"/>' for a in [math.radians(d) for d in range(100,261,20)])
           +stars(5,20,(150,8,340,150),(180,30,330,186)))
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

BOARDS=[('T','처음과 약속',[('노아의 방주와 무지개',ark()),('야곱의 사다리',ladder())]),
        ('U','성탄과 잔치',[('베들레헴의 별과 박사들',star()),('가나의 혼인 잔치',cana())]),
        ('V','한 사람과 나눔',[('잃은 양 한 마리',lost()),('오병이어',loaves())]),
        ('W','바다 이야기',[('잔잔해진 갈릴리 바다',calm()),('요나와 큰 물고기',jonah())]),
        ('X','노래와 자람',[('다윗의 수금',harp()),('겨자씨 나무',mustard())])]
W,H_=390,640
ix=json.load(open('project/canvas.json',encoding='utf-8'))
for n,(d,name,ps) in enumerate(BOARDS):
    fn=f'{d}.dc.html'
    body='\n'.join(f'<div style="font-size: 14px; font-weight: 700; color: #141518; margin-top: 8px">{cap}</div>\n{p}' for cap,p in ps)
    open('project/'+fn,'w',encoding='utf-8').write(f'''<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<title>금빛 선 그림 {d} {name}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@500;600;700;800&display=swap">
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width: {W}px; height: {H_}px; box-sizing: border-box; padding: 28px 20px; background: #FFFFFF; font-family: {FONT}; display: flex; flex-direction: column; gap: 12px">
<h1 style="margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; color: #141518">{d} · {name}</h1>
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{W},"height":{H_}}}}}'>
class Component extends DCLogic {{
renderVals() {{
return {{}};
}}
}}
</script>
</body>
</html>
''')
    ix['boards'][fn]={'x':n*(W+80),'y':5100,'w':W,'h':H_,'title':f'{d} · {name}'}
    if fn not in ix['order']: ix['order'].append(fn)
ix['notes']['t4']={'x':0,'y':4840,'text':'검은 바탕 · 금빛 선 그림 T–X','kind':'title1','maxW':2270}
json.dump(ix,open('project/canvas.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
