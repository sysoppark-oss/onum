"""성탄 특별판(시험판 150, 「온음 성탄」) 아이콘을 만든다.

- public/icon-512.png 의 온음 심볼(민트 고리)을 그대로 살리고
- 딥 에버그린 밤하늘 바탕 + 은은한 골드 후광 + 금빛 별 2개 + 눈송이로 꾸민다.
- 결과는 시험판(src/debug/res)에만 넣는다. 스토어 판(src/main)은 그대로 「온음」.

시험판 빌드(org.onum.player.test)는 디버그 빌드라 src/debug/res 가 src/main/res 를 덮어쓴다.
  · mipmap-{mdpi..xxxhdpi}/ic_launcher.png · ic_launcher_round.png (48dp 네모·둥근)
  · mipmap-{mdpi..xxxhdpi}/ic_launcher_foreground.png (적응형 108dp 앞 그림)
  · mipmap-anydpi-v26/ic_launcher(.round).xml → drawable/ic_launcher_bg_xmas.xml(그라디언트 바탕)
  · values/ic_launcher_background.xml · values/strings.xml(앱 이름 「온음 성탄」)

사용: python3 tools/app-icon-christmas.py [미리보기.png 경로]
(기본 미리보기: ../../downloads/onum_christmas_icon_preview.png)
"""
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import math, os, glob

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(REPO)

S = 1080  # 108dp 캔버스 (10px = 1dp)
CX = CY = S / 2
SRC = 'public/icon-512.png'
MAIN = 'android/app/src/main/res'
DBG = 'android/app/src/debug/res'
DENS = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

# 색: 딥 에버그린 밤하늘 · 골드 · 온음 민트
BG_SRC = (16, 18, 19)          # 원본 아이콘 바탕
BG_C0, BG_C1, BG_C2 = (30, 81, 64), (17, 52, 41), (9, 29, 24)   # #1E5140 → #113429 → #091D18
MINT_TOP, MINT_MID, MINT_BOT = (186, 238, 208), (143, 209, 168), (116, 194, 154)


def symbol_mask():
    """원본 아이콘에서 온음 심볼(민트 고리) 알파 마스크만 뽑아 낸다."""
    src = Image.open(SRC).convert('RGB')
    m = Image.new('L', src.size, 0)
    sp, mp = src.load(), m.load()
    for y in range(src.height):
        for x in range(src.width):
            r, g, b = sp[x, y]
            d = max(abs(r - BG_SRC[0]), abs(g - BG_SRC[1]), abs(b - BG_SRC[2]))
            mp[x, y] = min(255, d * 255 // 120)
    bbox = m.getbbox()
    return m.crop(bbox)


def make_bg(size=S):
    """가운데가 살짝 밝은 딥 에버그린 원형 그라디언트 (drawable/ic_launcher_bg_xmas.xml 과 같은 색)."""
    w = 270
    img = Image.new('RGB', (w, w))
    px = img.load()
    for y in range(w):
        for x in range(w):
            dx = (x + 0.5) / w - 0.5
            dy = (y + 0.5) / w - 0.47
            d = min(1.0, math.hypot(dx, dy) / 0.55)
            if d < 0.5:
                t = d / 0.5
                c = tuple(int(BG_C0[i] * (1 - t) + BG_C1[i] * t) for i in range(3))
            else:
                t = (d - 0.5) / 0.5
                c = tuple(int(BG_C1[i] * (1 - t) + BG_C2[i] * t) for i in range(3))
            px[x, y] = c
    return img.resize((size, size), Image.BICUBIC)


def blank():
    return Image.new('RGBA', (S, S), (0, 0, 0, 0))


def draw_glow(layer, cx, cy, r, color, a_max, power=2.0):
    g = Image.new('L', (S // 2, S // 2), 0)
    p = g.load()
    s = S // 2
    ccx, ccy, rr = cx / 2, cy / 2, r / 2
    for y in range(max(0, int(ccy - rr)), min(s, int(ccy + rr) + 1)):
        for x in range(max(0, int(ccx - rr)), min(s, int(ccx + rr) + 1)):
            d = math.hypot(x - ccx, y - ccy) / rr
            if d < 1:
                p[x, y] = int(a_max * (1 - d) ** power)
    g = g.resize((S, S), Image.BICUBIC)
    col = Image.new('RGBA', (S, S), color + (0,))
    col.putalpha(g)
    layer.alpha_composite(col)


def star_points(cx, cy, r, ratio=0.16):
    """네 갈래 금빛 별(오목한 곡선)."""
    pts = []
    for i in range(4):
        a0 = -math.pi / 2 + i * math.pi / 2
        a1 = a0 + math.pi / 2
        tip = (cx + r * math.cos(a0), cy + r * math.sin(a0))
        ctrl = (cx + r * ratio * math.cos(a0 + math.pi / 4), cy + r * ratio * math.sin(a0 + math.pi / 4))
        nxt = (cx + r * math.cos(a1), cy + r * math.sin(a1))
        steps = 18
        for s in range(steps):
            t = s / steps
            pts.append(((1 - t) ** 2 * tip[0] + 2 * (1 - t) * t * ctrl[0] + t * t * nxt[0],
                        (1 - t) ** 2 * tip[1] + 2 * (1 - t) * t * ctrl[1] + t * t * nxt[1]))
    return pts


def draw_star(layer, cx, cy, r, glow_r=None):
    if glow_r:
        draw_glow(layer, cx, cy, glow_r, (255, 225, 150), 95, 2.0)
    sm = Image.new('L', (S, S), 0)
    ImageDraw.Draw(sm).polygon(star_points(cx, cy, r), fill=255)
    spx = sm.load()
    col = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cp = col.load()
    for y in range(max(0, int(cy - r)), min(S, int(cy + r) + 1)):
        for x in range(max(0, int(cx - r)), min(S, int(cx + r) + 1)):
            if spx[x, y]:
                dd = min(1.0, math.hypot(x - cx, y - cy) / r)
                cp[x, y] = (int(255 * (1 - dd) + 246 * dd), int(244 * (1 - dd) + 201 * dd),
                            int(200 * (1 - dd) + 112 * dd), spx[x, y])
    layer.alpha_composite(col)
    if r > 24:
        draw_glow(layer, cx, cy, r * 0.45, (255, 250, 235), 150, 1.6)


def draw_flake(layer, cx, cy, r, color=(233, 247, 242), alpha=170, width=6):
    fl = blank()
    d = ImageDraw.Draw(fl)
    col = color + (alpha,)
    for i in range(6):
        a = math.pi / 6 + i * math.pi / 3
        d.line([cx, cy, cx + r * math.cos(a), cy + r * math.sin(a)], fill=col, width=width)
        bx, by = cx + r * 0.58 * math.cos(a), cy + r * 0.58 * math.sin(a)
        for sgn in (-1, 1):
            ba = a + sgn * math.pi / 3
            d.line([bx, by, bx + r * 0.30 * math.cos(ba), by + r * 0.30 * math.sin(ba)], fill=col, width=max(2, width - 1))
    layer.alpha_composite(fl)


def build_foreground():
    """앞 그림(투명 캔버스 108dp): 골드 후광·금빛 테·온음 고리·별 2개·눈송이·눈 점."""
    fg = blank()
    # 1) 은은한 골드 후광 (심볼 뒤)
    draw_glow(fg, CX, CY - 6, 370, (247, 215, 138), 82, 2.1)
    draw_glow(fg, CX, CY - 6, 250, (255, 232, 170), 55, 2.4)
    # 2) 가는 골드 후광 테 (살짝 번지게)
    ring = blank()
    ImageDraw.Draw(ring).ellipse([CX - 292, CY - 292, CX + 292, CY + 292], outline=(247, 212, 128, 135), width=7)
    fg.alpha_composite(ring.filter(ImageFilter.GaussianBlur(3.5)))
    # 3) 온음 심볼: 민트 세로 그라디언트, 아래로 옅은 그림자
    mask = symbol_mask()
    sym_w = 520
    sym_h = int(round(mask.height * sym_w / mask.width))
    m = mask.resize((sym_w, sym_h), Image.LANCZOS)
    grad = Image.new('RGBA', (sym_w, sym_h))
    gp = grad.load()
    for y in range(sym_h):
        t = y / (sym_h - 1)
        if t < 0.5:
            u = t / 0.5
            c = tuple(int(MINT_TOP[i] * (1 - u) + MINT_MID[i] * u) for i in range(3))
        else:
            u = (t - 0.5) / 0.5
            c = tuple(int(MINT_MID[i] * (1 - u) + MINT_BOT[i] * u) for i in range(3))
        for x in range(sym_w):
            gp[x, y] = c + (0,)
    grad.putalpha(m)
    sx, sy = (S - sym_w) // 2, int(CY - sym_h / 2)
    sh = blank()
    sh.paste((4, 14, 11, 255), (sx, sy + 10), m.point(lambda v: int(v * 0.55)))
    fg.alpha_composite(sh.filter(ImageFilter.GaussianBlur(9)))
    fg.alpha_composite(grad, (sx, sy))
    # 4) 금빛 별 2개 (오른쪽 위 큰 별, 왼쪽 위 작은 별)
    draw_star(fg, 722, 358, 62, glow_r=140)
    draw_star(fg, 334, 350, 32, glow_r=70)
    # 5) 눈송이 한 개 (아래 오른쪽)
    draw_flake(fg, 730, 732, 46)
    # 6) 작은 눈 점들
    dl = blank()
    dd = ImageDraw.Draw(dl)
    for x, y, r, a in [(344, 700, 7, 150), (452, 312, 5, 130), (620, 768, 8, 140), (330, 520, 5, 120),
                       (778, 548, 6, 130), (470, 790, 4, 110), (700, 268, 4, 110)]:
        dd.ellipse([x - r, y - r, x + r, y + r], fill=(236, 248, 242, a))
    fg.alpha_composite(dl.filter(ImageFilter.GaussianBlur(1.2)))
    return fg


# ---- XML: 시험판 전용 바탕 그라디언트·적응형 아이콘 ----
BG_XML = '''<?xml version="1.0" encoding="utf-8"?>
<!-- 성탄 특별판(시험판) 아이콘 바탕: 딥 에버그린 밤하늘 원형 그라디언트 -->
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:type="radial"
        android:centerX="0.5"
        android:centerY="0.47"
        android:gradientRadius="60dp"
        android:startColor="#1E5140"
        android:centerColor="#113429"
        android:endColor="#091D18" />
</shape>
'''
ADAPTIVE_XML = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_bg_xmas"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>'''
COLOR_XML = '''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0F2D24</color>
</resources>
'''
STRINGS_XML = '''<?xml version="1.0" encoding="utf-8"?>
<!-- 시험판(org.onum.player.test)만의 이름. 스토어 판은 src/main 그대로 「온음」 -->
<resources>
    <string name="app_name">온음 성탄</string>
    <string name="title_activity_main">온음 성탄</string>
</resources>
'''


def mask_round_rect(img, radius_ratio):
    w, h = img.size
    m = Image.new('L', (w * 4, h * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w * 4 - 1, h * 4 - 1], radius=w * 4 * radius_ratio, fill=255)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(img, (0, 0), m.resize((w, h), Image.LANCZOS))
    return out


def mask_circle(img):
    w, h = img.size
    m = Image.new('L', (w * 4, h * 4), 0)
    ImageDraw.Draw(m).ellipse([0, 0, w * 4 - 1, h * 4 - 1], fill=255)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    out.paste(img, (0, 0), m.resize((w, h), Image.LANCZOS))
    return out


def font(size, weight='Bold'):
    p = f'node_modules/pretendard/dist/public/static/Pretendard-{weight}.otf'
    if os.path.exists(p):
        return ImageFont.truetype(p, size)
    hits = glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True)
    return ImageFont.truetype(hits[0], size)


def write_preview(fg, bg, out_path):
    """512×512 미리보기: 큰 스퀘클 크롭 + 원형 크롭 + 실제 48px 크기."""
    full = bg.convert('RGBA')
    full.alpha_composite(fg)
    vis = full.crop((180, 180, 900, 900))  # 적응형 아이콘에서 보이는 가운데 72dp
    W = 512
    board = Image.new('RGB', (W, W), (245, 242, 234))
    d = ImageDraw.Draw(board)
    d.text((28, 20), '온음 성탄', font=font(30, 'ExtraBold'), fill=(24, 56, 46))
    d.text((162, 31), '성탄 특별판 아이콘', font=font(16, 'Medium'), fill=(96, 110, 101))

    big = vis.resize((320, 320), Image.LANCZOS)
    sq = mask_round_rect(big, 0.24)
    # 옅은 그림자
    sh = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([28, 88, 348, 408], radius=77, fill=(20, 40, 32, 70))
    board.paste(sh.filter(ImageFilter.GaussianBlur(10)), (0, 0), sh.filter(ImageFilter.GaussianBlur(10)))
    board.paste(sq, (28, 82), sq)

    circle = mask_circle(vis.resize((132, 132), Image.LANCZOS))
    board.paste(circle, (362, 82), circle)
    d.text((362, 222), '원형 크롭 (132px)', font=font(13, 'Medium'), fill=(96, 110, 101))
    sq48 = mask_round_rect(vis.resize((48, 48), Image.LANCZOS), 0.24)
    ci48 = mask_circle(vis.resize((48, 48), Image.LANCZOS))
    board.paste(sq48, (364, 262), sq48)
    board.paste(ci48, (424, 262), ci48)
    d.text((362, 318), '실제 크기 48px', font=font(13, 'Medium'), fill=(96, 110, 101))
    d.text((362, 338), '스퀘클 · 원형', font=font(12, 'Regular'), fill=(120, 132, 124))
    d.text((28, 430), '딥 에버그린 밤하늘 · 은은한 골드 후광 · 금빛 별 2개 · 눈송이', font=font(14, 'Medium'), fill=(70, 86, 77))
    d.text((28, 456), '온음 심볼(민트 고리)은 그대로, 색만 밤하늘에 맞춰 다듬었어요.', font=font(13, 'Regular'), fill=(110, 122, 114))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    board.save(out_path)
    return out_path


def main(preview_path=None):
    fg = build_foreground()
    bg = make_bg()
    full = bg.convert('RGBA')
    full.alpha_composite(fg)
    vis = full.crop((180, 180, 900, 900))  # 가운데 72dp = 런처에 보이는 부분

    # 안전영역: 앞 그림의 보이는 부분(알파>60)이 반지름 33dp(지름 66dp) 안에 있는지
    a = fg.split()[3].load()
    mx = 0
    for y in range(0, S, 4):
        for x in range(0, S, 4):
            if a[x, y] > 60:
                mx = max(mx, math.hypot(x - CX, y - CY))
    print(f'안전영역 최대 반지름: {mx / 10:.2f}dp (기준 33dp 이내: {mx / 10 <= 33})')

    for d_, k in DENS.items():
        dst = f'{DBG}/mipmap-{d_}'
        os.makedirs(dst, exist_ok=True)
        # 적응형 108dp 앞 그림 (투명)
        side = int(108 * k)
        fg.resize((side, side), Image.LANCZOS).save(f'{dst}/ic_launcher_foreground.png')
        # 옛 휴대폰용 48dp 네모(둥근 모서리 18%)·둥근 아이콘
        s = int(48 * k)
        base = vis.resize((s, s), Image.LANCZOS)
        mask_round_rect(base, 0.18).save(f'{dst}/ic_launcher.png')
        mask_circle(base).save(f'{dst}/ic_launcher_round.png')

    os.makedirs(f'{DBG}/drawable', exist_ok=True)
    open(f'{DBG}/drawable/ic_launcher_bg_xmas.xml', 'w').write(BG_XML)
    for name in ('ic_launcher', 'ic_launcher_round'):
        os.makedirs(f'{DBG}/mipmap-anydpi-v26', exist_ok=True)
        open(f'{DBG}/mipmap-anydpi-v26/{name}.xml', 'w').write(ADAPTIVE_XML)
    os.makedirs(f'{DBG}/values', exist_ok=True)
    open(f'{DBG}/values/ic_launcher_background.xml', 'w').write(COLOR_XML)
    open(f'{DBG}/values/strings.xml', 'w').write(STRINGS_XML)

    out = preview_path or os.path.join(REPO, '..', '..', 'downloads', 'onum_christmas_icon_preview.png')
    out = os.path.normpath(out)
    write_preview(fg, bg, out)
    print('icon ok · preview:', out)


if __name__ == '__main__':
    import sys
    main(sys.argv[1] if len(sys.argv) > 1 else None)
