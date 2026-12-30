import type { Material, Monster, PieceCosts, Quantities, Weapon } from "./data.ts";
import { formatGradeLevel, statIndex, stepsBetween, type GradeLevel } from "./grade-level.ts";

export type CostData = {
  readonly weapon: Weapon;
  readonly costs: PieceCosts | undefined;
  readonly materials: Readonly<Record<string, Material>>;
  readonly monsters: ReadonlyArray<Monster>;
};

export type CostLine = { readonly id: string; readonly name: string; readonly rarity: number; readonly image: string; readonly count: number };

export type CostGroup = { readonly name: string; readonly image: string | undefined; readonly materials: ReadonlyArray<CostLine> };

export const NOT_FORGED = "not-forged";

export type From = GradeLevel | typeof NOT_FORGED;

export const FORGE = "Forge";

export type UpgradeCost = {
  readonly steps: ReadonlyArray<string>;
  /** The steps with no cost data, as runs such as "5.1–10.5". The total leaves them out. */
  readonly missing: ReadonlyArray<string>;
  readonly zenny: number;
  readonly groups: ReadonlyArray<CostGroup>;
};

export type CostResult = { readonly ok: true; readonly cost: UpgradeCost } | { readonly ok: false; readonly error: string };

const ZENNY = "z";

const add = (totals: Quantities, part: Quantities): Quantities =>
  Object.entries(part).reduce<Quantities>((sum, [id, count]) => ({ ...sum, [id]: (sum[id] ?? 0) + count }), totals);

export const OTHER = "Other";

const monsterOf = (id: string, monsters: ReadonlyArray<Monster>): Monster | undefined => {
  const [prefix, rest] = id.split("/");
  return rest === undefined ? undefined : monsters.find((monster) => monster.id === prefix);
};

const rarestFirst = (a: CostLine, b: CostLine): number => b.rarity - a.rarity || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// One group per monster, in the order their rarest material ranks, then the shared materials under "Other".
const groupByMonster = (lines: ReadonlyArray<CostLine>, monsters: ReadonlyArray<Monster>): ReadonlyArray<CostGroup> => {
  const sorted = lines.toSorted(rarestFirst);
  const owners = [...new Set(sorted.map((line) => monsterOf(line.id, monsters)))];
  return owners
    .toSorted((a, b) => (a === undefined ? 1 : 0) - (b === undefined ? 1 : 0))
    .map((monster) => ({
      name: monster?.name ?? OTHER,
      image: monster?.image,
      materials: sorted.filter((line) => monsterOf(line.id, monsters) === monster),
    }));
};

type Step = { readonly name: string; readonly cost: Quantities | undefined };

// Forging lands a weapon at minGrade.1, so a range from not forged is the forge plus every step after that.
const rangeSteps = (costs: PieceCosts | undefined, minGrade: number, from: From, to: GradeLevel): ReadonlyArray<Step> => {
  const forged = from === NOT_FORGED ? { grade: minGrade, level: 1 } : from;
  const forge: ReadonlyArray<Step> = from === NOT_FORGED ? [{ name: FORGE, cost: costs?.forge }] : [];
  return [
    ...forge,
    ...stepsBetween(forged, to).map((step) => ({ name: formatGradeLevel(step), cost: costs?.steps[formatGradeLevel(step)] })),
  ];
};

type Run = { readonly first: string; readonly last: string; readonly end: number };

// Consecutive missing grade.levels join into one run; the forge always stands alone.
const missingRuns = (steps: ReadonlyArray<Step>): ReadonlyArray<string> =>
  steps
    .flatMap((step, index) => (step.cost ? [] : [{ name: step.name, index }]))
    .reduce<ReadonlyArray<Run>>((runs, { name, index }) => {
      const last = runs.at(-1);
      return last && last.end === index - 1 && last.first !== FORGE
        ? [...runs.slice(0, -1), { ...last, last: name, end: index }]
        : [...runs, { first: name, last: name, end: index }];
    }, [])
    .map((run) => (run.first === run.last ? run.first : `${run.first}–${run.last}`));

const rangeError = (minGrade: number, from: From, to: GradeLevel): string | undefined => {
  const first = { grade: minGrade, level: 1 };
  const starts = from === NOT_FORGED ? first : from;
  if (statIndex(starts) < statIndex(first) || statIndex(to) < statIndex(first)) return `This weapon starts at ${formatGradeLevel(first)}.`;
  if (from !== NOT_FORGED && statIndex(to) <= statIndex(from)) return "To must be after From.";
  return undefined;
};

export const upgradeCost = (data: CostData, from: From, to: GradeLevel): CostResult => {
  const error = rangeError(data.weapon.minGrade, from, to);
  if (error) return { ok: false, error };
  const steps = rangeSteps(data.costs, data.weapon.minGrade, from, to);
  const { [ZENNY]: zenny = 0, ...materials } = steps.map((step) => step.cost ?? {}).reduce(add, {});
  const lines = Object.entries(materials).map(([id, count]) => {
    const material = data.materials[id];
    return { id, name: material?.name ?? id, rarity: material?.rarity ?? 0, image: material?.image ?? "", count };
  });
  return { ok: true, cost: { steps: steps.map((step) => step.name), missing: missingRuns(steps), zenny, groups: groupByMonster(lines, data.monsters) } };
};
