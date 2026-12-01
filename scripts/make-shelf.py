"""수채화 진열장(design/source/shelf.png)을 assets/ui/shelf.png로 내보내고 칸 좌표(src/components/cabinet/shelf.json)를 만든다.

그림은 3단 진열장(위에 조명 두 개 포함) 그대로 쓴다. 좌표는 1026×1446 원본(2026-12-01 시안)에서 잰 값이다.
실행: python3 scripts/make-shelf.py
"""

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'design/source/shelf.png'

FRAME_X = (136, 784)  # 가장 넓은 곳(위 장식·받침). 이웃 장과 겹치지 않게 이 폭으로 자리를 잡는다
INNER_X = (200, 720)  # 병 세 개의 칸: 시안의 병 간격(32 폭 + 54.5 사이)에 맞춰 칸 중심이 173px씩 떨어지게  # 병을 세울 안쪽 (유리 선반 폭보다 조금 안쪽)
# 칸마다: 칸 위(조명) · 병이 서는 유리 윗면 · 명패를 붙일 원목 띠 위·아래
BAYS = [
    (332, 565, (586, 632)),
    (640, 856, (880, 930)),
    (938, 1162, (1186, 1216)),  # 맨 아래는 받침대 위 얇은 띠
]


def main() -> None:
    img = Image.open(SRC).convert('RGBA')
    out = ROOT / 'assets/ui/shelf.png'
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, optimize=True)
    geo = {
        'width': img.width,
        'height': img.height,
        'frame': list(FRAME_X),
        'inner': list(INNER_X),
        'bays': [{'top': t, 'floor': f, 'lip': list(lip)} for t, f, lip in BAYS],
    }
    (ROOT / 'src/components/cabinet/shelf.json').write_text(json.dumps(geo, indent=2) + '\n')
    print(out, img.size)


if __name__ == '__main__':
    main()
