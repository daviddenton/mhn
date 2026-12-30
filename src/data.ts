// The shapes of the JSON files in docs/data/, as tools/extract writes them.

export const ELEMENTS = ["fire", "water", "thunder", "ice", "dragon"] as const;
export type Element = (typeof ELEMENTS)[number];

export const ARMOUR_SLOTS = ["helm", "mail", "gloves", "belt", "greaves"] as const;
export type ArmourSlot = (typeof ARMOUR_SLOTS)[number];
export type Slot = "weapon" | ArmourSlot;

export type Unlock = { readonly grade: number; readonly level: number; readonly styleLevel?: number };

export type PieceSkill = { readonly skill: string; readonly name: string; readonly unlocks: ReadonlyArray<Unlock> };

export type Weapon = {
  readonly id: string;
  readonly set: string;
  readonly type: string;
  readonly name: string;
  readonly typeName: string;
  readonly element: string;
  readonly minGrade: number;
  readonly attack: ReadonlyArray<number>;
  readonly elementValue: ReadonlyArray<number>;
  readonly skills: ReadonlyArray<PieceSkill>;
  readonly eventOnly: boolean;
  readonly elder: boolean;
  readonly image: string;
  readonly elementImage: string;
};

export type Armour = {
  readonly id: string;
  readonly set: string;
  readonly slot: ArmourSlot;
  readonly name: string;
  readonly slotName: string;
  readonly minGrade: number;
  readonly skills: ReadonlyArray<PieceSkill>;
  readonly eventOnly: boolean;
  readonly elder: boolean;
  readonly image: string;
};

export type ElementSkillKind = "attack" | "advanced" | "vital";

export type Skill = {
  readonly id: string;
  readonly name: string;
  readonly maxLevel: number;
  readonly levels: ReadonlyArray<string>;
  readonly element?: { readonly element: Element; readonly kind: ElementSkillKind };
};

export type Material = { readonly name: string; readonly rarity: number; readonly image: string };

export type Monster = { readonly id: string; readonly name: string; readonly image: string };

export type Quantities = { readonly [material: string]: number };

export type PieceCosts = {
  readonly set: string;
  readonly piece: string;
  readonly minGrade: number;
  readonly forge: Quantities;
  readonly steps: { readonly [gradeLevel: string]: Quantities };
};
