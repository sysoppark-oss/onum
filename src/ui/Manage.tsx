// 「음악 관리」: 가져올 폴더 · 숨긴 곡 · 폴더/파일에서 곡 가져오기
import { useMemo, useState } from 'react'
import type { Track } from '../lib/library'
import { FolderList } from './First'
import { Page } from './Sheets'
import { Icon, info, nf, whoLine } from './common'
import { tx } from '../lib/i18n'
import { save } from '../lib/store'
import type { Hide } from './Dupes'
import { isNative, pickFilesOnDevice, pickFolderOnDevice } from '../lib/native'
import { addPicked, removePickedFolder, usePicked } from '../lib/picked'

export function ManagePage({ tracks, hidden, setHidden, hide, onClose }: {
  tracks: Track[]; hidden: string[]; setHidden: (h: string[]) => void; hide: Hide; onClose: () => void
}) {
  const picked = usePicked()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  const toggle = (key: string, name: string) => {
    const off = hidden.includes(key) || hidden.includes(name)
    const next = off ? hidden.filter((x) => x !== key && x !== name) : [...hidden.filter((x) => x !== name), key]
    // 하나도 안 남기는 건 막는다
    if (tracks.every((t) => next.includes(t.folderPath || t.folder) || next.includes(t.folder))) return
    setHidden(next)
    save('hiddenFolders', next)
  }

  const importFrom = async (kind: 'folder' | 'files') => {
    setErr(''); setNote(''); setBusy(true)
    try {
      const r = kind === 'folder' ? await pickFolderOnDevice() : await pickFilesOnDevice()
      setBusy(false)
      if (r.cancelled) return
      if (!r.tracks.length) { setErr(tx("고른 곳에 30초가 넘는 소리 파일이 없어요.")); return }
      const added = addPicked(r.tracks)
      setNote(added > 0 ? tx("새로 가져온 곡 {0}곡", nf.format(added)) : tx("이미 가져온 곡이에요."))
      if ('truncated' in r && r.truncated) setErr(tx("곡이 너무 많아 처음 2000곡만 가져왔어요."))
    } catch (e) {
      setBusy(false)
      setErr(String(e).includes('no_picker') ? tx("이 휴대폰에서는 폴더 고르기 창을 열지 못했어요.") : tx("폴더에서 곡을 가져오지 못했어요. 다시 해 보세요."))
    }
  }

  const pickedGroups = useMemo(() => {
    const m = new Map<string, { name: string; path: string; n: number }>()
    for (const p of picked) {
      const key = p.folderPath || p.folder || ''
      const e = m.get(key) ?? { name: p.folder || '', path: p.folderPath || '', n: 0 }
      e.n++
      m.set(key, e)
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n)
  }, [picked])

  const hiddenTracks = useMemo(() => hide.ids.map((id) => ({ id, t: tracks.find((x) => x.id === id) })), [hide.ids, tracks])

  return (
    <Page label={tx("음악 관리")} onClose={onClose}>
      {isNative && (
        <>
          <h2 className="sub">{tx("폴더·파일에서 가져오기")}</h2>
          <p className="hint">{tx("고른 폴더·파일만 온음에 담아요. 파일은 제자리에 그대로 있고 지우지 않아요.")}</p>
          <div className="acts">
            <button className="pillbtn" disabled={busy} onClick={() => void importFrom('folder')}><Icon n="folder" s={18} />{tx("폴더에서 곡 가져오기")}</button>
            <button className="pillbtn" disabled={busy} onClick={() => void importFrom('files')}><Icon n="note" s={18} />{tx("파일 골라 가져오기")}</button>
          </div>
          {busy && <p className="hint" role="status">{tx("고른 곳에서 곡을 찾고 있어요…")}</p>}
          {note && <p className="done-note" role="status">{note}</p>}
          {err && <p className="ferr" role="alert">{err}</p>}
          {pickedGroups.length > 0 && (
            <>
              <h2 className="sub">{tx("가져온 폴더")}</h2>
              <p className="hint">{tx("빼면 온음 목록에서 사라져요. 휴대폰 파일은 지워지지 않아요.")}</p>
              <ul className="pl">
                {pickedGroups.map(([key, g]) => (
                  <li key={key}>
                    <span className="x"><span className="x1">{g.name || tx("이름 없는 폴더")}</span><span className="x2">{g.path}</span></span>
                    <span className="num">{nf.format(g.n)}{tx("곡")}</span>
                    <button className="textlink" onClick={() => { const n = removePickedFolder(key); setNote(tx("{0}곡을 뺐어요", nf.format(n))) }} aria-label={tx("{0} 폴더 빼기", g.name || g.path || tx("이름 없는 폴더"))}>{tx("빼기")}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <h2 className="sub">{tx("숨긴 곡")}</h2>
      <p className="hint">{tx("목록에서 숨긴 곡이에요. 「다시 보이기」를 누르면 음악·목록에 다시 나와요. 파일은 그대로 있어요.")}</p>
      {hide.ids.length === 0 ? (
        <p className="empty">{tx("숨긴 곡이 없어요.")}</p>
      ) : (
        <>
          <ul className="pl">
            {hiddenTracks.map(({ id, t }) => (
              <li key={id}>
                <span className="x">
                  <span className="x1">{t ? info(t).song : tx("지금 없는 곡")}</span>
                  <span className="x2">{t ? [whoLine(info(t)), t.folder].filter(Boolean).join(' · ') : id}</span>
                </span>
                <button className="textlink" onClick={() => hide.show([id])} aria-label={tx("{0} 다시 보이기", t ? info(t).song : tx("지금 없는 곡"))}>{tx("다시 보이기")}</button>
              </li>
            ))}
          </ul>
          <div className="acts">
            <button className="ghost" onClick={hide.showAll}>{tx("모두 다시 보이기")}</button>
          </div>
        </>
      )}

      <h2 className="sub">{tx("가져올 폴더")}</h2>
      <p className="hint">{tx("빼 둔 폴더의 곡은 음악·목록에 나오지 않아요. 파일은 지워지지 않아요.")}</p>
      {tracks.length > 0 ? <FolderList tracks={tracks} hidden={hidden} onToggle={toggle} /> : <p className="empty">{tx("아직 찾은 곡이 없어요.")}</p>}
    </Page>
  )
}
