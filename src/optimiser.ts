import { ARMOUR_SLOTS, type Armour, type Element, type ElementSkillKind, type PieceSkill, type Skill, type Slot, type Weapon } from "./data.ts";
import { statIndex, type GradeLevel } from "./grade-level.ts";

export type GearData = {
  readonly weapons: ReadonlyArray<Weapon>;
  readonly armour: ReadonlyArray<Armour>;
  readonly skills: ReadonlyArray<Skill>;
};

export type BuildInputs = {
  readonly element: Element;
  readonly weaponType: string;
  readonly advanced: boolean;
  readonly vital: boolean;
  readonly health: number;
  readonly cap: GradeLevel;
  readonly eventPieces: boolean;
  readonly styleSkills: boolean;
  readonly locks: Partial<Readonly<Record<Slot, string>>>;
};

export type SkillLevel = { readonly name: string; readonly level: number };

export type Placed<P> = { readonly piece: P; readonly at: GradeLevel; readonly skills: ReadonlyArray<SkillLevel> };

export type BonusLine = SkillLevel & { readonly bonus: number };

export type Breakdown = {
  readonly weapon: number;
  readonly attack: BonusLine;
  readonly advanced: BonusLine;
  readonly vital: BonusLine;
};

export type Build = {
  readonly elementValue: number;
  readonly attack: number;
  readonly breakdown: Breakdown;
  readonly weapon: Placed<Weapon>;
  readonly armour: ReadonlyArray<Placed<Armour>>;
  readonly skills: ReadonlyArray<SkillLevel>;
  readonly totalGrade: number;
};

export const TOP_BUILDS = 10;

export const SKILL_BONUS = {
  attack: [0, 50, 100, 200, 350, 500],
  advanced: [0, 200, 400],
  vitalPerHealth: [0, 2, 4, 8],
} as const;

const MAX_ATTACK = SKILL_BONUS.attack.length - 1;

type Levels = Readonly<Record<ElementSkillKind, number>>;

const NO_LEVELS: Levels = { attack: 0, advanced: 0, vital: 0 };

type Reach = { readonly grade: number; readonly styleSkills: boolean };

type Piece = Weapon | Armour;

const levelAt = (skill: PieceSkill, { grade, styleSkills }: Reach): number =>
  skill.unlocks
    .filter((unlock) => unlock.grade <= grade && (styleSkills || unlock.styleLevel === undefined))
    .reduce((best, unlock) => Math.max(best, unlock.level), 0);

const elementKinds = (skills: ReadonlyArray<Skill>, element: Element): ReadonlyMap<string, ElementSkillKind> =>
  new Map(skills.flatMap((skill) => (skill.element?.element === element ? [[skill.id, skill.element.kind] as const] : [])));

const pieceLevels = (skills: ReadonlyArray<PieceSkill>, kinds: ReadonlyMap<string, ElementSkillKind>, reach: Reach): Levels =>
  skills.reduce<Levels>((levels, skill) => {
    const kind = kinds.get(skill.skill);
    return kind ? { ...levels, [kind]: levels[kind] + levelAt(skill, reach) } : levels;
  }, NO_LEVELS);

const sumLevels = (all: ReadonlyArray<Levels>): Levels =>
  all.reduce((a, b) => ({ attack: a.attack + b.attack, advanced: a.advanced + b.advanced, vital: a.vital + b.vital }), NO_LEVELS);

const atLeast = (a: Levels, b: Levels): boolean => a.attack >= b.attack && a.advanced >= b.advanced && a.vital >= b.vital;

const capped = (levels: Levels): Levels => ({
  attack: Math.min(levels.attack, MAX_ATTACK),
  advanced: Math.min(levels.advanced, SKILL_BONUS.advanced.length - 1),
  vital: Math.min(levels.vital, SKILL_BONUS.vitalPerHealth.length - 1),
});

const sameLevels = (a: Levels, b: Levels): boolean => atLeast(a, b) && atLeast(b, a);

const bonus = (table: ReadonlyArray<number>, level: number): number => table[Math.min(level, table.length - 1)] ?? 0;

const scoreLevels = (levels: Levels, inputs: BuildInputs): Levels => {
  const advancedCounts = inputs.advanced && levels.attack >= MAX_ATTACK;
  return {
    attack: bonus(SKILL_BONUS.attack, levels.attack),
    advanced: advancedCounts ? bonus(SKILL_BONUS.advanced, levels.advanced) : 0,
    vital: inputs.vital ? bonus(SKILL_BONUS.vitalPerHealth, levels.vital) * inputs.health : 0,
  };
};

const score = (weaponElement: number, levels: Levels, inputs: BuildInputs): number => {
  const bonuses = scoreLevels(levels, inputs);
  return weaponElement + bonuses.attack + bonuses.advanced + bonuses.vital;
};

const gradesFrom = (low: number, high: number): ReadonlyArray<number> => Array.from({ length: high - low + 1 }, (_, i) => low + i);

// Each armour piece in turn drops to the lowest grade at which the build's capped levels stay the same.
const lowestGrades = (
  fixed: Levels,
  armour: ReadonlyArray<Armour>,
  levelsAt: (piece: Armour, grade: number) => Levels,
  cap: number,
): ReadonlyArray<number> => {
  const target = capped(sumLevels([fixed, ...armour.map((piece) => levelsAt(piece, cap))]));
  return armour.reduce<ReadonlyArray<number>>((grades, piece, index) => {
    const others = armour.flatMap((other, i) => (i === index ? [] : [levelsAt(other, grades[i] ?? cap)]));
    const keeps = (grade: number) => sameLevels(capped(sumLevels([fixed, ...others, levelsAt(piece, grade)])), target);
    const lowest = gradesFrom(piece.minGrade, cap).find(keeps) ?? cap;
    return grades.map((grade, i) => (i === index ? lowest : grade));
  }, armour.map(() => cap));
};

const combinations = <T>(slots: ReadonlyArray<ReadonlyArray<T>>): ReadonlyArray<ReadonlyArray<T>> =>
  slots.reduce<ReadonlyArray<ReadonlyArray<T>>>((combos, pieces) => combos.flatMap((combo) => pieces.map((piece) => [...combo, piece])), [[]]);

const inPool = (inputs: BuildInputs) => (piece: Piece): boolean =>
  piece.minGrade <= inputs.cap.grade && (inputs.eventPieces || !piece.eventOnly);

const slotPool = <P extends Piece>(pieces: ReadonlyArray<P>, lock: string | undefined, inputs: BuildInputs): ReadonlyArray<P> =>
  lock ? pieces.filter((piece) => piece.id === lock) : pieces.filter(inPool(inputs));

// B dominates A when B gives at least A's levels at every grade, from no later a grade, so A never makes a better build.
const undominated = <P extends Piece>(pieces: ReadonlyArray<P>, curve: (piece: P) => ReadonlyArray<Levels>, extra: (a: P, b: P) => boolean) => {
  const curves = new Map(pieces.map((piece) => [piece, curve(piece)] as const));
  const dominates = (b: P, a: P): boolean => {
    const ca = curves.get(a) ?? [];
    const cb = curves.get(b) ?? [];
    return b.minGrade <= a.minGrade && extra(b, a) && ca.every((levels, i) => atLeast(cb[i] ?? levels, levels));
  };
  return pieces.filter((a, i) => !pieces.some((b, j) => j !== i && dominates(b, a) && (j < i || !dominates(a, b))));
};

// Every skill of the pieces, summed by skill and capped at its max level, in the order the pieces first show it.
const totalSkills = (placed: ReadonlyArray<ReadonlyArray<PieceSkill & SkillLevel>>, maxLevels: ReadonlyMap<string, number>): ReadonlyArray<SkillLevel> =>
  [...placed.flat().reduce((totals, skill) => {
    const level = (totals.get(skill.skill)?.level ?? 0) + skill.level;
    return new Map(totals).set(skill.skill, { name: skill.name, level: Math.min(level, maxLevels.get(skill.skill) ?? level) });
  }, new Map<string, SkillLevel>()).values()];

type Ranked = { readonly weapon: Weapon; readonly armour: ReadonlyArray<Armour>; readonly grades: ReadonlyArray<number>; readonly elementValue: number; readonly totalGrade: number };

type Context = ReturnType<typeof context>;

const context = (data: GearData, inputs: BuildInputs) => {
  const kinds = elementKinds(data.skills, inputs.element);
  const cap = inputs.cap.grade;
  const reach = { grade: cap, styleSkills: inputs.styleSkills };
  return {
    data,
    inputs,
    kinds,
    cap,
    reach,
    levelsAt: (piece: Piece, grade: number) => pieceLevels(piece.skills, kinds, { ...reach, grade }),
    weaponElement: (weapon: Weapon) => weapon.elementValue[statIndex(inputs.cap)] ?? 0,
  };
};

const candidates = ({ data, inputs, cap, levelsAt, weaponElement }: Context) => {
  const armourCurve = (piece: Armour) => gradesFrom(1, cap).map((grade) => (grade < piece.minGrade ? NO_LEVELS : levelsAt(piece, grade)));
  const weaponPool = slotPool(
    data.weapons.filter((weapon) => weapon.type === inputs.weaponType && weapon.element === inputs.element),
    inputs.locks.weapon,
    inputs,
  );
  return {
    weapons: undominated(weaponPool, (weapon) => [levelsAt(weapon, cap)], (b, a) => weaponElement(b) >= weaponElement(a)),
    armourBySlot: ARMOUR_SLOTS.map((slot) =>
      undominated(slotPool(data.armour.filter((piece) => piece.slot === slot), inputs.locks[slot], inputs), armourCurve, () => true),
    ),
  };
};

const rank = (ctx: Context): ReadonlyArray<Ranked> => {
  const { cap, inputs, levelsAt, weaponElement } = ctx;
  const { weapons, armourBySlot } = candidates(ctx);
  return weapons
    .flatMap((weapon) =>
      combinations(armourBySlot).map((armour): Ranked => {
        const weaponLevels = levelsAt(weapon, cap);
        const grades = lowestGrades(weaponLevels, armour, levelsAt, cap);
        const levels = sumLevels([weaponLevels, ...armour.map((piece) => levelsAt(piece, cap))]);
        return { weapon, armour, grades, elementValue: score(weaponElement(weapon), levels, inputs), totalGrade: grades.reduce((sum, grade) => sum + grade, cap) };
      }),
    )
    .toSorted((a, b) => b.elementValue - a.elementValue || a.totalGrade - b.totalGrade)
    .slice(0, TOP_BUILDS);
};

const describe = ({ data, inputs, kinds, cap, reach, levelsAt, weaponElement }: Context) => {
  const skillName = (kind: ElementSkillKind) => data.skills.find((skill) => kinds.get(skill.id) === kind)?.name ?? "";
  const maxLevels = new Map(data.skills.map((skill) => [skill.id, skill.maxLevel] as const));
  const skillsAt = (piece: Piece, grade: number) =>
    piece.skills.map((skill) => ({ ...skill, level: levelAt(skill, { ...reach, grade }) })).filter((skill) => skill.level > 0);
  const shown = (skills: ReadonlyArray<PieceSkill & SkillLevel>): ReadonlyArray<SkillLevel> => skills.map(({ name, level }) => ({ name, level }));

  return ({ weapon, armour, grades, elementValue, totalGrade }: Ranked): Build => {
    const gradeOf = (i: number) => grades[i] ?? cap;
    const weaponSkills = skillsAt(weapon, cap);
    const armourSkills = armour.map((piece, i) => skillsAt(piece, gradeOf(i)));
    const levels = capped(sumLevels([levelsAt(weapon, cap), ...armour.map((piece, i) => levelsAt(piece, gradeOf(i)))]));
    const bonuses = scoreLevels(levels, inputs);
    const line = (kind: ElementSkillKind): BonusLine => ({ name: skillName(kind), level: levels[kind], bonus: bonuses[kind] });
    return {
      elementValue,
      attack: weapon.attack[statIndex(inputs.cap)] ?? 0,
      breakdown: { weapon: weaponElement(weapon), attack: line("attack"), advanced: line("advanced"), vital: line("vital") },
      weapon: { piece: weapon, at: inputs.cap, skills: shown(weaponSkills) },
      armour: armour.map((piece, i) => ({ piece, at: { grade: gradeOf(i), level: 1 }, skills: shown(armourSkills[i] ?? []) })),
      skills: totalSkills([weaponSkills, ...armourSkills], maxLevels),
      totalGrade,
    };
  };
};

export const findBuilds = (data: GearData, inputs: BuildInputs): ReadonlyArray<Build> => {
  const ctx = context(data, inputs);
  return rank(ctx).map(describe(ctx));
};
