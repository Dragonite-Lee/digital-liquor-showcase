"""일본어 손글씨(Klee One, SIL OFL 1.1)에서 앱 문구에 쓰는 글자만 담은 작은 글꼴을 만든다.
src/i18n/ja.ts 문구를 바꾸면 다시 실행한다. 빠진 글자는 시스템 글꼴로 보일 뿐 깨지지는 않는다.
준비: pip install fonttools · npm i --no-save @expo-google-fonts/klee-one
실행: python3 scripts/build-ja-font.py [KleeOne_600SemiBold.ttf 경로]
"""
import subprocess, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
src = sys.argv[1] if len(sys.argv) > 1 else root / 'node_modules/@expo-google-fonts/klee-one/600SemiBold/KleeOne_600SemiBold.ttf'
text = (root / 'src/i18n/ja.ts').read_text()
chars = {c for c in text if c.isprintable()} | {chr(c) for r in ((0x20, 0x7F), (0x3000, 0x3100), (0xFF01, 0xFF5F)) for c in range(*r)}
tmp = root / 'assets/fonts/.chars'
tmp.write_text(''.join(sorted(chars)))
subprocess.run([sys.executable, '-m', 'fontTools.subset', str(src), f'--text-file={tmp}', f'--output-file={root / "assets/fonts/KleeOne-ja.ttf"}', '--layout-features=palt,kern'], check=True)
tmp.unlink()
