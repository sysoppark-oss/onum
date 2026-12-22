// 새 판이 나왔어요: 휴대폰 쪽이 바뀐 판은 내려받기를 브라우저로 연다.
// 앱이 직접 설치하면 Google Play 프로텍트가 「유해한 앱」으로 막아서, 설치는 늘 하던 대로 한다.
// 안드로이드 설치 화면(출처 허용·「앱 설치가 권장되지 않음」 경고)은 앱이 볼 수 없으므로, 단계는 「다음」을 누를 때 넘어간다.
import { useState } from 'react'
import { openDownload } from '../lib/native'
import { BUILD, type Remote } from '../lib/update'
import { tx } from "../lib/i18n";
import { save } from '../lib/store'
import { Sheet } from './common'
import { Page } from './Sheets'

const LAST = 4 // 0~4: 다섯 단계

interface GuideStep { tag: string; title: string; quote?: string; path?: string; body: string; sub?: string }

/** 시험판 설치 다섯 단계. now=true면(st==='ok') 지금 브라우저에 뜬 화면을 보며 하는 말로 바꾼다 */
function guideSteps(now: boolean): GuideStep[] {
  return [
    {
      tag: tx("받기"),
      title: tx("「받기」를 누르면 시험판 페이지가 열려요"),
      body: tx("크롬에서 공식 시험판 페이지(github.com/sysoppark-oss/onum)가 열려요. 페이지에서 onum-test.apk를 누르세요."),
    },
    {
      tag: tx("출처 허용"),
      title: tx("「이 출처의 앱을 설치하도록 허용할까요?」"),
      body: tx("플레이스토어 밖에서 받는 앱이라 처음에 한 번 물어요. 「허용」을 누르세요."),
    },
    {
      tag: tx("경고 화면"),
      quote: tx("「앱 설치가 권장되지 않음」"),
      title: now ? tx("지금 뜨는 화면에서 이렇게 눌러요") : tx("이 말이 뜨면 놀라지 마세요"),
      path: tx("「무시하고 설치」"),
      body: tx("플레이스토어 밖(공식 시험판 페이지)에서 받는 앱이라 갤럭시가 늘 묻는 것이에요. 오른쪽 「설치 안 함」이 아니라 왼쪽 「무시하고 설치」를 누르면 돼요."),
      sub: tx("이 시험판은 맑은물속교회가 공식 페이지(github.com/sysoppark-oss/onum)에서 받은 것만 설치해요. 일부 기기에서는 「유해한 파일일 수도 있습니다」 창이 뜨며, 그때는 「자세히」 → 「무시하고 설치」를 누르세요."),
    },
    {
      tag: tx("설치"),
      title: tx("다 받아지면 알림이나 내려받은 파일을 눌러 설치해요"),
      body: tx("알림을 누르거나 크롬의 내려받기 목록에서 onum-test.apk를 누르세요. 「설치」 버튼이 보이면 누르고, 다 될 때까지 잠깐 기다리면 돼요."),
    },
    {
      tag: tx("열기"),
      title: tx("설치가 끝나면 「열기」를 눌러요"),
      body: tx("새 판이 열려요. 듣던 목록·편집곡·설정은 그대로 남아 있어요."),
    },
  ]
}

/** 설치 5단계: 위에 작은 단계 표시(①②③④⑤), 아래에 지금 단계를 큰 글씨 카드로 */
export function InstallSteps({ step, now }: { step: number; now?: boolean }) {
  const steps = guideSteps(!!now)
  const s = steps[step]
  return (
    <section className="iguide" aria-label={tx("시험판 설치 안내")}>
      <ol className="iguide-dots" aria-label={tx("설치 단계")}>
        {steps.map((x, i) => (
          <li key={x.tag} className={i === step ? 'on' : i < step ? 'done' : undefined} aria-current={i === step ? 'step' : undefined}>
            <span className="num" aria-hidden="true">{i + 1}</span>
            <span className="sr">{x.tag}</span>
          </li>
        ))}
      </ol>
      <div className="iguide-card" aria-live="polite">
        <p className="iguide-tag"><span className="num">{step + 1}</span>{tx(" / {0} · {1}", steps.length, s.tag)}</p>
        {s.quote && <p className="iguide-quote">{s.quote}</p>}
        <h3 className="iguide-h">{s.title}</h3>
        {s.path && <p className="iguide-path">{s.path}</p>}
        <p className="iguide-b">{s.body}</p>
        {s.sub && <p className="iguide-sub">{s.sub}</p>}
      </div>
    </section>
  )
}

export function UpdateSheet({ r, onClose }: { r: Remote; onClose: () => void }) {
  const [st, setSt] = useState<'ready' | 'ok' | 'fail'>('ready')
  const [step, setStep] = useState(0)
  const go = async () => {
    // 개발 서버(?upd=apk)에서는 브라우저를 열 수 없으니 연 것으로 친다
    const opened = r.apk ? await openDownload(r.apk) : false
    if (opened || (import.meta.env.DEV && r.sha === 'dev-apk')) { setSt('ok'); setStep(2) } // 받기를 열면 경고 화면(③)부터
    else { setSt('fail'); setStep(0) }
  }
  const later = () => { save('skipApk', r.sha); onClose() }
  // 내려받기를 연 뒤에는 닫아도 「나중에」로 적어 두지 않는다(설치를 이어서 할 수 있게)
  const close = () => { if (st === 'ok') onClose(); else later() }
  return (
    <Sheet label={tx("새 판이 나왔어요")} onClose={close}>
      <div>
        <h2 className="q">{tx("새 판이 나왔어요 · 시험판 {0}번", r.run)}</h2>
        {st === 'ready' && <p className="say">{tx("이번 판은 휴대폰 쪽도 바뀌어서 새로 설치해야 해요.")}</p>}
        {st === 'ok' && <p className="say" role="status">{tx("내려받기를 열었어요. 아래 단계대로 이어서 설치해 주세요.")}</p>}
        {st === 'fail' && <p className="say" role="alert">{tx("내려받기를 열지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.")}</p>}
      </div>
      <InstallSteps step={step} now={st === 'ok'} />
      {st === 'ready' && <p className="hint">{tx("지금 쓰는 판은 ")}<span className="num">{BUILD.run || '?'}</span>{tx("번이에요. 듣던 목록·편집곡·설정은 그대로 남아요.")}</p>}
      {st === 'ok' && <p className="hint">{tx("브라우저에서 설치를 마친 뒤 앱으로 돌아오면, 이어서 다음 단계를 볼 수 있어요.")}</p>}
      <div className="nb">
        {st === 'ready' && (step === 0
          ? <button className="ghost" onClick={later}>{tx("나중에")}</button>
          : <button className="ghost" onClick={() => setStep(step - 1)}>{tx("이전")}</button>)}
        {st === 'ok' && <button className="ghost" disabled={step <= 1} onClick={() => setStep(step - 1)}>{tx("이전")}</button>}
        {st === 'fail' && <button className="ghost" onClick={later}>{tx("나중에")}</button>}
        {st === 'ready' && (step < LAST
          ? <button className="go" onClick={() => setStep(step + 1)}>{tx("다음")}</button>
          : <button className="go" onClick={go}>{tx("받기")}</button>)}
        {st === 'ok' && (step < LAST
          ? <button className="go" onClick={() => setStep(step + 1)}>{tx("다음")}</button>
          : <button className="go" onClick={onClose}>{tx("닫기")}</button>)}
        {st === 'fail' && <button className="go" onClick={go}>{tx("다시 하기")}</button>}
      </div>
    </Sheet>
  )
}

/** 설정 › 시험판 설치 안내: 설치가 끝난 뒤에도 같은 다섯 단계를 다시 본다 */
export function InstallSheet({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0)
  return (
    <Page label={tx("시험판 설치 안내")} onClose={onClose}>
      <p className="say">{tx("받기부터 열기까지 다섯 단계예요. 한 단계씩 보며 따라 해요.")}</p>
      <InstallSteps step={step} />
      <div className="nb">
        <button className="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>{tx("이전")}</button>
        {step < LAST
          ? <button className="go" onClick={() => setStep(step + 1)}>{tx("다음")}</button>
          : <button className="go" onClick={onClose}>{tx("닫기")}</button>}
      </div>
      <p className="hint">{tx("안드로이드 설치 화면은 앱이 직접 볼 수 없어서, 「다음」을 누를 때마다 다음 단계로 넘어가요.")}</p>
    </Page>
  )
}
