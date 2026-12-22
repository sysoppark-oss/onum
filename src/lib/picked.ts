// 「폴더·파일 골라 추가」로 가져온 곡(설치형 앱). 파일은 제자리에 두고 content:// 주소로 읽는다.
// 가져온 곡의 정보는 이 기기(localStorage onum.picked)에만 저장한다. 파일은 지우지 않는다.
import { useSyncExternalStore } from 'react'
import { Capacitor } from '@capacitor/core'
import { fromName, type Track } from './library'
import { load, save } from './store'
import { releasePicked } from './native'

export interface Picked {
  uri: string // content:// 주소
  name: string // 파일 이름
  size: number
  duration: number // 초
  title: string
  artist: string
  folder: string // 보여 줄 끝 폴더 이름
  folderPath?: string // 폴더를 가르는 상대 경로(예: Music/찬양)
  tree?: string // 폴더로 가져왔을 때 그 폴더의 트리 주소(폴더를 뺄 때 권한을 내려놓는다)
  added: number // 추가한 때(초)
}

const KEY = 'picked'
let cur: Picked[] = load<Picked[]>(KEY, [])
if (!Array.isArray(cur)) cur = []
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const commit = (list: Picked[]) => { cur = list; save(KEY, list); emit() }

export function usePicked(): Picked[] {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => cur)
}
export const loadPicked = (): Picked[] => cur
export const pickedId = (uri: string) => 'saf:' + uri
/** 스캔한 곡의 id("이름|크기")와 같은 기준: 같은 곡을 두 번 보여 주지 않는다 */
export const pickedKey = (p: Pick<Picked, 'name' | 'size'>) => `${p.name}|${p.size}`

/** 새로 가져온 곡을 더한다. 이미 가져온 주소는 그대로 두고 새 곡 수를 돌려준다.
 *  폴더에서 가져왔으면 tree(폴더 주소)를 함께 기억하고, 쓰이지 않게 된 폴더 권한은 바로 내려놓는다. */
export function addPicked(incoming: Picked[], tree?: string): number {
  if (!incoming.length) {
    if (tree) releasePicked(tree)
    return 0
  }
  const byUri = new Map(cur.map((p) => [p.uri, p]))
  const byKey = new Map(cur.map((p) => [pickedKey(p), p.uri]))
  let added = 0
  for (const p of incoming) {
    if (!p.uri) continue
    const item = tree ? { ...p, tree } : p
    const had = byUri.get(p.uri)
    if (had) { byUri.set(p.uri, { ...had, ...item, added: had.added }); continue }
    // 다른 폴더·파일로 이미 가져온 같은 곡(이름|크기)은 또 담지 않는다
    if (byKey.has(pickedKey(p))) continue
    added++
    byUri.set(p.uri, item)
    byKey.set(pickedKey(p), p.uri)
  }
  commit([...byUri.values()])
  if (tree && !cur.some((p) => p.tree === tree)) releasePicked(tree)
  return added
}

/** 가져온 곡을 뺀다(파일은 그대로 두고, 이 앱의 읽기 권한만 내려놓는다) */
export function removePicked(tracks: Pick<Picked, 'uri'>[]): void {
  if (!tracks.length) return
  const uris = new Set(tracks.map((t) => t.uri))
  const hit = cur.filter((p) => uris.has(p.uri))
  commit(cur.filter((p) => !uris.has(p.uri)))
  for (const u of uris) releasePicked(u)
  // 폴더에서 가져온 곡은 이제 그 폴더에 남은 곡이 없을 때만 폴더 권한을 내려놓는다
  const trees = new Set(hit.map((p) => p.tree).filter((t): t is string => !!t))
  for (const t of trees) if (!cur.some((p) => p.tree === t)) releasePicked(t)
}

/** 가져온 폴더 하나(같은 folderPath)를 통째로 뺀다 */
export function removePickedFolder(folderPath: string): number {
  const hit = cur.filter((p) => (p.folderPath || p.folder) === folderPath)
  removePicked(hit)
  return hit.length
}

/** 가져온 곡 정보를 재생기·목록이 쓰는 곡으로 */
export function pickedToTrack(p: Picked): Track {
  const file = p.name || 'music'
  const known = !!p.artist && p.artist !== '<unknown>'
  const base = p.title || fromName(file).title
  const guess = known ? null : fromName(base)
  return {
    id: pickedId(p.uri),
    url: Capacitor.convertFileSrc(p.uri),
    title: guess?.artist ? guess.title : base,
    artist: known ? p.artist : guess?.artist || '',
    album: '',
    folder: p.folder || '',
    folderPath: p.folderPath || undefined,
    duration: p.duration,
    added: p.added * 1000,
    saf: p.uri,
  }
}
