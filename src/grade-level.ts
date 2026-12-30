export type GradeLevel = { readonly grade: number; readonly level: number };

export const statIndex = ({ grade, level }: GradeLevel): number => (grade - 1) * 5 + (level - 1);

export const formatGradeLevel = ({ grade, level }: GradeLevel): string => `${grade}.${level}`;

const fromIndex = (index: number): GradeLevel => ({ grade: Math.floor(index / 5) + 1, level: (index % 5) + 1 });

// Every grade.level after `from`, up to and including `to`.
export const stepsBetween = (from: GradeLevel, to: GradeLevel): ReadonlyArray<GradeLevel> =>
  Array.from({ length: Math.max(0, statIndex(to) - statIndex(from)) }, (_, i) => fromIndex(statIndex(from) + 1 + i));
