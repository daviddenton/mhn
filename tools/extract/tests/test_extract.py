import json
from pathlib import Path

from extract import (
    CodeContext,
    element_skill,
    level_at,
    material_name,
    parse_args,
    piece_costs,
    piece_kinds,
    resolve_code,
    skill_unlocks,
    style_bonuses,
    to_json_lines,
    total_cost,
)


def test_skill_unlocks_pairs_each_grade_with_its_level():
    assert skill_unlocks({"skill": "x", "unlock": [5, 6, 8], "lv": [1, 2, 3]}) == [
        {"grade": 5, "level": 1},
        {"grade": 6, "level": 2},
        {"grade": 8, "level": 3},
    ]


def test_skill_unlocks_reads_a_single_grade_and_the_style_level():
    assert skill_unlocks({"skill": "x", "unlock": 8, "lv": 1, "sc": 10}) == [
        {"grade": 8, "level": 1, "styleLevel": 10}
    ]


def test_level_at_is_the_highest_unlocked_level_or_zero():
    unlocks = skill_unlocks({"skill": "x", "unlock": [5, 8], "lv": [1, 2]})
    assert [level_at(unlocks, grade) for grade in (4, 5, 7, 8, 10)] == [0, 1, 1, 2, 2]


def test_piece_kinds_expands_armor_and_drops_duplicates():
    weapons, armour = piece_kinds(["bow", "switch-axe", "switch-axe", "armor"], weapon_types=["bow", "switch-axe"])
    assert weapons == ["bow", "switch-axe"]
    assert armour == ["helm", "mail", "gloves", "belt", "greaves"]


def context(**overrides):
    base = {"set_id": "ratha", "armour": False, "elder": False, "item_type": ("b", "a", "2", "", "")}
    return CodeContext(**(base | overrides))


def test_resolve_code_maps_monster_letters_to_set_parts_with_rarity():
    assert resolve_code("a", context()) == ("ratha/a2", 1)
    assert resolve_code("a", context(armour=True)) == ("ratha/a1", 1)
    assert resolve_code("d", context()) == ("ratha/d", 4)
    assert resolve_code("f1", context()) == ("ratha/f1", 6)
    assert resolve_code("c", context(elder=True)) == ("ratha/c2", 3)


def test_resolve_code_maps_shared_codes_through_the_item_type_row():
    assert resolve_code("f", context()) == ("f/b", 3)
    assert resolve_code("g", context()) == ("g/a", 1)
    assert resolve_code("hb", context()) == ("h2/b", 2)
    assert resolve_code("hb", context(item_type=("b", "a", "1", "", ""))) == ("h1/b", 2)
    assert resolve_code("j", context()) == ("j2", 1)
    assert resolve_code("k", context(armour=True)) == ("k1", 3)
    assert resolve_code("l", context()) == ("l", 6)
    assert resolve_code("z", context()) == ("z", 1)


def test_resolve_code_reads_an_explicit_set_prefix():
    assert resolve_code("p-rathi/a2", context()) == ("p-rathi/a2", 1)
    assert resolve_code("lunar-24/b2", context()) == ("lunar-24/b2", 2)


TABLES = {
    "weaponType": ["great-sword"],
    "itemType": {"m": ["b", "a", "2", ""]},
    "forgeWeaponCost-cheap": {"1": [100, 1, 1]},
    "weaponCost-cheap": {
        "1": {str(level): [10 * level, 2] for level in range(1, 6)},
        "2": {str(level): [20 * level, 3, 1] for level in range(1, 6)},
    },
    "costType": {
        "1": {str(level): ["z", "a", "l"] for level in range(1, 6)},
        "2": {str(level): ["z", "a", "l"] for level in range(1, 6)},
    },
    "set": {
        "m": {
            "unlock": 1,
            "forge": {"weapon": "forgeWeaponCost-cheap"},
            "craft": {"weapon": "weaponCost-cheap"},
        }
    },
}


def test_piece_costs_holds_the_forge_and_every_later_step():
    costs = piece_costs(TABLES, "m", "great-sword", max_grade=2)
    assert costs["minGrade"] == 1
    assert costs["forge"] == {"z": 100, "m/a2": 1, "l": 1}
    assert list(costs["steps"]) == ["1.2", "1.3", "1.4", "1.5", "2.1", "2.2", "2.3", "2.4", "2.5"]
    assert costs["steps"]["2.1"] == {"z": 20, "m/a2": 3, "l": 1}


def test_total_cost_sums_the_steps_after_the_start_up_to_the_end():
    costs = piece_costs(TABLES, "m", "great-sword", max_grade=2)
    assert total_cost(costs, (1, 5), (2, 2)) == {"z": 60, "m/a2": 6, "l": 2}
    assert total_cost(costs, None, (1, 2)) == {"z": 120, "m/a2": 3, "l": 1}


def test_element_skill_reads_element_and_kind_from_the_skill_key():
    assert element_skill("火屬性攻擊強化") == {"element": "fire", "kind": "attack"}
    assert element_skill("冰屬性攻擊強化．境界") == {"element": "ice", "kind": "advanced"}
    assert element_skill("高能強化【龍】") == {"element": "dragon", "kind": "vital"}
    assert element_skill("高速蓄力【雷】") == {"element": "thunder", "kind": "vital"}
    assert element_skill("攻擊") is None


def test_material_name_reads_nested_and_flat_locale_items():
    items = {"h2": {"a": "Iron Ore"}, "l": "Wyvern Gem Shard", "pts": "Upgrade pts"}
    assert material_name("h2/a", items) == "Iron Ore"
    assert material_name("l", items) == "Wyvern Gem Shard"
    assert material_name("zino/pts", items) == "Upgrade pts"
    assert material_name("nope/x", items) == ""


def test_style_bonuses_turn_each_level_into_stat_value_pairs():
    table = {"1": ["ele", 10], "5": ["styles"], "10": [["atk", 100], ["ele", 100]]}
    assert style_bonuses(table) == [
        {"level": 1, "bonuses": [{"stat": "ele", "value": 10}]},
        {"level": 5, "bonuses": [{"stat": "styles"}]},
        {"level": 10, "bonuses": [{"stat": "atk", "value": 100}, {"stat": "ele", "value": 100}]},
    ]


def with_set_flags(**flags):
    return TABLES | {"set": {"m": TABLES["set"]["m"] | flags}}


def test_piece_costs_are_absent_when_the_set_materials_are_unknown():
    assert piece_costs(with_set_flags(matUnknown=1), "m", "great-sword", max_grade=2) is None


def test_piece_costs_stop_at_the_last_known_step():
    costs = piece_costs(with_set_flags(matUntil=[2, 1]), "m", "great-sword", max_grade=2)
    assert list(costs["steps"])[-1] == "2.1"


def test_to_json_lines_puts_one_entry_per_line_and_reads_back():
    rows = [{"id": "a", "n": [1, 2]}, {"id": "b"}]
    mapping = {"x": {"z": 1}, "y": {"z": 2}}
    assert to_json_lines(rows) == '[\n{"id":"a","n":[1,2]},\n{"id":"b"}\n]\n'
    assert json.loads(to_json_lines(mapping)) == mapping
    assert to_json_lines(mapping).count("\n") == 4


def test_parse_args_defaults_to_json_in_the_site_folder():
    args = parse_args([], repo=Path("/r"))
    assert (args.raw, args.out, args.images, args.format, args.fetch) == (
        Path("/r/data/raw"), Path("/r/docs/data"), Path("/r/docs/img"), "json", False,
    )


def test_parse_args_takes_a_format_an_output_folder_and_fetch():
    args = parse_args(["--format", "json", "--out", "/tmp/x", "--fetch", "--no-images"], repo=Path("/r"))
    assert (args.out, args.fetch, args.images) == (Path("/tmp/x"), True, None)
