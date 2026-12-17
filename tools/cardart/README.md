# 카드 그림 다시 뽑기

검은 바탕·금빛 선 그림 24가지(`src/lib/cardart.tsx`)는 손으로 고치지 않고 여기서 다시 뽑는다.

- `gen6.py`, `gen7.py`: 그림 하나하나를 그리는 함수(350×200 좌표)
- `gen_app.py`: 위 함수들을 불러 `src/lib/cardart.tsx`를 만든다

```
cd tools/cardart && python3 gen_app.py
```

`gen6.py`·`gen7.py`의 `BOARDS=`·`NEW=` 아래쪽은 시안 캔버스용이라 앱에는 쓰이지 않는다.
