"""Каталог будівельних блоків Vintage Story 1.22 для вибору з текстурами.

Читає з теки гри лише назви: коди блоків, українські назви (lang/uk.json) і шляхи
до текстур. Самих текстур у каталозі немає — їх у браузері підвантажує
«Підключити теку гри», тож зібраний файл можна передавати іншим.
"""
import json
import os
import pathlib
import re

GAME = pathlib.Path(r"E:\Vintagestory")          # 1.22.7
GAME_VERSION = "1.22.7"
ASSETS = GAME / "assets"
TEX = ASSETS / "survival" / "textures"
# Без теки гри (інший ПК, хмара, GitHub) каталог і список одягу беруться зі знімка поруч —
# його оновлює кожна збірка на ПК, де гра встановлена.
SNAPSHOT = pathlib.Path(__file__).resolve().parent / "catalog-snapshot.json"
HAVE_GAME = (ASSETS / "survival" / "worldproperties").is_dir() and not os.environ.get("VS_NO_GAME")


def _snapshot() -> dict:
    if not SNAPSHOT.is_file():
        raise SystemExit(f"Немає теки гри ({GAME}) і немає знімка {SNAPSHOT.name} — зберіть хоча б раз на ПК з грою.")
    return json.loads(SNAPSHOT.read_text(encoding="utf-8"))


def save_snapshot() -> None:
    """Зберігає каталог і одяг у catalog-snapshot.json (лише коли гра є)."""
    if HAVE_GAME:
        data = {"catalog": build_catalog(), "clothes": clothes_codes()}
        SNAPSHOT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")


def _variants(prop: str) -> list[str]:
    """Коди варіантів із worldproperties/block/<prop>.json (формат JSON5, тому регуляркою)."""
    txt = (ASSETS / "survival" / "worldproperties" / "block" / f"{prop}.json").read_text(encoding="utf-8")
    txt = txt.split("variants", 1)[1]
    return re.findall(r'"?[Cc]ode"?\s*:\s*"([^"]+)"', txt)


def _lang() -> dict:
    raw = (ASSETS / "game" / "lang" / "uk.json").read_text(encoding="utf-8-sig")
    pairs = re.findall(r'"((?:block|item)-[^"]+)"\s*:\s*"((?:[^"\\]|\\.)*)"', raw)
    return {k: v.replace('\\"', '"') for k, v in pairs}


def _tex(path: str) -> str | None:
    """block/stone/rock/granite* → перший наявний файл (granite1.png або granite.png)."""
    stem = path.rstrip("*")
    for cand in ([stem + "1", stem] if path.endswith("*") else [stem]):
        if (TEX / (cand + ".png")).is_file():
            return cand
    return None


ROCK = _variants("rock") if HAVE_GAME else []
ROCKD = _variants("rockwithdeposit") if HAVE_GAME else []
WOOD = _variants("wood") if HAVE_GAME else []

# (група, шаблон коду, шаблон текстури, значення {v})
FAMILIES = [
    ("Камінь", "rock-{v}", "block/stone/rock/{v}*", ROCKD),
    ("Полірований камінь", "rockpolished-{v}", "block/stone/polishedrock/{v}", ROCK + ["whitemarble", "greenmarble", "redmarble", "suevite"]),
    ("Полірований камінь", "mossyrockpolished-{v}", "block/stone/polishedrock/{v}", ["whitemarble", "greenmarble", "redmarble"] + ROCK),
    ("Кам'яна цегла", "stonebricks-{v}", "block/stone/brick/{v}*", ROCK + ["suevite", "travertine"]),
    ("Кам'яна цегла", "agedstonebricks-{v}", "block/stone/agedbrick/{v}*", ROCK + ["travertine"]),
    ("Кам'яна цегла", "crackedstonebricks-{v}", "block/stone/crackedbrick/{v}*", ROCK),
    ("Кам'яна цегла", "mossystonebricks-{v}", "block/stone/brick/{v}*", ROCK),
    ("Бруківка й мур", "cobblestone-{v}", "block/stone/cobblestone/{v}*", ROCKD),
    ("Бруківка й мур", "mossycobblestone-{v}", "block/stone/cobblestone/{v}*", ROCK),
    ("Бруківка й мур", "cobbleskull-{v}", "block/stone/cobbleskull/{v}", ROCK),
    ("Бруківка й мур", "drystone-{v}", "block/stone/drystone/{v}*", ROCKD + ["mixed"]),
    ("Плитка й штукатурка", "tile-2x2-plain-{v}", "block/stone/tiles/{v}*", ["travertine"]),
    ("Плитка й штукатурка", "plaster-{v}", "block/stone/plaster/{v}", ["plain", "square"]),
    ("Плитка й штукатурка", "plaster-{v}-ud", "block/stone/plaster/{v}", ["diagonal", "stripes"]),
    ("Глина", "clayshingleblock-{v}", "block/clay/shingles/{v}", ["black", "brown", "cream", "fire", "gray", "orange", "red", "tan"]),
    ("Дерево", "planks-{v}-ud", "block/wood/planks/{v}*", WOOD),
    ("Дерево", "planks-{v}-ud", "block/wood/planks/aged/{v}*", ["aged", "veryaged"]),
    ("Дерево", "debarkedlog-{v}-ud", "block/wood/debarked/{v}", WOOD + ["aged"]),
    ("Крига й сніг", "{v}", "block/liquid/ice/{t}*", [("glacierice", "glacier"), ("packedglacierice", "packedglacier"), ("lakeice", "lake")]),
    ("Крига й сніг", "{v}", "block/liquid/snow/normal1", ["snowblock"]),
]
CREATIVE_TEX = ASSETS / "creative" / "textures"


def _name(lang: dict, code: str) -> str | None:
    if "block-" + code in lang:
        return lang["block-" + code]
    parts = code.split("-")
    for cut in range(len(parts) - 1, 0, -1):           # block-planks-oak-* тощо
        key = "block-" + "-".join(parts[:cut]) + "-*"
        if key in lang:
            return lang[key]
    return None


def clothes_codes() -> list[str]:
    """Увесь одяг гри (предмети clothes-*), за ключами мовного файлу."""
    if not HAVE_GAME:
        return _snapshot()["clothes"]
    lang = _lang()
    codes = sorted({k[len("item-"):] for k in lang if k.startswith("item-clothes-") and "*" not in k})
    return ["game:" + c for c in codes]


def build_catalog() -> dict:
    if not HAVE_GAME:
        return _snapshot()["catalog"]
    lang = _lang()
    items, seen = [], set()
    for group, code_t, tex_t, values in FAMILIES:
        for v in dict.fromkeys(values):                 # без повторів, порядок зберігається
            v, t = v if isinstance(v, tuple) else (v, v)
            code = code_t.format(v=v)
            if code in seen:
                continue
            tex = _tex(tex_t.format(v=v, t=t))
            name = _name(lang, code)
            if not tex or not name:                       # нема текстури або гра не знає такого блока
                continue
            seen.add(code)
            items.append({"c": "game:" + code, "n": name, "g": group, "t": tex})
    # творчі блоки й творче сяйво (розділ гри creative): однотонні кольори, сяйво світиться
    for kind, nums, label in (("creativeblock", range(0, 80), "Творчий блок"), ("creativeglow", list(range(32, 60)) + [79], "Творче сяйво")):
        for n in nums:
            if not (CREATIVE_TEX / "block" / "creative" / f"col{n}.png").is_file():
                continue
            code = f"{kind}-{n}"
            name = lang.get("block-" + code) or f"{label} №{n}"
            items.append({"c": "game:" + code, "n": name, "g": "Творчі блоки", "t": f"creative:block/creative/col{n}"})
    return {"version": GAME_VERSION, "items": items}


if __name__ == "__main__":
    cat = build_catalog()
    groups = {}
    for it in cat["items"]:
        groups[it["g"]] = groups.get(it["g"], 0) + 1
    print(len(cat["items"]), json.dumps(groups, ensure_ascii=False))
