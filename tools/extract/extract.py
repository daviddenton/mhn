"""Turns the mhn.quest bundle into a format-neutral model, then hands it to a writer.

Run from the repo root (see --help):
    python3 -I tools/extract/extract.py --fetch
It downloads the bundle into data/raw/ (gitignored), writes JSON to docs/data/ and
downloads the images the data names into docs/img/, mirroring the site's paths.
"""

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any, NamedTuple

# python3 -I leaves the script's own folder off the import path.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from fetch import fetch_bundle, fetch_images  # noqa: E402
from jsliteral import parse_module  # noqa: E402

ARMOUR_SLOTS = ("helm", "mail", "gloves", "belt", "greaves")
MAX_GRADE = 10
LEVELS = range(1, 6)


def as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else [value]


def skill_unlocks(entry: dict[str, Any]) -> list[dict[str, int]]:
    """Each grade at which the skill reaches a level, with the style level it also needs."""
    style = {"styleLevel": entry["sc"]} if "sc" in entry else {}
    return [
        {"grade": grade, "level": level} | style
        for grade, level in zip(as_list(entry["unlock"]), as_list(entry["lv"]))
    ]


def level_at(unlocks: list[dict[str, int]], grade: int) -> int:
    return max((u["level"] for u in unlocks if u["grade"] <= grade), default=0)


def piece_kinds(forgeable: list[str], weapon_types: list[str]) -> tuple[list[str], list[str]]:
    unique = list(dict.fromkeys(forgeable))
    weapons = [piece for piece in unique if piece in weapon_types]
    armour = list(ARMOUR_SLOTS) if "armor" in unique else [p for p in unique if p in ARMOUR_SLOTS]
    return weapons, armour


class Bundle(NamedTuple):
    tables: dict[str, Any]
    en: dict[str, Any]


def only_file(raw_dir: Path, pattern: str) -> Path:
    found = sorted(raw_dir.glob(pattern))
    if len(found) != 1:
        raise FileNotFoundError(f"expected one {pattern} in {raw_dir}, found {[f.name for f in found]}")
    return found[0]


def load_bundle(raw_dir: Path) -> Bundle:
    """The data chunk's default export and the English locale, read as data."""
    module = parse_module(only_file(raw_dir, "data-*.js").read_text(encoding="utf-8"))
    en = json.loads(only_file(raw_dir, "en-*.json").read_text(encoding="utf-8"))
    return Bundle(module["default"], en)


class CodeContext(NamedTuple):
    set_id: str
    armour: bool
    elder: bool
    item_type: tuple[str, ...]


def rarity_of(letter: str) -> int:
    return ord(letter) - 96


def resolve_code(code: str, ctx: CodeContext) -> tuple[str, int | str] | None:
    """The item path and rarity that a cost-type code names, as the mhn.quest resolver reads it."""
    prefix, part = code.split("/") if "/" in code else (ctx.set_id, code)
    item = ctx.item_type
    if code == "a":
        return f"{prefix}/{'a1' if ctx.armour else 'a2'}", 1
    if part[0] == "a":
        return f"{prefix}/{part}", 1
    if code == "c" and ctx.elder:
        return f"{prefix}/{'c1' if ctx.armour else 'c2'}", 3
    if "b" <= part <= "e" or part == "f*":
        letter = "f" if part == "f*" else part
        return f"{prefix}/{letter}", rarity_of(letter[0])
    if part == "f":
        return f"f/{item[0]}", 3
    if part == "F":
        return f"f/{item[4]}", 3
    if part == "f1":
        return f"{prefix}/{part}", 6
    if part[0] == "f":
        return f"f/{part[1]}", 3
    if part == "g":
        return f"g/{item[1]}", 1
    if part[0] == "g":
        return f"g/{part[1]}", 1
    if part[0] in "hH":
        bone = "1" if part[0] == "h" else "2"
        return f"{'h1' if item[2] == bone else 'h2'}/{part[1]}", rarity_of(part[1])
    if part[0] in "iI":
        source = item[3] if part[0] == "i" else item[4]
        if not source:
            return None
        letter = ("a1" if ctx.armour else "a2") if part[1] == "a" else part[1]
        return f"{source}/{letter}", rarity_of(part[1])
    if part in ("j", "k"):
        return f"{part}{'1' if ctx.armour else '2'}", 3 if part == "k" else 1
    if part in ("l", "m"):
        return part, 6
    if part == "z":
        return "z", 1
    if part == "pts":
        return f"{prefix}/pts", "pts"
    return None


class TableNames(NamedTuple):
    forge_cost: str
    forge_type: str
    craft_cost: str
    craft_type: str


def table_names(set_def: dict[str, Any], piece: str, armour: bool) -> TableNames:
    """Which cost and cost-type tables a set's piece uses, with the same fallbacks as mhn.quest."""
    if piece in set_def:
        own = set_def[piece]
        return TableNames(own["forge"]["cost"], own["forge"]["type"], own["craft"]["cost"], own["craft"]["type"])

    def names(stage: str, default_cost: str) -> tuple[str, str]:
        rules = set_def.get(stage, {})
        type_name = (rules.get("armorType") if armour else None) or rules.get("type") or "costType"
        cost_name = rules.get("armor" if armour else "weapon") or default_cost
        return cost_name, rules.get(piece, type_name)

    forge_cost, forge_type = names("forge", "forgeArmorCost" if armour else "forgeWeaponCost")
    craft_cost, craft_type = names("craft", "armorCost" if armour else "weaponCost")
    return TableNames(forge_cost, forge_type, craft_cost, craft_type)


def item_source(set_def: dict[str, Any], set_id: str, piece: str, armour: bool) -> str:
    own = set_def.get("itemType", {})
    return own.get(piece) or own.get("armor" if armour else "weapon") or set_id


def min_grade(set_def: dict[str, Any], piece: str) -> int:
    if piece in ARMOUR_SLOTS and "unlockArmor" in set_def:
        return set_def["unlockArmor"]
    return set_def.get("unlock-special", {}).get(piece, set_def["unlock"])


def materials(quantities: list[int], codes: list[str], ctx: CodeContext) -> dict[str, int]:
    resolved = [(resolve_code(code, ctx), qty) for qty, code in zip(quantities, codes) if code]
    totals = Counter()
    for found, qty in resolved:
        if found and qty:
            totals[found[0]] += qty
    return dict(totals)


Row = tuple[list[int], list[str]]


class PieceRows(NamedTuple):
    """The raw cost rows of one piece: the forge row and each later step's row, with their codes."""

    ctx: CodeContext
    min_grade: int
    forge: Row | None
    steps: dict[str, Row]


def piece_rows(tables: dict[str, Any], set_id: str, piece: str, max_grade: int = MAX_GRADE) -> PieceRows | None:
    set_def = tables["set"][set_id]
    armour = piece not in tables["weaponType"]
    names = table_names(set_def, piece, armour)
    craft, craft_types = tables.get(names.craft_cost), tables.get(names.craft_type)
    forge_table, forge_types = tables.get(names.forge_cost), tables.get(names.forge_type)
    if set_def.get("matUnknown") or not (craft and craft_types and forge_table and forge_types):
        return None
    last = tuple(set_def.get("matUntil", (max_grade, 5)))
    row = tables["itemType"].get(item_source(set_def, set_id, piece, armour), [])
    ctx = CodeContext(set_id, armour, bool(set_def.get("elder")), tuple(row) + ("",) * (5 - len(row)))
    first = min_grade(set_def, piece)
    forge = forge_table.get(str(first))
    forge = forge["1"] if isinstance(forge, dict) else forge
    steps = {
        step_key(grade, level): (craft[str(grade)][str(level)], craft_types[str(grade)][str(level)])
        for grade in range(first, max_grade + 1)
        for level in LEVELS
        if (first, 1) < (grade, level) <= last and str(grade) in craft and str(grade) in craft_types
    }
    return PieceRows(ctx, first, (forge, forge_types[str(first)]["1"]) if forge else None, steps)


def piece_costs(tables: dict[str, Any], set_id: str, piece: str, max_grade: int = MAX_GRADE) -> dict[str, Any] | None:
    """Forge cost at the first grade and the cost of each later level step, keyed "grade.level"."""
    rows = piece_rows(tables, set_id, piece, max_grade)
    if rows is None:
        return None
    return {
        "minGrade": rows.min_grade,
        "forge": materials(*rows.forge, rows.ctx) if rows.forge else None,
        "steps": {key: materials(*row, rows.ctx) for key, row in rows.steps.items()},
    }


def rarities(rows: PieceRows) -> dict[str, int | str]:
    all_rows = ([rows.forge] if rows.forge else []) + list(rows.steps.values())
    found = [resolve_code(code, rows.ctx) for _, codes in all_rows for code in codes if code]
    return {path: rarity for path, rarity in filter(None, found)}


def step_key(grade: int, level: int) -> str:
    return f"{grade}.{level}"


def total_cost(costs: dict[str, Any], start: tuple[int, int] | None, end: tuple[int, int]) -> dict[str, int]:
    """Materials to go from start (None means forge new) to end: each step after start, up to end."""
    keys = list(costs["steps"])
    start_key = step_key(*start) if start else None
    begin = keys.index(start_key) + 1 if start_key in keys else 0
    chosen = [costs["steps"][key] for key in keys[begin : keys.index(step_key(*end)) + 1]]
    parts = ([costs["forge"] or {}] if start is None else []) + chosen
    return dict(sum((Counter(part) for part in parts), Counter()))
ELEMENT_CHARS = {"火": "fire", "水": "water", "雷": "thunder", "冰": "ice", "龍": "dragon"}
ELEMENT_SKILL_PATTERNS = (
    (re.compile(r"^(.)屬性攻擊強化$"), "attack"),
    (re.compile(r"^(.)屬性攻擊強化．境界$"), "advanced"),
    (re.compile(r"^高能強化【(.)】$"), "vital"),
    (re.compile(r"^高速蓄力【(雷)】$"), "vital"),
)


def element_skill(skill: str) -> dict[str, str] | None:
    """The element and kind (attack, advanced or vital) of an element skill, from its key."""
    matches = ((pattern.match(skill), kind) for pattern, kind in ELEMENT_SKILL_PATTERNS)
    found = next(((m.group(1), kind) for m, kind in matches if m and m.group(1) in ELEMENT_CHARS), None)
    return {"element": ELEMENT_CHARS[found[0]], "kind": found[1]} if found else None


def material_name(path: str, items: dict[str, Any]) -> str:
    group, _, key = path.partition("/")
    if key == "pts":
        return items.get("pts", "")
    if key:
        entry = items.get(group)
        return entry.get(key, "") if isinstance(entry, dict) else ""
    entry = items.get(path, "")
    return entry if isinstance(entry, str) else ""


def style_bonuses(table: dict[str, Any]) -> list[dict[str, Any]]:
    """The style-customisation bonus at each style level: ["atk", 15], ["styles"] or a list of pairs."""

    def bonus(pair: list[Any]) -> dict[str, Any]:
        return {"stat": pair[0], "value": pair[1]} if len(pair) > 1 else {"stat": pair[0]}

    def bonuses(entry: list[Any]) -> list[dict[str, Any]]:
        return [bonus(pair) for pair in entry] if isinstance(entry[0], list) else [bonus(entry)]

    return [{"level": int(level), "bonuses": bonuses(entry)} for level, entry in table.items()]


def skill_list(entries: list[dict[str, Any]], names: dict[str, str]) -> list[dict[str, Any]]:
    return [
        {"skill": e["skill"], "name": names.get(e["skill"], e["skill"]), "unlocks": skill_unlocks(e)}
        for e in entries
        if e.get("skill")
    ]


def per_piece(rule: dict[str, Any] | None, piece: str) -> Any:
    return (rule or {}).get(piece, (rule or {}).get("all"))


def forgeable(tables: dict[str, Any], set_id: str) -> tuple[list[str], list[str]]:
    if tables["set"][set_id].get("hidden"):
        return [], []
    return piece_kinds(tables["matForge"].get(set_id, []), tables["weaponType"])


def set_name(set_id: str, en: dict[str, Any]) -> str:
    return en["monster-name"].get(set_id, set_id)


def build_weapon(tables: dict[str, Any], en: dict[str, Any], set_id: str, weapon_type: str) -> dict[str, Any]:
    set_def, eq = tables["set"][set_id], tables["eq"].get(set_id, {})
    eff = per_piece(set_def.get("eff"), weapon_type) or "white"
    stats = set_def.get(eff, {})
    values = tables["weaponVal"]
    style_table = per_piece(set_def.get("sc"), weapon_type)
    type_name = en["parts"]["weapon-type"][weapon_type]
    return {
        "id": f"{set_id}/{weapon_type}",
        "set": set_id,
        "type": weapon_type,
        "name": f"{set_name(set_id, en)} {type_name}",
        "typeName": type_name,
        "element": re.sub(r"\d", "", eff),
        "minGrade": min_grade(set_def, weapon_type),
        "attack": values.get(stats.get("base"), []),
        "elementValue": values.get(stats.get("ele"), []),
        "affinity": values.get(stats.get("crit"), []),
        "skills": skill_list(eq.get(weapon_type) or eq.get("weapon", []), en["skill-name"]),
        "style": style_bonuses(tables["sc"][str(style_table)]) if style_table else [],
        "eventOnly": bool(set_def.get("evtOnly")),
        "elder": bool(set_def.get("elder")),
        "image": f"part/{weapon_type}.png",
        "elementImage": f"eff/{re.sub(r'[0-9]', '', eff)}.png",
    }


def build_armour_piece(tables: dict[str, Any], en: dict[str, Any], set_id: str, slot: str) -> dict[str, Any]:
    set_def, eq = tables["set"][set_id], tables["eq"].get(set_id, {})
    return {
        "id": f"{set_id}/{slot}",
        "set": set_id,
        "slot": slot,
        "name": f"{set_name(set_id, en)} {en['parts'][slot]}",
        "slotName": en["parts"][slot],
        "minGrade": min_grade(set_def, slot),
        "defense": tables["armorVal"],
        "skills": skill_list(eq.get(slot, []), en["skill-name"]),
        "driftstoneSlots": eq.get("slot", {}).get(slot, []),
        "eventOnly": bool(set_def.get("evtOnly")),
        "elder": bool(set_def.get("elder")),
        "image": f"part/{slot}.png",
    }


def all_pieces(tables: dict[str, Any]) -> list[tuple[str, str]]:
    return [
        (set_id, piece)
        for set_id in tables["set"]
        for kind in forgeable(tables, set_id)
        for piece in kind
    ]


def build_skills(tables: dict[str, Any], en: dict[str, Any]) -> list[dict[str, Any]]:
    on_gear = [e["skill"] for eq in tables["eq"].values() for v in eq.values() if isinstance(v, list) for e in v]
    ids = list(dict.fromkeys(tables["skills"] + tables["defSkills"] + on_gear))
    return [
        {
            "id": skill,
            "name": en["skill-name"].get(skill, skill),
            "maxLevel": len(en["skill"].get(skill, [])),
            "levels": en["skill"].get(skill, []),
            "defensive": skill in tables["defSkills"],
            "element": element_skill(skill),
        }
        for skill in ids
    ]


def build_sets(tables: dict[str, Any], en: dict[str, Any]) -> list[dict[str, Any]]:
    return [
        {
            "id": set_id,
            "name": set_name(set_id, en),
            "minGrade": set_def["unlock"],
            "elder": bool(set_def.get("elder")),
            "eventOnly": bool(set_def.get("evtOnly")),
            "materialsUnknown": bool(set_def.get("matUnknown")),
            "weapons": forgeable(tables, set_id)[0],
            "armour": forgeable(tables, set_id)[1],
            "image": f"monster/{set_id}.png",
        }
        for set_id, set_def in tables["set"].items()
    ]


def build_monsters(tables: dict[str, Any], en: dict[str, Any]) -> list[dict[str, Any]]:
    return [
        {
            "id": monster_id,
            "name": set_name(monster_id, en),
            "biomes": guide.get("biome", []),
            "weakness": guide.get("weakness", {}),
            "image": f"monster/{monster_id}.png",
        }
        for monster_id, guide in tables["guide"].items()
    ]


def build_all(bundle: Bundle) -> dict[str, Any]:
    tables, en = bundle.tables, bundle.en
    pieces = all_pieces(tables)
    rows = {f"{s}/{p}": piece_rows(tables, s, p) for s, p in pieces}
    costs = {
        key: {"set": key.split("/")[0], "piece": key.split("/")[1]} | piece_costs(tables, *key.split("/"))
        for key, row in rows.items()
        if row is not None
    }
    found = {path: rarity for row in rows.values() if row for path, rarity in rarities(row).items()}
    return {
        "weapons": [build_weapon(tables, en, s, p) for s, p in pieces if p in tables["weaponType"]],
        "armour": [build_armour_piece(tables, en, s, p) for s, p in pieces if p in ARMOUR_SLOTS],
        "skills": build_skills(tables, en),
        "sets": build_sets(tables, en),
        "monsters": build_monsters(tables, en),
        "upgrade-costs": costs,
        "materials": {
            path: {"name": material_name(path, en["item"]), "rarity": rarity, "image": f"item/{path}.png"}
            for path, rarity in sorted(found.items())
        },
    }


FIXED_IMAGES = (
    "icon/hammer.png",
    "icon/unknown-monster.png",
    "icon/unknown-eq.png",
    "part/weapon.png",
    "stat/atk.png",
    "stat/crit.png",
    "stat/def.png",
)


def image_paths(built: dict[str, Any], bundle: Bundle) -> list[str]:
    """Every site-relative image path the extracted data refers to."""
    colours = [c for c in bundle.en["driftstone-color"] if c != "event-format"]
    found = (
        [row["image"] for name in ("sets", "monsters", "weapons", "armour") for row in built[name]]
        + [row["elementImage"] for row in built["weapons"]]
        + [item["image"] for item in built["materials"].values()]
        + [f"{skill['icon']}.png" for skill in bundle.tables["compareSkills"].values() if skill.get("icon")]
        + [f"item/driftstone/{colour}.png" for colour in colours]
        + [f"eff/{element}.png" for element in bundle.tables["elements"]]
        + list(FIXED_IMAGES)
    )
    return sorted(set(found))


OUTPUTS = ("weapons", "armour", "skills", "sets", "monsters", "upgrade-costs", "materials")


def compact(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def to_json_lines(data: list[Any] | dict[str, Any]) -> str:
    """JSON with one row or one key per line, so that a refresh reads as a line diff."""
    if isinstance(data, dict):
        lines = [f"{compact(key)}:{compact(value)}" for key, value in data.items()]
        return "{\n" + ",\n".join(lines) + "\n}\n"
    return "[\n" + ",\n".join(compact(row) for row in data) + "\n]\n"


def write_json(model: dict[str, Any], out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    for name in OUTPUTS:
        (out_dir / f"{name}.json").write_text(to_json_lines(model[name]), encoding="utf-8")


# A new format is one function that takes the model and an output folder.
WRITERS = {"json": write_json}


def parse_args(argv: list[str], repo: Path) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Extract mhn.quest data for the mhn site.")
    parser.add_argument("--fetch", action="store_true", help="download the current bundle into --raw first")
    parser.add_argument("--raw", type=Path, default=repo / "data" / "raw", help="bundle folder (gitignored)")
    parser.add_argument("--out", type=Path, default=repo / "docs" / "data", help="output folder for the data")
    parser.add_argument("--format", choices=sorted(WRITERS), default="json")
    parser.add_argument("--images", type=Path, default=repo / "docs" / "img", help="image folder")
    parser.add_argument("--no-images", dest="images", action="store_const", const=None, help="skip images")
    return parser.parse_args(argv)


def main(argv: list[str]) -> None:
    args = parse_args(argv, repo=Path(__file__).resolve().parents[2])
    if args.fetch:
        fetch_bundle(args.raw)
    bundle = load_bundle(args.raw)
    model = build_all(bundle)
    WRITERS[args.format](model, args.out)
    print({name: len(model[name]) for name in OUTPUTS})
    if args.images:
        fetch_images(image_paths(model, bundle), args.images)


if __name__ == "__main__":
    main(sys.argv[1:])
