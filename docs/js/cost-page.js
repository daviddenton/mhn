import { byId, fillSelect, foldPanelOnPhones, query, radio } from "./dom.js";
import { esc } from "./html.js";
import { loadJson } from "./load.js";
import { rangeText, renderCost } from "./cost-view.js";
import { NOT_FORGED, upgradeCost } from "./upgrade-cost.js";
import { DEFAULT_COST_QUERY, readCostQuery } from "./url-state.js";
const pick = (prefix, at) => {
    [radio(`${prefix}g`, String(at.grade)), radio(`${prefix}l`, String(at.level))].forEach((input) => {
        if (input)
            input.checked = true;
    });
};
const showInputs = ({ from, to }, weapon) => {
    byId("type", HTMLSelectElement).value = weapon.type;
    byId("fnf", HTMLInputElement).checked = from === NOT_FORGED;
    if (from !== NOT_FORGED)
        pick("f", from);
    pick("t", to);
    byId("summary", HTMLElement).innerHTML = `<img class="mono" src="img/${esc(weapon.image)}" alt="" width="18" height="18"><b>${esc(weapon.name)}</b><span class="num">${rangeText(from, to)}</span>`;
};
const fillWeapons = (weapons, selected) => {
    const type = byId("type", HTMLSelectElement).value;
    const matching = weapons.filter((weapon) => weapon.type === type).toSorted((a, b) => a.name.localeCompare(b.name));
    fillSelect(byId("weapon", HTMLSelectElement), matching.map((weapon) => ({ value: weapon.id, label: weapon.name })), selected);
};
const start = async () => {
    const asked = readCostQuery(query());
    const [weapons, costs, materials, monsters] = await Promise.all([
        loadJson("data/weapons.json"),
        loadJson("data/upgrade-costs.json"),
        loadJson("data/materials.json"),
        loadJson("data/monsters.json"),
    ]);
    const known = weapons.find((weapon) => weapon.id === asked.weapon);
    const chosen = known ? asked : DEFAULT_COST_QUERY;
    const weapon = known ?? weapons.find((w) => w.id === DEFAULT_COST_QUERY.weapon);
    if (!weapon)
        return;
    showInputs(chosen, weapon);
    fillWeapons(weapons, weapon.id);
    byId("type", HTMLSelectElement).addEventListener("change", () => fillWeapons(weapons, ""));
    foldPanelOnPhones();
    const result = upgradeCost({ weapon, costs: costs[weapon.id], materials, monsters }, chosen.from, chosen.to);
    byId("results", HTMLElement).innerHTML = renderCost(weapon, chosen.from, chosen.to, result);
};
void start();
