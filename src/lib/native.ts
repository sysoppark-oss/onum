import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { cardText, getChurch } from './church'
import { fromName, type ScanResult, type Track } from './library'
import { applyRenames } from './renames'
import { load, save } from './store'

interface NativeTrack {
  id: number; title: string; artist: string; album: string; albumId: number
  duration: number; path: string; folder: string; folderPath?: string; added: number; size: number
  talkFlag?: boolean; genre?: string; bitrate?: number
}

/** 「폴더·파일 골라 추가」(SAF)로 가져온 곡 하나의 정보 */
export interface PickedNative {
  uri: string; name: string; size: number; folder: string; folderPath?: string
  duration: number; title: string; artist: string; added: number
}

/** 소리가 나가는 곳 */
export interface Output { kind: 'speaker' | 'wired' | 'bluetooth'; name?: string; car?: boolean }

/** 휴대폰 미디어 음량: value는 0~max 단계 */
export interface Volume { value: number; max: number }

interface MusicScanPlugin {
  saveLrc(opts: { name: string; text: string; path?: string }): Promise<{ saved: boolean }>
  scan(opts: { minMs: number }): Promise<{ tracks: NativeTrack[]; skippedFolder: number }>
  refresh(): Promise<void>
  openAudio(opts: { uri: string; launch?: boolean }): Promise<{ skip?: boolean; name?: string; size?: number; path?: string; duration?: number; title?: string; artist?: string; temp?: boolean }>
  pickFolder(opts: { minMs: number; start?: string }): Promise<{ cancelled?: boolean; tree?: string; name?: string; tracks?: PickedNative[]; truncated?: boolean }>
  pickFiles(opts: { minMs: number }): Promise<{ cancelled?: boolean; tracks?: PickedNative[]; tooMany?: boolean }>
  releaseUri(opts: { uri: string }): Promise<void>
  addListener(event: 'libraryChanged', fn: () => void): Promise<PluginListenerHandle>
  art(opts: { id: number; albumId: number; size: number }): Promise<{ dataUrl?: string }>
  nowPlaying(opts: { playing: boolean; stop?: boolean; title?: string; artist?: string; brand?: string; pos?: number; dur?: number; rate?: number }): Promise<void>
  output(): Promise<Output>
  fontScale(): Promise<{ scale: number }>
  battery(): Promise<{ free: boolean; maker: string }>
  askNearby(): Promise<Output>
  analyze(opts: { path: string; bars: number }): Promise<{ rms: number[]; lufs?: number; head?: number; tail?: number }>
  quiet(opts: { path: string }): Promise<{ q: number[]; n: number }>
  askBattery(): Promise<void>
  appSettings(): Promise<void>
  volume(): Promise<Volume>
  setVolume(opts: { value: number }): Promise<Volume>
  addListener(event: 'volumeChanged', fn: (v: Volume) => void): Promise<PluginListenerHandle>
  addListener(event: 'outputChanged', fn: (o: Output) => void): Promise<PluginListenerHandle>
  addListener(event: 'mediaAction', fn: (a: MediaAction) => void): Promise<PluginListenerHandle>
  addListener(event: 'exportProgress', fn: (p: { f: number }) => void): Promise<PluginListenerHandle>
  openUrl(opts: { url: string }): Promise<void>
  exportClips(opts: { parts: { path: string; s: number; e: number }[]; name: string }): Promise<{ where: string }>
  pcmWrite(opts: { b64: string; first: boolean }): Promise<void>
  pcmSave(opts: { name: string; sub: string }): Promise<{ where: string }>
  aiInfo(opts: { id: string }): Promise<{ model: boolean; files?: string[] }>
  aiSplit(opts: { path: string; id: string; dur: number; title: string; done: string }): Promise<{ files: string[]; ms: number }>
  aiCancel(): Promise<void>
  aiDelete(opts: { id: string }): Promise<void>
  aiDownloadModel(): Promise<{ ok: boolean; bytes: number; sha256: string; already?: boolean }>
  aiModelCancel(): Promise<void>
  addListener(event: 'aiProgress', fn: (p: { id: string; f: number }) => void): Promise<PluginListenerHandle>
  addListener(event: 'aiModelProgress', fn: (p: { f: number; got: number; total: number }) => void): Promise<PluginListenerHandle>
  addListener(event: 'pickProgress', fn: (p: { found: number }) => void): Promise<PluginListenerHandle>
}

const MusicScan = registerPlugin<MusicScanPlugin>('MusicScan')

export const isNative = Capacitor.isNativePlatform()

export async function scanDevice(): Promise<ScanResult> {
  const r = await MusicScan.scan({ minMs: 30000 })
  const tracks: Track[] = r.tracks.map((n) => {
    const file = n.path.split('/').pop() || ''
    const known = !!n.artist && n.artist !== '<unknown>'
    // 태그가 없으면 "가수 - 제목" 꼴의 이름에서 가수를 찾아본다
    const guess = known ? null : fromName(n.title || file)
    return applyRenames({
      id: `${file}|${n.size}`,
      url: Capacitor.convertFileSrc(n.path),
      title: guess?.artist ? guess.title : n.title || file,
      artist: known ? n.artist : guess?.artist || '',
      // 휴대폰은 앨범 태그가 없으면 폴더 이름을 앨범 자리에 넣는다. 그건 앨범이 아니다.
      album: n.album && n.album !== n.folder && n.album !== '<unknown>' ? n.album : '',
      folder: n.folder,
      folderPath: n.folderPath || undefined,
      duration: n.duration,
      added: n.added * 1000,
      nativeId: n.id,
      albumId: n.albumId,
      talkFlag: n.talkFlag,
      path: n.path,
      genre: n.genre,
      bitrate: n.bitrate || undefined,
    })
  })
  tracks.sort((a, b) => a.title.localeCompare(b.title, 'ko'))
  return { tracks, skippedShort: 0, skippedFolder: r.skippedFolder }
}

/** 다른 앱이 건넨 음악 파일(content://·file://)을 곡으로 바꾼다. 열 수 없으면 null, 다시 켠 것이라 건너뛸 때는 'skip' */
export async function openAudio(uri: string, launch = false): Promise<Track | 'skip' | null> {
  if (!isNative || !/^(content|file):/i.test(uri)) return null
  const r = await MusicScan.openAudio({ uri, launch }).catch(() => null)
  if (!r) return null
  if (r.skip) return 'skip'
  if (!r.path || !r.name) return null
  const guess = r.artist ? null : fromName(r.title || r.name)
  return applyRenames({
    id: `${r.name}|${r.size ?? 0}`,
    url: Capacitor.convertFileSrc(r.path),
    title: guess?.artist ? guess.title : r.title || fromName(r.name).title,
    artist: r.artist || guess?.artist || '',
    album: '',
    folder: '',
    duration: r.duration ?? 0,
    added: Date.now(),
    path: r.path,
  })
}

/** 가져온 폴더·파일 결과 */
export interface PickResult {
  cancelled: boolean
  name?: string
  tree?: string
  tracks: PickedNative[]
  truncated?: boolean
  /** 파일 고르기에서 한 번에 담을 수 있는 수(50)를 넘겼다 */
  tooMany?: boolean
}

/** 「폴더 고르기」 창을 열고, 고른 폴더 안의 음악 파일을 가져온다(설치형 앱).
 *  전에 고른 폴더가 있으면 그곳에서 창을 연다(처음에는 Music) */
export async function pickFolderOnDevice(): Promise<PickResult> {
  if (!isNative) return { cancelled: true, tracks: [] }
  const last = load('lastPickTree', '')
  const r = await MusicScan.pickFolder({ minMs: 30000, start: typeof last === 'string' && last ? last : undefined })
  if (r.tree) save('lastPickTree', r.tree)
  return { cancelled: !!r.cancelled, name: r.name || '', tree: r.tree, tracks: r.tracks || [], truncated: !!r.truncated }
}

/** 「파일 고르기」 창을 열고, 고른 음악 파일들을 가져온다(여러 개 고를 수 있다) */
export async function pickFilesOnDevice(): Promise<PickResult> {
  if (!isNative) return { cancelled: true, tracks: [] }
  const r = await MusicScan.pickFiles({ minMs: 30000 })
  return { cancelled: !!r.cancelled, tracks: r.tracks || [], tooMany: !!r.tooMany }
}

/** 가져온 곡을 뺐을 때 파일 읽기 권한을 내려놓는다 */
export function releasePicked(uri: string): void {
  if (isNative) MusicScan.releaseUri({ uri }).catch(() => {})
}

/** 「폴더 고르기」로 큰 폴더를 훑는 동안 지금까지 찾은 곡 수를 알려 준다 */
export function onPickProgress(fn: (p: { found: number }) => void): () => void {
  if (!isNative) return () => {}
  const h = MusicScan.addListener('pickProgress', fn)
  return () => { h.then((x) => x.remove()).catch(() => {}) }
}

/** 휴대폰에 음악·다운로드 폴더를 다시 살펴보게 한다(목록에 아직 안 올라온 곡). */
export function refreshLibrary(): Promise<void> {
  return isNative ? MusicScan.refresh().catch(() => {}) : Promise.resolve()
}

/** 휴대폰 음악 목록이 바뀌면(새 곡을 받음·지움) 불린다. 돌려주는 함수로 끈다. */
export function onLibraryChanged(fn: () => void): () => void {
  if (!isNative) return () => {}
  const h = MusicScan.addListener('libraryChanged', fn)
  return () => { h.then((x) => x.remove()) }
}

const artCache = new Map<number, Promise<string | undefined>>()
export function nativeArt(t: Track): Promise<string | undefined> {
  if (!isNative || t.nativeId == null) return Promise.resolve(undefined)
  let p = artCache.get(t.nativeId)
  if (!p) {
    p = MusicScan.art({ id: t.nativeId, albumId: t.albumId ?? -1, size: 320 })
      .then((r) => r.dataUrl)
      .catch(() => undefined)
    artCache.set(t.nativeId, p)
  }
  return p
}

/** 재생 알림·잠금 화면을 지금 상태로. t가 없으면 알림을 없앤다. */
export function setNowPlaying(playing: boolean, t?: Track, pos = 0, dur = 0, rate = 1): void {
  if (!isNative) return
  if (!t) { MusicScan.nowPlaying({ playing: false, stop: true }).catch(() => {}); return }
  const c = getChurch()
  // 잠금 화면 그림·홈 화면 위젯 맨 위에 보일 한 줄(카드가 있으면 「…에서 드리는 온음」)
  MusicScan.nowPlaying({ playing, title: t.title, artist: t.artist, brand: c ? cardText(c) : '', pos, dur, rate }).catch(() => {})
}

export interface MediaAction { action: 'play' | 'pause' | 'next' | 'prev' | 'seek'; pos?: number }
/** 알림·잠금 화면·차 버튼 */
export function onMediaAction(fn: (a: MediaAction) => void): () => void {
  if (!isNative) return () => {}
  const h = MusicScan.addListener('mediaAction', fn)
  return () => { h.then((x) => x.remove()).catch(() => {}) }
}

export function getOutput(): Promise<Output | null> {
  if (import.meta.env.DEV && !isNative) {
    // 시험용: ?out=speaker|wired|bt|car
    const q = new URLSearchParams(location.search).get('out')
    if (q) return Promise.resolve(q === 'bt' ? { kind: 'bluetooth', name: 'Galaxy Buds2 Pro' } : q === 'car' ? { kind: 'bluetooth', name: 'SsangYong', car: true } : { kind: q as Output['kind'] })
  }
  return isNative ? MusicScan.output().catch(() => null) : Promise.resolve(null)
}

export function onOutput(fn: (o: Output) => void): () => void {
  if (!isNative) return () => {}
  const h = MusicScan.addListener('outputChanged', fn)
  return () => { h.then((x) => x.remove()).catch(() => {}) }
}

/** 휴대폰 설정의 글자 크기 배율 (보통 1, 크게 하면 1.3~2) */
export function getFontScale(): Promise<number | null> {
  return isNative ? MusicScan.fontScale().then((r) => r.scale).catch(() => null) : Promise.resolve(null)
}

export function getVolume(): Promise<Volume | null> {
  return isNative ? MusicScan.volume().catch(() => null) : Promise.resolve(null)
}

export function setVolume(value: number): void {
  if (isNative) MusicScan.setVolume({ value }).catch(() => {})
}

/** 휴대폰 옆의 음량 버튼을 눌렀을 때도 불린다 */
export function onVolume(fn: (v: Volume) => void): () => void {
  if (!isNative) return () => {}
  const h = MusicScan.addListener('volumeChanged', fn)
  return () => { h.then((x) => x.remove()).catch(() => {}) }
}

/** 배터리 최적화에서 빠져 있는지. 설치형 앱이 아니면 null */
export function getBattery(): Promise<{ free: boolean; maker: string } | null> {
  return isNative ? MusicScan.battery().catch(() => null) : Promise.resolve(null)
}
export function askBattery(): void { if (isNative) MusicScan.askBattery().catch(() => {}) }
export function openAppSettings(): void { if (isNative) MusicScan.appSettings().catch(() => {}) }

/** 설치형 앱: 휴대폰이 직접 곡을 나눠 재기(구간마다 rms, 전체 소리 크기) */
export function nativeAnalyze(path: string, bars: number): Promise<{ rms: number[]; lufs?: number; head?: number; tail?: number; side?: 0 | 1 | 2 } | null> {
  return isNative ? MusicScan.analyze({ path, bars }).catch(() => null) : Promise.resolve(null)
}

/** 설치형 앱: 강의를 처음부터 끝까지 재어 조용한 구간(1/100초 단위 [시작, 끝, …]) */
export function nativeQuiet(path: string): Promise<number[] | null> {
  return isNative ? MusicScan.quiet({ path }).then((r) => r.q).catch(() => null) : Promise.resolve(null)
}

/** 차 오디오인지 알아보려고 "근처 기기" 권한을 묻는다 */
export function askNearby(): Promise<Output | null> {
  return isNative ? MusicScan.askNearby().catch(() => null) : Promise.resolve(null)
}

/** 편집곡을 진짜 음악 파일(.m4a)로 「음악/온음」에 저장(설치형 앱) */
export async function nativeExport(parts: { path: string; s: number; e: number }[], name: string, onProgress: (f: number) => void): Promise<string> {
  const h = await MusicScan.addListener('exportProgress', (p) => onProgress(p.f))
  try { return (await MusicScan.exportClips({ parts, name })).where } finally { h.remove() }
}

/** 새 시험판 내려받기를 브라우저로 연다 */
export function openDownload(url: string): Promise<boolean> {
  return isNative ? MusicScan.openUrl({ url }).then(() => true, () => false) : Promise.resolve(false)
}

/** 바깥 웹 페이지 열기(설치형 앱은 휴대폰 브라우저로) */
export function openWeb(url: string): void {
  if (isNative) MusicScan.openUrl({ url }).catch(() => window.open(url, '_blank', 'noopener'))
  else window.open(url, '_blank', 'noopener')
}

/** 가사를 곡 옆에 .lrc로: 저장 위치 창을 곡 폴더에서 연다. 저장했으면 true */
export async function saveLrcNative(name: string, text: string, path?: string): Promise<boolean> {
  try { return (await MusicScan.saveLrc({ name, text, path })).saved } catch { return false }
}

/** 노래방 녹음(섞은 PCM 16비트 스테레오)을 「음악/온음/노래방」에 .m4a로 저장(설치형 앱) */
export async function nativeSavePcm(pcm: Int16Array, name: string, onProgress: (f: number) => void): Promise<string> {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  const STEP = 384 * 1024
  for (let i = 0; i < bytes.length; i += STEP) {
    const part = bytes.subarray(i, Math.min(bytes.length, i + STEP))
    let bin = ''
    for (let j = 0; j < part.length; j += 0x8000) bin += String.fromCharCode(...part.subarray(j, j + 0x8000))
    await MusicScan.pcmWrite({ b64: btoa(bin), first: i === 0 })
    onProgress(0.8 * Math.min(1, (i + STEP) / bytes.length))
  }
  const r = await MusicScan.pcmSave({ name, sub: '노래방' })
  onProgress(1)
  return r.where
}

/** 노래방 AI 반주(설치형 앱): 휴대폰 안에서 모델을 돌린다 */
export const nativeAi = {
  info: (id: string) => MusicScan.aiInfo({ id }),
  split: (path: string, id: string, dur: number, title: string, done: string) => MusicScan.aiSplit({ path, id, dur, title, done }),
  cancel: () => MusicScan.aiCancel(),
  remove: (id: string) => MusicScan.aiDelete({ id }),
  onProgress: (fn: (p: { id: string; f: number }) => void) => MusicScan.addListener('aiProgress', fn),
  /** 가수 목소리 지우기 AI 모델(HTDemucs, 약 98MB)을 내려받는다(사용자 확인 뒤에만 부른다) */
  downloadModel: () => MusicScan.aiDownloadModel(),
  cancelModel: () => MusicScan.aiModelCancel(),
  onModelProgress: (fn: (p: { f: number; got: number; total: number }) => void) => MusicScan.addListener('aiModelProgress', fn),
  src: (file: string) => Capacitor.convertFileSrc(file),
}
