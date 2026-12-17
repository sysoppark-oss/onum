// 카드: 교회 이름(「맑은물속교회에서 드리는 온음」)·선물·축하·커플(「강빛 ♥ 주빛」)
// 보기(네이버에서 교회 보기·QR 나누기) · 만들기 · 고치기(처음 만든 분의 비밀번호) · 받은 카드 넣기
import { useCallback, useEffect, useRef, useState } from 'react'
import { load, save } from '../lib/store'
import { GLYPHS, GlyphChip, type Glyph } from '../lib/glyph'
import QRCode from 'qrcode'
import { Share } from '@capacitor/share'
import { ARTS, ART_LAYOUT, CardArt, type Art } from '../lib/cardart'
import { addCard, dateText, josa, artOf, type Tpl, answer, appLink, bad, cardKey, code, create, edit, joint, kindOf, LIMIT, lineOf, link, markMine, naverUrl, pickCard, removeCard, unlock, useCards, type Entry, useChurch, useIncoming, type CardInput, type Church, type Kind } from '../lib/church'
import { isNative, openWeb } from '../lib/native'
import { tx } from '../lib/i18n'
import { Icon, Sheet } from './common'
import { Page } from './Sheets'
import { CARD_CLIPS, HelpClips } from './HelpClips'



type Face = Pick<Church, 'name' | 'line' | 'kind' | 'q' | 'tpl' | 'from' | 'd' | 'plate'>
/** 명판 윗줄 글: 문구 틀이 있으면 받는 분 이름으로 완성하고, 없으면 이름+이어지는 말 */
export function topText(c: Face): string {
  if (c.tpl === 'of') return tx("{0}의 온음 플레이어", c.name)
  if (c.tpl === 'only') return josa(c.name) === '을' ? tx("오직 {0}을 위한 온음 플레이어", c.name) : tx("오직 {0}를 위한 온음 플레이어", c.name)
  const kind = c.kind ?? 'church'
  const line = c.line ?? (kind === 'church' ? '에서 드리는 온음' : '')
  return (kind === 'couple' ? `${c.name} ♥ ${c.q ?? ''} ${line}` : c.name + joint(line) + line).trim()
}
/** 아랫줄 글: 새긴 날과 보내는 분. 보내는 분은 적은 그대로 보인다(「드림」을 붙이지 않는다) */
export const bottomText = (c: Face) => [dateText(c.d), c.from ?? ''].filter(Boolean).join(' ')

/** 카드 겉모습: 검은 바탕에 금빛 선 그림, 그 위에 이름. bar = 지금 화면 맨 위 작은 띠, big = 카드·첫 화면 */
export function Plate({ c, size = 'big' }: { c: Face; size?: 'bar' | 'big' }) {
  const bottom = bottomText(c)
  const art = artOf(c)
  return (
    <span className={`acard ac-${size} al-${ART_LAYOUT[art]}`}>
      <CardArt id={art} thumb={size === 'bar'} />
      <span className="ac-t">
        <b>{topText(c)}</b>
        {bottom && <span className="ac-b">{bottom}</span>}
      </span>
    </span>
  )
}

/** 이름 서명(목록 한 줄) */
export function CardMark({ c, size = 'big' }: { c: Face; size?: 'bar' | 'big' | 'row' }) {
  if (c.tpl) return <span className={'cm cm-' + size}><span className="cm-names"><b>{topText(c)}</b></span></span>
  const kind = c.kind ?? 'church'
  const line = c.line ?? (kind === 'church' ? '에서 드리는 온음' : '')
  const partner = kind === 'couple' ? c.q ?? '' : ''
  return (
    <span className={'cm cm-' + size + (kind === 'couple' ? ' couple' : line && !joint(line) ? ' glued' : '')}>
      <span className="cm-names">
        <b>{c.name}</b>
        {kind === 'couple' && <><span className="cm-heart" role="img" aria-label={tx("와")}><Icon n="heart" s={size === 'big' ? 22 : 16} w={2.4} /></span><b>{partner}</b></>}
      </span>
      {line && <span className="cm-line">{kind === 'couple' ? '' : joint(line)}{line}</span>}
    </span>
  )
}

const KIND_LAB: Record<Kind, string> = { church: "우리 교회", gift: "선물·감사", couple: "우리 둘" }

type View = { m: 'home' } | { m: 'card'; k: string } | { m: 'make'; seed?: Church } | { m: 'unlock'; k: string } | { m: 'edit'; k: string; sk: Uint8Array }

/** 카드 관리: 지금 쓰는 카드 · 보낸 카드(내가 만든) · 받은 카드. start='current'면 지금 쓰는 카드부터 */
export function ChurchPage({ onClose, start }: { onClose: () => void; start?: 'current' }) {
  const st = useCards()
  const [v, setV] = useState<View>(() => (start === 'current' && st.on ? { m: 'card', k: st.on } : { m: 'home' }))
  // 화면이 바뀌면 맨 위부터 보이게
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // 스크롤하는 쪽이 .lb이든 .layer이든 맨 위로
    for (let el = top.current?.parentElement; el; el = el.parentElement) { el.scrollTop = 0; if (el.classList.contains('layer')) break }
  }, [v.m])
  const find = (k: string) => st.list.find((e) => cardKey(e.c) === k)
  const home = () => setV({ m: 'home' })
  const e = v.m !== 'home' && v.m !== 'make' ? find(v.k) : undefined
  if (v.m !== 'home' && v.m !== 'make' && !e) return <Page label={tx("카드")} onClose={onClose}><CardHome onOpen={(k) => setV({ m: 'card', k })} onMake={() => setV({ m: 'make' })} /></Page>
  const title = v.m === 'home' ? tx("카드") : v.m === 'card' ? tx("카드 보기") : v.m === 'make' ? tx("카드 만들기") : tx("카드 고치기")
  return (
    <Page label={title} onClose={v.m === 'home' || (start === 'current' && v.m === 'card') ? onClose : home}>
      <div ref={top} />
      {v.m === 'home' && <CardHome onOpen={(k) => setV({ m: 'card', k })} onMake={() => setV({ m: 'make' })} />}
      {v.m === 'card' && e && <ChurchView e={e} on={st.on === v.k} onEdit={() => setV({ m: 'unlock', k: v.k })} onList={home} onCopy={() => setV({ m: 'make', seed: e.c })} />}
      {v.m === 'make' && <ChurchForm seed={v.seed} onDone={async (x, pw) => { const c = await create(x, pw!); addCard(c, true, true); setV({ m: 'card', k: cardKey(c) }) }} />}
      {v.m === 'unlock' && e && <Unlock c={e.c} onOk={(sk) => { markMine(v.k); setV({ m: 'edit', k: v.k, sk }) }} />}
      {v.m === 'edit' && e && <ChurchForm init={e.c} onDone={async (x) => { const c = edit(e.c, x, v.sk); addCard(c, true, st.on === v.k); setV({ m: 'card', k: cardKey(c) }) }} />}
    </Page>
  )
}

/** 카드 목록 */
function CardHome({ onOpen, onMake }: { onOpen: (k: string) => void; onMake: () => void }) {
  const st = useCards()
  const cur = st.list.find((e) => cardKey(e.c) === st.on)
  const mine = st.list.filter((e) => e.mine), got = st.list.filter((e) => !e.mine)
  // 사용법: 처음 열 때 한 번 저절로(Page와 같은 렌더에 열면 눌리지 않아 조금 뒤에)
  const [help, setHelp] = useState(false)
  useEffect(() => { if (!load('cardHelp', false)) { const h = window.setTimeout(() => setHelp(true), 60); return () => window.clearTimeout(h) } }, [])
  const closeHelp = useCallback(() => { setHelp(false); save('cardHelp', true) }, [])
  const row = (e: Entry) => {
    const k = cardKey(e.c), on = k === st.on
    return (
      <li key={k}>
        <button className="lrow chrow" onClick={() => onOpen(k)}>
          <span className="x">
            <span className="x1"><CardMark c={{ ...e.c, line: lineOf(e.c) }} size="row" /></span>
            <span className="x2">{tx(KIND_LAB[kindOf(e.c)])}{on && <b className="chrow-on"> · {tx("지금 쓰는 중")}</b>}</span>
          </span>
          <Icon n="chev" s={20} />
        </button>
      </li>
    )
  }
  return (
    <div className="chm">
      <div className="cue-subrow chm-top">
        <span className="cue-sub">{tx("화면 맨 위에 선물·커플·감사 카드를 띄워요")}</span>
        <button className="textlink" onClick={() => setHelp(true)}>{tx("사용법")}</button>
      </div>
      <h2 className="sub">{tx("지금 쓰는 카드")}</h2>
      {cur
        ? <button className="chbtn" onClick={() => onOpen(cardKey(cur.c))} aria-label={tx("카드 열기: {0}", cur.c.name)}><ChurchCard c={cur.c} /></button>
        : <p className="chm-empty">{tx("지금 쓰는 카드가 없어요. 아래 목록에서 골라 쓰거나 새로 만들 수 있어요.")}</p>}

      <h2 className="sub">{tx("받은 카드")} <span className="num chm-n">{got.length}</span></h2>
      <p className="chm-note">{tx("받은 카드는 다른 카드를 쓰거나 새로 만들어도 지우지 않는 한 여기 그대로 남아 있어요.")}</p>
      {got.length ? <ul className="pl">{got.map(row)}</ul> : <p className="chm-empty">{tx("아직 받은 카드가 없어요.")}</p>}

      <h2 className="sub">{tx("보낸 카드")} <span className="num chm-n">{mine.length}</span></h2>
      <p className="chm-note">{tx("내가 만든 카드예요. 눌러서 QR·링크로 보내요.")}</p>
      {mine.length ? <ul className="pl">{mine.map(row)}</ul> : <p className="chm-empty">{tx("아직 만든 카드가 없어요.")}</p>}
      <button className="go chm-make" onClick={onMake}><Icon n="plus" s={20} />{tx("새 카드 만들기")}</button>
      {help && <CardHelp onClose={closeHelp} />}
    </div>
  )
}

const CARD_HELP: [string, string][] = [
  ["카드가 뭐예요", "받는 분의 온음 화면 맨 위에 이름을 붙여 주는 카드예요. 적은 이름과 말이 그대로 보여요. 선물·커플·감사의 마음을 담을 수 있어요."],
  ["만들기", "「새 카드 만들기」에서 종류를 고르고 받는 분과 보내는 분을 적어요. 카드 그림과 떠오르는 모양도 골라요."],
  ["비밀번호", "만들 때 정한 비밀번호가 있어야 나중에 고칠 수 있어요. 잊으면 아무도 고칠 수 없으니 꼭 적어 두세요."],
  ["보내기", "보낸 카드에서 카드를 열고 QR을 보여 주거나 「링크 보내기」를 눌러요. 휴대폰 카메라로 QR을 찍어도 열려요."],
  ["받기", "받은 링크나 QR을 열면 「지금 쓰기」나 「받은 카드에 담아 두기」를 골라요. 보낸 분을 아실 때만 넣어 주세요."],
  ["바꿔 쓰기", "목록에서 카드를 눌러 「이 카드 쓰기」를 눌러요. 쓰던 카드는 목록에 그대로 남아요. 「쓰지 않기」를 누르면 맨 위가 비어요."],
  ["고치기", "내가 만든 카드를 열고 「카드 고치기」 › 비밀번호. 고친 뒤 새 QR이나 링크를 다시 보내야 받은 분 카드도 바뀌어요."],
  ["확인 번호", "같은 카드는 확인 번호가 같아요. 받은 카드가 진짜 우리 교회 카드인지 만든 분과 번호를 맞춰 보세요."],
  ["빼기", "카드를 열고 「목록에서 빼기」를 눌러요. 다시 넣으려면 링크를 또 받아야 해요."],
  ["넣을 수 없는 것", "전화번호·인터넷 주소·메신저는 카드에 넣을 수 없어요."],
]
function CardHelp({ onClose }: { onClose: () => void }) {
  return (
    <Sheet label={tx("카드 사용법")} onClose={onClose} tall>
      <h2 className="q">{tx("카드 사용법")}</h2>
      <HelpClips clips={CARD_CLIPS} />
      <ol className="cue-help">
        {CARD_HELP.map(([h, d]) => <li key={h}><b>{tx(h)}</b><span>{tx(d)}</span></li>)}
      </ol>
      <button className="go" onClick={onClose}>{tx("알겠어요")}</button>
    </Sheet>
  )
}

/** 카드 겉모습: 명판 */
export function ChurchCard({ c, foot }: { c: Church; foot?: React.ReactNode }) {
  const kind = kindOf(c)
  return (
    <div className={'chc ' + kind}>
      <p className="chc-k">{tx(KIND_LAB[kind])}</p>
      <Plate c={{ ...c, line: lineOf(c) }} />
      {foot}
    </div>
  )
}

function ChurchView({ e, on, onEdit, onList, onCopy }: { e: Entry; on: boolean; onEdit: () => void; onList: () => void; onCopy: () => void }) {
  const c = e.c
  const [qr, setQr] = useState('')
  const [sent, setSent] = useState('')
  const [sure, setSure] = useState(false)
  const url = link(c)
  const kind = kindOf(c)
  const k = cardKey(c)
  useEffect(() => {
    QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 0, color: { dark: '#111111', light: '#ffffff' } }).then(setQr).catch(() => setQr(''))
  }, [url])
  const words = topText({ ...c, line: lineOf(c) })
  const share = async () => {
    const text = tx("「{0}」 — 무료 음악 앱 「온음」에 담았어요. 누르면 열려요.", words) + '\n' + url
    try {
      if (isNative) await Share.share({ title: words, text })
      else if (navigator.share) await navigator.share({ title: words, text })
      else { await navigator.clipboard.writeText(text); setSent(tx("링크를 복사했어요")) }
    } catch { /* 닫음 */ }
  }
  const android = !isNative && /Android/i.test(navigator.userAgent)
  return (
    <div className="chv">
      <ChurchCard c={c} />
      {on
        ? <div className="chv-on"><p><Icon n="check" s={18} />{tx("지금 쓰는 카드예요")}</p><button className="pillbtn small" onClick={() => pickCard(null)}>{tx("쓰지 않기")}</button></div>
        : <button className="go" onClick={() => pickCard(k)}>{tx("이 카드 쓰기")}</button>}
      {!on && <p className="chv-note">{tx("다른 카드로 바꿔도 지금 카드는 목록에 그대로 남아요.")}</p>}
      {kind === 'church' && <NaverBtn c={c} />}

      <h2 className="sub">{kind === 'church' ? tx("성도들에게 나누기") : tx("QR·링크로 보내기")}</h2>
      <figure className="chq">
        <div className="chq-box" role="img" aria-label={tx("카드 QR 코드")} dangerouslySetInnerHTML={{ __html: qr }} />
        <figcaption>{tx("휴대폰 카메라로 찍으면 이 카드가 열려요")}</figcaption>
      </figure>
      <button className="ghost" onClick={share}><Icon n="share" s={20} />{tx("링크 보내기")}</button>
      {sent && <p className="chv-note" role="status">{sent}</p>}
      {android && <a className="ghost" href={`intent://c/${appLink(c).slice(9)}#Intent;scheme=onum;end`}>{tx("휴대폰 앱에 넣기")}</a>}

      <div className="chv-foot">
        <p className="chv-code">{tx("확인 번호")} <span className="num">{code(c)}</span></p>
        <p className="chv-note">{e.mine ? tx("내가 만든 카드예요. 고치려면 만들 때 정한 비밀번호가 있어야 해요.") : tx("받은 카드예요. 같은 카드는 확인 번호가 같아요.")}</p>
        <div className="chv-fa">
          <button className="textbtn plain" onClick={onEdit}>{e.mine ? tx("카드 고치기") : tx("내가 만든 카드라면 고치기")}</button>
          {sure
            ? <button className="textbtn" onClick={() => { removeCard(k); onList() }}>{tx("정말 빼기")}</button>
            : <button className="textbtn plain" onClick={() => setSure(true)}>{tx("목록에서 빼기")}</button>}
        </div>
        {sure && !e.mine && <p className="chv-note">{tx("빼면 다시 넣을 때 링크를 또 받아야 해요.")}</p>}
        <button className="ghost" onClick={onCopy}>{tx("이 내용으로 새 카드 만들기")}</button>
        <p className="chv-note">{tx("비밀번호를 잊었을 때 써요. 같은 내용의 새 카드를 새 비밀번호로 만들어요. 예전 카드는 그대로 남고, 새 카드는 확인 번호가 달라요.")}</p>
      </div>
    </div>
  )
}

// 고르는 모양: 선물은 문구 틀(받는 분 이름만 넣으면 완성), 나머지는 이름+이어지는 말(고쳐 쓸 수 있음)
// 적은 이름과 말이 그대로 보인다(「온음 플레이어」「드림」을 저절로 붙이지 않는다). 교회 카드는 새로 만드는 목록에는 없고, 예전에 만든 것을 고칠 때만 나온다.
// 예전에 문구 틀(tpl)로 만든 카드는 고칠 때 종류를 다시 고르기 전까지 그 문구를 그대로 둔다.
type Preset = { id: string; label: string; kind: Kind; tpl?: Tpl; name: string; line: string; q?: string; g: Glyph; art: Art }
const PRESETS: Preset[] = [
  { id: 'gift', label: "선물", kind: 'gift', name: "예) 김은혜 님께", line: '', g: 'heart', art: 'star' },
  { id: 'couple', label: "커플", kind: 'couple', name: "예) 강빛", line: '', q: "예) 주빛", g: 'heart', art: 'cana' },
  { id: 'thanks', label: "감사", kind: 'gift', name: "예) 어머니, 고맙습니다", line: '', g: 'petal', art: 'loaves' },
]
const CHURCH_PRESET: Preset = { id: 'church', label: "교회", kind: 'church', name: "예) 맑은물속교회", line: "에서 드리는 온음", q: "예) 맑은물속교회 평창", g: 'note', art: 'light' }
const ALL_PRESETS = [...PRESETS, CHURCH_PRESET]
const presetOf = (c?: Church): Preset => {
  if (!c) return PRESETS[0]
  const k = kindOf(c)
  return ALL_PRESETS.find((p) => p.kind === k)!
}
const sample = (s?: string) => (s ? tx(s).replace(/^예\)\s*|^e\.g\.\s*|^例\)\s*/, '') : '')

/** init = 고치기(비밀번호를 이미 확인함), seed = 이 내용을 채워 새로 만들기(새 비밀번호) */
function ChurchForm({ init, seed, onDone }: { init?: Church; seed?: Church; onDone: (v: CardInput, pw?: string) => Promise<void> }) {
  const src = init ?? seed
  const [pre, setPre] = useState<Preset>(presetOf(src))
  const [v, setV] = useState<CardInput>({ kind: src ? kindOf(src) : PRESETS[0].kind, tpl: src ? src.tpl : undefined, name: src?.name ?? '', line: src ? lineOf(src) : '', q: src?.q ?? '', g: src?.g ?? presetOf(src).g,
    from: src?.from ?? '', date: src ? !!src.d : false, plate: src ? artOf(src) : PRESETS[0].art })
  const gTouched = useRef(!!src?.g)
  const artTouched = useRef(!!src)
  const kinds = src && kindOf(src) === 'church' ? ALL_PRESETS : PRESETS
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState('')
  const [err, setErr] = useState<'' | 'name' | 'q' | 'lure' | 'pw' | 'pw2'>('')
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLInputElement>(null)
  const pick = (p: Preset) => {
    // 이어지는 말을 손대지 않았으면 새 종류의 말로 바꾼다
    const touched = v.line.trim() && !ALL_PRESETS.some((x) => x.line && tx(x.line) === v.line)
    setPre(p)
    setV({ ...v, kind: p.kind, tpl: p.tpl, line: touched ? v.line : p.line ? tx(p.line) : '', q: p.kind === v.kind ? v.q : '', g: gTouched.current ? v.g : p.g, plate: artTouched.current ? v.plate : p.art })
    setErr('')
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!v.name.trim()) { setErr('name'); first.current?.focus(); return }
    if (v.kind === 'couple' && !v.q.trim()) { setErr('q'); return }
    if ([v.name, v.line, v.q, v.from ?? ''].some(bad)) { setErr('lure'); return }
    if (!init) {
      if (pw.length < 4) { setErr('pw'); return }
      if (pw !== pw2) { setErr('pw2'); return }
    }
    setBusy(true)
    try { await onDone(v, pw) } finally { setBusy(false) }
  }
  const f = (k: keyof CardInput) => (e: React.ChangeEvent<HTMLInputElement>) => { setV({ ...v, [k]: e.target.value }); setErr('') }
  const nameLabel = v.kind === 'church' ? tx("교회 이름") : v.kind === 'couple' ? tx("내 이름") : v.tpl || pre.id === 'gift' ? tx("받는 분") : pre.id === 'thanks' ? tx("감사의 말") : tx("크게 보일 이름")
  const today = (() => { const n = new Date(); return `${n.getFullYear()}${String(n.getMonth() + 1).padStart(2, '0')}${String(n.getDate()).padStart(2, '0')}` })()
  return (
    <form className="form chf" onSubmit={submit} noValidate>
      {!init && <p className="chf-lead">{tx("받는 분의 온음 화면 맨 위에 이 카드가 늘 붙어 있어요. 만든 카드는 QR이나 링크로 보낼 수 있어요.")}</p>}

      <div className="chf-kinds" role="radiogroup" aria-label={tx("카드 종류")}>
        {kinds.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={pre.id === p.id} className={pre.id === p.id ? 'on' : undefined} onClick={() => pick(p)}>
            {p.kind === 'couple' && <Icon n="heart" s={16} w={2.4} />}{tx(p.label)}
          </button>
        ))}
      </div>

      <div className="chf-prev" aria-hidden="true">
        <span className="chf-prev-k">{tx("이렇게 보여요")}</span>
        <Plate c={{ kind: v.kind, tpl: v.tpl, name: v.name.trim() || sample(pre.name), line: v.line, q: v.q.trim() || sample(pre.q), from: v.kind === 'gift' ? v.from?.trim() || undefined : undefined, d: v.kind === 'gift' && v.date ? init?.d || today : undefined, plate: v.plate }} />
      </div>

      <label className="flabel" htmlFor="ch-n">{nameLabel}</label>
      <input id="ch-n" ref={first} className="field" value={v.name} maxLength={LIMIT.name} autoComplete="off" enterKeyHint="next"
        placeholder={tx(pre.name)} aria-invalid={err === 'name'} onChange={f('name')} />
      {err === 'name' && <p className="ferr" role="alert">{tx("이름을 적어 주세요.")}</p>}

      {v.kind === 'couple' && <>
        <label className="flabel" htmlFor="ch-q">{tx("짝 이름")}</label>
        <input id="ch-q" className="field" value={v.q} maxLength={LIMIT.name} autoComplete="off" enterKeyHint="next" placeholder={tx(pre.q!)} aria-invalid={err === 'q'} onChange={f('q')} />
        {err === 'q' && <p className="ferr" role="alert">{tx("짝 이름을 적어 주세요.")}</p>}
      </>}

      {!v.tpl && <>
        <label className="flabel" htmlFor="ch-l">{tx("이어지는 말")} {v.kind !== 'church' && <span className="opt-l">{tx("(없어도 돼요)")}</span>}</label>
        <input id="ch-l" className="field" value={v.line} maxLength={LIMIT.line} autoComplete="off" enterKeyHint="next" onChange={f('line')} />
      </>}

      {v.kind === 'gift' && <>
        <label className="flabel" htmlFor="ch-f">{tx("보내는 분")} <span className="opt-l">{tx("(아랫줄에 적은 그대로)")}</span></label>
        <input id="ch-f" className="field" value={v.from ?? ''} maxLength={LIMIT.from} autoComplete="off" enterKeyHint="next" placeholder={tx("예) 박정근 드림")} onChange={f('from')} />
        <div className="lrow chf-date">
          <span className="x"><span className="x1" id="ch-d">{tx("새긴 날 넣기")}</span><span className="x2">{tx("카드를 만든 날이 아랫줄에 새겨져요")}</span></span>
          <button type="button" className="sw" role="switch" aria-checked={!!v.date} aria-labelledby="ch-d" onClick={() => setV({ ...v, date: !v.date })} />
        </div>
      </>}

      <span className="flabel" id="ch-p">{tx("카드 그림")}</span>
      <div className="artpick" role="radiogroup" aria-labelledby="ch-p">
        {ARTS.map((a) => (
          <button key={a.id} type="button" role="radio" aria-checked={v.plate === a.id} className={v.plate === a.id ? 'on' : undefined} onClick={() => { artTouched.current = true; setV({ ...v, plate: a.id }) }}>
            <span className="acard ac-pick" aria-hidden="true"><CardArt id={a.id} thumb /></span><span>{tx(a.name)}</span>
          </button>
        ))}
      </div>

      {v.kind === 'church' && <>
        <label className="flabel" htmlFor="ch-q">{tx("네이버 검색어")} <span className="opt-l">{tx("(비우면 교회 이름)")}</span></label>
        <input id="ch-q" className="field" value={v.q} maxLength={LIMIT.q} autoComplete="off" enterKeyHint={init ? 'done' : 'next'} placeholder={tx(pre.q!)} onChange={f('q')} />
        <p className="chf-note">{tx("「네이버에서 교회 보기」를 누르면 이 말로 바로 검색해요. 같은 이름의 교회가 많으면 지역을 함께 넣어 주세요.")}</p>
      </>}
      <span className="flabel" id="ch-g">{tx("떠오르는 모양")}</span>
      <div className="glyphpick" role="radiogroup" aria-labelledby="ch-g">
        {GLYPHS.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={v.g === o.id} className={v.g === o.id ? 'on' : undefined} onClick={() => { gTouched.current = true; setV({ ...v, g: o.id }) }}>
            <GlyphChip id={o.id} /><span>{tx(o.name)}</span>
          </button>
        ))}
      </div>
      <p className="chf-note">{tx("카드를 받은 분의 화면에도 이 모양이 소리 따라 떠올라요.")}</p>
      {err === 'lure' && <p className="ferr" role="alert">{tx("전화번호·인터넷 주소·메신저는 넣을 수 없어요.")}</p>}

      {!init && (
        <fieldset className="chf-pw">
          <legend className="flabel">{tx("고칠 때 쓸 비밀번호")}</legend>
          <p className="chf-note">{tx("이 비밀번호를 아는 분만 카드를 고칠 수 있어요. 잊으면 아무도 고칠 수 없으니 꼭 적어 두세요.")}</p>
          <input className="field" type="password" value={pw} autoComplete="new-password" aria-label={tx("비밀번호")} placeholder={tx("비밀번호(4자 이상)")}
            aria-invalid={err === 'pw'} onChange={(e) => { setPw(e.target.value); setErr('') }} />
          {err === 'pw' && <p className="ferr" role="alert">{tx("비밀번호를 4자 이상 적어 주세요.")}</p>}
          <input className="field" type="password" value={pw2} autoComplete="new-password" aria-label={tx("비밀번호 한 번 더")} placeholder={tx("한 번 더")} enterKeyHint="done"
            aria-invalid={err === 'pw2'} onChange={(e) => { setPw2(e.target.value); setErr('') }} />
          {err === 'pw2' && <p className="ferr" role="alert">{tx("두 비밀번호가 달라요.")}</p>}
        </fieldset>
      )}
      <button className="go" type="submit" disabled={busy}>{busy ? tx("만드는 중…") : init ? tx("고친 카드 저장") : tx("카드 만들기")}</button>
      {init && <p className="chf-note">{tx("고친 뒤 새 QR이나 링크를 다시 보내 주세요. 받은 분의 카드가 새것으로 바뀌어요.")}</p>}
    </form>
  )
}

function Unlock({ c, onOk }: { c: Church; onOk: (k: Uint8Array) => void }) {
  const [pw, setPw] = useState('')
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pw) return
    setBusy(true)
    const k = await unlock(c, pw)
    setBusy(false)
    if (k) onOk(k); else setWrong(true)
  }
  return (
    <form className="form chf" onSubmit={submit}>
      <p className="chf-lead">{tx("「{0}」 카드를 처음 만들 때 정한 비밀번호를 넣어 주세요.", c.name)}</p>
      <input className="field" type="password" autoFocus value={pw} autoComplete="current-password" aria-label={tx("비밀번호")} placeholder={tx("비밀번호")}
        aria-invalid={wrong} onChange={(e) => { setPw(e.target.value); setWrong(false) }} />
      {wrong && <p className="ferr" role="alert">{tx("비밀번호가 맞지 않아요.")}</p>}
      <button className="go" type="submit" disabled={busy || !pw}>{busy ? tx("확인하는 중…") : tx("다음")}</button>
    </form>
  )
}

/** 링크·QR로 받은 카드를 넣을지 묻는다 */
export function IncomingSheet() {
  const c = useIncoming()
  const now = useChurch()
  if (!c) return null
  return (
    <Sheet label={tx("카드를 받았어요")} onClose={() => answer('no')}>
      <div className="form">
        <h2 className="q lead">{tx("카드를 받았어요")}</h2>
        <ChurchCard c={c} />
        <p className="chv-code">{tx("확인 번호")} <span className="num">{code(c)}</span></p>
        {now && <p className="chf-note">{tx("지금 쓰는 「{0}」 카드도 받은 카드 목록에 그대로 남아요.", now.name)}</p>}
        <p className="chf-note">{tx("보낸 분을 아실 때만 넣어 주세요.")}</p>
        <button className="go" onClick={() => answer('use')}>{tx("지금 쓰기")}</button>
        <button className="ghost" onClick={() => answer('keep')}>{tx("받은 카드에 담아 두기")}</button>
        <button className="textbtn plain" onClick={() => answer('no')}>{tx("넣지 않기")}</button>
      </div>
    </Sheet>
  )
}

/** 네이버에서 교회 소개·주소·대표 연락처 보기(검색어가 바로 들어간 결과 화면) */
export function NaverBtn({ c }: { c: Church }) {
  return (
    <button className="naver" onClick={() => openWeb(naverUrl(c))}>
      <span className="naver-n" aria-hidden="true">N</span>
      <span className="naver-t"><b>{tx("네이버에서 교회 보기")}</b><span>{tx("교회 소개 · 주소 · 대표 연락처")}</span></span>
      <Icon n="chev" s={18} />
    </button>
  )
}
