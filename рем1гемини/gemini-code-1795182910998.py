from pathlib import Path
import shutil

BASE = Path(__file__).resolve().parent
SELF = Path(__file__).resolve()

RULES = [
    # HTML
    (".html", "<title>О заводе — ООО «Ремэнергомаш»", "index.html"),
    (".html", "<title>Механообработка по КД", "machining.html"),
    (".html", "<title>Оборудование ТВЧ и УЗ", "equipment.html"),
    (".html", "<title>Процесс и ОТК", "quality.html"),
    (".html", "<title>Контакты и ПТО", "contacts.html"),
    # CSS
    (".css", "--bg-canvas: #0E1116;", "css/tokens.css"),
    (".css", "/* Custom Industrial Scrollbar */", "css/base.css"),
    (".css", ".site-header__inner", "css/layout.css"),
    (".css", ".scene-viewport", "css/scene.css"),
    (".css", "/* === INDEX HERO SPLIT", "css/pages.css"),
    (".css", "#print-sheet-root", "css/print.css"),
    # JS
    (".js", "REM.COMPANY = {", "js/data.js"),
    (".js", "function buildShaftGearAssembly", "js/scene-models.js"),
    (".js", "function SceneEngine(", "js/scene-engine.js"),
    (".js", "function LocalFileViewer(", "js/viewer.js"),
    (".js", "REM.initMassCalculator = function", "js/tools.js"),
    (".js", "function injectGlobalOverlays()", "js/app.js"),
]

moved = 0

for file in list(BASE.iterdir()):
    if not file.is_file() or file.resolve() == SELF:
        continue
    ext = file.suffix.lower()
    if ext not in {".html", ".css", ".js"}:
        continue

    text = file.read_text(encoding="utf-8", errors="ignore")
    for rule_ext, marker, target_rel in RULES:
        if ext == rule_ext and marker in text:
            target = BASE / target_rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(file), str(target))
            print(f"[OK] {file.name} -> {target_rel}")
            moved += 1
            break

print(f"\nГотово! Разложено файлов: {moved} из 17.")
print("Теперь просто обнови http://127.0.0.1:8000/index.html в браузере.")
input("Нажми Enter, чтобы закрыть окно...")