import json, math, random
src=open('gen6.py',encoding='utf-8').read().split('BOARDS=')[0]
exec(src)
BG='#0E0F11'
def rays(cx,cy,r0,r1,a0,a1,step):
    return ''.join(f'<path d="M{f(cx+r0*math.cos(a))} {f(cy-r0*math.sin(a))}L{f(cx+r1*math.cos(a))} {f(cy-r1*math.sin(a))}"/>' for a in [math.radians(d) for d in range(a0,a1+1,step)])
def scal(cx,cy,r,n,bump=.34,fill=True):
    d=f'M{f(cx+r)} {f(cy)}'
    for i in range(n):
        a=(i+1)/n*2*math.pi
        d+=f'A{f(r*bump)} {f(r*bump)} 0 0 1 {f(cx+r*math.cos(a))} {f(cy+r*math.sin(a))}'
    return f'<path d="{d}z"'+(f' fill="{BG}"' if fill else '')+'/>'
def person(x,y,s=1,arms=''):
    return f'<g transform="translate({x} {y}) scale({s})"><path d="M-9 30c0-18 3-27 9-27s9 9 9 27"/><circle cx="0" cy="-3" r="5.500"/>{arms}</g>'

# 양 다시: 옆모습, 복슬복슬한 몸통 + 채운 얼굴 + 다리 넷
def sheep2(x,y,s=1,fl=1):
    return (f'<g transform="translate({x} {y}) scale({s*fl} {s})"><path d="M-9 8v9M-4 9v8M5 9v8M10 8v9"/>'
            +scal(0,0,12.500,9,.36)+
            f'<path d="M11 -9c6-3 12 1 12 7s-4 9-9 8c-4-1-6-4-6-8" fill="{GOLD}"/><path d="M12 -8l-5-4" /><circle cx="18" cy="-3" r="1" fill="{BG}" stroke="none"/><path d="M-13 -2c-3-1-4 1-4 3"/></g>')
def lost():
    main=('<path d="M0 150c50-30 110-26 170-6s120 18 180-12"/>'
          +'<path d="M250 140V90c0-13 16-13 16 0"/>'+sheep2(298,112,1.5,-1)+
          '<circle cx="300" cy="40" r="15"/>'
          +sheep2(32,176)+sheep2(72,184,1,-1)+sheep2(112,174)+sheep2(152,184,1,-1))
    faint=('<path d="M0 124c60-22 120-16 180 2s110 10 170-10M0 172c70-16 150-8 220 4s90 6 130-6"/>'+rays(300,40,21,28,0,330,30))
    return piece(main,faint,'오직 김은혜 님을<br>위한 온음','2026. 12. 17. · 박정근 드림',tw=210)

def light():   # 빛이 있으라
    cx,cy=250,150
    main=(f'<path d="M{cx-52} {cy}A52 52 0 0 1 {cx+52} {cy}"/><path d="M{cx-34} {cy}A34 34 0 0 1 {cx+34} {cy}"/>'+rays(cx,cy,62,84,10,170,20)+wl(152,2.500,56,0)+wl(164,2.500,64,1.4))
    faint=rays(cx,cy,62,74,20,160,20)+f'<path d="M{cx-98} {cy}A98 98 0 0 1 {cx+98} {cy}"/>'+wl(176,2,50,2.8)+wl(187,2,44,4.2)+stars(21,10,(20,100,150,140))
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def bush():    # 떨기나무
    fl=lambda x,y,s: f'<path d="M{x} {y}c{-10*s} {-14*s} {-2*s} {-24*s} {2*s} {-34*s} {8*s} {8*s} {14*s} {20*s} {6*s} {34*s}z" fill="{BG}"/>'
    main=('<path d="M262 186c0-18 0-30-2-44M260 160c-10-8-20-10-32-10M261 152c10-8 22-12 34-10M250 150c-8-10-18-14-28-14M272 146c8-10 16-14 26-14"/>'
          +fl(222,136,1)+fl(298,132,1)+fl(240,120,1.2)+fl(280,118,1.2)+fl(260,112,1.600)+
          '<path d="M150 188h190"/><path d="M170 184c2-6 14-6 18 0zM194 186c2-5 12-5 16 0z"/>')
    faint='<path d="M260 100c-3-6-1-10 1-14M240 106c-3-5-2-8 0-11M282 104c3-5 2-8 0-11"/>'+rays(260,112,54,66,30,150,20)+'<path d="M160 194h160"/>'
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def redsea():  # 홍해
    def wall(side):
        s=1 if side>0 else -1; x=250+side
        return (f'<path d="M{x} 186C{x} 150 {x+s*6} 120 {x+s*22} 96c{s*10}-16 {s*30}-22 {s*44}-12 {s*-14} 0 {s*-22} 8 {s*-22} 18"/>'
                f'<path d="M{x+s*14} 186C{x+s*14} 156 {x+s*20} 132 {x+s*36} 112" opacity=".6"/><path d="M{x+s*30} 186C{x+s*30} 162 {x+s*36} 146 {x+s*50} 130" opacity=".6"/>')
    main=wall(-26)+wall(26)+'<path d="M232 186l14-44h8l14 44"/><path d="M250 142V110M250 110c0-8 10-8 10 0"/>'+'<path d="M150 188h66M284 188h60"/>'
    faint='<path d="M244 176h12M246 164h8M247 152h6"/>'+wl(120,2,40,0,300,350)+wl(132,2,40,1,150,200)+stars(8,8,(160,20,340,80))
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def tablets():  # 돌판
    tab=lambda x: f'<path d="M{x} 150V92a17 17 0 0 1 34 0v58z" fill="{BG}"/>'
    lines=''.join(f'<path d="M{x+7} {y}h20"/>' for x in (228,264) for y in (98,108,118,128,138))
    main='<path d="M150 186c40-4 60-30 100-34s60 22 100 30"/>'+tab(228)+tab(264)
    faint=lines+rays(263,80,34,48,20,160,20)+'<path d="M170 192c30-2 50-14 80-16s60 12 90 14"/>'+stars(4,8,(160,20,340,70),(220,40,310,70))
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def sling():   # 다윗의 물맷돌
    main=('<circle cx="252" cy="34" r="4.500"/><path d="M250 38C228 66 222 96 228 120M254 38C276 66 282 96 276 120"/>'
          f'<path d="M224 120c12 14 44 14 56 0-12-9-44-9-56 0z" fill="{BG}"/><ellipse cx="252" cy="120" rx="9" ry="5"/>'
          +''.join(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{BG}"/>' for x,y,rx,ry in ((286,172,11,7),(310,176,9,6),(266,178,8,5.500),(298,162,8,5.500),(326,168,7,5)))
          +wl(188,2.500,40,0,150,350))
    faint=('<path d="M206 96c-6 20 0 40 16 50M298 96c6 20 0 40-16 50"/><path d="M196 110c-4 14 0 28 10 38M308 110c4 14 0 28-10 38"/>'
           +wl(195,2,36,2,150,350)+stars(9,8,(160,16,340,70),(215,20,290,70)))
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def wheat():   # 룻의 이삭
    def stalk(x,h,lean):
        top=(x+lean,186-h); out=f'<path d="M{x} 186Q{x+lean*.3} {186-h*.5} {top[0]} {top[1]}"/>'
        for i in range(5):
            y=top[1]+4+i*8; xx=top[0]-lean*(i*8/h)
            out+=f'<path d="M{f(xx)} {f(y)}c-7-2-9-8-7-13 5 2 8 7 7 13zM{f(xx)} {f(y)}c7-2 9-8 7-13-5 2-8 7-7 13z"/>'
        out+=f'<path d="M{top[0]} {top[1]+2}v-12"/>'
        return out
    main=stalk(214,96,-10)+stalk(244,118,-4)+stalk(274,124,4)+stalk(304,104,10)+'<path d="M150 188h196"/>'
    faint=stalk(190,70,-12).replace('<path','<path')+stalk(330,74,12)+'<path d="M222 150c20 8 60 8 84 0M226 158c20 6 54 6 76 0"/>'
    return piece(main,faint,'어머니, 고맙습니다','아들 정근 드림')

def lion():    # 다니엘과 사자
    cx,cy=262,112
    main=(scal(cx,cy,46,14,.3)+f'<circle cx="{cx}" cy="{cy+2}" r="29" fill="{BG}"/>'
          f'<path d="M{cx-21} {cy-18}c-6-10 2-16 10-10M{cx+21} {cy-18}c6-10-2-16-10-10"/>'
          f'<path d="M{cx-14} {cy-4}c3-4 8-4 11 0M{cx+3} {cy-4}c3-4 8-4 11 0"/>'
          f'<path d="M{cx-6} {cy+8}h12l-6 7z" fill="{GOLD}"/><path d="M{cx} {cy+15}v5M{cx} {cy+20}c-4 5-11 4-13-1M{cx} {cy+20}c4 5 11 4 13-1"/>'
          f'<path d="M{cx-16} {cy+12}h-14M{cx-16} {cy+16}l-13 4M{cx+16} {cy+12}h14M{cx+16} {cy+16}l13 4"/>'
          '<path d="M150 188h196"/>')
    faint='<path d="M176 60a16 16 0 1 0 14 24 13 13 0 0 1-14-24z"/>'+stars(13,9,(160,16,340,70),(210,56,320,170))+f'<path d="M{cx-34} {cy+40}c10 12 58 12 68 0"/>'
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def manger():  # 구유와 별
    main=('<path d="M214 186l52-56M310 186l-52-56"/><path d="M212 136h100l-12 26h-76z" fill="'+BG+'"/>'
          '<path d="M232 130c8-14 52-14 60 0" fill="'+BG+'"/><circle cx="246" cy="124" r="7" fill="'+BG+'"/><path d="M256 126c10-6 26-4 34 4"/>'
          '<path d="M262 20l4 22 22 4-22 4-4 22-4-22-22-4 22-4z"/>'
          '<path d="M150 188h196"/>')
    faint=('<path d="M222 146h80M228 154h68"/><path d="M262 76v34M254 80l-8 26M270 80l8 26"/>'
           +''.join(f'<path d="M{x} 130l{d} -12"/>' for x,d in ((218,-6),(226,-2),(300,4),(308,8)))+stars(15,10,(160,14,340,110),(225,10,300,120)))
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def vine():    # 포도나무
    def grapes(x,y):
        pts=[(0,0),(10,0),(20,0),(5,9),(15,9),(10,18)]
        return ''.join(f'<circle cx="{x+a}" cy="{y+b}" r="5.500" fill="{BG}"/>' for a,b in pts)+f'<path d="M{x+10} {y-6}v-8"/>'
    def leaf(x,y,r=0,s=1):
        return f'<path d="M0 0c-4-10-14-10-16-2-8 0-10 8-4 12-4 6 2 12 8 8 2 6 10 6 12 0 6 4 12-2 8-8 6-4 4-12-4-12-2-8-10-6-4 2z" fill="{BG}" transform="translate({x} {y}) rotate({r}) scale({s})"/>'
    main=('<path d="M150 40c30-8 50 10 80 4s50-14 80-6 30 10 40 8"/>'
          +leaf(196,62,-10)+leaf(322,52,20,.9)+leaf(262,58,10,.8)+grapes(214,70)+grapes(282,64)+grapes(246,104)
          +'<path d="M176 40c-2 14 6 20 2 32M300 36c4 10-4 16 0 26"/>')
    faint='<path d="M168 70c6 6 2 14 8 18s2 10 6 14M338 60c-6 6 0 12-6 18"/><path d="M150 188h196"/>'+''.join(f'<path d="M{x} {y}a2 2 0 1 0 .1 0"/>' for x,y in ((219,68),(287,62),(251,102)))
    return piece(main,faint,'강빛 · 주빛','함께 듣는 온음 · 2026. 12. 17.',ty=120,tw=200)

def lamp():    # 등불
    main=('<path d="M206 150c0-14 20-22 54-22s54 8 54 22c0 16-22 26-54 26s-54-10-54-26z" fill="'+BG+'"/>'
          '<path d="M314 146c14-4 26-12 30-22-12 0-22 4-30 12"/><path d="M206 150c-12 0-18-8-18-16s8-14 16-10"/>'
          '<path d="M236 176l-8 12h64l-8-12"/>'
          '<path d="M344 124c-8-12-4-22 2-32 8 10 10 22-2 32z" fill="'+BG+'" transform="translate(-2 -2)"/>'
          '<path d="M230 140c16-6 44-6 60 0"/>')
    faint='<g transform="translate(-34 0)">'+rays(344,96,22,34,0,330,30)+'<path d="M222 156c20 8 56 8 76 0"/></g><path d="M150 192h196"/>'+stars(17,8,(160,16,250,80))
    main='<g transform="translate(-34 0)">'+main+'</g>'
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def rock():    # 반석 위의 집
    rain=''.join(f'<path d="M{x} {y}l-6 14"/>' for x,y in ((190,30),(214,54),(236,24),(322,40),(338,70),(300,20),(176,70),(204,90)))
    main=('<path d="M196 186c2-26 18-44 40-46l52-2c26 2 40 22 44 48z" fill="'+BG+'"/><path d="M214 176c8-14 20-20 34-20M270 150c20 2 34 12 42 30"/>'
          '<path d="M236 138v-34h54v34"/><path d="M228 106l35-28 35 28"/><path d="M256 138v-18h14v18"/><rect x="242" y="110" width="9" height="9"/><rect x="275" y="110" width="9" height="9"/>'
          +wl(188,3,40,0,150,350))
    faint=rain+wl(195,2.500,36,1.600,150,350)+'<path d="M160 20c12-6 30-6 40 2M300 12c12-4 26-2 34 6"/>'
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def net():     # 그물과 물고기
    def fish(x,y,fl=1,s=.6): return f'<g transform="translate({x} {y}) scale({fl*s} {s})"><path d="M-26 0C-14-13 8-13 20 0 8 13-14 13-26 0z" fill="{BG}"/><path d="M20 0l13-10v20z" fill="{BG}"/><circle cx="-15" cy="-2" r="1.800"/></g>'
    main=('<path d="M196 96c20 80 112 80 132 0"/><path d="M196 96c30-10 102-10 132 0"/><path d="M262 88V40M262 40c-20 4-40 20-66 56M262 40c20 4 40 20 66 56"/>'
          +fish(236,120)+fish(284,116,-1)+fish(258,140)+fish(232,96,1,.45)+fish(296,96,-1,.45)+wl(178,2.500,44,0,150,350))
    grid=''.join(f'<path d="M{f(206+i*14)} {f(98+ (4 if i in(0,8) else 0))}c4 30 10 50 {f((4-i)*3)} 64"/>' for i in range(1,8))+'<path d="M202 112c30 8 90 8 120 0M210 130c26 8 78 8 104 0M224 146c20 6 56 6 76 0"/>'
    faint=grid+wl(187,2,38,1.500,150,350)+wl(195,2,42,3,150,350)
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def tomb():    # 빈 무덤과 아침
    main=('<path d="M150 186c20-50 60-76 100-76s70 26 96 76"/><path d="M226 186v-30a22 22 0 0 1 44 0v30" fill="'+BG+'"/>'
          '<circle cx="296" cy="164" r="22" fill="'+BG+'"/><path d="M284 150c8-6 18-4 24 4"/>'
          '<g transform="translate(-2 36)"><path d="M178 84v-24M170 68h16M196 78v-18M190 66h12M160 90v-18M154 78h12"/><path d="M150 96c14-8 40-8 58 2"/></g>'
          '<path d="M150 188h196"/>')
    faint=rays(248,156,24,40,20,160,20)+rays(318,60,16,26,0,330,30)+'<circle cx="318" cy="60" r="11"/>'+'<path d="M236 176h24M238 166h20"/>'
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

def home():    # 돌아온 아들
    main=('<path d="M286 110v-30h40v30"/><path d="M280 82l26-22 26 22"/><path d="M300 110V94h12v16"/>'
          '<path d="M150 186c40 0 60-20 96-30s40-30 50-46"/><path d="M188 186c36-2 60-18 92-28s34-28 40-48"/>'
          +person(214,128,1,'<path d="M-8 10l-12-8M8 10l12-8"/>')+person(174,152,.9,'<path d="M10 2v30"/>')
          +'<path d="M270 110h70"/>')
    faint='<path d="M250 110c-10 6-30 6-44 16"/>'+rays(306,50,20,30,30,150,30)+stars(19,8,(160,14,270,70))+'<path d="M330 110c6 20 10 50 20 76"/>'
    return piece(main,faint,'김은혜 님의 온음','2026. 12. 17. · 박정근 드림')

NEW=[('Y','빛과 부르심',[('빛이 있으라',light()),('떨기나무 불꽃',bush())]),
     ('Z','길과 말씀',[('갈라진 홍해',redsea()),('두 돌판',tablets())]),
     ('AA','작은 자의 용기',[('다윗의 물맷돌',sling()),('다니엘과 사자',lion())]),
     ('AB','거두는 기쁨',[('룻의 이삭',wheat()),('포도나무',vine())]),
     ('AC','오신 날과 살아나신 아침',[('구유와 별',manger()),('빈 무덤의 아침',tomb())]),
     ('AD','빛과 반석',[('등불',lamp()),('반석 위의 집',rock())]),
     ('AE','부르심과 돌아옴',[('그물 가득한 물고기',net()),('돌아온 아들',home())])]
W,H_=390,640
ix=json.load(open('project/canvas.json',encoding='utf-8'))
def page(d,name,ps):
    body='\n'.join(f'<div style="font-size: 14px; font-weight: 700; color: #141518; margin-top: 8px">{cap}</div>\n{p}' for cap,p in ps)
    return f'''<!doctype html>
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
'''
for n,(d,name,ps) in enumerate(NEW):
    fn=f'{d}.dc.html'; open('project/'+fn,'w',encoding='utf-8').write(page(d,name,ps))
    ix['boards'][fn]={'x':(n%5)*(W+80),'y':5860+(n//5)*760,'w':W,'h':H_,'title':f'{d} · {name}'}
    if fn not in ix['order']: ix['order'].append(fn)
open('project/V.dc.html','w',encoding='utf-8').write(page('V','한 사람과 나눔',[('잃은 양 한 마리',lost()),('오병이어',loaves())]))
json.dump(ix,open('project/canvas.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
print('ok')
