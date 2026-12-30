from fetch import asset_names, is_image

INDEX_HTML = '''<link rel="preload" href="/assets/en-CO6aTSn3.json" as="fetch" />
<link rel="preload" href="/assets/zh-pi8g-Mwp.json" as="fetch" />
<script type="module" crossorigin src="/assets/index-mc63HFk_.js"></script>'''
MAIN_JS = 'const a=()=>import("./data-Cs2NCvEu.js"),b=["./smelt-DADwfwO1.js","./lang-ja-DPnwG6Xz.js"];'


def test_asset_names_reads_the_current_hashed_file_names():
    assert asset_names(INDEX_HTML, MAIN_JS) == {
        "index": "index-mc63HFk_.js",
        "en": "en-CO6aTSn3.json",
        "zh": "zh-pi8g-Mwp.json",
        "data": "data-Cs2NCvEu.js",
        "smelt": "smelt-DADwfwO1.js",
    }


def test_is_image_accepts_png_and_rejects_the_spa_fallback_page():
    assert is_image(b"\x89PNG\r\n\x1a\n rest")
    assert not is_image(b"<!DOCTYPE html><html>")
