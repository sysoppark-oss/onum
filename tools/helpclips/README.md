# 사용법 영상 다시 만들기

`public/help/*.mp4`(지금 18편: 소개 1 · 기본 듣기 5 · 노래연습 5 · 카드 4 · 큐 모드 1 · 쉼 2)는 실제 앱 화면을 찍고 합성 목소리를 입혀 만든다.

1. `npx vite build && npx vite preview --port 4173`
2. 시연용 곡 몇 개를 `/tmp/film/music/`에 「가수 - 제목.mp3」 이름으로 둔다(저장소에는 넣지 않는다).
3. `python3 film.py cards kara` — 화면을 찍어 `/tmp/film/shots/`에, 장면과 설명 글을 `steps-cards-kara.json`에 남긴다.
   AI 영상은 `python3 film.py kara5`: 먼저 `dist/models/`(모델)와 `dist/ort/`(계산기)를 PC 웹 올리기 과정처럼 넣어 둔다. 30초가 넘는 짧은 곡 「이른비 - 첫눈 오는 길.mp3」를 쓴다.
4. `python3 make.py steps-cards-kara.json` (한 편만: 뒤에 `kara2`처럼 이름을 붙인다) — 설명 글을 목소리로 바꾸고(sherpa-onnx 1.x + vits-mimic3-ko_KO-kss_low) 장면마다 붙여 `/tmp/film/out/*.mp4`로 만든다.
5. mp4를 `public/help/`에 넣고, `src/ui/HelpClips.tsx`의 길이(sec)와 설명 글을 `out/meta.json`에 맞춘다.

화면 글자나 순서를 바꿨으면 그 절차의 영상도 다시 찍는다. 목소리가 읽기 어려운 말(AI, QR)은 대본에 소리 나는 대로(에이아이, 큐알) 적는다.

## 2026-12-22 메모
- 노래연습 AI 모델(HTDemucs, 약 98MB)은 이제 APK에 싣지 않고 처음 쓸 때 확인 뒤 내려받는다. `kara5` 영상의 "처음 한 번은 몇 분" 설명은 그대로 쓸 수 있지만, 다시 찍을 때는 모델 내려받기 확인 창·진행률 장면을 넣는다.

## 2026-12-17 추가
- `film.py intro basic rest` : 소개(intro), 기본 듣기(basic1~4), 큐 모드(cue1), 쉼(rest1·2), 쉬운 화면(easy1).
- 모든 영상은 설정 → 「사용법」(`GuidePage`)에 갈래별로 모인다. 큐 모드 영상은 큐 모드 「사용법」 창에도 나온다.
