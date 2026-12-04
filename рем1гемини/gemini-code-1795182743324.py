from pathlib import Path

ROOT = Path("remenergomash")

FILES = [
    "index.html",
    "machining.html",
    "equipment.html",
    "quality.html",
    "contacts.html",
    "css/tokens.css",
    "css/base.css",
    "css/layout.css",
    "css/scene.css",
    "css/pages.css",
    "css/print.css",
    "js/data.js",
    "js/scene-models.js",
    "js/scene-engine.js",
    "js/viewer.js",
    "js/tools.js",
    "js/app.js",
]

for rel in FILES:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.write_text("", encoding="utf-8")

print(f"Готово: создано {len(FILES)} файлов в папке {ROOT.resolve()}")