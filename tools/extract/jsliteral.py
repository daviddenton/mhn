"""Reads JavaScript object and array literals as data, without running any code.

It accepts only literals, references to earlier `const` bindings and an
`export{a as b}` list. Anything else, such as a call, raises ValueError.
"""

import json
import re
from typing import Any, NamedTuple

TOKEN = re.compile(
    r"""
    (?P<space>\s+)
    |(?P<string>"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')
    |(?P<number>(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)
    |(?P<bool>!0|!1)
    |(?P<name>[^\W\d][\w$]*|\$[\w$]*)
    |(?P<punct>[{}\[\]:,;=\-])
    """,
    re.VERBOSE | re.UNICODE,
)


class Token(NamedTuple):
    kind: str
    text: str


def tokenize(source: str) -> tuple[Token, ...]:
    def tokens():
        pos = 0
        while pos < len(source):
            match = TOKEN.match(source, pos)
            if not match:
                raise ValueError(f"unexpected {source[pos:pos + 20]!r} at {pos}")
            pos = match.end()
            if match.lastgroup != "space":
                yield Token(match.lastgroup, match.group())

    return tuple(tokens())


def decode_string(text: str) -> str:
    body = text[1:-1]
    if text[0] == "'":
        body = body.replace("\\'", "'").replace('"', '\\"')
    return json.loads(f'"{body}"')


def decode_number(text: str) -> int | float:
    value = float(text)
    return int(value) if value.is_integer() and "." not in text else value


class Parser:
    def __init__(self, tokens: tuple[Token, ...], bindings: dict[str, Any]):
        self.tokens = tokens
        self.bindings = bindings
        self.pos = 0

    def peek(self) -> Token:
        return self.tokens[self.pos] if self.pos < len(self.tokens) else Token("end", "")

    def take(self, text: str | None = None) -> Token:
        token = self.peek()
        if text is not None and token.text != text:
            raise ValueError(f"expected {text!r}, got {token.text!r} at token {self.pos}")
        self.pos += 1
        return token

    def value(self) -> Any:
        token = self.take()
        if token.kind == "string":
            return decode_string(token.text)
        if token.kind == "number":
            return decode_number(token.text)
        if token.kind == "bool":
            return token.text == "!0"
        if token.text == "-":
            return -decode_number(self.take().text)
        if token.text == "[":
            return self.array()
        if token.text == "{":
            return self.object()
        if token.kind == "name":
            return self.reference(token.text)
        raise ValueError(f"unexpected {token.text!r}")

    def reference(self, name: str) -> Any:
        if self.peek().text not in {",", "]", "}", ";", "end"}:
            raise ValueError(f"not a literal after {name!r}: {self.peek().text!r}")
        if name == "null":
            return None
        if name not in self.bindings:
            raise ValueError(f"unknown name {name!r}")
        return self.bindings[name]

    def array(self) -> list[Any]:
        items = []
        while self.peek().text != "]":
            items.append(self.value())
            if self.peek().text == ",":
                self.take(",")
        self.take("]")
        return items

    def object(self) -> dict[str, Any]:
        entries = {}
        while self.peek().text != "}":
            key = self.take()
            name = decode_string(key.text) if key.kind == "string" else key.text
            self.take(":")
            entries[name] = self.value()
            if self.peek().text == ",":
                self.take(",")
        self.take("}")
        return entries

    def declarations(self) -> None:
        self.take("const")
        while True:
            name = self.take().text
            self.take("=")
            self.bindings[name] = self.value()
            if self.take().text != ",":
                return

    def exports(self) -> dict[str, Any]:
        self.take("export")
        self.take("{")
        exported = {}
        while self.peek().text != "}":
            local = self.take().text
            self.take("as")
            exported[self.take().text] = self.bindings[local]
            if self.peek().text == ",":
                self.take(",")
        self.take("}")
        return exported


def parse_literal(source: str) -> Any:
    parser = Parser(tokenize(source), {})
    result = parser.value()
    if parser.peek().kind != "end":
        raise ValueError(f"trailing input at token {parser.pos}")
    return result


def parse_module(source: str) -> dict[str, Any]:
    """The exported values of a module made of `const` literals and one export list."""
    parser = Parser(tokenize(source), {})
    while parser.peek().text == "const":
        parser.declarations()
    return parser.exports()
