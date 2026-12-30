import { ARMOUR_SLOTS, ELEMENTS } from "./data.js";
import { byId, foldPanelOnPhones, query } from "./dom.js";
import { formatGradeLevel } from "./grade-level.js";
import { esc, num } from "./html.js";
import { loadJson } from "./load.js";
import { summarise } from "./optimiser.js";
import { renderLoadout } from "./build-view.js";
import { parseGradeLevel, readLoadoutQuery, SLOTS, TOP_GRADE_LEVEL } from "./url-state.js";
const SLOT_LABELS = { weapon: "Weapon", helm: "Helm", mail: "Mail", gloves: "Gloves", belt: "Belt", greaves: "Greaves" };
const OTHER_SETS = "Other sets";
const form = () => byId("inputs", HTMLFormElement);
const select = (id) => byId(id, HTMLSelectElement);
const isElement = (value) => ELEMENTS.some((element) => element === value);
const piecesFor = (gear, slot, weaponType) => slot === "weapon" ? gear.weapons.filter((weapon) => weapon.type === weaponType) : gear.armour.filter((piece) => piece.slot === slot);
const findPiece = (gear, slot, id) => slot === "weapon" ? gear.weapons.find((weapon) => weapon.id === id) : gear.armour.find((piece) => piece.id === id && piece.slot === slot);
// Options grouped by monster, monsters in name order, with the sets that are not a monster last.
const fillPieces = (gear, slot, pieces, selected) => {
    const groupOf = (piece) => gear.monsters.get(piece.set) ?? OTHER_SETS;
    const groups = pieces
        .toSorted((a, b) => a.name.localeCompare(b.name))
        .reduce((byGroup, piece) => new Map(byGroup).set(groupOf(piece), [...(byGroup.get(groupOf(piece)) ?? []), piece]), new Map());
    const order = [...groups.keys()].toSorted((a, b) => Number(a === OTHER_SETS) - Number(b === OTHER_SETS) || a.localeCompare(b));
    const optgroups = order.map((label) => {
        const group = document.createElement("optgroup");
        group.label = label;
        group.append(...(groups.get(label) ?? []).map((piece) => new Option(piece.name, piece.id, false, piece.id === selected)));
        return group;
    });
    select(slot).replaceChildren(new Option(`${SLOT_LABELS[slot]}: empty`, "", false, selected === ""), ...optgroups);
};
const gradeLevelsFrom = (minGrade) => Array.from({ length: (11 - minGrade) * 5 }, (_, i) => ({ grade: 10 - Math.floor(i / 5), level: 5 - (i % 5) }));
const atLeastMin = (piece, at) => (at.grade < piece.minGrade ? { grade: piece.minGrade, level: 1 } : at);
const fillGradeLevels = (slot, piece, at) => {
    const levels = select(`${slot}-at`);
    levels.disabled = !piece;
    if (!piece) {
        levels.replaceChildren(new Option("–", ""));
        return;
    }
    const chosen = formatGradeLevel(atLeastMin(piece, at));
    levels.replaceChildren(...gradeLevelsFrom(piece.minGrade).map(formatGradeLevel).map((text) => new Option(text, text, false, text === chosen)));
};
const fillSlot = (gear, slot, weaponType, id, at) => {
    const pieces = piecesFor(gear, slot, weaponType);
    const kept = pieces.some((piece) => piece.id === id) ? id : "";
    fillPieces(gear, slot, pieces, kept);
    fillGradeLevels(slot, kept ? findPiece(gear, slot, kept) : undefined, at);
};
const showWeaponIcon = (weaponType) => {
    byId("weapon-icon", HTMLImageElement).src = `img/part/${weaponType}.png`;
};
const showInputs = (gear, state) => {
    byId("type", HTMLSelectElement).value = state.weaponType;
    byId("adv", HTMLInputElement).checked = state.advanced;
    byId("vital", HTMLInputElement).checked = state.vital;
    byId("hp", HTMLInputElement).value = String(state.health);
    byId("style", HTMLInputElement).checked = state.styleSkills;
    showWeaponIcon(state.weaponType);
    SLOTS.forEach((slot) => fillSlot(gear, slot, state.weaponType, state.picks[slot]?.id ?? "", state.picks[slot]?.at ?? TOP_GRADE_LEVEL));
};
const chosen = (gear, slot, state, isKind) => {
    const pick = state.picks[slot];
    const piece = pick ? findPiece(gear, slot, pick.id) : undefined;
    return pick && piece && isKind(piece) ? [{ piece, at: atLeastMin(piece, pick.at) }] : [];
};
const isWeapon = (piece) => !("slot" in piece);
const isArmour = (piece) => "slot" in piece;
const toLoadout = (gear, state) => {
    const [weapon] = chosen(gear, "weapon", state, isWeapon);
    return { ...(weapon ? { weapon } : {}), armour: ARMOUR_SLOTS.flatMap((slot) => chosen(gear, slot, state, isArmour)) };
};
const showBuild = (gear, state) => {
    const loadout = toLoadout(gear, state);
    const element = loadout.weapon && isElement(loadout.weapon.piece.element) ? loadout.weapon.piece.element : undefined;
    const build = summarise(gear, { ...state, ...(element ? { element } : {}) }, loadout);
    byId("results", HTMLElement).innerHTML = renderLoadout(build, { ...(element ? { element } : {}), advanced: state.advanced });
    const count = (loadout.weapon ? 1 : 0) + loadout.armour.length;
    const weaponText = loadout.weapon ? `${esc(loadout.weapon.piece.name)} <span class="num">${formatGradeLevel(loadout.weapon.at)}</span>` : "No weapon";
    const value = element ? `<span>Element <span class="num">${num(build.elementValue)}</span></span>` : "";
    byId("summary", HTMLElement).innerHTML = `<b>${weaponText}</b><span>${count} of 6 pieces</span>${value}`;
};
const formQuery = () => new URLSearchParams([...new FormData(form())].flatMap(([name, value]) => (typeof value === "string" && value !== "" ? [[name, value]] : [])));
const update = (gear) => {
    const params = formQuery();
    history.replaceState(null, "", `?${params}`);
    showBuild(gear, readLoadoutQuery(params));
};
const onChange = (gear) => (event) => {
    const target = event.target;
    if (target instanceof HTMLSelectElement && target.id === "type") {
        showWeaponIcon(target.value);
        fillSlot(gear, "weapon", target.value, select("weapon").value, parseGradeLevel(select("weapon-at").value) ?? TOP_GRADE_LEVEL);
    }
    const slot = SLOTS.find((name) => target instanceof HTMLSelectElement && target.id === name);
    if (slot)
        fillGradeLevels(slot, findPiece(gear, slot, select(slot).value), parseGradeLevel(select(`${slot}-at`).value) ?? TOP_GRADE_LEVEL);
    update(gear);
};
// A weapon in the query brings its own weapon type, so a link from the optimiser always shows its weapon.
const withWeaponType = (gear, state) => {
    const id = state.picks.weapon?.id;
    const weapon = id ? gear.weapons.find((w) => w.id === id) : undefined;
    return weapon ? { ...state, weaponType: weapon.type } : state;
};
const start = async () => {
    foldPanelOnPhones();
    const [weapons, armour, skills, monsters] = await Promise.all([
        loadJson("data/weapons.json"),
        loadJson("data/armour.json"),
        loadJson("data/skills.json"),
        loadJson("data/monsters.json"),
    ]);
    const gear = { weapons, armour, skills, monsters: new Map(monsters.map((monster) => [monster.id, monster.name])) };
    const state = withWeaponType(gear, readLoadoutQuery(query()));
    showInputs(gear, state);
    showBuild(gear, state);
    form().addEventListener("change", onChange(gear));
    byId("hp", HTMLInputElement).addEventListener("input", () => update(gear));
};
start().catch((error) => {
    byId("results", HTMLElement).innerHTML = `<p class="card note" role="alert">${esc(String(error))}</p>`;
});
