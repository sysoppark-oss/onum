import asyncio, json, glob, sys
from playwright.async_api import async_playwright
BASE='http://localhost:4173/'
SHOTS='/tmp/film/shots/'
STEPS={}   # clip -> [(shot, narration)]
RING="""(b)=>{let r=document.getElementById('__ring');if(!r){r=document.createElement('div');r.id='__ring';document.body.appendChild(r)}
r.style.cssText=`position:fixed;left:${b.x-6}px;top:${b.y-6}px;width:${b.width+12}px;height:${b.height+12}px;border:3px solid #FF4D2E;border-radius:16px;box-shadow:0 0 0 3px rgba(255,255,255,.95),0 0 0 9999px rgba(0,0,0,.3);z-index:2147483647;pointer-events:none;box-sizing:border-box`}"""
async def shot(pg, clip, text, loc=None, wait=350):
    n=len(STEPS.setdefault(clip,[]))+1; name=f'{clip}-{n}'
    if loc is not None:
        if isinstance(loc,str): loc=pg.locator(loc).first
        await loc.evaluate("e=>e.scrollIntoView({block:'center'})"); await pg.wait_for_timeout(250)
        b=await loc.bounding_box(); await pg.evaluate(RING,b)
    await pg.wait_for_timeout(wait)
    await pg.screenshot(path=SHOTS+name+'.jpg', type='jpeg', quality=92)
    await pg.evaluate("document.getElementById('__ring')?.remove()")
    STEPS[clip].append((name,text))
async def fresh(b, music=True):
    ctx=await b.new_context(locale='ko-KR', viewport={'width':360,'height':760}, device_scale_factor=2, has_touch=True, is_mobile=True, permissions=['clipboard-read','clipboard-write','microphone'])
    pg=await ctx.new_page(); pg.on('pageerror', lambda e: print('PAGEERR',e))
    await pg.goto(BASE); await pg.evaluate("localStorage.clear(); localStorage.setItem('onum.cardHelp','true'); localStorage.setItem('onum.karaHelp','true')"); await pg.reload()
    if music:
        await pg.locator('input[type=file][accept*="audio"]').set_input_files(sorted(glob.glob('/tmp/film/music/*.mp3')))
        await pg.locator('button.go').click(); await pg.wait_for_timeout(800)
    return ctx,pg
tab=lambda pg,n: pg.get_by_role('button', name=n, exact=True)

async def cards(b):
    # 보내는 사람 쪽에서 카드를 하나 만들어 링크를 얻는다(받기 장면용)
    ctx0,p0=await fresh(b)
    await tab(p0,'쉼').click(); await p0.locator('button', has_text='카드').first.click(); await p0.wait_for_timeout(300)
    await p0.get_by_role('button', name='새 카드 만들기').click(); await p0.wait_for_timeout(300)
    await p0.get_by_role('radio', name='감사').click(); await p0.locator('#ch-n').fill('어머니, 고맙습니다'); await p0.locator('#ch-f').fill('아들 정근 드림')
    pw=p0.locator('input[type=password]'); await pw.nth(0).fill('1234'); await pw.nth(1).fill('1234')
    await p0.get_by_role('button', name='카드 만들기').click(); await p0.wait_for_timeout(1500)
    await p0.get_by_role('button', name='링크 보내기').click(); await p0.wait_for_timeout(400)
    link=[w for w in (await p0.evaluate("navigator.clipboard.readText()")).split() if w.startswith('http')][0]
    await ctx0.close()

    ctx,pg=await fresh(b)
    # C1 만들기
    await tab(pg,'쉼').click(); await pg.wait_for_timeout(300)
    await shot(pg,'card1','쉼 탭에서 카드 관리를 누릅니다.', pg.locator('button', has_text='카드').first)
    await pg.locator('button', has_text='카드').first.click(); await pg.wait_for_timeout(400)
    await shot(pg,'card1','새 카드 만들기를 누릅니다.', pg.get_by_role('button', name='새 카드 만들기'))
    await pg.get_by_role('button', name='새 카드 만들기').click(); await pg.wait_for_timeout(400)
    await shot(pg,'card1','선물, 커플, 감사 가운데 종류를 고릅니다.', '.chf-kinds')
    await pg.locator('#ch-n').fill('김은혜 님께'); await pg.locator('#ch-f').fill('박정근 드림')
    await shot(pg,'card1','받는 분과 보내는 분을 적으면, 위에 카드가 미리 보입니다.', '.chf-prev')
    await pg.get_by_role('radio', name='구유와 별').click()
    await shot(pg,'card1','카드 그림은 스물네 가지 가운데 고릅니다.', pg.get_by_role('radio', name='구유와 별'))
    pw=pg.locator('input[type=password]'); await pw.nth(0).fill('1234'); await pw.nth(1).fill('1234')
    await shot(pg,'card1','고칠 때 쓸 비밀번호를 정합니다. 잊으면 고칠 수 없으니, 꼭 적어 두세요.', '.chf-pw')
    await shot(pg,'card1','카드 만들기를 누르면 완성입니다.', pg.get_by_role('button', name='카드 만들기'))
    await pg.get_by_role('button', name='카드 만들기').click(); await pg.wait_for_timeout(1500)
    # C2 보내기
    await shot(pg,'card2','만든 카드를 열면, 이렇게 카드가 보입니다.', '.chc')
    await shot(pg,'card2','아래에 큐알 코드가 있습니다. 받는 분이 휴대폰 카메라로 찍으면 카드가 열립니다.', '.chq-box')
    await shot(pg,'card2','멀리 있는 분에게는 링크 보내기를 눌러, 카톡이나 문자로 보냅니다.', pg.get_by_role('button', name='링크 보내기'))
    # C4 고치기
    await shot(pg,'card4','내가 만든 카드를 열고, 아래에서 카드 고치기를 누릅니다.', pg.get_by_role('button', name='카드 고치기'))
    await pg.get_by_role('button', name='카드 고치기').click(); await pg.wait_for_timeout(400)
    await pg.locator('input[type=password]').fill('1234')
    await shot(pg,'card4','만들 때 정한 비밀번호를 넣습니다.', 'input[type=password]')
    await pg.get_by_role('button', name='다음').click(); await pg.wait_for_timeout(1200)
    await pg.locator('#ch-n').fill('사랑하는 김은혜 님께')
    await shot(pg,'card4','내용을 고칩니다.', '.chf-prev')
    await shot(pg,'card4','저장한 뒤 큐알이나 링크를 다시 보내면, 받은 분의 카드도 새것으로 바뀝니다.', pg.get_by_role('button', name='고친 카드 저장'))
    await pg.get_by_role('button', name='고친 카드 저장').click(); await pg.wait_for_timeout(1200)
    await shot(pg,'card4','비밀번호를 잊었다면, 이 내용으로 새 카드 만들기를 눌러 새 비밀번호로 다시 만듭니다.', pg.get_by_role('button', name='이 내용으로 새 카드 만들기'))
    # C3 받기
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    await tab(pg,'지금').click(); await pg.wait_for_timeout(300)
    await pg.evaluate("h=>{location.hash=h}", link.split('#')[1]); await pg.wait_for_timeout(1200)
    await shot(pg,'card3','받은 링크나 큐알을 열면, 카드를 받았다는 창이 뜹니다.')
    await shot(pg,'card3','지금 쓰기를 누르면 바로 내 화면에 붙습니다. 담아 두기만 할 수도 있습니다.', pg.get_by_role('button', name='지금 쓰기'))
    await pg.get_by_role('button', name='지금 쓰기').click(); await pg.wait_for_timeout(600)
    await tab(pg,'지금').click(); await pg.wait_for_timeout(500)
    await shot(pg,'card3','재생 화면 맨 위에 카드가 이렇게 보입니다.', '.acard.ac-bar')
    await tab(pg,'쉼').click(); await pg.locator('button', has_text='카드').first.click(); await pg.wait_for_timeout(500)
    await shot(pg,'card3','받은 카드와 보낸 카드는 목록에 모여 있습니다. 눌러서 다른 카드로 바꿔 쓸 수 있습니다.', pg.locator('.chrow').last)
    await ctx.close()

async def kara(b):
    ctx,pg=await fresh(b)
    await tab(pg,'음악').click(); await pg.wait_for_timeout(300)
    await pg.locator('.list .lmain').first.click(); await pg.wait_for_timeout(600)
    await tab(pg,'지금').click(); await pg.wait_for_timeout(500)
    await shot(pg,'kara1','곡을 듣다가, 위에 있는 노래연습을 누르면 바로 그 곡으로 시작합니다.', '.kara-open')
    await tab(pg,'쉼').click(); await pg.wait_for_timeout(400)
    kb=pg.locator('button', has_text='곡을 고르면').first
    await shot(pg,'kara1','쉼 탭의 노래연습에서 부를 곡을 고를 수도 있습니다.', kb)
    await kb.click(); await pg.wait_for_timeout(500)
    rows=pg.locator('[role=dialog] li button')
    await shot(pg,'kara1','곡을 찾아서, 부르기를 누릅니다.', rows.nth(1))
    await rows.nth(1).click(); await pg.wait_for_timeout(1200)
    await shot(pg,'kara1','노래연습 화면이 열립니다. 가사를 넣어 두면 노래를 따라 가사가 나옵니다.')
    D=pg.get_by_role('dialog').last
    par=lambda l: l.locator('xpath=..')
    # kara2 목소리 줄이기
    await D.get_by_role('radio', name='많이').click(); await pg.wait_for_timeout(300)
    await shot(pg,'kara2','가수 목소리를 그대로, 조금, 많이, 최대 가운데 골라 바로 줄일 수 있습니다.', par(D.get_by_role('radio', name='많이')))
    ai=D.get_by_role('button', name='AI로 가수 목소리 지우기')
    await shot(pg,'kara2','더 깨끗한 반주를 원하면, 에이아이로 가수 목소리 지우기를 누릅니다.', ai)
    await shot(pg,'kara2','처음 한 번은 몇 분 걸립니다. 다른 메뉴로 가거나 화면을 꺼도 계속 만들고, 다 되면 알려 줍니다.', ai)
    await shot(pg,'kara2','다 만든 뒤에는, 가수 목소리를 다 지울지, 조금 남길지, 많이 남길지 고를 수 있습니다. 노래는 휴대폰 밖으로 나가지 않습니다.', ai)
    # kara3 키·빠르기
    up=D.get_by_role('button', name='키 올리기')
    await up.click(); await up.click(); await pg.wait_for_timeout(300)
    await shot(pg,'kara3','키는 반음씩 올리고 내립니다. 가운데를 누르면 원래 키로 돌아갑니다.', par(up))
    await D.get_by_role('radio', name='느리게').click(); await pg.wait_for_timeout(300)
    await shot(pg,'kara3','빠르기는 느리게, 보통, 빠르게 가운데 고릅니다. 빠르기를 바꿔도 키는 그대로입니다.', par(D.get_by_role('radio', name='느리게')))
    await shot(pg,'kara3','고른 키와 빠르기는 곡마다 기억합니다.', par(up))
    await D.get_by_role('radio', name='보통').click()
    # kara4 부르고 저장
    mic=D.get_by_role('button', name='마이크 켜서 크기 맞추기')
    await shot(pg,'kara4','먼저 마이크 켜서 크기 맞추기를 눌러, 내 목소리 크기를 맞춥니다.', mic)
    rec=D.get_by_role('button', name='녹음하며 부르기')
    await shot(pg,'kara4','녹음하며 부르기를 누르면, 반주가 나오고 내 노래가 녹음됩니다. 이어폰을 끼면 더 깨끗합니다.', rec)
    await rec.click(); await pg.wait_for_timeout(6000)
    stop=D.get_by_role('button', name='그만 부르기')
    await shot(pg,'kara4','다 부르면, 그만 부르기를 누릅니다.', stop)
    await stop.click(); await pg.wait_for_timeout(2500)
    await pg.screenshot(path=SHOTS+'_dbg_res.jpg', type='jpeg', full_page=True)
    print(await pg.evaluate("[...document.querySelectorAll('[role=dialog] button')].map(b=>b.textContent.trim().slice(0,18))"))
    listen=pg.get_by_role('button', name='들어보기')
    await shot(pg,'kara4','점수가 나옵니다. 들어보기로 내 노래를 들어 보고, 박자와 목소리 크기를 맞춥니다.', listen)
    sv=pg.get_by_role('button', name='반주와 섞어 저장')
    await shot(pg,'kara4','반주와 섞어 저장을 누르면, 내 목록의 내가 부른 노래에 모입니다.', sv)
    await ctx.close()

async def kara5(b):
    ctx,pg=await fresh(b)
    await tab(pg,'쉼').click(); await pg.wait_for_timeout(400)
    await pg.locator('button', has_text='곡을 고르면').first.click(); await pg.wait_for_timeout(500)
    await pg.locator('[role=dialog] li button', has_text='첫눈 오는 길').click(); await pg.wait_for_timeout(1200)
    D=pg.get_by_role('dialog').last
    par=lambda l: l.locator('xpath=..')
    ai=D.get_by_role('button', name='AI로 가수 목소리 지우기')
    await shot(pg,'kara5','노래연습 화면에서, 에이아이로 가수 목소리 지우기를 누릅니다.', ai)
    await ai.click(); await pg.wait_for_timeout(9000)
    stop=D.get_by_role('button', name='그만 만들기')
    box=par(stop) if await stop.count() else None
    await shot(pg,'kara5','휴대폰이 곡을 직접 계산해서, 목소리만 떼어 낸 깨끗한 반주를 만듭니다. 처음 한 번은 곡 길이에 따라 몇 분 걸립니다.', box)
    await pg.wait_for_timeout(60000)
    await shot(pg,'kara5','기다리는 동안 다른 메뉴로 가거나 화면을 꺼도 계속 만듭니다. 다 되면 알려 줍니다.', box)
    done=D.get_by_role('button', name='원곡으로')
    for i in range(200):
        if not await stop.count(): break
        await pg.wait_for_timeout(5000)
        if i%6==0: print('..', i*5, await D.locator('text=/\\d+%/').first.inner_text() if await D.locator('text=/\\d+%/').count() else '', flush=True)
    print('ai waited', i*5, 's', await done.count(), flush=True)
    await pg.wait_for_timeout(800)
    await pg.screenshot(path=SHOTS+'_dbg_ai.jpg', type='jpeg', full_page=True)
    print(await pg.evaluate("[...document.querySelectorAll('[role=dialog] button')].map(b=>b.textContent.trim().slice(0,18))"))
    keep=D.get_by_role('radio', name='다 지우기')
    await shot(pg,'kara5','다 만들면, 가수 목소리를 다 지울지, 조금 남길지, 많이 남길지 고릅니다. 조금 남기면 따라 부르기 쉽습니다.', par(keep) if await keep.count() else None)
    orig=D.get_by_role('radio', name='원곡으로')
    await shot(pg,'kara5','원곡으로를 누르면 원래 노래가 나오고, 에이아이 반주로를 누르면 다시 반주가 나옵니다.', par(orig) if await orig.count() else None)
    await shot(pg,'kara5','한 번 만든 반주는 저장되어, 다음부터는 바로 나옵니다. 노래는 휴대폰 밖으로 나가지 않습니다.')
    await ctx.close()


import re
async def opt(l):
    try: return l if await l.count() else None
    except Exception: return None
async def ready(b, play=True):
    ctx,pg=await fresh(b)
    if play:
        await tab(pg,'음악').click(); await pg.wait_for_timeout(300)
        await pg.locator('.list .lmain').nth(1).click(); await pg.wait_for_timeout(600)
    return ctx,pg

async def basic(b):
    ctx,pg=await ready(b, False)
    await tab(pg,'음악').click(); await pg.wait_for_timeout(400)
    await shot(pg,'basic1','음악 탭에는 내 휴대폰의 음악이 모두 모여 있습니다.', tab(pg,'음악'))
    inp=pg.locator('.page.lib input').first
    await inp.fill('ㅍㅇ'); await pg.wait_for_timeout(500)
    await shot(pg,'basic1','찾기 칸에 제목이나 부른 사람을 적습니다. 초성만 적어도 찾아 줍니다.', inp)
    await inp.fill(''); await pg.wait_for_timeout(400)
    await shot(pg,'basic1','가나다, 최근 받은 순, 자주 들은 순으로 순서를 바꿉니다.', '.sorts')
    row=pg.locator('.list .lmain').nth(1)
    await shot(pg,'basic1','새로 받은 곡은 새 곡 표시와 함께 맨 위에 나옵니다. 맨 위에서 화면을 아래로 당기면, 새 곡을 다시 찾습니다.', pg.locator('.list li').first)
    await shot(pg,'basic1','곡을 누르면 바로 재생되고, 보이는 순서대로 이어집니다.', row)
    await row.click(); await pg.wait_for_timeout(600)
    await tab(pg,'지금').click(); await pg.wait_for_timeout(500)
    rp=pg.get_by_role('button', name=re.compile('^반복'))
    await shot(pg,'basic2','재생 화면에서 반복을 누릅니다.', rp)
    await rp.click(); await pg.wait_for_timeout(500)
    D=pg.get_by_role('dialog').last
    await shot(pg,'basic2','한 번 듣고 멈춤, 이 곡 계속, 몇 번 듣기, 목록 계속 가운데 고릅니다.')
    await shot(pg,'basic2','시간을 정해서, 한 시간 동안 한 곡만 들을 수도 있습니다.', await opt(D.locator('button, [role=radio]', has_text='시간 정해서')))
    await shot(pg,'basic2','한 부분만 되풀이하는 구간 반복도 있습니다.', await opt(D.locator('button, [role=radio]', has_text='한 부분만')))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)
    await shot(pg,'basic2','섞기를 누르면, 모든 곡을 골고루 섞어 들려줍니다.', pg.get_by_role('button', name='섞기'))
    sl=pg.get_by_role('button', name='잠들기')
    await shot(pg,'basic3','재생 화면에서 잠들기를 누릅니다.', sl)
    await sl.click(); await pg.wait_for_timeout(500)
    D=pg.get_by_role('dialog').last
    await shot(pg,'basic3','십오 분, 삼십 분, 한 시간처럼 시간을 고릅니다.', await opt(D.get_by_role('button', name='30분').locator('xpath=..')) or await opt(D.get_by_role('radio', name='30분').locator('xpath=..')))
    await shot(pg,'basic3','시간 대신, 이 곡이 끝나면 멈추게 할 수도 있습니다.', await opt(D.locator('button, [role=switch], label, .lrow', has_text='이 곡이 끝나면').first))
    await shot(pg,'basic3','잠들기 예약을 누르면, 끝날 때 소리가 서서히 줄어들며 멈춥니다.', D.get_by_role('button', name='잠들기 예약'))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)
    # 내 목록
    await tab(pg,'내 목록').click(); await pg.wait_for_timeout(400)
    await shot(pg,'basic4','내 목록 탭에서 새 목록을 누릅니다.', pg.get_by_role('button', name='새 목록'))
    await pg.get_by_role('button', name='새 목록').click(); await pg.wait_for_timeout(400)
    await pg.locator('[role=dialog] input').first.fill('주일 예배 찬양')
    await shot(pg,'basic4','이름을 적고 만들기를 누릅니다.', pg.get_by_role('button', name='만들기'))
    await pg.get_by_role('button', name='만들기').click(); await pg.wait_for_timeout(700)
    add=pg.get_by_role('button', name='곡 추가')
    await shot(pg,'basic4','곡 추가를 눌러 곡을 담습니다.', add)
    await add.click(); await pg.wait_for_timeout(600)
    D=pg.get_by_role('dialog').last
    put=D.get_by_role('button', name=re.compile('담기$'))
    for k in (1,2,3,4):
        await put.nth(1).click(); await pg.wait_for_timeout(250)
    await shot(pg,'basic4','담을 곡마다 담기를 누르고, 다 담았어요를 누릅니다.', D.get_by_role('button', name='다 담았어요'))
    await D.get_by_role('button', name='다 담았어요').click(); await pg.wait_for_timeout(600)
    await shot(pg,'basic4','처음부터 듣기를 누르면, 담은 순서대로 나옵니다. 화살표로 순서를 바꿉니다.', pg.get_by_role('button', name='처음부터 듣기'))
    await pg.screenshot(path=SHOTS+'_dbg_list.jpg', type='jpeg', full_page=True)
    print('LIST', await pg.evaluate("[...document.querySelectorAll('[role=dialog] button')].filter(b=>b.offsetParent).map(b=>(b.getAttribute('aria-label')||b.textContent.trim()).slice(0,20))"))
    cue=pg.locator('[role=dialog] button', has_text='큐 모드').first
    await shot(pg,'cue1','목록을 열고 큐 모드를 누릅니다. 행사와 예배를 진행할 때 씁니다.', await opt(cue))
    await cue.click(); await pg.wait_for_timeout(900)
    ok=pg.get_by_role('button', name='알겠어요')
    for _ in range(3):
        if await ok.count(): await ok.last.click(); await pg.wait_for_timeout(400)
    D=pg.get_by_role('dialog').last
    print('CUE', await pg.evaluate("[...document.querySelectorAll('[role=dialog] button')].filter(b=>b.offsetParent).map(b=>(b.getAttribute('aria-label')||b.textContent.trim()).slice(0,20))"))
    nx=D.get_by_role('button', name=re.compile('^다음')).first
    await shot(pg,'cue1','큐 모드에서는, 다음을 누를 때만 곡이 나옵니다.', nx)
    await nx.click(); await pg.wait_for_timeout(1500)
    await shot(pg,'cue1','곡이 끝나면 멈추고 기다립니다. 다음에 나올 곡이 아래에 보입니다.', '.cue-next' if await pg.locator('.cue-next').count() else None)
    await shot(pg,'cue1','급할 때는 모두 멈춤을 누릅니다.', D.get_by_role('button', name=re.compile('^모두 멈춤')).first)
    how=D.get_by_role('button', name=re.compile('진행 방식$')).nth(1)
    await shot(pg,'cue1','곡 옆의 점 세 개를 누르면, 곡마다 진행 방식을 바꿉니다.', how)
    await how.click(); await pg.wait_for_timeout(600)
    await shot(pg,'cue1','끝나면 멈출지, 다음 곡을 이어서 낼지 고릅니다. 소리를 서서히 키우고 줄일 수도 있습니다.')
    await pg.get_by_role('button', name='다 됐어요').click(); await pg.wait_for_timeout(400)
    await shot(pg,'cue1','잠그기를 누르면 다음과 모두 멈춤만 눌립니다. 실수로 다른 곳을 눌러도 안전합니다.', D.get_by_role('button', name=re.compile('잠그기')).first)
    await ctx.close()

async def rest(b):
    ctx,pg=await ready(b)
    await tab(pg,'쉼').click(); await pg.wait_for_timeout(500)
    await shot(pg,'rest1','쉼 탭에는 오늘의 한 구절이 있습니다.')
    sv=pg.get_by_role('button', name='말씀 천천히 보기')
    await shot(pg,'rest1','말씀 천천히 보기를 누르면, 말씀을 크게 한 구절씩 봅니다.', sv)
    await sv.click(); await pg.wait_for_timeout(1200)
    await shot(pg,'rest1','앞 말씀, 다음 말씀으로 넘기며 천천히 읽습니다.')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500)
    await shot(pg,'rest1','지금 내 마음에 맞는 말씀을 고르거나, 음악과 함께 묵상할 수도 있습니다.', pg.get_by_role('button', name='지금 내 마음에 맞는 말씀'))
    hy=pg.locator('button', has_text='찬송가 반주').first
    await shot(pg,'rest2','쉼 탭에서 찬송가 반주를 누릅니다. 피아노 반주 서른여섯 곡이 들어 있습니다.', hy)
    await hy.click(); await pg.wait_for_timeout(900)
    D=pg.get_by_role('dialog').last
    await shot(pg,'rest2','찬양, 교회, 성탄처럼 갈래를 골라 곡을 찾습니다.')
    await D.locator('button', has_text='만복의 근원').first.click(); await pg.wait_for_timeout(900)
    await shot(pg,'rest2','조와 빠르기, 절 수를 정하고 연주합니다. 가사 없이 곡조만 나옵니다.')
    print('HYMN', await pg.evaluate("[...document.querySelectorAll('[role=dialog] button,[role=dialog] [role=radio]')].filter(b=>b.offsetParent).map(b=>(b.getAttribute('aria-label')||b.textContent.trim()).slice(0,20)).slice(-16)"))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)
    await tab(pg,'설정').click(); await pg.wait_for_timeout(500)
    sw=pg.locator('[aria-labelledby=easy-l]')
    await shot(pg,'easy1','설정에서 쉬운 화면을 켭니다.', sw.locator('xpath=..'))
    await sw.click(); await pg.wait_for_timeout(900)
    await shot(pg,'easy1','글자와 버튼이 커지고, 꼭 필요한 것만 남습니다. 어르신도 편하게 씁니다.')
    await shot(pg,'easy1','보통 화면으로를 누르면 원래 화면으로 돌아옵니다.', pg.get_by_role('button', name='보통 화면으로'))
    await ctx.close()

async def intro(b):
    ctx,pg=await ready(b)
    await tab(pg,'지금').click(); await pg.wait_for_timeout(2500)
    await shot(pg,'intro','온음은 광고도, 구독도, 가입도 없는 무료 음악 플레이어입니다.')
    await tab(pg,'음악').click(); await pg.wait_for_timeout(400)
    await shot(pg,'intro','내 휴대폰에 있는 음악을, 인터넷 없이 그대로 듣습니다. 초성만 적어도 곡을 찾습니다.')
    await tab(pg,'지금').click(); await pg.wait_for_timeout(400)
    await pg.get_by_role('button', name=re.compile('^반복')).click(); await pg.wait_for_timeout(500)
    await shot(pg,'intro','한 곡을 한 시간 동안, 또는 한 부분만. 반복을 원하는 대로 정합니다.')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(400)
    await pg.locator('.kara-open').click(); await pg.wait_for_timeout(1200)
    await shot(pg,'intro','노래연습에서는 가수 목소리를 줄이고, 키를 맞춰 부르고, 녹음합니다. 에이아이가 휴대폰 안에서 반주를 만들어 줍니다.')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500)
    cl=pg.get_by_role('button', name='닫기')
    if await cl.count(): await cl.last.click(); await pg.wait_for_timeout(400)
    await tab(pg,'쉼').click(); await pg.locator('button', has_text='카드').first.click(); await pg.wait_for_timeout(300)
    await pg.get_by_role('button', name='새 카드 만들기').click(); await pg.wait_for_timeout(300)
    await pg.get_by_role('radio', name='감사').click(); await pg.locator('#ch-n').fill('어머니, 고맙습니다'); await pg.locator('#ch-f').fill('아들 정근 드림')
    pw=pg.locator('input[type=password]'); await pw.nth(0).fill('1234'); await pw.nth(1).fill('1234')
    await pg.get_by_role('button', name='카드 만들기').click(); await pg.wait_for_timeout(1500)
    await shot(pg,'intro','선물, 커플, 감사 카드를 만들어, 큐알이나 링크로 마음을 전합니다.')
    for _ in range(3):
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    await tab(pg,'내 목록').click(); await pg.wait_for_timeout(300)
    await pg.get_by_role('button', name='새 목록').click(); await pg.wait_for_timeout(300)
    await pg.locator('[role=dialog] input').first.fill('주일 예배 찬양'); await pg.get_by_role('button', name='만들기').click(); await pg.wait_for_timeout(600)
    await pg.get_by_role('button', name='곡 추가').click(); await pg.wait_for_timeout(500)
    D=pg.get_by_role('dialog').last; put=D.get_by_role('button', name=re.compile('담기$'))
    for k in range(4): await put.nth(1).click(); await pg.wait_for_timeout(200)
    await D.get_by_role('button', name='다 담았어요').click(); await pg.wait_for_timeout(500)
    await pg.locator('[role=dialog] button', has_text='큐 모드').first.click(); await pg.wait_for_timeout(900)
    ok=pg.get_by_role('button', name='알겠어요')
    for _ in range(3):
        if await ok.count(): await ok.last.click(); await pg.wait_for_timeout(400)
    await shot(pg,'intro','큐 모드는 예배와 행사 진행을 돕습니다. 누를 때만 다음 곡이 나옵니다.')
    for _ in range(3):
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    await tab(pg,'쉼').click(); await pg.wait_for_timeout(500)
    await pg.evaluate("document.querySelector('.page.on, main')?.scrollTo?.(0,0); window.scrollTo(0,0)")
    await shot(pg,'intro','쉼에서는 오늘의 말씀과 찬송가 반주를 만납니다.')
    await tab(pg,'설정').click(); await pg.wait_for_timeout(400)
    await pg.locator('[aria-labelledby=easy-l]').click(); await pg.wait_for_timeout(900)
    await shot(pg,'intro','쉬운 화면을 켜면 글자와 버튼이 커져서, 어르신도 편하게 씁니다.')
    await pg.get_by_role('button', name='보통 화면으로').click(); await pg.wait_for_timeout(600)
    await tab(pg,'지금').click(); await pg.wait_for_timeout(1500)
    await shot(pg,'intro','온음. 누구나 무료로 씁니다. 자세한 사용법은 아래 영상에서 하나씩 보세요.')
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
        for f in sys.argv[1:]: await globals()[f](b)
        await b.close()
    json.dump(STEPS, open('/tmp/film/steps-'+'-'.join(sys.argv[1:])+'.json','w'), ensure_ascii=False, indent=1)
asyncio.run(main())
