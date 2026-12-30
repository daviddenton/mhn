# mhn

Element build optimiser, free build page and weapon upgrade cost calculator for Monster Hunter Now. The site is static and GitHub Pages serves it from `docs/`.

Data and images come from [mhn.quest](https://mhn.quest/). Monster Hunter Now © Capcom / Niantic.

## Harvest new data from mhn.quest

The extraction tool is in `tools/extract/`. It uses only the Python standard library to run. It reads the site's JavaScript as data and never executes it.

### Requirements

- Python 3.12 or later.
- pytest, only to run the tests: `pip install -r tools/extract/requirements.txt`.

### Run it

Run the command from the repo root:

```sh
python3 -I tools/extract/extract.py --fetch
```

The command does these steps:

1. It downloads `https://mhn.quest/`, finds the hashed bundle names (`index-*.js`, `data-*.js`, `smelt-*.js`, `en-*.json` and `zh-*.json`) and saves the files to `data/raw/`. It deletes the bundle files of earlier versions. `data/raw/` is not in git.
2. It writes the JSON files to `docs/data/`.
3. It downloads each image that the data names into `docs/img/`, with the same paths as on the site. It does not download an image that is already there. It checks every image, because the site sends its HTML page with status 200 for a missing file. At the end, it lists the images that the site does not have.

The output gives the number of rows in each file, for example `{'weapons': 828, 'armour': 400, ...}`.

### Options

| Option | Default | Effect |
|---|---|---|
| `--fetch` | off | Download the current bundle before extraction. Without it, the tool uses the files already in `--raw`. |
| `--raw <dir>` | `data/raw` | The folder for the bundle files. |
| `--out <dir>` | `docs/data` | The folder for the data files. |
| `--format <name>` | `json` | The output format. |
| `--images <dir>` | `docs/img` | The folder for the images. |
| `--no-images` | off | Do not download images. |

### Output

| File | Contents |
|---|---|
| `weapons.json` | Each weapon: type, element, attack and element value at each grade.level, skills and their unlock grades, minimum grade, and whether it is an event or Elder Dragon piece. |
| `armour.json` | Each armour piece: slot, skills and their unlock grades, minimum grade, and whether it is an event or Elder Dragon piece. |
| `skills.json` | Each skill: name, maximum level, text for each level, and its element and kind for element skills. |
| `sets.json` | Each monster or event set. |
| `monsters.json` | Each monster: name, biomes and weaknesses. |
| `upgrade-costs.json` | Each piece: forge cost and the materials and zenny for each upgrade step. |
| `materials.json` | Each material: name, rarity and image. |

### Check the result

```sh
python3 -m pytest -q -p no:cacheprovider tools/extract
```

`tests/test_real_data.py` checks known values from the downloaded bundle, for example the upgrade costs that were compared with the mhn.quest screens. When a test fails after a new bundle, compare the value with mhn.quest before you change the test.

Then look at the changes with `git diff --stat docs/data docs/img`.

### Add an output format

A writer is one function that takes the model and an output folder. Add it to `WRITERS` in `extract.py`, then use its name with `--format`.

### Automatic refresh

`.github/workflows/refresh-data.yml` runs on each push and every Monday at 06:00 UTC. It downloads the bundle, extracts the data, runs the tests, and commits `docs/data` and `docs/img` when they changed.

## Build the site

Node 24 or later.

```sh
npm install
npm run check   # type-check src/ and scripts/
npm run build   # write the site into docs/
```

`npm run build` copies the pages, CSS and fonts into `docs/` and compiles `src/` into `docs/js/`. Then it moves the JS and CSS into folders named by a hash of their contents (`docs/js-<hash>/` and `docs/css-<hash>/`), so that browsers never load old and new files together. The build does not change `docs/data/` or `docs/img/`.

To see the site, serve `docs/` with a static server, for example `python3 -m http.server -d docs`.
