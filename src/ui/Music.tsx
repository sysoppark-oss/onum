// 「음악」: 찾고, 고른 순서대로 듣기
import { useCallback, useMemo, useRef, useState } from 'react'
import { fmt, type ScanResult, type Track } from '../lib/library'
import { findRange, matches } from '../lib/hangul'
import type { Player, Repeat } from '../lib/usePlayer'
import type { Playlists } from '../lib/playlists'
import { Icon, Sheet, VirtualList, info, minutesText, nf, useLongPress } from './common'
import { byLecture, lectureOf, natural } from '../lib/kind'
import { load, save } from '../lib/store'
import { tx } from "../lib/i18n";
import { ChooseListSheet, LevelSheet, RenameSheet, RepeatSheet, TrimSheet } from './Sheets'
import type { Hide } from './Dupes'
import { canRescan, rescan } from '../lib/rescan'

type Sort = 'name' | 'recent' | 'often'
const SORTS: [Sort, string][] = [['name', tx("가나다")], ['recent', tx("최근 받은 순")], ['often', tx("자주 들은 순")]]
type By = 'program' | 'singer' | 'original' | 'folder'
interface Group { by: By; name: string | null }
const BY_LABEL: Record<By, string> = { program: tx("프로그램"), singer: tx("부른 사람"), original: tx("원곡"), folder: tx("폴더") }

function keyOf(t: Track, by: By): string {
  const x = info(t)
  return by === 'program' ? x.program : by === 'singer' ? x.singer : by === 'original' ? x.original : t.folder
}

/** 찾은 글자를 굵게 */
function Hl({ text, q }: { text: string; q: string }) {
  const r = q ? findRange(text, q) : null
  if (!r) return <>{text}</>
  const ch = [...text]
  return <>{ch.slice(0, r[0]).join('')}<mark>{ch.slice(r[0], r[0] + r[1]).join('')}</mark>{ch.slice(r[0] + r[1]).join('')}</>
}

export type MoveKind = (t: Track, scope: 'one' | 'folder', talk: boolean) => void

export function MusicScreen({ tracks: all, scan, player, lists, onPlayed, onKind, hide }: {
  tracks: Track[]; scan: ScanResult; player: Player; lists: Playlists; onPlayed: () => void; onKind: MoveKind; hide: Hide
}) {
  const [mode, setModeState] = useState<'music' | 'talk'>(() => load('libMode', 'music'))
  const setMode = (m: 'music' | 'talk') => { setModeState(m); save('libMode', m) }
  const tracks = useMemo(() => all.filter((t) => !t.talk), [all])
  const talks = useMemo(() => all.filter((t) => t.talk), [all])
  const [menu, setMenu] = useState<Track | null>(null)
  const [saveIds, setSaveIds] = useState<string[] | null>(null)
  const [trimT, setTrimT] = useState<Track | null>(null)
  const [levelT, setLevelT] = useState<Track | null>(null)
  const [renameT, setRenameT] = useState<Track | null>(null)
  const closeTrim = useCallback(() => setTrimT(null), [])
  const closeRename = useCallback(() => setRenameT(null), [])
  const closeMenu = useCallback(() => setMenu(null), [])
  const closeSaveIds = useCallback(() => setSaveIds(null), [])
  const lp = useLongPress()
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<Group | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const closeAsk = useCallback(() => setAsking(false), [])
  const closeSave = useCallback(() => setSaving(false), [])

  const programs = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of tracks) { const p = info(t).program; if (p) m.set(p, (m.get(p) ?? 0) + 1) }
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [tracks])
  const folders = useMemo(() => new Set(tracks.map((t) => t.folder)).size, [tracks])

  const filtered = useMemo(() => tracks.filter((t) => {
    if (group?.name != null && keyOf(t, group.by) !== group.name) return false
    if (!q) return true
    const x = info(t)
    return matches(x.song, q) || matches(x.singer, q) || matches(x.original, q) || matches(x.program, q) || matches(t.album, q) || matches(t.title, q)
      || matches(t.folder, q) || matches(t.folderPath ?? t.path ?? '', q)
  }), [tracks, q, group])

  // 순서: 가나다(새로 받은 곡은 맨 위) · 최근 받은 순 · 자주 들은 순
  const [sort, setSortState] = useState<Sort>(() => { const s = load<Sort>('libSort', 'name'); return SORTS.some((x) => x[0] === s) ? s : 'name' })
  const setSort = (s: Sort) => { setSortState(s); save('libSort', s) }
  // 최근 이레 안에 받은 곡
  const fresh = useMemo(() => {
    const since = Date.now() - 7 * 864e5
    return new Set(tracks.filter((t) => t.added > since).map((t) => t.id))
  }, [tracks])
  const plays = player.plays
  const shown = useMemo(() => {
    if (sort === 'recent') return [...filtered].sort((a, b) => b.added - a.added)
    if (sort === 'often') return [...filtered].sort((a, b) => (plays[b.id] ?? 0) - (plays[a.id] ?? 0))
    if (q || !fresh.size) return filtered
    return [...filtered.filter((t) => fresh.has(t.id)).sort((a, b) => b.added - a.added), ...filtered.filter((t) => !fresh.has(t.id))]
  }, [filtered, sort, q, fresh, plays])
  const freshShown = useMemo(() => shown.reduce((n, t) => n + (fresh.has(t.id) ? 1 : 0), 0), [shown, fresh])

  // 새로 받은 곡 다시 찾기: 「다시 찾기」를 누르거나 맨 위에서 아래로 당긴다
  const [look, setLook] = useState<'idle' | 'busy'>('idle')
  const find = useCallback(async () => {
    if (!canRescan()) return
    setLook('busy'); setNote('')
    const n = await rescan(true, true)
    setLook('idle')
    setNote(n > 0 ? tx("새로 받은 곡 {0}곡을 찾았어요", n) : tx("새로 받은 곡이 없어요"))
  }, [])
  const [pull, setPull] = useState<'no' | 'pull' | 'ready'>('no')
  const pullY = useRef<number | null>(null)
  const pullRef = useRef(pull)
  pullRef.current = pull
  const touch = canRescan() ? {
    onTouchStart: (e: React.TouchEvent) => { pullY.current = window.scrollY <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null },
    onTouchMove: (e: React.TouchEvent) => {
      if (pullY.current == null) return
      const d = e.touches[0].clientY - pullY.current
      const next = window.scrollY > 0 || d < 24 ? 'no' : d > 90 ? 'ready' : 'pull'
      if (next !== pullRef.current) setPull(next)
    },
    onTouchEnd: () => { pullY.current = null; if (pullRef.current === 'ready') find(); if (pullRef.current !== 'no') setPull('no') },
    onTouchCancel: () => { pullY.current = null; setPull('no') },
  } : {}

  const names = useMemo(() => {
    if (!group || group.name != null) return []
    const m = new Map<string, number>()
    for (const t of filtered) { const k = keyOf(t, group.by); if (k) m.set(k, (m.get(k) ?? 0) + 1) }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ko'))
  }, [filtered, group])

  const pick = (id: string) => setPicked((old) => (old.includes(id) ? old.filter((x) => x !== id) : [...old, id]))
  const byId = useMemo(() => new Map(all.map((t) => [t.id, t])), [all])

  // 강의: 폴더마다 1강, 2강 순서
  const talkGroups = useMemo(() => {
    const m = new Map<string, Track[]>()
    for (const t of talks) {
      if (q) { const x = info(t); if (!(matches(x.song, q) || matches(t.folder, q) || matches(t.folderPath ?? t.path ?? '', q) || matches(x.singer, q))) continue }
      const a = m.get(t.folder) ?? []
      a.push(t)
      m.set(t.folder, a)
    }
    for (const a of m.values()) a.sort(byLecture)
    return [...m.entries()].sort((a, b) => natural.compare(a[0], b[0]))
  }, [talks, q])
  const pickedTracks = () => picked.map((id) => byId.get(id)).filter((t): t is Track => !!t)
  const hidden = scan.skippedShort + scan.skippedFolder
  const showNames = group != null && group.name == null

  const chip = (on: boolean, label: React.ReactNode, onClick: () => void, key: string) => (
    <button key={key} className={on ? 'on' : undefined} aria-pressed={on} onClick={onClick}>{label}</button>
  )

  const talk = mode === 'talk' && talks.length > 0

  const talkView = (
    <>
      {q && <p className="found num" role="status">'{q}' · {tx("{0}개 찾았어요", nf.format(talkGroups.reduce((n, g) => n + g[1].length, 0)))}</p>}
      {talkGroups.length === 0 && <p className="empty">{tx("맞는 강의가 없어요.")}</p>}
      {talkGroups.map(([f, items]) => {
        const done = items.filter((t) => player.talkDone[t.id]).length
        const numbered = items.some((t) => lectureOf(t).no)
        const unit = numbered ? tx("강") : tx("개")
        return (
          <section key={f} aria-label={f}>
            <div className="fold"><h2>{f || tx("이름 없는 폴더")}</h2><span className="num">{done ? tx("{0}{1} 중 {2}{3} 다 들음", nf.format(items.length), unit, nf.format(done), unit) : `${nf.format(items.length)}${unit}`}</span></div>
            <ul className="lec">
              {items.map((t, i) => {
                const l = lectureOf(t)
                const isDone = !!player.talkDone[t.id]
                const now = player.current?.id === t.id
                const pos = now ? player.time : player.talkPos[t.id] ?? 0
                const pct = isDone ? 100 : t.duration ? Math.min(100, (pos / t.duration) * 100) : 0
                const state = isDone ? tx("다 들음") : pos > 5 ? tx("{0}분까지 들음", Math.max(1, Math.floor(pos / 60))) : tx("처음")
                return (
                  <li key={t.id} className={(isDone ? 'done' : '') + (now ? ' now' : '')}>
                    <button className="lrow" aria-current={now ? 'true' : undefined} {...lp(() => setMenu(t))}
                      onClick={() => { player.playFrom(items, t.id, isDone ? 0 : undefined, true); onPlayed() }}>
                      <span className="no num">{l.no || i + 1}</span>
                      <span className="x">
                        <span className="x1">{l.name}</span>
                        <span className="st num">{pct > 0 && <span className="pb" aria-hidden="true"><b style={{ width: `${pct}%` }} /></span>}{state}{t.duration ? ` · ${minutesText(Math.max(1, Math.round(t.duration / 60)))}` : ''}</span>
                      </span>
                    </button>
                    <button className="mo" onClick={() => setMenu(t)} aria-label={tx("{0} 더 보기", l.name)}><Icon n="dots" s={22} /></button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </>
  )

  return (
    <div className={'page lib' + (picked.length && !talk ? ' picking' : '')} {...touch}>
      {(pull !== 'no' || look === 'busy') && <p className="pullnote" role="status">{look === 'busy' ? tx("새로 받은 곡을 찾는 중…") : pull === 'ready' ? tx("놓으면 새로 받은 곡을 찾아요") : tx("더 당기면 새로 받은 곡을 찾아요")}</p>}
      <h1>{tx("음악")}</h1>
      {talks.length > 0 && (
        <div className="seg-top" role="group" aria-label={tx("음악과 강의")}>
          <button className={mode === 'music' ? 'on' : undefined} aria-pressed={mode === 'music'} onClick={() => setMode('music')}>{tx("음악")}<span className="num">{nf.format(tracks.length)}</span></button>
          <button className={mode === 'talk' ? 'on' : undefined} aria-pressed={mode === 'talk'} onClick={() => setMode('talk')}>{tx("강의")}<span className="num">{nf.format(talks.length)}</span></button>
        </div>
      )}
      <label className="search">
        <Icon n="search" s={20} />
        <span className="sr">{tx("곡, 부른 사람, 원곡, 프로그램, 폴더 찾기")}</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={talk ? tx("강의 찾기 (초성도 돼요)") : tx("곡·부른 사람·폴더 찾기 (초성도 돼요)")} autoComplete="off" enterKeyHint="search" />
        {q && <button className="clear" onClick={() => setQ('')} aria-label={tx("찾는 글자 지우기")}><Icon n="x" s={18} /></button>}
      </label>
      {talk ? talkView : (<>
      <div className="groups" role="group" aria-label={tx("모아 보기")}>
        {chip(group == null, <>{tx("전체")}<span className="num">{nf.format(tracks.length)}</span></>, () => setGroup(null), 'all')}
        {programs.map(([p, n]) => chip(group?.by === 'program' && group.name === p, <>{p}<span className="num">{nf.format(n)}</span></>, () => setGroup({ by: 'program', name: p }), 'p' + p))}
        {(['singer', 'original'] as By[]).map((b) => chip(group?.by === b, BY_LABEL[b], () => setGroup({ by: b, name: null }), b))}
        {folders > 1 && chip(group?.by === 'folder', BY_LABEL.folder, () => setGroup({ by: 'folder', name: null }), 'folder')}
      </div>
      {group && group.by !== 'program' && group.name != null && (
        <button className="crumb" onClick={() => setGroup({ by: group.by, name: null })}><Icon n="back" s={18} />{BY_LABEL[group.by]} · {group.name}</button>
      )}
      {!showNames && (
        <div className="sortrow">
          <div className="sorts" role="radiogroup" aria-label={tx("곡 순서")}>
            {SORTS.map(([id, label]) => <button key={id} role="radio" aria-checked={sort === id} className={sort === id ? 'on' : undefined} onClick={() => setSort(id)}>{label}</button>)}
          </div>
          {canRescan() && <button className="textlink" onClick={find} disabled={look === 'busy'}>{tx("다시 찾기")}</button>}
        </div>
      )}
      <p className="found num" role="status">
        {showNames ? tx("{0} {1}명", BY_LABEL[group!.by], nf.format(names.length))
          : q ? tx("'{0}' · {1}곡 찾았어요", q, nf.format(filtered.length))
            : tx("{0}곡{1}", nf.format(filtered.length), freshShown > 0 ? tx(" · 새로 받은 곡 {0}곡", nf.format(freshShown)) : !group && hidden > 0 ? tx(" · 짧은 소리·녹음 {0}개는 뺐어요", nf.format(hidden)) : '')}
      </p>
      {note && <p className="done-note" role="status">{note}</p>}
      {!showNames && filtered.length === 0 && (
        <p className="empty">{q ? tx("'{0}'에 맞는 곡이 없어요. 초성이나 부른 사람 이름으로도 찾아 보세요.", q) : tx("곡이 없어요.")}</p>
      )}
      {showNames ? (
        <VirtualList items={names} className="pl two" rowRem={3.5} render={([name, n]) => (
          <li key={name}>
            <button className="lrow" onClick={() => setGroup({ by: group!.by, name })}>
              <span className="x"><span className="x1">{name}</span></span>
              <span className="d num">{nf.format(n)}{tx("곡")}</span><Icon n="chev" s={18} />
            </button>
          </li>
        )} />
      ) : (
        <VirtualList items={shown} className="list two" rowRem={3.5} render={(t) => {
          const x = info(t)
          const at = picked.indexOf(t.id)
          const now = player.current?.id === t.id
          const parts: React.ReactNode[] = []
          if (x.singer) parts.push(<Hl key="s" text={x.singer} q={q} />)
          if (x.original) parts.push(<span key="o">{tx("원곡 ")}<Hl text={x.original} q={q} /></span>)
          if (x.episode) parts.push(<span key="e">{x.episode}</span>)
          return (
            <li key={t.id} className={(at >= 0 ? 'on' : '') + (now ? ' now' : '')}>
              <button className="pick" aria-pressed={at >= 0} onClick={() => pick(t.id)} aria-label={tx("{0} 고르기", x.song)}>
                <span className="dot num" aria-hidden="true">{at >= 0 ? at + 1 : ''}</span>
              </button>
              <button className="lmain" aria-current={now ? 'true' : undefined} {...lp(() => setMenu(t))} onClick={() => player.playFrom(shown, t.id)}>
                <span className="x">
                  <span className="x1">{fresh.has(t.id) && <b className="newb">{tx("새 곡")}</b>}<Hl text={x.song} q={q} /></span>
                  <span className="x2">{parts.length ? parts.flatMap((p, i) => (i ? [' · ', p] : [p])) : t.album || ' '}</span>
                </span>
                <span className="d num">{t.duration ? fmt(t.duration) : ''}</span>
              </button>
              <button className="mo" onClick={() => setMenu(t)} aria-label={tx("{0} 더 보기", x.song)}><Icon n="dots" s={22} /></button>
            </li>
          )
        }} />
      )}
      </>)}
      {picked.length > 0 && !talk && (
        <div className="bar" role="region" aria-label={tx("고른 곡")}>
          <button className="bx" onClick={() => setPicked([])} aria-label={tx("고른 것 모두 풀기")}><Icon n="x" s={20} /></button>
          <p role="status"><b className="num">{tx("{0}곡 골랐어요", nf.format(picked.length))}</b><span>{tx("고른 순서대로 들어요")}</span></p>
          <button className="bs" onClick={() => setSaving(true)}>{tx("담기")}</button>
          <button className="bp" onClick={() => setAsking(true)}>{tx("듣기")}</button>
        </div>
      )}
      {asking && (
        <RepeatSheet player={player} count={picked.length} onClose={closeAsk} onApply={(r: Repeat) => {
          const sel = pickedTracks()
          if (!sel.length) return
          player.setRepeat(r)
          player.playFrom(sel, sel[0].id, undefined, true)
          setPicked([])
          onPlayed()
        }} />
      )}
      {trimT && <TrimSheet t={trimT} player={player} onClose={closeTrim} />}
      {levelT && <LevelSheet t={levelT} player={player} onClose={() => setLevelT(null)} />}
      {renameT && <RenameSheet t={renameT} onClose={closeRename} />}
      {menu && <ItemMenu t={menu} player={player} onClose={closeMenu} onKind={onKind} onTrim={() => setTrimT(menu)} onLevel={() => setLevelT(menu)}
        onRename={() => setRenameT(menu)}
        onHide={() => { hide.hide([menu.id]); setNote(tx("목록에서 숨겼어요. 설정 › 음악 관리에서 다시 보이게 할 수 있어요.")) }}
        onSave={() => setSaveIds([menu.id])} onPlay={() => {
          const list = menu.talk ? talks.filter((x) => x.folder === menu.folder).sort(byLecture) : tracks
          player.playFrom(list, menu.id, menu.talk ? 0 : undefined, menu.talk)
          onPlayed()
        }} />}
      {saveIds && <ChooseListSheet lists={lists} ids={saveIds} onClose={closeSaveIds} onDone={(name) => setNote(tx("\"{0}\" 목록에 담았어요", name))} />}
      {saving && <ChooseListSheet lists={lists} ids={picked} onClose={closeSave} onDone={(name) => { setPicked([]); setNote(tx("\"{0}\" 목록에 담았어요", name)) }} />}
    </div>
  )
}

/** 길게 눌렀을 때 */
function ItemMenu({ t, player, onClose, onKind, onSave, onPlay, onTrim, onLevel, onRename, onHide }: {
  t: Track; player: Player; onClose: () => void; onKind: MoveKind; onSave: () => void; onPlay: () => void; onTrim: () => void; onLevel: () => void; onRename: () => void; onHide: () => void
}) {
  const x = info(t)
  const l = t.talk ? lectureOf(t) : null
  const done = !!player.talkDone[t.id]
  const go = (fn: () => void) => () => { fn(); onClose() }
  const where = t.talk ? tx("음악으로") : tx("강의로")
  // 파일이 어디 있는지: 설치형 앱은 휴대폰 안 경로(폴더에서 가져온 곡은 content:// 주소)
  const spot = t.path || t.saf || t.folderPath || t.folder || ''
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    let ok = false
    try { await navigator.clipboard.writeText(spot); ok = true } catch { /* 아래 방법 */ }
    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = spot; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove()
      } catch { ok = false }
    }
    setCopied(ok)
    window.setTimeout(() => setCopied(false), 1800)
  }
  return (
    <Sheet label={l ? l.name : x.song} onClose={onClose}>
      <div className="who-s">
        <p>{l ? (l.no ? `${l.no} · ${l.name}` : l.name) : x.song}</p>
        <p className="num">{[t.talk ? t.folder : x.singer, t.duration ? minutesText(Math.max(1, Math.round(t.duration / 60))) : ''].filter(Boolean).join(' · ')}</p>
      </div>
      <div className="menu">
        <button onClick={go(onPlay)}><Icon n="play" s={20} />{tx("처음부터 듣기")}</button>
        <button onClick={() => { onClose(); onSave() }}><Icon n="list" s={20} />{tx("목록에 담기")}</button>
        <button onClick={() => { onClose(); onRename() }}><Icon n="edit" s={20} />{tx("이름 고치기")}{(t.origTitle !== undefined || t.origArtist !== undefined) && <small>{tx("고친 이름")}</small>}</button>
        <button onClick={() => { onClose(); onTrim() }}><Icon n="ab" s={20} />{tx("시작·끝 지점 정하기")}{player.trims[t.id] && <small className="num">{fmt(player.trims[t.id].s ?? 0)}~{player.trims[t.id].e != null ? fmt(player.trims[t.id].e!) : tx("끝")}</small>}</button>
        {!t.talk && <button onClick={() => { onClose(); onLevel() }}><Icon n="speaker" s={20} />{tx("이 곡 소리 크기")}{player.levels[t.id] ? <small>{player.levels[t.id] > 0 ? tx("크게") : tx("작게")}</small> : null}</button>}
        {t.talk && <button onClick={go(() => player.markDone(t.id, !done))}><Icon n={done ? 'undo' : 'check'} s={20} />{done ? tx("안 들은 것으로 되돌리기") : tx("다 들은 것으로 표시")}</button>}
        <button onClick={go(() => onKind(t, 'one', !t.talk))}><Icon n="move" s={20} />{where} {tx("옮기기")}<small>{t.talk ? tx("강의가 아니에요") : tx("강의예요")}</small></button>
        {t.folder && <button onClick={go(() => onKind(t, 'folder', !t.talk))}><Icon n="move" s={20} /><span className="one">「{t.folder}{tx("」 폴더 모두 ")}{where}</span></button>}
        <button onClick={go(onHide)}><Icon n="eyeoff" s={20} />{tx("이 곡 목록에서 숨기기")}<small>{tx("파일은 그대로")}</small></button>
      </div>
      <div className="spot">
        <p className="spot-l">{tx("파일 자리")}</p>
        <p className="spot-p">{spot || tx("알 수 없어요")}</p>
        {spot && <button className="pillbtn small" onClick={() => void copy()}>{copied ? tx("복사했어요") : tx("복사")}</button>}
      </div>
    </Sheet>
  )
}
