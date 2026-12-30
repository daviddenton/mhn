import type { Material, Monster, PieceCosts, Weapon } from "./data.ts";
import { byId, fillSelect, foldPanelOnPhones, query, radio } from "./dom.ts";
import { esc } from "./html.ts";
import { loadJson } from "./load.ts";
import { rangeText, renderCost } from "./cost-view.ts";
import { NOT_FORGED, upgradeCost } from "./upgrade-cost.ts";
import { DEFAULT_COST_QUERY, readCostQuery, type CostQuery } from "./url-state.ts";
import type { GradeLevel } from "./grade-level.ts";

const pick = (prefix: string, at: GradeLevel): void => {
  [radio(`${prefix}g`, String(at.grade)), radio(`${prefix}l`, String(at.level))].forEach((input) => {
    if (input) input.checked = true;
  });
};

const showInputs = ({ from, to }: CostQuery, weapon: Weapon): void => {
  byId("type", HTMLSelectElement).value = weapon.type;
  byId("fnf", HTMLInputElement).checked = from === NOT_FORGED;
  if (from !== NOT_FORGED) pick("f", from);
  pick("t", to);
  byId("summary", HTMLElement).innerHTML = `<img class="mono" src="img/${esc(weapon.image)}" alt="" width="18" height="18"><b>${esc(weapon.name)}</b><span class="num">${rangeText(from, to)}</span>`;
};

const fillWeapons = (weapons: ReadonlyArray<Weapon>, selected: string): void => {
  const type = byId("type", HTMLSelectElement).value;
  const matching = weapons.filter((weapon) => weapon.type === type).toSorted((a, b) => a.name.localeCompare(b.name));
  fillSelect(byId("weapon", HTMLSelectElement), matching.map((weapon) => ({ value: weapon.id, label: weapon.name })), selected);
};

const start = async (): Promise<void> => {
  const asked = readCostQuery(query());
  const [weapons, costs, materials, monsters] = await Promise.all([
    loadJson<ReadonlyArray<Weapon>>("data/weapons.json"),
    loadJson<Readonly<Record<string, PieceCosts>>>("data/upgrade-costs.json"),
    loadJson<Readonly<Record<string, Material>>>("data/materials.json"),
    loadJson<ReadonlyArray<Monster>>("data/monsters.json"),
  ]);
  const known = weapons.find((weapon) => weapon.id === asked.weapon);
  const chosen = known ? asked : DEFAULT_COST_QUERY;
  const weapon = known ?? weapons.find((w) => w.id === DEFAULT_COST_QUERY.weapon);
  if (!weapon) return;
  showInputs(chosen, weapon);
  fillWeapons(weapons, weapon.id);
  byId("type", HTMLSelectElement).addEventListener("change", () => fillWeapons(weapons, ""));
  foldPanelOnPhones();
  const result = upgradeCost({ weapon, costs: costs[weapon.id], materials, monsters }, chosen.from, chosen.to);
  byId("results", HTMLElement).innerHTML = renderCost(weapon, chosen.from, chosen.to, result);
};

void start();
