"""Subset Pretendard to the characters used by the app and its data.

Usage: python3 tools/subset_fonts.py path/to/PretendardVariable.woff2
Needs fonttools and brotli (pip install fonttools brotli).
"""
import glob
import pathlib
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parent.parent
src = sys.argv[1] if len(sys.argv) > 1 else 'PretendardVariable.woff2'
chars = set()
for f in glob.glob(str(root / 'app/data/*.json')) + [str(root / 'app/app.js'), str(root / 'app/index.html')]:
    chars |= set(pathlib.Path(f).read_text(encoding='utf-8'))
text = root / 'build' / 'chars.txt'
text.parent.mkdir(exist_ok=True)
text.write_text(''.join(sorted(c for c in chars if ord(c) >= 32)), encoding='utf-8')
subprocess.run(['pyftsubset', src, f'--text-file={text}', '--unicodes=U+0020-007E,U+00A0-00FF,U+2010-2027,U+00B7',
                '--flavor=woff2', '--layout-features=*', f'--output-file={root / "app/fonts/pretendard.woff2"}'], check=True)
print('wrote app/fonts/pretendard.woff2')
