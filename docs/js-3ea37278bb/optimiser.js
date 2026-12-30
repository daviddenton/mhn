import { ARMOUR_SLOTS } from "./data.js";
import { statIndex } from "./grade-level.js";
export const TOP_BUILDS = 10;
export const SKILL_BONUS = {
    attack: [0, 50, 100, 200, 350, 500],
    advanced: [0, 200, 400],
    vitalPerHealth: [0, 2, 4, 8],
};
const MAX_ATTACK = SKILL_BONUS.attack.length - 1;
const NO_LEVELS = { attack: 0, advanced: 0, vital: 0 };
const levelAt = (skill, { grade, styleSkills }) => skill.unlocks
    .filter((unlock) => unlock.grade <= grade && (styleSkills || unlock.styleLevel === undefined))
    .reduce((best, unlock) => Math.max(best, unlock.level), 0);
const elementKinds = (skills, element) => new Map(skills.flatMap((skill) => (skill.element?.element === element ? [[skill.id, skill.element.kind]] : [])));
const pieceLevels = (skills, kinds, reach) => skills.reduce((levels, skill) => {
    const kind = kinds.get(skill.skill);
    return kind ? { ...levels, [kind]: levels[kind] + levelAt(skill, reach) } : levels;
}, NO_LEVELS);
const sumLevels = (all) => all.reduce((a, b) => ({ attack: a.attack + b.attack, advanced: a.advanced + b.advanced, vital: a.vital + b.vital }), NO_LEVELS);
const atLeast = (a, b) => a.attack >= b.attack && a.advanced >= b.advanced && a.vital >= b.vital;
const capped = (levels) => ({
    attack: Math.min(levels.attack, MAX_ATTACK),
    advanced: Math.min(levels.advanced, SKILL_BONUS.advanced.length - 1),
    vital: Math.min(levels.vital, SKILL_BONUS.vitalPerHealth.length - 1),
});
const sameLevels = (a, b) => atLeast(a, b) && atLeast(b, a);
const bonus = (table, level) => table[Math.min(level, table.length - 1)] ?? 0;
const scoreLevels = (levels, inputs) => {
    const advancedCounts = inputs.advanced && levels.attack >= MAX_ATTACK;
    return {
        attack: bonus(SKILL_BONUS.attack, levels.attack),
        advanced: advancedCounts ? bonus(SKILL_BONUS.advanced, levels.advanced) : 0,
        vital: inputs.vital ? bonus(SKILL_BONUS.vitalPerHealth, levels.vital) * inputs.health : 0,
    };
};
const score = (weaponElement, levels, inputs) => {
    const bonuses = scoreLevels(levels, inputs);
    return weaponElement + bonuses.attack + bonuses.advanced + bonuses.vital;
};
const gradesFrom = (low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i);
// Each armour piece in turn drops to the lowest grade at which the build's capped levels stay the same.
const lowestGrades = (fixed, armour, levelsAt, cap) => {
    const target = capped(sumLevels([fixed, ...armour.map((piece) => levelsAt(piece, cap))]));
    return armour.reduce((grades, piece, index) => {
        const others = armour.flatMap((other, i) => (i === index ? [] : [levelsAt(other, grades[i] ?? cap)]));
        const keeps = (grade) => sameLevels(capped(sumLevels([fixed, ...others, levelsAt(piece, grade)])), target);
        const lowest = gradesFrom(piece.minGrade, cap).find(keeps) ?? cap;
        return grades.map((grade, i) => (i === index ? lowest : grade));
    }, armour.map(() => cap));
};
const combinations = (slots) => slots.reduce((combos, pieces) => combos.flatMap((combo) => pieces.map((piece) => [...combo, piece])), [[]]);
const inPool = (inputs) => (piece) => piece.minGrade <= inputs.cap.grade && (inputs.eventPieces || !piece.eventOnly) && (inputs.elderPieces || !piece.elder);
const slotPool = (pieces, lock, inputs) => lock ? pieces.filter((piece) => piece.id === lock) : pieces.filter(inPool(inputs));
// B dominates A when B gives at least A's levels at every grade, from no later a grade, so A never makes a better build.
const undominated = (pieces, curve, extra) => {
    const curves = new Map(pieces.map((piece) => [piece, curve(piece)]));
    const dominates = (b, a) => {
        const ca = curves.get(a) ?? [];
        const cb = curves.get(b) ?? [];
        return b.minGrade <= a.minGrade && extra(b, a) && ca.every((levels, i) => atLeast(cb[i] ?? levels, levels));
    };
    return pieces.filter((a, i) => !pieces.some((b, j) => j !== i && dominates(b, a) && (j < i || !dominates(a, b))));
};
// Every skill of the pieces, summed by skill and capped at its max level, in the order the pieces first show it.
const totalSkills = (placed, maxLevels) => [...placed.flat().reduce((totals, skill) => {
        const level = (totals.get(skill.skill)?.level ?? 0) + skill.level;
        const maxLevel = maxLevels.get(skill.skill) ?? level;
        return new Map(totals).set(skill.skill, { name: skill.name, level: Math.min(level, maxLevel), maxLevel });
    }, new Map()).values()];
const context = (data, inputs) => {
    const kinds = elementKinds(data.skills, inputs.element);
    const cap = inputs.cap.grade;
    const reach = { grade: cap, styleSkills: inputs.styleSkills };
    return {
        data,
        inputs,
        kinds,
        cap,
        reach,
        levelsAt: (piece, grade) => pieceLevels(piece.skills, kinds, { ...reach, grade }),
        weaponElement: (weapon) => weapon.elementValue[statIndex(inputs.cap)] ?? 0,
    };
};
const candidates = ({ data, inputs, cap, levelsAt, weaponElement }) => {
    const armourCurve = (piece) => gradesFrom(1, cap).map((grade) => (grade < piece.minGrade ? NO_LEVELS : levelsAt(piece, grade)));
    const weaponPool = slotPool(data.weapons.filter((weapon) => weapon.type === inputs.weaponType && weapon.element === inputs.element), inputs.locks.weapon, inputs);
    return {
        weapons: undominated(weaponPool, (weapon) => [levelsAt(weapon, cap)], (b, a) => weaponElement(b) >= weaponElement(a)),
        armourBySlot: ARMOUR_SLOTS.map((slot) => undominated(slotPool(data.armour.filter((piece) => piece.slot === slot), inputs.locks[slot], inputs), armourCurve, () => true)),
    };
};
const rank = (ctx) => {
    const { cap, inputs, levelsAt, weaponElement } = ctx;
    const { weapons, armourBySlot } = candidates(ctx);
    return weapons
        .flatMap((weapon) => combinations(armourBySlot).map((armour) => {
        const weaponLevels = levelsAt(weapon, cap);
        const grades = lowestGrades(weaponLevels, armour, levelsAt, cap);
        const levels = sumLevels([weaponLevels, ...armour.map((piece) => levelsAt(piece, cap))]);
        return { weapon, armour, grades, elementValue: score(weaponElement(weapon), levels, inputs), totalGrade: grades.reduce((sum, grade) => sum + grade, cap) };
    }))
        .toSorted((a, b) => b.elementValue - a.elementValue || a.totalGrade - b.totalGrade)
        .slice(0, TOP_BUILDS);
};
export const summarise = (data, options, loadout) => {
    const kinds = options.element ? elementKinds(data.skills, options.element) : new Map();
    const reachAt = (at) => ({ grade: at.grade, styleSkills: options.styleSkills });
    const chosen = [...(loadout.weapon ? [loadout.weapon] : []), ...loadout.armour];
    const skillsOf = ({ piece, at }) => piece.skills.map((skill) => ({ ...skill, level: levelAt(skill, reachAt(at)) })).filter((skill) => skill.level > 0);
    const placed = (pick) => ({ ...pick, skills: skillsOf(pick).map(({ name, level }) => ({ name, level })) });
    const levels = capped(sumLevels(chosen.map(({ piece, at }) => pieceLevels(piece.skills, kinds, reachAt(at)))));
    const bonuses = scoreLevels(levels, options);
    const skillName = (kind) => data.skills.find((skill) => kinds.get(skill.id) === kind)?.name ?? "";
    const line = (kind) => ({ name: skillName(kind), level: levels[kind], bonus: bonuses[kind] });
    const weaponStat = (stats) => (loadout.weapon ? (stats(loadout.weapon.piece)[statIndex(loadout.weapon.at)] ?? 0) : 0);
    const weaponElement = weaponStat((weapon) => weapon.elementValue);
    return {
        elementValue: weaponElement + bonuses.attack + bonuses.advanced + bonuses.vital,
        attack: weaponStat((weapon) => weapon.attack),
        breakdown: { weapon: weaponElement, attack: line("attack"), advanced: line("advanced"), vital: line("vital") },
        ...(loadout.weapon ? { weapon: placed(loadout.weapon) } : {}),
        armour: loadout.armour.map(placed),
        skills: totalSkills(chosen.map(skillsOf), new Map(data.skills.map((skill) => [skill.id, skill.maxLevel]))),
    };
};
const describe = ({ data, inputs, cap }) => ({ weapon, armour, grades, totalGrade }) => {
    const summary = summarise(data, inputs, {
        weapon: { piece: weapon, at: inputs.cap },
        armour: armour.map((piece, i) => ({ piece, at: { grade: grades[i] ?? cap, level: 1 } })),
    });
    return { ...summary, weapon: summary.weapon ?? { piece: weapon, at: inputs.cap, skills: [] }, totalGrade };
};
export const findBuilds = (data, inputs) => {
    const ctx = context(data, inputs);
    return rank(ctx).map(describe(ctx));
};
