// 온음 — 「흐름」 화면
import { appReady, applyPending, checkUpdate, hasPending, useUpd, type Remote } from './lib/update'
import { UpdateSheet } from './ui/Update'
import type { Hide } from './ui/Dupes'
import { useFlag } from './lib/flag'
import { setGlyph, setSeasonOn } from './lib/glyph'
import { partTracks, useEdits } from './lib/edits'
import { NOTES } from './lib/version'
import { WhatsNew } from './ui/WhatsNew'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { App as CapApp } from '@capacitor/app'
import { folderKey, isFolderHidden, type ScanResult, type Track } from './lib/library'
import { classify, loadOverrides, saveOverrides, type KindOverrides } from './lib/kind'
import { usePlayer, type Player } from './lib/usePlayer'
import { usePlaylists } from './lib/playlists'
import { getFontScale, isNative, onLibraryChanged, openAudio, refreshLibrary, scanDevice } from './lib/native'
import { cardKey, receiveUrl, useCards } from './lib/church'
import { IncomingSheet } from './ui/Church'
import { load, save } from './lib/store'
import { useDayNight } from './lib/theme'
import { Icon, SAFE_VOLUME, closers, info, useOutput, useVolume } from './ui/common'
import { AiBar, KaraokePage } from './ui/Karaoke'
import { NowScreen } from './ui/Now'
import { MusicScreen } from './ui/Music'
import { ListsScreen } from './ui/Lists'
import { RestScreen, SettingsScreen } from './ui/Rest'
import { FirstScreen } from './ui/First'
import { ManagePage } from './ui/Manage'
import { rescan, setRescanner } from './lib/rescan'
import { applyRename, useRenames } from './lib/renames'
import { pickedKey, pickedToTrack, usePicked } from './lib/picked'
import { EasyScreen } from './ui/Easy'
import { BatteryPage, useBattery } from './ui/Battery'
import { VerseStrip, type VerseSpeed } from './ui/VerseStrip'
import { ReadPage } from './ui/Rest'
import { tx } from "./lib/i18n";
import { GoodnightScreen, SleepSheet } from './ui/Sheets'

type Tab = 'now' | 'music' | 'lists' | 'rest' | 'set'
const TABS: [Tab, string, string][] = [['now', tx("지금"), 'clock'], ['music', tx("음악"), 'search'], ['lists', tx("내 목록"), 'list'], ['rest', tx("쉼"), 'heart'], ['set', tx("설정"), 'gear']]

export default function App() {
  // 노래연습 AI 반주 띠를 누르면 그 곡의 노래연습 화면을 연다(어느 탭에서든)
  const [aiT, setAiT] = useState<Track | null>(null)
  const closeAiT = useCallback(() => setAiT(null), [])
  useDayNight()
  const [raw, setRaw] = useState<ScanResult | null>(null)
  const rawRef = useRef(raw)
  rawRef.current = raw
  const [hidden, setHidden] = useState<string[]>(() => load('hiddenFolders', []))
  // 같은 곡 정리로 빼 둔 곡(파일은 그대로), 같은 곡이 아니라고 한 묶음
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => load('hiddenIds', []))
  const [notSame, setNotSame] = useState<string[]>(() => load('notSame', []))
  const hiddenRef = useRef(hidden)
  hiddenRef.current = hidden
  const [newN, setNewN] = useState(0)
  const newTimer = useRef(0)
  const hide: Hide = useMemo(() => ({
    ids: hiddenIds,
    hide: (ids) => setHiddenIds((o) => { const n = [...new Set([...o, ...ids])]; save('hiddenIds', n); return n }),
    show: (ids) => setHiddenIds((o) => { const drop = new Set(ids); const n = o.filter((x) => !drop.has(x)); save('hiddenIds', n); return n }),
    showAll: () => { setHiddenIds([]); save('hiddenIds', []) },
    notSame: (k) => setNotSame((o) => { const n = [...o, k]; save('notSame', n); return n }),
  }), [hiddenIds])
  // 앱을 다시 볼 때·곡 추가 창을 열 때 휴대폰에 새로 받은 곡을 다시 찾는다(이미 있던 곡은 그대로 둔다)
  useEffect(() => {
    if (!isNative || !raw) return
    setRescanner(async (deep) => {
      if (deep) await refreshLibrary()
      const r = await scanDevice().catch(() => null)
      if (!r) return 0
      const old = rawRef.current
      if (!old) return 0
      // MediaStore에서 찾은 곡만 견준다(폴더에서 가져온 곡은 따로 합친다)
      const oldM = old.tracks.filter((t) => !t.saf)
      const had = new Map(oldM.map((t) => [t.id, t]))
      const added = r.tracks.filter((t) => !had.has(t.id)).length
      // 새 곡이 들어왔다고 잠깐 알린다(가져오지 않는 폴더의 곡은 세지 않는다)
      const seen = r.tracks.filter((t) => !had.has(t.id) && !isFolderHidden(t, hiddenRef.current)).length
      if (seen) { setNewN(seen); clearTimeout(newTimer.current); newTimer.current = window.setTimeout(() => setNewN(0), 4000) }
      if (added || r.tracks.length !== oldM.length) setRaw({ ...r, tracks: r.tracks.map((t) => had.get(t.id) ?? t) })
      return added
    })
    // 돌아온 직후에는 휴대폰이 방금 받은 곡을 아직 목록에 올리지 못했을 수 있어,
    // 5초 뒤에 한 번 더 찾는다. 이때는 폴더부터 다시 살펴보게 한다(deep)
    let again = 0
    const h = CapApp.addListener('resume', () => { rescan(); clearTimeout(again); again = window.setTimeout(() => rescan(true, true), 5000) })
    // 앱을 켜 둔 채로 곡이 들어와도(받기·옮기기) 바로 찾는다
    const off = onLibraryChanged(() => { rescan(true) })
    return () => { setRescanner(null); clearTimeout(again); off(); h.then((x) => x.remove()) }
  }, [!!raw]) // eslint-disable-line react-hooks/exhaustive-deps
  // 「폴더·파일 골라 추가」로 가져온 곡(설치형 앱)은 스캔 목록에 합친다.
  // 스캔한 곡과 이름·크기가 같은 곡("이름|크기")은 한 번만 보여 준다(폴더 고르기 창이 Music에서 열린다)
  const picked = usePicked()
  const scannedIds = useMemo(() => new Set((raw?.tracks ?? []).filter((t) => !t.saf).map((t) => t.id)), [raw])
  const pickedTracks = useMemo(() => {
    const seen = new Set<string>()
    const out: Track[] = []
    for (const p of picked) {
      const key = pickedKey(p)
      if (scannedIds.has(key) || seen.has(key)) continue
      seen.add(key)
      out.push(pickedToTrack(p))
    }
    return out
  }, [picked, scannedIds])
  const allTracks = useMemo(() => [...(raw?.tracks.filter((t) => !t.saf) ?? []), ...pickedTracks], [raw, pickedTracks])
  const scan = useMemo<ScanResult | null>(() => {
    if (!raw) return null
    const ids = new Set(hiddenIds)
    return { ...raw, tracks: allTracks.filter((t) => !isFolderHidden(t, hidden) && !ids.has(t.id)) }
  }, [raw, hidden, hiddenIds, allTracks])
  // 강의와 음악 가르기(사용자가 옮긴 것은 기억)
  const [kinds, setKinds] = useState<KindOverrides>(loadOverrides)
  // 「이름 고치기」: 고친 이름을 곡 전체에 반영한다(파일 태그는 그대로)
  const renames = useRenames()
  const tracks = useMemo(() => {
    const base = scan?.tracks ?? []
    const talk = classify(base, kinds)
    return base.map((t) => applyRename(talk.has(t.id) === !!t.talk ? t : { ...t, talk: talk.has(t.id) }, renames[t.id]))
  }, [scan, kinds, renames])
  const music = useMemo(() => tracks.filter((t) => !t.talk), [tracks])
  const moveKind = (t: Track, scope: 'one' | 'folder', talk: boolean) => {
    setKinds((o) => {
      const n: KindOverrides = { ids: { ...o.ids }, folders: { ...o.folders } }
      if (scope === 'folder') {
        n.folders[folderKey(t)] = talk ? 'talk' : 'music'
        for (const x of tracks) if (folderKey(x) === folderKey(t)) delete n.ids[x.id]
      } else n.ids[t.id] = talk ? 'talk' : 'music'
      saveOverrides(n)
      return n
    })
  }
  const [tab, setTab] = useState<Tab>('now')
  const [easy, setEasyState] = useState<boolean>(() => load('easy', false))
  const setEasy = (v: boolean) => { setEasyState(v); save('easy', v); if (v) setTab('now') }
  const [sleeping, setSleeping] = useState(false)
  const [folders, setFolders] = useState(false)
  const openSleep = useCallback(() => setSleeping(true), [])
  const closeSleep = useCallback(() => setSleeping(false), [])
  const closeFolders = useCallback(() => setFolders(false), [])
  const [reading, setReading] = useState(false)
  const closeReading = useCallback(() => setReading(false), [])
  const [battery] = useBattery()
  const [batteryOpen, setBatteryOpen] = useState(false)
  const closeBattery = useCallback(() => { setBatteryOpen(false); save('batteryAsked', true) }, [])
  // 처음 한 번: 배터리 절약에 걸려 있으면 안내한다
  useEffect(() => {
    if (battery && !battery.free && !load('batteryAsked', false)) setBatteryOpen(true)
  }, [battery])
  const edits = useEdits()
  // 재생기는 편집곡의 구간들도 곡처럼 안다
  // 다른 앱에서 「온음으로 열기」로 건네받았지만 내 음악에는 없는 곡(이번 한 번만 듣는다)
  const [guest, setGuest] = useState<Track | null>(null)
  const playable = useMemo(() => {
    const byId = new Map(tracks.map((t) => [t.id, t]))
    return [...tracks, ...edits.items.flatMap((e) => partTracks(e, byId)), ...(guest && !byId.has(guest.id) ? [guest] : [])]
  }, [tracks, edits.items, guest])
  const player = usePlayer(playable)
  const playerRef = useRef(player)
  playerRef.current = player
  const tracksRef = useRef(tracks)
  tracksRef.current = tracks
  // 업데이트 뒤 한 번: 새로워진 점. 처음 쓰는 사람에게는 띄우지 않는다
  const [news, setNews] = useState(false)
  const closeNews = useCallback(() => { setNews(false); save('notesSeen', NOTES.id) }, [])
  useEffect(() => {
    if (!tracks.length || load('notesSeen', '') === NOTES.id) return
    if (Object.keys(player.plays).length) setNews(true)
    else save('notesSeen', NOTES.id)
  }, [tracks.length > 0]) // eslint-disable-line react-hooks/exhaustive-deps
  // 아래 말씀은 늘 흐르고, 빠르기만 고른다
  const [verseSpeed, setVerseSpeedState] = useState<VerseSpeed>(() => load<VerseSpeed>('verseSpeed', 'mid'))
  const setVerseSpeed = (v: VerseSpeed) => { setVerseSpeedState(v); save('verseSpeed', v) }
  const output = useOutput(player)
  // 새 판: 화면 부분은 받아 두었다가 음악이 멈춰 있을 때 바꿔 끼우고, 휴대폰 쪽이 바뀐 판은 알린다
  setSeasonOn(useFlag('season', true))
  // 카드에 담긴 떠오르는 모양: 카드를 쓰기 시작하거나 만든 분이 고쳤을 때 한 번 적용(그 뒤 바꾸는 건 자유)
  const cards = useCards()
  const onCard = cards.list.find((e) => cardKey(e.c) === cards.on)?.c
  useEffect(() => {
    if (!onCard?.g) return
    const k = cardKey(onCard) + ':' + onCard.ts
    if (load<string>('glyphCard', '') === k) return
    save('glyphCard', k)
    setGlyph(onCard.g)
  }, [onCard])
  const updOn = useFlag('updateCheck', true)
  const [apk, setApk] = useState<Remote | null>(null)
  const upd = useUpd() // 새 판이 있으면 설정 탭에 점
  const playingRef = useRef(player.playing)
  playingRef.current = player.playing
  const runCheck = useCallback(async (force = false) => {
    const u = await checkUpdate(force).catch(() => null)
    if (u?.kind === 'apk' && (force || load('skipApk', '') !== u.r.sha)) setApk(u.r)
    return u
  }, [])
  useEffect(() => {
    appReady()
    if (hasPending()) { applyPending(); return }
    if (!isNative) return
    const t = window.setTimeout(() => { if (updOn) runCheck() }, 8000)
    const h = CapApp.addListener('resume', () => {
      if (hasPending() && !playingRef.current) applyPending()
      else if (updOn) runCheck()
    })
    return () => { window.clearTimeout(t); h.then((x) => x.remove()) }
  }, [updOn]) // eslint-disable-line react-hooks/exhaustive-deps
  const lists = usePlaylists()
  const vol = useVolume(player)
  // 휴대폰의 실제 음량을 알 때만, 이어폰·블루투스로 들을 때만 경고한다
  const loud = vol.native && vol.percent > SAFE_VOLUME && output?.kind !== 'speaker' && !output?.car // 차 스피커는 귀에 대지 않으니 경고하지 않는다

  // 설치형 앱: 휴대폰의 글자 크기 설정을 따라간다
  useEffect(() => {
    // 크게 할수록 덜 키운다(안드로이드 14의 비선형 글자 크기와 같은 생각). 화면이 깨지지 않게 150%에서 멈춘다.
    getFontScale().then((k) => {
      if (k && k !== 1) document.documentElement.style.fontSize = `${Math.round(Math.min(1.5, k > 1 ? 1 + (k - 1) * 0.6 : k) * 100)}%`
    })
  }, [])

  // 뒤로 버튼: 떠 있는 창부터 닫고, 그다음 「지금」으로, 그다음 앱을 뒤로 숨긴다(음악은 계속)
  useEffect(() => {
    if (!isNative) return
    const h = CapApp.addListener('backButton', () => {
      if (closers.length) closers[closers.length - 1]()
      else if (tab !== 'now') setTab('now')
      else CapApp.minimizeApp()
    })
    return () => { h.then((x) => x.remove()) }
  }, [tab])

  // 교회 카드 링크로 열렸을 때: 웹은 주소 # 뒤, 설치형 앱은 onum://c/…
  useEffect(() => {
    const fromHash = () => { if (receiveUrl(location.hash)) history.replaceState(null, '', location.pathname + location.search) }
    fromHash()
    if (!isNative) { window.addEventListener('hashchange', fromHash); return () => window.removeEventListener('hashchange', fromHash) }
    CapApp.getLaunchUrl().then((r) => { if (r?.url && !receiveUrl(r.url)) setOpened({ url: r.url, launch: true }) }).catch(() => {})
    const h = CapApp.addListener('appUrlOpen', (e) => { if (!receiveUrl(e.url)) setOpened({ url: e.url, launch: false }) })
    return () => { h.then((x) => x.remove()) }
  }, [])

  // 음악 파일로 열렸을 때(파일 관리자·메신저의 「온음으로 열기」): 내 음악을 다 읽은 뒤에 튼다
  const [opened, setOpened] = useState<{ url: string; launch: boolean } | null>(null)
  const [guestGo, setGuestGo] = useState('')
  const libReady = !!raw
  useEffect(() => {
    if (!opened || !libReady) return
    let off = false
    openAudio(opened.url, opened.launch).then((t) => {
      if (off) return
      setOpened(null)
      if (!t || t === 'skip') return
      const hit = tracksRef.current.find((x) => x.id === t.id) ?? tracksRef.current.find((x) => !!x.path && x.path === t.path)
      if (hit) {
        // 내 음악에 있는 곡: 같은 갈래(음악·강의) 목록으로 틀어 반복·가사·이어 듣기가 그대로 된다
        playerRef.current.playFrom(tracksRef.current.filter((x) => !!x.talk === !!hit.talk), hit.id)
      } else { setGuest(t); setGuestGo(t.id + ':' + Date.now()) }
      setTab('now')
    })
    return () => { off = true }
  }, [opened, libReady])
  // 내 음악에 없는 곡은 재생기가 그 곡을 알게 된 다음(다음 그리기)에 튼다
  useEffect(() => {
    if (guestGo && guest) playerRef.current.playFrom([guest], guest.id, undefined, true)
  }, [guestGo]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!scan || !raw || tracks.length === 0) return <><FirstScreen onDone={(r, h) => { setHidden(h); setRaw(r) }} /><IncomingSheet /></>

  const gn = player.goodnight
  return (
    <div className="app">
      <div className="statusbar" aria-hidden="true" />
      <main className={'main' + (easy ? ' no-tabs' : '') + (!easy && tab === 'now' ? ' with-strip' : '') + (player.current && tab !== 'now' && !easy ? ' with-mini' : '')}>
        {easy ? (
          <EasyScreen tracks={tracks} player={player} vol={vol} loud={loud} onNormal={() => setEasy(false)} onSleep={openSleep} />
        ) : (
          <>
            {tab === 'now' && <NowScreen tracks={tracks} player={player} vol={vol} loud={loud} output={output} lists={lists} edits={edits} onSleep={openSleep} />}
            {tab === 'music' && <MusicScreen tracks={tracks} scan={scan} player={player} lists={lists} onPlayed={() => setTab('now')} onKind={moveKind} hide={hide} />}
            {tab === 'lists' && <ListsScreen tracks={tracks} music={music} player={player} lists={lists} edits={edits} onPlayed={() => setTab('now')} hide={hide} notSame={notSame} />}
            {tab === 'rest' && <RestScreen player={player} music={music} />}
            {tab === 'set' && <SettingsScreen easy={easy} setEasy={setEasy} onFolders={() => setFolders(true)} battery={battery} onBattery={() => setBatteryOpen(true)} verseSpeed={verseSpeed} setVerseSpeed={setVerseSpeed} player={player} onNews={() => setNews(true)} onCheck={runCheck} />}
          </>
        )}
      </main>
      {!easy && tab === 'now' && <VerseStrip moving speed={verseSpeed} onOpen={() => setReading(true)} />}
      {reading && <ReadPage onClose={closeReading} />}
      {!easy && player.current && tab !== 'now' && <Mini player={player} />}
      {!easy && (
        <nav className="tabs" aria-label={tx("주요 메뉴")}>
          {TABS.map(([id, label, ic]) => (
            <button key={id} className={tab === id ? 'on' : undefined} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}
              aria-label={id === 'set' && upd !== 'none' ? tx("{0} · 새 판이 있어요", label) : undefined}>
              <span className="tab-ic"><Icon n={ic} s={24} w={tab === id ? 2.4 : 2} />{id === 'set' && upd !== 'none' && <span className="tab-dot" aria-hidden="true" />}</span>{label}
            </button>
          ))}
        </nav>
      )}
      {newN > 0 && <p className="toast" role="status">{tx("새 곡 {0}곡이 들어왔어요", newN)}</p>}
      {vol.flash && !newN && (tab !== 'now' || easy) && (
        <p className={'toast' + (loud ? ' over' : '')} role="status">{tx("음량 ")}<span className="num">{vol.percent}%</span>{loud && tx(" · 권장 음량을 넘었어요")}</p>
      )}
      <AiBar hidden={!!aiT} lift={!easy && tab === 'now'} wide={!(player.current && tab !== 'now' && !easy)} onOpen={(id) => { const t = tracks.find((x) => x.id === id); if (t) setAiT(t) }} />
      {aiT && <KaraokePage t={aiT} player={player} output={output} onClose={closeAiT} />}
      {sleeping && <SleepSheet player={player} onClose={closeSleep} />}
      {folders && <ManagePage tracks={allTracks} hidden={hidden} setHidden={setHidden} hide={hide} onClose={closeFolders} />}
      {news && !batteryOpen && <WhatsNew onClose={closeNews} />}
      {apk && !news && !batteryOpen && <UpdateSheet r={apk} onClose={() => setApk(null)} />}
      {batteryOpen && <BatteryPage b={battery} onClose={closeBattery} />}
      <IncomingSheet />
      {gn && <GoodnightScreen g={gn} onClose={player.dismissGoodnight} onResume={() => { player.dismissGoodnight(); player.toggle() }} />}
    </div>
  )
}

/** 다른 탭에서 보이는 작은 재생 단추: 동그라미 하나, 테두리가 곡이 흘러간 만큼 차오른다 */
function Mini({ player }: { player: Player }) {
  const x = info(player.current!)
  const p = Math.min(1, player.time / (player.duration || 1))
  const C = 2 * Math.PI * 27
  return (
    <button className="mini" onClick={player.toggle} aria-label={(player.playing ? tx("일시 정지") : tx("재생")) + ' · ' + x.song}>
      <svg className="mini-ring" viewBox="0 0 60 60" aria-hidden="true">
        <circle cx="30" cy="30" r="27" className="mr-bg" />
        <circle cx="30" cy="30" r="27" className="mr-fg" style={{ strokeDasharray: C, strokeDashoffset: C * (1 - p) }} />
      </svg>
      <Icon n={player.playing ? 'pause' : 'play'} s={24} />
    </button>
  )
}
