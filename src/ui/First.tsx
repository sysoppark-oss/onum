// 처음 켤 때: 음악 찾기 → 찾은 곡 수와 가져올 폴더
import { rt } from './rich'
import { useEffect, useMemo, useState } from 'react'
import { folderKey, scanFiles, type ScanResult, type Track } from '../lib/library'
import { isNative, onPickProgress, pickFilesOnDevice, pickFolderOnDevice, scanDevice } from '../lib/native'
import { addPicked, loadPicked, pickedKey, pickedToTrack } from '../lib/picked'
import { load, save } from '../lib/store'
import { NAME } from '../lib/verses'
import { shown, useKjv } from '../lib/kjv'
import { classify, loadOverrides } from '../lib/kind'
import { Icon, nf } from './common'
import { LANGS, lang, setLang, tx, type Lang } from "../lib/i18n";
import { appLink, lineOf, link, useChurch } from '../lib/church'
import { Plate } from './Church'
import { getUrl, TEST_APK_URL } from '../lib/channel'

// 마우스를 쓰는 넓은 화면이면 PC로 본다
const APK = getUrl(TEST_APK_URL)
export const isPC = !isNative && window.matchMedia('(pointer: fine) and (min-width: 700px)').matches

function NameLine() {
  const v = shown(NAME, useKjv())
  return <p className="name" lang={v.lang}>{tx("온음 · ")}{v.text} <span>({v.ref})</span></p>
}

/** 폴더마다 곡 수, 고르기. 폴더는 상대 경로(Track.folderPath)로 가르고, 보이는 이름은 끝 폴더 이름 그대로 */
export function FolderList({ tracks, hidden, onToggle }: { tracks: Track[]; hidden: string[]; onToggle: (key: string, name: string) => void }) {
  const folders = useMemo(() => {
    const m = new Map<string, { name: string; path: string; n: number }>()
    for (const t of tracks) {
      const key = folderKey(t)
      const e = m.get(key) ?? { name: t.folder, path: t.folderPath || '', n: 0 }
      e.n++
      m.set(key, e)
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n)
  }, [tracks])
  return (
    <ul className="folders-l">
      {folders.map(([key, f]) => {
        const on = !hidden.includes(key) && !hidden.includes(f.name)
        return (
          <li key={key}>
            <button className={'fl' + (on ? ' on' : '')} role="checkbox" aria-checked={on} onClick={() => onToggle(key, f.name)}>
              <span className="cb" aria-hidden="true">{on && <Icon n="check" s={16} w={2.8} />}</span>
              <span className="fn">
                <span className="fnn">{f.name || tx("이름 없는 폴더")}</span>
                {f.path && f.path !== f.name && <small className="fpath">{f.path}</small>}
              </span>
              <span className="num">{nf.format(f.n)}{tx("곡")}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** 지금까지 「폴더·파일 골라 추가」로 가져온 곡을 스캔 결과에 합친다.
 *  스캔한 곡과 이름·크기가 같은 곡("이름|크기")은 한 번만 남긴다. */
function withPicked(r: ScanResult): ScanResult {
  const ps = loadPicked()
  if (!ps.length) return r
  const have = new Set(r.tracks.map((t) => t.id))
  const seen = new Set<string>()
  const extra: Track[] = []
  for (const p of ps) {
    const key = pickedKey(p)
    if (have.has(key) || seen.has(key)) continue
    seen.add(key)
    extra.push(pickedToTrack(p))
  }
  if (!extra.length) return r
  return { ...r, tracks: [...r.tracks, ...extra].sort((a, b) => a.title.localeCompare(b.title, 'ko')) }
}

function pickedOnly(): ScanResult {
  const seen = new Set<string>()
  const tracks: Track[] = []
  for (const p of loadPicked()) {
    const key = pickedKey(p)
    if (seen.has(key)) continue
    seen.add(key)
    tracks.push(pickedToTrack(p))
  }
  return { tracks, skippedShort: 0, skippedFolder: 0 }
}

export function FirstScreen({ onDone }: { onDone: (r: ScanResult, hidden: string[]) => void }) {
  const [busy, setBusy] = useState<{ done: number; total: number; found?: number } | null>(null)
  const [error, setError] = useState('')
  const [found, setFound] = useState<ScanResult | null>(null)
  const church = useChurch()
  const [hidden, setHidden] = useState<string[]>(() => load('hiddenFolders', []))

  async function findOnDevice(auto = false) {
    setError('')
    setBusy({ done: 0, total: 0 })
    try {
      const r = withPicked(await scanDevice())
      // 이미 한 번 고른 적이 있으면 바로 들어간다
      if (auto && r.tracks.length) { onDone(r, hidden); return }
      setFound(r)
    } catch (e) {
      // 음악 접근을 허용하지 않았어도, 폴더에서 가져온 곡이 있으면 그것만으로 들어간다
      const ps = pickedOnly()
      if (ps.tracks.length) {
        if (auto) { onDone(ps, hidden); return }
        setFound(ps)
      } else {
        setError(String(e).includes('permission') ? tx("음악을 찾으려면 \"음악 및 오디오\" 접근을 허용해 주세요.") : tx("음악을 찾지 못했어요. 다시 눌러 보세요."))
      }
    }
    setBusy(null)
  }

  // 설치형 앱: 휴대폰의 「폴더 고르기」·「파일 고르기」 창으로 곡을 가져온다
  async function importFromPicker(kind: 'folder' | 'files') {
    setError('')
    setBusy({ done: 0, total: 0, found: kind === 'folder' ? 0 : undefined })
    const offProgress = kind === 'folder'
      ? onPickProgress((p) => setBusy((b) => (b ? { ...b, found: p.found } : b)))
      : () => {}
    try {
      const r = kind === 'folder' ? await pickFolderOnDevice() : await pickFilesOnDevice()
      setBusy(null)
      if (r.cancelled) return
      if (r.tooMany) {
        setError(tx("파일은 한 번에 50곡까지 가져올 수 있어요. 곡이 많으면 폴더에서 곡 가져오기를 써 주세요."))
        return
      }
      if (!r.tracks.length) {
        addPicked([], r.tree) // 고른 폴더에 곡이 없으면 폴더 권한을 내려놓는다
        setError(tx("고른 곳에 30초가 넘는 소리 파일이 없어요."))
        return
      }
      // 이미 휴대폰에서 찾은 곡(이름|크기)은 또 담지 않는다
      const have = new Set((found?.tracks ?? []).filter((t) => !t.saf).map((t) => t.id))
      const incoming = r.tracks.filter((p) => !have.has(pickedKey(p)))
      const skipped = r.tracks.length - incoming.length
      addPicked(incoming, r.tree)
      if (incoming.length) {
        setFound((old) => {
          const base = old ?? { tracks: [] as Track[], skippedShort: 0, skippedFolder: 0 }
          const m = new Map(base.tracks.map((t) => [t.id, t]))
          const seen = new Set(base.tracks.filter((t) => !t.saf).map((t) => t.id))
          for (const p of incoming) {
            const key = pickedKey(p)
            if (seen.has(key)) continue
            seen.add(key)
            const t = pickedToTrack(p)
            m.set(t.id, t)
          }
          return { ...base, tracks: [...m.values()].sort((a, b) => a.title.localeCompare(b.title, 'ko')) }
        })
      }
      const notes: string[] = []
      if (skipped > 0) notes.push(tx("이미 있는 곡 {0}곡은 건너뜀", nf.format(skipped)))
      if (r.truncated) notes.push(tx("곡이 너무 많아 처음 2000곡만 가져왔어요."))
      if (notes.length) setError(notes.join(' · '))
    } catch (e) {
      setBusy(null)
      setError(String(e).includes('no_picker') ? tx("이 휴대폰에서는 폴더 고르기 창을 열지 못했어요.") : tx("폴더에서 곡을 가져오지 못했어요. 다시 해 보세요."))
    } finally {
      offProgress()
    }
  }

  // 한 번 허락받은 뒤에는 켤 때마다 저절로 다시 찾는다
  useEffect(() => {
    if (isNative && load('scanned', false)) findOnDevice(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function pick(list: FileList | null) {
    if (!list || !list.length) return
    setBusy({ done: 0, total: list.length })
    const r = await scanFiles([...list], (done, total) => setBusy({ done, total }))
    setBusy(null)
    // 폴더를 더 고르면 앞에 찾은 곡에 더한다
    setFound((old) => {
      if (!old) return r
      const have = new Set(old.tracks.map((t) => t.id))
      return {
        tracks: [...old.tracks, ...r.tracks.filter((t) => !have.has(t.id))].sort((a, b) => a.title.localeCompare(b.title, 'ko')),
        skippedShort: old.skippedShort + r.skippedShort,
        skippedFolder: old.skippedFolder + r.skippedFolder,
      }
    })
  }

  const toggle = (key: string, name: string) => setHidden((h) => {
    const off = h.includes(key) || h.includes(name)
    if (off) return h.filter((x) => x !== key && x !== name)
    return [...h.filter((x) => x !== name), key]
  })
  const kept = useMemo(() => (found ? found.tracks.filter((t) => !hidden.includes(folderKey(t)) && !hidden.includes(t.folder)) : []), [found, hidden])
  const talkN = useMemo(() => classify(kept, loadOverrides()).size, [kept])
  const count = kept.length
  const start = async () => {
    if (!found) return
    save('hiddenFolders', hidden)
    if (isNative) save('scanned', true)
    onDone(found, hidden)
  }
  const pickers = (more: boolean, second = false) => (
    <>
      <label className={more ? 'morefolder pick' : second ? 'ghost pick' : 'go pick'}>
        {more && <Icon n="plus" s={18} />}{more ? tx("다른 폴더 고르기") : tx("음악 폴더 고르기")}
        <input type="file" className="sr" multiple
          // @ts-expect-error 폴더 고르기는 표준 속성이 아님
          webkitdirectory="" onChange={(e) => pick(e.target.files)} />
      </label>
      {!more && (
        <label className="ghost pick">
          {tx("파일 직접 고르기")}<input type="file" className="sr" multiple accept="audio/*,.mp3,.m4a,.flac,.wav,.ogg" onChange={(e) => pick(e.target.files)} />
        </label>
      )}
    </>
  )

  if (busy) {
    return (
      <div className="page first" role="status">
        <Mark />
        <div className="found-big">
          <p className="fb-t">{busy.found != null ? tx("고른 폴더에서 음악을 찾고 있어요") : busy.total ? tx("음악을 정리하고 있어요") : isNative ? tx("휴대폰에서 음악을 찾고 있어요") : tx("음악을 읽고 있어요")}</p>
          {busy.found != null
            ? <p className="fb-s num">{tx("{0}곡 찾는 중", nf.format(busy.found))}</p>
            : busy.total > 0 && <p className="fb-s num">{nf.format(busy.done)} / {nf.format(busy.total)}</p>}
          <div className="prog"><span style={{ width: busy.total ? `${(busy.done / busy.total) * 100}%` : '30%' }} className={busy.total ? '' : 'indet'} /></div>
        </div>
      </div>
    )
  }

  if (found && found.tracks.length) {
    const skipped = found.skippedShort + found.skippedFolder
    return (
      <div className="page first">
        <Mark />
        <div className="found-big">
          <p className="fb-n num">{nf.format(count - talkN)}<span>{tx("곡")}</span></p>
          <h1 className="fb-t">{isNative ? tx("휴대폰에서 음악을 찾았어요") : tx("음악을 찾았어요")}</h1>
          {talkN > 0 && <p className="fb-k num">{tx("강의 {0}개는 따로 모았어요", nf.format(talkN))}</p>}
          <p className="fb-s">{skipped > 0 ? tx("통화 녹음, 음성 메모, 30초보다 짧은 소리 {0}개는 빼 두었어요.", nf.format(skipped)) : tx("통화 녹음, 음성 메모, 30초보다 짧은 소리는 빼 두었어요.")}</p>
          {error && <p className="ferr" role="alert">{error}</p>}
        </div>
        <div className="folders">
          <h2 className="sub">{tx("가져올 폴더")}</h2>
          <FolderList tracks={found.tracks} hidden={hidden} onToggle={toggle} />
          {!isNative && pickers(true)}
          {isNative && (
            <div className="saf-pick">
              <button className="pillbtn" onClick={() => importFromPicker('folder')}><Icon n="folder" s={18} />{tx("폴더에서 더 가져오기")}</button>
              <button className="pillbtn" onClick={() => importFromPicker('files')}><Icon n="note" s={18} />{tx("파일 고르기")}</button>
            </div>
          )}
        </div>
        <div className="first-end">
          <button className="go" disabled={!count} onClick={start}>{tx("듣기 시작")}</button>
          <NameLine />
        </div>
      </div>
    )
  }

  // 카드 링크로 들어온 분: 안내 페이지 대신 빈 플레이어에서 바로 시작
  if (church) {
    const kakao = !isNative && /KAKAOTALK/i.test(navigator.userAgent)
    const android = !isNative && /Android/i.test(navigator.userAgent)
    return (
      <div className="page first wp">
        <div className="wp-top"><Plate c={{ ...church, line: lineOf(church) }} size="bar" /></div>
        <div className="wp-art" aria-hidden="true"><Icon n="note" s={56} /></div>
        <h1 className="wp-t">{tx("음악을 불러오면 바로 들을 수 있어요")}</h1>
        <p className="wp-s">{isNative ? tx("휴대폰 속 음악을 찾아 담아 둘게요. 음악 파일은 휴대폰 밖으로 나가지 않아요.") : tx("광고도, 회원 가입도 없어요. 음악 파일은 이 기기 밖으로 나가지 않아요.")}</p>
        {found && <p className="ferr" role="alert">{tx("음악 파일을 찾지 못했어요. ")}{isNative ? tx("휴대폰에 음악 파일이 있는지 확인해 주세요.") : tx("다른 폴더를 골라 보세요.")}</p>}
        {error && <p className="ferr" role="alert">{error}</p>}
        <div className="first-end">
          {isNative
            ? <button className="go" onClick={() => findOnDevice()}>{tx("음악 불러오기")}</button>
            : android
              ? <>
                  <a className="go" href={`intent://c/${appLink(church).slice(9)}#Intent;scheme=onum;S.browser_fallback_url=${encodeURIComponent(APK)};end`}>{tx("온음 앱 받기 · 열기")}</a>
                  <p className="wp-note">{tx("앱은 휴대폰 속 음악을 저절로 찾아요. 앱을 설치한 뒤 이 버튼을 한 번 더 누르면 카드와 함께 열려요.")}</p>
                  {kakao
                    ? <a className="ghost" href={'kakaotalk://web/openExternal?url=' + encodeURIComponent(link(church))}>{tx("크롬에서 열어 웹으로 듣기")}</a>
                    : pickers(false, true)}
                </>
              : <div className="stack">{pickers(false)}</div>}
          <div className="wp-lang">
            <LangSelect />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page first">
      <div className="first-top">
        <Mark />
        <LangSelect />
      </div>
      <div className="found-big">
        <h1 className="fb-h">{isNative ? rt("휴대폰 속 음악을\n찾아 올게요") : rt(isPC ? "이 컴퓨터의 음악을\n불러올게요" : "이 기기의 음악을\n불러올게요")}</h1>
        <p className="fb-s">{tx("음악 파일은 이 기기 밖으로 나가지 않아요. 광고도, 회원 가입도 없어요.")}</p>
        {found && <p className="ferr" role="alert">{tx("음악 파일을 찾지 못했어요. ")}{isNative ? tx("휴대폰에 음악 파일이 있는지 확인해 주세요.") : tx("다른 폴더를 골라 보세요.")}</p>}
        {error && <p className="ferr" role="alert">{error}</p>}
      </div>
      <div className="first-end">
        {isNative
          ? <>
              <button className="go" onClick={() => findOnDevice()}>{tx("음악 찾기 시작")}</button>
              <button className="ghost saf-pick-go" onClick={() => importFromPicker('folder')}><Icon n="folder" s={18} />{tx("폴더에서 곡 가져오기")}</button>
              <p className="hint">{tx("음악 앱에 저절로 안 잡히는 폴더(다운로드·메신저 폴더 등)는 여기서 폴더를 골라 가져올 수 있어요.")}</p>
            </>
          : <div className="stack">{pickers(false)}</div>}
        {!isNative && !isPC && <p className="hint">{tx("버튼을 눌러도 아무 창이 뜨지 않으면, 오른쪽 위 ⋮ 메뉴에서 크롬 같은 브라우저로 열어 주세요.")}</p>}
        <NameLine />
      </div>
    </div>
  )
}

/** 교회 카드로 받은 분께: 「맑은물속교회에서 드리는」 + 온음 */
function Mark() {
  const ch = useChurch()
  return ch
    ? <p className="gift"><Plate c={{ ...ch, line: lineOf(ch) }} /></p>
    : <p className="mark">{tx("온음")}</p>
}

/** 처음 화면의 언어 고르기: 여섯 말이라 한 줄 단추 대신 고르기 상자 */
function LangSelect() {
  return (
    <label className="langsel">
      <span className="sr">Language · 언어 · 言語 · 语言 · भाषा · Язык</span>
      <Icon n="globe" s={16} />
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => <option key={l.id} value={l.id} lang={l.id}>{l.name}</option>)}
      </select>
    </label>
  )
}
