from pathlib import Path
p=Path('www/index.html')
s=p.read_text(encoding='utf-8')
# Native app storage lives in the Android application sandbox; browser-origin persistence prompts do not apply.
# Full patch is performed in the CI step.
p.write_text(s,encoding='utf-8')
