import json, re
g6=open('gen6.py',encoding='utf-8').read().split('BOARDS=')[0]
g7=open('gen7.py',encoding='utf-8').read()
g7=g7[g7.index("BG='#0E0F11'"):g7.index('NEW=[')]
ns={}
exec(g6,ns)
def piece(main,faint,top,bot,al='left',tx=22,ty=22,tw=190,fill=''):
    lay='tc' if al=='center' else 'ml' if ty==60 else 'bl' if ty==120 else 'tl'
    svg=(f'<g class="ca-f">{faint}</g><g class="ca-m">{main}</g>'+(f'<g class="ca-s">{fill}</g>' if fill else ''))
    return lay,svg
ns['piece']=piece
exec(g7,ns)
ns['piece']=piece
ARTS=[('star','베들레헴의 별'),('sheep','잃은 양'),('cana','가나의 혼인 잔치'),('loaves','오병이어'),('harp','다윗의 수금'),('ark','노아의 방주'),('ladder','야곱의 사다리'),('light','빛이 있으라'),
      ('bush','떨기나무'),('redsea','갈라진 홍해'),('tablets','두 돌판'),('sling','다윗의 물맷돌'),('lion','다니엘과 사자'),('wheat','룻의 이삭'),('vine','포도나무'),('jonah','요나와 큰 물고기'),
      ('manger','구유와 별'),('calm','잔잔한 바다'),('net','그물과 물고기'),('lamp','등불'),('rock','반석 위의 집'),('mustard','겨자씨 나무'),('home','돌아온 아들'),('tomb','빈 무덤의 아침')]
FN={'sheep':'lost'}
out=[];lay={}
for i,n in ARTS:
    l,svg=ns[FN.get(i,i)]()
    svg=svg.replace('#EFCB73','currentColor')
    lay[i]=l; out.append(f"  {i}: {json.dumps(svg,ensure_ascii=False)},")
THUMB={'cana':'0 70 350 130','vine':'150 20 200 115'}
ts=f'''// 카드 그림: 검은 바탕에 금빛 선으로 그린 성경 이야기 24가지(350×200). tools 없이 손으로 고치지 말고 그림을 다시 뽑아 넣는다.
// ca-m = 또렷한 선, ca-f = 옅은 선, ca-s = 채운 점. 바탕색으로 채운 곳(#0E0F11)은 뒤의 선을 가린다.
export type Art = {' | '.join(f"'{i}'" for i,_ in ARTS)}
export const ARTS: {{ id: Art; name: string }}[] = [{', '.join(f"{{ id: '{i}', name: '{n}' }}" for i,n in ARTS)}]
export const isArt = (x: unknown): x is Art => ARTS.some((a) => a.id === x)
/** 글자 자리: tl 왼쪽 위 · ml 왼쪽 가운데 · bl 왼쪽 아래 · tc 위 가운데 */
export const ART_LAYOUT: Record<Art, 'tl' | 'ml' | 'bl' | 'tc'> = {{ {', '.join(f"{i}: '{lay[i]}'" for i,_ in ARTS)} }}
/** 작은 띠에 보일 부분 */
const THUMB: Partial<Record<Art, string>> = {json.dumps(THUMB)}
const SVG: Record<Art, string> = {{
{chr(10).join(out)}
}}

/** thumb: 지금 화면 맨 위 작은 띠용(그림이 있는 쪽만 잘라 보인다) */
export function CardArt({{ id, thumb }}: {{ id: Art; thumb?: boolean }}) {{
  return <svg className="ca" aria-hidden="true" viewBox={{thumb ? THUMB[id] ?? '150 4 200 192' : '0 0 350 200'}} preserveAspectRatio={{thumb ? 'xMidYMid meet' : 'xMidYMid slice'}} dangerouslySetInnerHTML={{{{ __html: SVG[id] }}}} />
}}
'''
open('../../src/lib/cardart.tsx','w',encoding='utf-8').write(ts)
print(len(ts), lay)
