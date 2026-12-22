// 곡의 보이는 제목·가수 이름 고치기: 이 기기에만 저장하고 음악 파일의 태그는 건드리지 않는다.
// 예전에 고친 이름이 곡에 덮여 있어도, 원래 값(origTitle·origArtist)을 함께 두어 되돌리거나 다시 고칠 수 있다.
import { useSyncExternalStore } from 'react'
import { load, save } from './store'
import type { Track } from './library'

export interface Rename { title?: string; artist?: string }
export type Renames = Record<string, Rename>
const KEY = 'renames'
let cur: Renames = load<Renames>(KEY, {})
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export function getRename(id: string): Rename | undefined { return cur[id] }
export function useRenames(): Renames {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => cur)
}

/** 이름을 고친다. 둘 다 비우거나 원래 값과 같으면 지운다 */
export function setRename(id: string, r: Rename | null): void {
  const n = { ...cur }
  if (r && (r.title || r.artist)) n[id] = { ...r }
  else delete n[id]
  cur = n
  save(KEY, n)
  emit()
}

/** 고친 이름을 곡에 덮어쓴다(파일 태그는 그대로). 고친 것이 없으면 원래 값으로 돌린다 */
export function applyRename<T extends Track>(t: T, r?: Rename): T {
  const x = r ?? cur[t.id]
  const baseTitle = t.origTitle ?? t.title
  const baseArtist = t.origArtist !== undefined ? t.origArtist : t.artist
  if (!x) {
    if (t.origTitle !== undefined || t.origArtist !== undefined) {
      const n: T = { ...t, title: baseTitle, artist: baseArtist }
      delete n.origTitle
      delete n.origArtist
      return n
    }
    return t
  }
  return { ...t, origTitle: baseTitle, origArtist: baseArtist, title: x.title || baseTitle, artist: x.artist != null ? x.artist : baseArtist }
}

export function applyRenames<T extends Track>(t: T): T { return applyRename(t) }
