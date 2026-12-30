"""Downloads the mhn.quest bundle and the images the extracted data names.

The server answers a missing file with its HTML page and status 200, so every image is checked.
"""

import re
import urllib.error
import urllib.request
from pathlib import Path

SITE = "https://mhn.quest/"
IMAGE_SIGNATURES = (b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff", b"GIF8", b"RIFF")
ASSETS_IN_INDEX = {"index": r"index-[\w-]+\.js", "en": r"en-[\w-]+\.json", "zh": r"zh-[\w-]+\.json"}
CHUNKS_IN_MAIN = {"data": r"data-[\w-]+\.js", "smelt": r"smelt-[\w-]+\.js"}


def first_match(pattern: str, text: str, prefix: str) -> str:
    match = re.search(prefix + "(" + pattern + ")", text)
    if not match:
        raise ValueError(f"no {pattern} found")
    return match.group(1)


def asset_names(index_html: str, main_js: str) -> dict[str, str]:
    """The current hashed file names of the main bundle, the locales and the data chunks."""
    return {name: first_match(p, index_html, "/assets/") for name, p in ASSETS_IN_INDEX.items()} | {
        name: first_match(p, main_js, r"\./") for name, p in CHUNKS_IN_MAIN.items()
    }


def is_image(content: bytes) -> bool:
    return content.startswith(IMAGE_SIGNATURES)


def get(path: str) -> bytes:
    request = urllib.request.Request(SITE + path, headers={"User-Agent": "mhn-extract/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def fetch_bundle(raw_dir: Path) -> None:
    raw_dir.mkdir(parents=True, exist_ok=True)
    index_html = get("").decode("utf-8")
    main_name = first_match(ASSETS_IN_INDEX["index"], index_html, "/assets/")
    main_js = get(f"assets/{main_name}")
    names = asset_names(index_html, main_js.decode("utf-8"))
    for stale in (f for f in raw_dir.iterdir() if f.name not in names.values()):
        stale.unlink()
    (raw_dir / "index.html").write_text(index_html, encoding="utf-8")
    for name in names.values():
        (raw_dir / name).write_bytes(main_js if name == main_name else get(f"assets/{name}"))
    print(names)


def fetch_images(paths: list[str], image_dir: Path) -> None:
    missing = []
    for path in paths:
        target = image_dir / path
        if target.exists():
            continue
        try:
            content = get(path)
        except urllib.error.URLError:
            content = b""
        if not is_image(content):
            missing.append(path)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
    print(f"{len(paths) - len(missing)} images present, {len(missing)} not served: {missing}")
