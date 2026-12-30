"""docs/STORE_LISTING_GLOBAL.md의 글자 수가 App Store 한도 안인지 확인한다."""
import re
from pathlib import Path

text = (Path(__file__).resolve().parent.parent / 'docs/STORE_LISTING_GLOBAL.md').read_text()
bad = 0
for lang in re.split(r'^# ', text, flags=re.M)[1:]:
    for name, limit, body in re.findall(r'^## (\w+) \((\d+)\)\n```\n(.*?)\n```', lang, re.S | re.M):
        n = len(body)
        bad += n > int(limit)
        print(f"{'❌' if n > int(limit) else '✅'} {lang.splitlines()[0]:16} {name:12} {n}/{limit}")
raise SystemExit(bad)
