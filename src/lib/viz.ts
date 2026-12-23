// 소리 모양: 파형(곡 전체를 미리 그린 것) · 콘솔식 실시간(레벨 미터·스펙트럼·스테레오 위상)
import { useSyncExternalStore } from 'react'
import { load, save } from './store'

export type Viz = 'shape' | 'meter' | 'spec' | 'phase'
// name: 읽어 주는 전체 이름(aria-label·안내), short: 지금 화면 알약 버튼에 쓰는 짧은 이름
export const VIZ: { id: Viz; name: string; short: string }[] = [
  { id: 'shape', name: '파형', short: '파형' }, { id: 'meter', name: '레벨 미터', short: '레벨' }, { id: 'spec', name: '스펙트럼', short: '스펙트럼' },
  { id: 'phase', name: '스테레오 위상', short: '위상' },
]
/** 콘솔식(실시간)인지: 이때만 소리가 분석 길을 지난다 */
export const live = (v: Viz) => v === 'meter' || v === 'spec' || v === 'phase'

// 기본 소리 모양은 스펙트럼(저장값이 없거나 처음 실행할 때). 사용자가 고른 저장값은 그대로 존중한다.
let cur: Viz = load<Viz>('viz', 'spec')
if (!VIZ.some((x) => x.id === cur)) cur = 'spec'
const subs = new Set<() => void>()
export const getViz = () => cur
export function setViz(v: Viz) { cur = v; save('viz', v); subs.forEach((f) => f()) }
export const useViz = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => cur)
