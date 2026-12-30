import { ARMOUR_SLOTS, ELEMENTS, type Element, type Slot } from "./data.ts";
import type { GradeLevel } from "./grade-level.ts";
import type { BuildInputs } from "./optimiser.ts";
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
  styleSkills: true,
  locks: {},
};

export type CostQuery = { readonly weapon: string; readonly from: From; readonly to: GradeLevel };

export const DEFAULT_COST_QUERY: CostQuery = { weapon: "v-tobi/dual-blades", from: { grade: 10, level: 1 }, to: { grade: 10, level: 5 } };

const SLOTS: ReadonlyArray<Slot> = ["weapon", ...ARMOUR_SLOTS];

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
