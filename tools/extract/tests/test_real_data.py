"""Known values from the mhn.quest bundle in data/raw/, checked on screen in the niche research."""

from pathlib import Path

import pytest

from extract import WRITERS, build_all, image_paths, load_bundle, piece_costs, total_cost


RAW = Path(__file__).resolve().parents[3] / "data" / "raw"


@pytest.fixture(scope="module")
def bundle():
    return load_bundle(RAW)


def test_rathalos_great_sword_10_1_to_10_5(bundle):
    costs = piece_costs(bundle.tables, "ratha", "great-sword")
    assert total_cost(costs, (10, 1), (10, 5)) == {
        "h2/a": 32,
        "h2/b": 10,
        "h2/c": 6,
        "f/b": 15,
        "g/a": 15,
        "j2": 40,
        "ratha/a2": 120,
        "ratha/b": 50,
        "ratha/c": 40,
        "ratha/d": 30,
        "l": 8,
    }


def test_great_jagras_weapon_forge_to_10_5(bundle):
    costs = piece_costs(bundle.tables, "g-jagr", "great-sword")
    total = total_cost(costs, None, (10, 5))
    assert (total["z"], total["l"], total["k2"]) == (5500, 27, 5)


@pytest.fixture(scope="module")
def built(bundle):
    return build_all(bundle)


def by_id(rows):
    return {row["id"]: row for row in rows}


def test_rathalos_great_sword_stats_and_skill(built):
    sword = by_id(built["weapons"])["ratha/great-sword"]
    assert sword["element"] == "fire"
    assert sword["minGrade"] == 5
    index = (10 - 1) * 5 + (1 - 1)
    assert (sword["attack"][index], sword["elementValue"][index]) == (1221, 1142)
    assert (sword["attack"][-1], sword["elementValue"][-1]) == (1463, 1420)
    assert sword["skills"] == [{"skill": "耳塞", "name": "Earplugs", "unlocks": [{"grade": 8, "level": 1}]}]


def test_rathalos_greaves_carry_fire_resistance_by_grade(built):
    greaves = by_id(built["armour"])["ratha/greaves"]
    assert greaves["name"] == "Rathalos Greaves"
    assert greaves["skills"][0]["unlocks"] == [
        {"grade": 5, "level": 1},
        {"grade": 6, "level": 2},
        {"grade": 8, "level": 3},
    ]


def test_skills_have_english_names_and_level_text(built):
    fire = by_id(built["skills"])["火屬性攻擊強化"]
    assert fire["name"] == "Fire Attack"
    assert fire["maxLevel"] == 5
    assert fire["element"] == {"element": "fire", "kind": "attack"}


def test_every_cost_material_has_a_name(built):
    unnamed = [path for path, item in built["materials"].items() if not item["name"]]
    assert unnamed == []


def test_monsters_have_names_and_images(built):
    kulu = by_id(built["monsters"])["kulu"]
    assert (kulu["name"], kulu["image"]) == ("Kulu-Ya-Ku", "monster/kulu.png")


def test_image_paths_cover_the_data(built, bundle):
    paths = image_paths(built, bundle)
    expected = {"monster/kulu.png", "item/l.png", "item/ratha/a2.png", "part/great-sword.png", "part/helm.png", "eff/fire.png", "stat/atk.png", "item/driftstone/fire.png"}
    assert expected <= set(paths)
    assert paths == sorted(set(paths))


def test_json_writer_writes_one_file_per_data_set(built, tmp_path):
    WRITERS["json"](built, tmp_path)
    assert sorted(p.name for p in tmp_path.iterdir()) == [
        "armour.json", "materials.json", "monsters.json", "sets.json", "skills.json", "upgrade-costs.json", "weapons.json",
    ]


def test_pieces_say_whether_they_come_from_an_elder_dragon(built):
    pieces = {row["id"]: row["elder"] for row in built["weapons"] + built["armour"]}
    assert pieces["kush/long-sword"] is True
    assert pieces["velk/helm"] is True
    assert pieces["ratha/great-sword"] is False
    assert pieces["alloy/helm"] is False
