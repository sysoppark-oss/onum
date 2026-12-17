// 사용법 영상: 절차마다 실제 화면을 찍고 설명 목소리를 입힌 짧은 영상(public/help/*.mp4, 앱에 담겨 있어 인터넷 없이 나온다).
// 설명 목소리가 한국어뿐이라 한국어 화면에서만 보인다. 영상 아래에는 같은 말을 글로도 적는다.
import { useState } from 'react'
import { lang } from '../lib/i18n'
import { Icon } from './common'

export interface Clip { id: string; title: string; sec: number; steps: string[] }
export const CARD_CLIPS: Clip[] = [
  { id: 'card1', title: "카드 만들기", sec: 27, steps: ["쉼 탭에서 카드 관리를 누릅니다.", "새 카드 만들기를 누릅니다.", "선물, 커플, 감사 가운데 종류를 고릅니다.", "받는 분과 보내는 분을 적으면, 위에 카드가 미리 보입니다.", "카드 그림은 스물네 가지 가운데 고릅니다.", "고칠 때 쓸 비밀번호를 정합니다. 잊으면 고칠 수 없으니, 꼭 적어 두세요.", "카드 만들기를 누르면 완성입니다."] },
  { id: 'card2', title: "카드 보내기", sec: 17, steps: ["만든 카드를 열면, 이렇게 카드가 보입니다.", "아래에 QR 코드가 있습니다. 받는 분이 휴대폰 카메라로 찍으면 카드가 열립니다.", "멀리 있는 분에게는 링크 보내기를 눌러, 카톡이나 문자로 보냅니다."] },
  { id: 'card3', title: "카드 받기와 바꿔 쓰기", sec: 21, steps: ["받은 링크나 QR을 열면, 카드를 받았다는 창이 뜹니다.", "지금 쓰기를 누르면 바로 내 화면에 붙습니다. 담아 두기만 할 수도 있습니다.", "재생 화면 맨 위에 카드가 이렇게 보입니다.", "받은 카드와 보낸 카드는 목록에 모여 있습니다. 눌러서 다른 카드로 바꿔 쓸 수 있습니다."] },
  { id: 'card4', title: "카드 고치기와 비밀번호", sec: 23, steps: ["내가 만든 카드를 열고, 아래에서 카드 고치기를 누릅니다.", "만들 때 정한 비밀번호를 넣습니다.", "내용을 고칩니다.", "저장한 뒤 QR이나 링크를 다시 보내면, 받은 분의 카드도 새것으로 바뀝니다.", "비밀번호를 잊었다면, 이 내용으로 새 카드 만들기를 눌러 새 비밀번호로 다시 만듭니다."] },
]
export const KARA_CLIPS: Clip[] = [
  { id: 'kara1', title: "노래연습 시작하기", sec: 19, steps: ["곡을 듣다가, 위에 있는 노래연습을 누르면 바로 그 곡으로 시작합니다.", "쉼 탭의 노래연습에서 부를 곡을 고를 수도 있습니다.", "곡을 찾아서, 부르기를 누릅니다.", "노래연습 화면이 열립니다. 가사를 넣어 두면 노래를 따라 가사가 나옵니다."] },
  { id: 'kara2', title: "가수 목소리 줄이기", sec: 30, steps: ["가수 목소리를 그대로, 조금, 많이, 최대 가운데 골라 바로 줄일 수 있습니다.", "더 깨끗한 반주를 원하면, AI로 가수 목소리 지우기를 누릅니다.", "처음 한 번은 몇 분 걸립니다. 다른 메뉴로 가거나 화면을 꺼도 계속 만들고, 다 되면 알려 줍니다.", "다 만든 뒤에는, 가수 목소리를 다 지울지, 조금 남길지, 많이 남길지 고를 수 있습니다. 노래는 휴대폰 밖으로 나가지 않습니다."] },
  { id: 'kara5', title: "AI로 가수 목소리 지우기", sec: 44, steps: ["노래연습 화면에서, AI로 가수 목소리 지우기를 누릅니다.", "휴대폰이 곡을 직접 계산해서, 목소리만 떼어 낸 깨끗한 반주를 만듭니다. 처음 한 번은 곡 길이에 따라 몇 분 걸립니다.", "기다리는 동안 다른 메뉴로 가거나 화면을 꺼도 계속 만듭니다. 다 되면 알려 줍니다.", "다 만들면, 가수 목소리를 다 지울지, 조금 남길지, 많이 남길지 고릅니다. 조금 남기면 따라 부르기 쉽습니다.", "원곡으로를 누르면 원래 노래가 나오고, AI 반주로를 누르면 다시 반주가 나옵니다.", "한 번 만든 반주는 저장되어, 다음부터는 바로 나옵니다. 노래는 휴대폰 밖으로 나가지 않습니다."] },
  { id: 'kara3', title: "키와 빠르기", sec: 16, steps: ["키는 반음씩 올리고 내립니다. 가운데를 누르면 원래 키로 돌아갑니다.", "빠르기는 느리게, 보통, 빠르게 가운데 고릅니다. 빠르기를 바꿔도 키는 그대로입니다.", "고른 키와 빠르기는 곡마다 기억합니다."] },
  { id: 'kara4', title: "부르고 저장하기", sec: 29, steps: ["먼저 마이크 켜서 크기 맞추기를 눌러, 내 목소리 크기를 맞춥니다.", "녹음하며 부르기를 누르면, 반주가 나오고 내 노래가 녹음됩니다. 이어폰을 끼면 더 깨끗합니다.", "다 부르면, 그만 부르기를 누릅니다.", "점수가 나옵니다. 들어보기로 내 노래를 들어 보고, 박자와 목소리 크기를 맞춥니다.", "반주와 섞어 저장을 누르면, 내 목록의 내가 부른 노래에 모입니다."] },
]

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
/** 영상을 틀면 듣던 음악은 멈춘다(설명 목소리와 겹치지 않게) */
const quiet = () => window.dispatchEvent(new Event('onum:quiet'))

export function HelpClips({ clips }: { clips: Clip[] }) {
  const [on, setOn] = useState<string | null>(null)
  if (lang !== 'ko') return null
  return (
    <section className="hclips" aria-label="영상으로 보기">
      <h3 className="hclips-h">영상으로 보기</h3>
      <ul>
        {clips.map((c) => (
          <li key={c.id}>
            <button className="hclip-b" aria-expanded={on === c.id} onClick={() => setOn(on === c.id ? null : c.id)}>
              <span className="hclip-i"><Icon n="play" s={16} /></span>
              <b>{c.title}</b>
              <span className="num">{mmss(c.sec)}</span>
            </button>
            {on === c.id && (
              <figure className="hclip-v">
                <video src={`${import.meta.env.BASE_URL}help/${c.id}.mp4`} controls autoPlay playsInline preload="auto" onPlay={quiet} aria-label={c.title} />
                <figcaption><ol>{c.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></figcaption>
              </figure>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
