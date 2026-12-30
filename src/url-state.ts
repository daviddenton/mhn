import { ARMOUR_SLOTS, ELEMENTS, type Element, type Slot } from "./data.ts";
import { formatGradeLevel, type GradeLevel } from "./grade-level.ts";
import type { Build, BuildInputs } from "./optimiser.ts";
import { NOT_FORGED, type From } from "./upgrade-cost.ts";

// The pages keep their inputs in the query string, under the names of their form fields, so a result can be bookmarked.

export const DEFAULT_BUILD_INPUTS: BuildInputs = {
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

export type CostQuery = { readonly weapon: string; readonly from: From; readonly to: GradeLevel };

export const DEFAULT_COST_QUERY: CostQuery = { weapon: "v-tobi/dual-blades", from: { grade: 10, level: 1 }, to: { grade: 10, level: 5 } };

export const SLOTS: ReadonlyArray<Slot> = ["weapon", ...ARMOUR_SLOTS];

const inRange = (low: number, high: number) => (value: number) => Number.isInteger(value) && value >= low && value <= high;
const isGrade = inRange(1, 10);
const isLevel = inRange(1, 5);

const gradeLevel = (grade: number, level: number): GradeLevel | undefined => (isGrade(grade) && isLevel(level) ? { grade, level } : undefined);

export const parseGradeLevel = (text: string | null): GradeLevel | undefined => {
  const [grade, level] = (text ?? "").split(".").map(Number);
  return gradeLevel(grade ?? 0, level ?? 0);
};

const isElement = (value: string | null): value is Element => ELEMENTS.some((element) => element === value);

const health = (text: string | null): number | undefined => {
  const value = Number(text);
  return text !== null && text !== "" && Number.isFinite(value) && value >= 0 ? value : undefined;
};

// A switch that is on by default sends "off" from a hidden field and "on" from its checkbox, so a link from before the switch existed keeps the default.
const switchedOn = (query: URLSearchParams, name: string, byDefault: boolean): boolean =>
  query.has(name) ? query.getAll(name).includes("on") : byDefault;

export const readBuildQuery = (query: URLSearchParams): BuildInputs => {
  const element = query.get("el");
  if (element === null) return DEFAULT_BUILD_INPUTS;
  const locks = Object.fromEntries(SLOTS.flatMap((slot) => {
    const id = query.get(`lock-${slot}`);
    return id ? [[slot, id] as const] : [];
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

const pickedGradeLevel = (query: URLSearchParams, prefix: string): GradeLevel | undefined =>
  gradeLevel(Number(query.get(`${prefix}g`)), Number(query.get(`${prefix}l`)));

export const readCostQuery = (query: URLSearchParams): CostQuery => {
  const weapon = query.get("weapon");
  if (!weapon) return DEFAULT_COST_QUERY;
  return {
    weapon,
    from: query.has("fnf") ? NOT_FORGED : (pickedGradeLevel(query, "f") ?? DEFAULT_COST_QUERY.from),
    to: pickedGradeLevel(query, "t") ?? DEFAULT_COST_QUERY.to,
  };
};

export const costLink = (weapon: string, to: GradeLevel): string =>
  `cost.html?${new URLSearchParams({ weapon, fnf: "on", tg: String(to.grade), tl: String(to.level) })}`;

export type SlotPick = { readonly id: string; readonly at: GradeLevel };

// The Build page's inputs: a piece and grade.level per slot, any slot empty.
export type LoadoutQuery = {
  readonly weaponType: string;
  readonly picks: Partial<Readonly<Record<Slot, SlotPick>>>;
  readonly advanced: boolean;
  readonly vital: boolean;
  readonly health: number;
  readonly styleSkills: boolean;
};

export const TOP_GRADE_LEVEL: GradeLevel = { grade: 10, level: 5 };

export const DEFAULT_LOADOUT_QUERY: LoadoutQuery = { weaponType: "long-sword", picks: {}, advanced: true, vital: true, health: 100, styleSkills: true };

export const readLoadoutQuery = (query: URLSearchParams): LoadoutQuery => {
  const weaponType = query.get("type");
  if (!weaponType) return DEFAULT_LOADOUT_QUERY;
  const picks = Object.fromEntries(SLOTS.flatMap((slot) => {
    const id = query.get(slot);
    return id ? [[slot, { id, at: parseGradeLevel(query.get(`${slot}-at`)) ?? TOP_GRADE_LEVEL }] as const] : [];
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

type Param = [string, string];

const switchOn = (name: string, on: boolean): ReadonlyArray<Param> => (on ? [[name, "on"]] : []);

export const loadoutLink = (loadout: LoadoutQuery): string =>
  `build.html?${new URLSearchParams([
    ["type", loadout.weaponType] satisfies Param,
    ...SLOTS.flatMap((slot): ReadonlyArray<Param> => {
      const pick = loadout.picks[slot];
      return pick ? [[slot, pick.id], [`${slot}-at`, formatGradeLevel(pick.at)]] : [];
    }),
    ...switchOn("adv", loadout.advanced),
    ...switchOn("vital", loadout.vital),
    ["hp", String(loadout.health)],
    ...switchOn("style", loadout.styleSkills),
  ])}`;

export const buildLink = (build: Build, inputs: BuildInputs): string =>
  loadoutLink({
    weaponType: build.weapon.piece.type,
    picks: Object.fromEntries([build.weapon, ...build.armour].map((placed) => ["slot" in placed.piece ? placed.piece.slot : "weapon", { id: placed.piece.id, at: placed.at }])),
    advanced: inputs.advanced,
    vital: inputs.vital,
    health: inputs.health,
    styleSkills: inputs.styleSkills,
  });
