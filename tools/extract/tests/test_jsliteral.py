import pytest

from jsliteral import parse_literal, parse_module


def test_parses_scalars():
    assert parse_literal('[1,-2,.5,3e3,"a",\'b\',!0,!1,null]') == [1, -2, 0.5, 3000, "a", "b", True, False, None]


def test_parses_objects_with_bare_string_and_number_keys():
    assert parse_literal('{a:1,"b-c":2,10:3,"01":4,攻擊:5}') == {"a": 1, "b-c": 2, "10": 3, "01": 4, "攻擊": 5}


def test_decodes_string_escapes():
    assert parse_literal(r'"a\"b\\c\n\u00e9"') == 'a"b\\c\né'


def test_module_resolves_references_and_export_aliases():
    source = 'const l=["x"],e={list:l,n:2};export{e as thing,l as areas};'
    assert parse_module(source) == {"thing": {"list": ["x"], "n": 2}, "areas": ["x"]}


def test_rejects_code_that_is_not_a_literal():
    with pytest.raises(ValueError):
        parse_literal("[f(1)]")
