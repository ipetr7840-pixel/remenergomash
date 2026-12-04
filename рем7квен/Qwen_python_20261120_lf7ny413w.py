# install.py — автораскладчик проекта «Ремэнергомаш».
# Положите рядом со скачанными файлами Qwen_* и запустите: python install.py
import re
import shutil
from pathlib import Path

HERE = Path(__file__).resolve().parent
PAT = re.compile(r"FILE:\s*([A-Za-z0-9_./\\-]+)")
count = 0

for src in sorted(HERE.glob("Qwen_*")):
    if not src.is_file():
        continue
    try:
        lines = src.read_text(encoding="utf-8-sig").splitlines(keepends=True)
    except Exception:
        continue
    if not lines:
        continue
    m = PAT.search(lines[0])
    if not m:
        continue
    rel = m.group(1).strip().replace("\\", "/")
    if rel == "install.py":
        continue
    dst = HERE / rel
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text("".join(lines[1:]), encoding="utf-8")
    count += 1
    print(f"{src.name}  ->  {rel}")

print(f"\nГотово: разложено файлов — {count}.")
print("Запуск сайта:  python -m http.server 8000   ->   http://localhost:8000")