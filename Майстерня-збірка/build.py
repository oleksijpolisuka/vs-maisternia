"""Збирає «Майстерня.html» — одне середовище з програмами у вкладках.

Оригінали в теці VS не змінюються: збирач читає їх, накладає спільну тему
(theme-*.css), робить кілька точкових латок і вшиває результат в оболонку shell.html.

Запуск (з будь-якої теки):  python build.py
"""
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
OUT = ROOT / "Майстерня.html"

FONTS = ('<link href="https://fonts.googleapis.com/css2?family=Alegreya:wght@600;700;800'
         '&family=Alegreya+Sans:wght@400;500;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">')


# three.js вшивається у Майстерню один раз (vendor/three.min.js) — щоб 3D працювало без інтернету;
# оболонка підставляє його замість мітки, коли відкриває вкладку
THREE_TAG = '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>'
THREE_MARK = "@@THREE_JS@@"


def add_picker(src: str, app: str, selector: str, multi: list) -> str:
    """Квадратик із текстурою й вибір блока біля полів кодів (block-picker.js)."""
    js = (HERE / "block-picker.js").read_text(encoding="utf-8")
    cfg = json.dumps({"sel": selector, "multi": multi}, ensure_ascii=False)
    return patch(src, "</body>", f"<script>window.__VT={cfg};\n{js}</script>\n</body>", app)


def patch(src: str, old: str, new: str, app: str, count: int = 1) -> str:
    """Замінює рядок і падає з поясненням, якщо оригінал змінився і латка вже не підходить."""
    found = src.count(old)
    if found < 1 or (count and found != count):
        sys.exit(f"[{app}] латка не підійшла (знайдено {found} разів): {old[:70]!r}")
    return src.replace(old, new)


def inject_head(src: str, extra: str, app: str) -> str:
    return patch(src, "</head>", extra + "\n</head>", app)


def build_maze() -> str:
    app = "maze"
    s = (ROOT / "maze-generator.html").read_text(encoding="utf-8")
    in_frame = "(window.parent!==window)"
    # посилання «поділитися» має вести на Майстерню з відкритою вкладкою лабіринтів
    s = patch(s, "const base = location.href.split('#')[0];",
              f"let base; try{{ base = ({in_frame} ? parent.location.href : location.href).split('#')[0]; }}"
              "catch(e){ base = location.href.split('#')[0]; }", app)
    s = patch(s, "copyText(base+'#cfg='+code,",
              f"copyText(base+({in_frame} ? '#maze&cfg=' : '#cfg=')+code,", app)
    s = patch(s, "exec(location.hash || '')",
              f"exec((function(){{ try{{ return {in_frame} ? parent.location.hash : location.hash; }}"
              "catch(e){ return location.hash; } })() || '')", app)
    # набори луту: модуль має бути визначений до основного скрипта генератора
    s = patch(s, "</head>", loot_sets_tag() + "\n</head>", app)
    return s


def build_voxel() -> str:
    app = "voxel"
    s = (ROOT / "Воксельний конструктор – чизлінг 16×16×16.html").read_text(encoding="utf-8")
    # фон 3D-сцени — колір панелі спільної теми, незалежно від системної теми
    s = patch(s, "R.setClearColor(dark()?0x26241f:0xffffff)", "R.setClearColor(0x2a221a)", app)
    s = patch(s, THREE_TAG, THREE_MARK, app)
    theme = (HERE / "theme-voxel.css").read_text(encoding="utf-8")
    return inject_head(s, FONTS + "\n<style>\n" + theme + "</style>", app)


def build_sketch() -> str:
    app = "sketch"
    s = (ROOT / "Sketchbook Editor.html").read_text(encoding="utf-8")
    # шрифти інтерфейсу — ті самі, що в решті Майстерні (рукописні шрифти для тексту лишаються)
    s = patch(s, "'IBM Plex Mono'", "'JetBrains Mono'", app, count=0)
    s = patch(s, "IBM Plex Mono,monospace", "JetBrains Mono,monospace", app, count=0)
    s = patch(s, "'Cinzel'", "'Alegreya'", app, count=0)
    # якщо браузер забороняє сховище, мова просто береться типова замість падіння всього скрипта
    s = patch(s, "localStorage.getItem('skbk_lang')",
              "(function(){try{return localStorage.getItem('skbk_lang')}catch(e){return null}})()", app)
    theme = (HERE / "theme-sketchbook.css").read_text(encoding="utf-8")
    return inject_head(s, FONTS + "\n<style>\n" + theme + "</style>", app)


def build_arch() -> str:
    app = "arch"
    s = (HERE / "architect.html").read_text(encoding="utf-8")
    s = patch(s, '<script src="loot-sets.js"></script>', loot_sets_tag(), app)
    return patch(s, THREE_TAG, THREE_MARK, app)


def loot_sets_tag() -> str:
    """Спільний модуль наборів луту (loot-sets.js) — у генератор лабіринтів і в архітектурні лабіринти."""
    sys.path.insert(0, str(HERE))
    import catalog
    js = (HERE / "loot-sets.js").read_text(encoding="utf-8")
    js = patch(js, "/*__CLOTHES__*/[]", json.dumps(catalog.clothes_codes()), "loot-sets")
    return "<script>\n" + js + "\n</script>"


def js_json(obj) -> str:
    # JSON усередині <script>: екрануємо «</», щоб вбудований </script> не закрив тег оболонки
    return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/").replace("<!--", "<\\!--")


def main() -> None:
    sys.path.insert(0, str(HERE))
    import catalog
    catalog.save_snapshot()            # знімок каталогу для збірки без гри (на іншому ПК, у хмарі)
    if not catalog.HAVE_GAME:
        print("Теки гри немає — каталог блоків і одяг беруться з catalog-snapshot.json")
    apps = {"maze": add_picker(build_maze(), "maze", "#tp-blocks .matfield input[type=text]", ["mat-wall-alt"]),
            "voxel": add_picker(build_voxel(), "voxel", "#exp input[type=text]", []),
            "sketch": build_sketch(),
            "arch": build_arch(),
            "recolor": (HERE / "recolor.html").read_text(encoding="utf-8")}
    three = (HERE / "vendor" / "three.min.js").read_text(encoding="utf-8")
    shell = (HERE / "shell.html").read_text(encoding="utf-8")
    shell = patch(shell, "/*__APPS__*/{}", js_json(apps), "shell")
    shell = patch(shell, "/*__THREE__*/''", js_json(three), "shell")
    shell = patch(shell, "/*__CATALOG__*/{version:'', items:[]}", js_json(catalog.build_catalog()), "shell")
    OUT.write_text(shell, encoding="utf-8", newline="\n")     # LF — як у репозиторії, без фантомних змін у git
    print(f"Готово: {OUT}  ({OUT.stat().st_size // 1024} КБ)")


if __name__ == "__main__":
    main()
