import { ARMOUR_SLOTS, ELEMENTS } from "./data.js";
import { formatGradeLevel } from "./grade-level.js";
import { NOT_FORGED } from "./upgrade-cost.js";
// The pages keep their inputs in the query string, under the names of their form fields, so a result can be bookmarked.
export const DEFAULT_BUILD_INPUTS = {
    element: "fire",
    weaponType: "long-sword",
    advanced: true,
    vital: true,
    health: 100,
    cap: { grade: 10, level: 5 },
    eventPieces: false,
    elderPieces: true,
    styleSkills: true,
    locks: {},
};
export const DEFAULT_COST_QUERY = { weapon: "v-tobi/dual-blades", from: { grade: 10, level: 1 }, to: { grade: 10, level: 5 } };
export const SLOTS = ["weapon", ...ARMOUR_SLOTS];
const inRange = (low, high) => (value) => Number.isInteger(value) && value >= low && value <= high;
const isGrade = inRange(1, 10);
const isLevel = inRange(1, 5);
const gradeLevel = (grade, level) => (isGrade(grade) && isLevel(level) ? { grade, level } : undefined);
export const parseGradeLevel = (text) => {
    const [grade, level] = (text ?? "").split(".").map(Number);
    return gradeLevel(grade ?? 0, level ?? 0);
};
const isElement = (value) => ELEMENTS.some((element) => element === value);
const health = (text) => {
    const value = Number(text);
    return text !== null && text !== "" && Number.isFinite(value) && value >= 0 ? value : undefined;
};
// A switch that is on by default sends "off" from a hidden field and "on" from its checkbox, so a link from before the switch existed keeps the default.
const switchedOn = (query, name, byDefault) => query.has(name) ? query.getAll(name).includes("on") : byDefault;
export const readBuildQuery = (query) => {
    const element = query.get("el");
    if (element === null)
        return DEFAULT_BUILD_INPUTS;
    const locks = Object.fromEntries(SLOTS.flatMap((slot) => {
        const id = query.get(`lock-${slot}`);
        return id ? [[slot, id]] : [];
    }));
    return {
        element: isElement(element) ? element : DEFAULT_BUILD_INPUTS.element,
        weaponType: query.get("type") || DEFAULT_BUILD_INPUTS.weaponType,
        advanced: query.has("adv"),
        vital: query.has("vital"),
        health: health(query.get("hp")) ?? DEFAULT_BUILD_INPUTS.health,
        cap: parseGradeLevel(query.get("cap")) ?? DEFAULT_BUILD_INPUTS.cap,
        eventPieces: query.has("event"),
        elderPieces: switchedOn(query, "elder", DEFAULT_BUILD_INPUTS.elderPieces),
        styleSkills: query.has("style"),
        locks,
    };
};
const pickedGradeLevel = (query, prefix) => gradeLevel(Number(query.get(`${prefix}g`)), Number(query.get(`${prefix}l`)));
export const readCostQuery = (query) => {
    const weapon = query.get("weapon");
    if (!weapon)
        return DEFAULT_COST_QUERY;
    return {
        weapon,
        from: query.has("fnf") ? NOT_FORGED : (pickedGradeLevel(query, "f") ?? DEFAULT_COST_QUERY.from),
        to: pickedGradeLevel(query, "t") ?? DEFAULT_COST_QUERY.to,
    };
};
export const costLink = (weapon, to) => `cost.html?${new URLSearchParams({ weapon, fnf: "on", tg: String(to.grade), tl: String(to.level) })}`;
export const TOP_GRADE_LEVEL = { grade: 10, level: 5 };
export const DEFAULT_LOADOUT_QUERY = { weaponType: "long-sword", picks: {}, advanced: true, vital: true, health: 100, styleSkills: true };
export const readLoadoutQuery = (query) => {
    const weaponType = query.get("type");
    if (!weaponType)
        return DEFAULT_LOADOUT_QUERY;
    const picks = Object.fromEntries(SLOTS.flatMap((slot) => {
        const id = query.get(slot);
        return id ? [[slot, { id, at: parseGradeLevel(query.get(`${slot}-at`)) ?? TOP_GRADE_LEVEL }]] : [];
    }));
    return {
        weaponType,
        picks,
        advanced: query.has("adv"),
        vital: query.has("vital"),
        health: health(query.get("hp")) ?? DEFAULT_LOADOUT_QUERY.health,
        styleSkills: query.has("style"),
    };
};
const switchOn = (name, on) => (on ? [[name, "on"]] : []);
export const loadoutLink = (loadout) => `build.html?${new URLSearchParams([
    ["type", loadout.weaponType],
    ...SLOTS.flatMap((slot) => {
        const pick = loadout.picks[slot];
        return pick ? [[slot, pick.id], [`${slot}-at`, formatGradeLevel(pick.at)]] : [];
    }),
    ...switchOn("adv", loadout.advanced),
    ...switchOn("vital", loadout.vital),
    ["hp", String(loadout.health)],
    ...switchOn("style", loadout.styleSkills),
])}`;
export const buildLink = (build, inputs) => loadoutLink({
    weaponType: build.weapon.piece.type,
    picks: Object.fromEntries([build.weapon, ...build.armour].map((placed) => ["slot" in placed.piece ? placed.piece.slot : "weapon", { id: placed.piece.id, at: placed.at }])),
    advanced: inputs.advanced,
    vital: inputs.vital,
    health: inputs.health,
    styleSkills: inputs.styleSkills,
});
