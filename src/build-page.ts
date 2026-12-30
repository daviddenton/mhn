import { ARMOUR_SLOTS, ELEMENTS, type Armour, type Element, type Monster, type Skill, type Slot, type Weapon } from "./data.ts";
import { byId, foldPanelOnPhones, query } from "./dom.ts";
import { formatGradeLevel, type GradeLevel } from "./grade-level.ts";
import { esc, num } from "./html.ts";
import { loadJson } from "./load.ts";
import { summarise, type Chosen, type GearData, type Loadout } from "./optimiser.ts";
import { renderLoadout } from "./build-view.ts";
import { parseGradeLevel, readLoadoutQuery, SLOTS, TOP_GRADE_LEVEL, type LoadoutQuery } from "./url-state.ts";

type Piece = Weapon | Armour;

type Gear = GearData & { readonly monsters: ReadonlyMap<string, string> };

const SLOT_LABELS: Readonly<Record<Slot, string>> = { weapon: "Weapon", helm: "Helm", mail: "Mail", gloves: "Gloves", belt: "Belt", greaves: "Greaves" };

const OTHER_SETS = "Other sets";

const form = () => byId("inputs", HTMLFormElement);
const select = (id: string) => byId(id, HTMLSelectElement);

const isElement = (value: string): value is Element => ELEMENTS.some((element) => element === value);

const piecesFor = (gear: Gear, slot: Slot, weaponType: string): ReadonlyArray<Piece> =>
  slot === "weapon" ? gear.weapons.filter((weapon) => weapon.type === weaponType) : gear.armour.filter((piece) => piece.slot === slot);

const findPiece = (gear: Gear, slot: Slot, id: string): Piece | undefined =>
  slot === "weapon" ? gear.weapons.find((weapon) => weapon.id === id) : gear.armour.find((piece) => piece.id === id && piece.slot === slot);

// Options grouped by monster, monsters in name order, with the sets that are not a monster last.
const fillPieces = (gear: Gear, slot: Slot, pieces: ReadonlyArray<Piece>, selected: string): void => {
  const groupOf = (piece: Piece) => gear.monsters.get(piece.set) ?? OTHER_SETS;
  const groups = pieces
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .reduce((byGroup, piece) => new Map(byGroup).set(groupOf(piece), [...(byGroup.get(groupOf(piece)) ?? []), piece]), new Map<string, ReadonlyArray<Piece>>());
  const order = [...groups.keys()].toSorted((a, b) => Number(a === OTHER_SETS) - Number(b === OTHER_SETS) || a.localeCompare(b));
  const optgroups = order.map((label) => {
    const group = document.createElement("optgroup");
    group.label = label;
    group.append(...(groups.get(label) ?? []).map((piece) => new Option(piece.name, piece.id, false, piece.id === selected)));
    return group;
  });
  select(slot).replaceChildren(new Option(`${SLOT_LABELS[slot]}: empty`, "", false, selected === ""), ...optgroups);
};

const gradeLevelsFrom = (minGrade: number): ReadonlyArray<GradeLevel> =>
  Array.from({ length: (11 - minGrade) * 5 }, (_, i) => ({ grade: 10 - Math.floor(i / 5), level: 5 - (i % 5) }));

const atLeastMin = (piece: Piece, at: GradeLevel): GradeLevel => (at.grade < piece.minGrade ? { grade: piece.minGrade, level: 1 } : at);

const fillGradeLevels = (slot: Slot, piece: Piece | undefined, at: GradeLevel): void => {
  const levels = select(`${slot}-at`);
  levels.disabled = !piece;
  if (!piece) {
    levels.replaceChildren(new Option("–", ""));
    return;
  }
  const chosen = formatGradeLevel(atLeastMin(piece, at));
  levels.replaceChildren(...gradeLevelsFrom(piece.minGrade).map(formatGradeLevel).map((text) => new Option(text, text, false, text === chosen)));
};

const fillSlot = (gear: Gear, slot: Slot, weaponType: string, id: string, at: GradeLevel): void => {
  const pieces = piecesFor(gear, slot, weaponType);
  const kept = pieces.some((piece) => piece.id === id) ? id : "";
  fillPieces(gear, slot, pieces, kept);
  fillGradeLevels(slot, kept ? findPiece(gear, slot, kept) : undefined, at);
};

const showWeaponIcon = (weaponType: string): void => {
  byId("weapon-icon", HTMLImageElement).src = `img/part/${weaponType}.png`;
};

const showInputs = (gear: Gear, state: LoadoutQuery): void => {
  byId("type", HTMLSelectElement).value = state.weaponType;
  byId("adv", HTMLInputElement).checked = state.advanced;
  byId("vital", HTMLInputElement).checked = state.vital;
  byId("hp", HTMLInputElement).value = String(state.health);
  byId("style", HTMLInputElement).checked = state.styleSkills;
  showWeaponIcon(state.weaponType);
  SLOTS.forEach((slot) => fillSlot(gear, slot, state.weaponType, state.picks[slot]?.id ?? "", state.picks[slot]?.at ?? TOP_GRADE_LEVEL));
};

const chosen = <P extends Piece>(gear: Gear, slot: Slot, state: LoadoutQuery, isKind: (piece: Piece) => piece is P): ReadonlyArray<Chosen<P>> => {
  const pick = state.picks[slot];
  const piece = pick ? findPiece(gear, slot, pick.id) : undefined;
  return pick && piece && isKind(piece) ? [{ piece, at: atLeastMin(piece, pick.at) }] : [];
};

const isWeapon = (piece: Piece): piece is Weapon => !("slot" in piece);
const isArmour = (piece: Piece): piece is Armour => "slot" in piece;

const toLoadout = (gear: Gear, state: LoadoutQuery): Loadout => {
  const [weapon] = chosen(gear, "weapon", state, isWeapon);
  return { ...(weapon ? { weapon } : {}), armour: ARMOUR_SLOTS.flatMap((slot) => chosen(gear, slot, state, isArmour)) };
};

const showBuild = (gear: Gear, state: LoadoutQuery): void => {
  const loadout = toLoadout(gear, state);
  const element = loadout.weapon && isElement(loadout.weapon.piece.element) ? loadout.weapon.piece.element : undefined;
  const build = summarise(gear, { ...state, ...(element ? { element } : {}) }, loadout);
  byId("results", HTMLElement).innerHTML = renderLoadout(build, { ...(element ? { element } : {}), advanced: state.advanced });
  const count = (loadout.weapon ? 1 : 0) + loadout.armour.length;
  const weaponText = loadout.weapon ? `${esc(loadout.weapon.piece.name)} <span class="num">${formatGradeLevel(loadout.weapon.at)}</span>` : "No weapon";
  const value = element ? `<span>Element <span class="num">${num(build.elementValue)}</span></span>` : "";
  byId("summary", HTMLElement).innerHTML = `<b>${weaponText}</b><span>${count} of 6 pieces</span>${value}`;
};

const formQuery = (): URLSearchParams =>
  new URLSearchParams([...new FormData(form())].flatMap(([name, value]) => (typeof value === "string" && value !== "" ? [[name, value]] : [])));

const update = (gear: Gear): void => {
  const params = formQuery();
  history.replaceState(null, "", `?${params}`);
  showBuild(gear, readLoadoutQuery(params));
};

const onChange = (gear: Gear) => (event: Event): void => {
  const target = event.target;
  if (target instanceof HTMLSelectElement && target.id === "type") {
    showWeaponIcon(target.value);
    fillSlot(gear, "weapon", target.value, select("weapon").value, parseGradeLevel(select("weapon-at").value) ?? TOP_GRADE_LEVEL);
  }
  const slot = SLOTS.find((name) => target instanceof HTMLSelectElement && target.id === name);
  if (slot) fillGradeLevels(slot, findPiece(gear, slot, select(slot).value), parseGradeLevel(select(`${slot}-at`).value) ?? TOP_GRADE_LEVEL);
  update(gear);
};

// A weapon in the query brings its own weapon type, so a link from the optimiser always shows its weapon.
const withWeaponType = (gear: Gear, state: LoadoutQuery): LoadoutQuery => {
  const id = state.picks.weapon?.id;
  const weapon = id ? gear.weapons.find((w) => w.id === id) : undefined;
  return weapon ? { ...state, weaponType: weapon.type } : state;
};

const start = async (): Promise<void> => {
  foldPanelOnPhones();
  const [weapons, armour, skills, monsters] = await Promise.all([
    loadJson<ReadonlyArray<Weapon>>("data/weapons.json"),
    loadJson<ReadonlyArray<Armour>>("data/armour.json"),
    loadJson<ReadonlyArray<Skill>>("data/skills.json"),
    loadJson<ReadonlyArray<Monster>>("data/monsters.json"),
  ]);
  const gear: Gear = { weapons, armour, skills, monsters: new Map(monsters.map((monster) => [monster.id, monster.name] as const)) };
  const state = withWeaponType(gear, readLoadoutQuery(query()));
  showInputs(gear, state);
  showBuild(gear, state);
  form().addEventListener("change", onChange(gear));
  byId("hp", HTMLInputElement).addEventListener("input", () => update(gear));
};

start().catch((error: unknown) => {
  byId("results", HTMLElement).innerHTML = `<p class="card note" role="alert">${esc(String(error))}</p>`;
});
