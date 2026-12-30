import { formatGradeLevel } from "./grade-level.js";
import { esc, num } from "./html.js";
import { FORGE, NOT_FORGED } from "./upgrade-cost.js";
const HIGH_RARITY = 4;
export const rangeText = (from, to) => `${from === NOT_FORGED ? "Not forged" : formatGradeLevel(from)} → ${formatGradeLevel(to)}`;
const materialRow = (line) => `<tr><td><span class="mat"><img src="img/${esc(line.image)}" alt="" width="28" height="28">${esc(line.name)}</span></td>` +
    `<td class="r"><span class="rar${line.rarity >= HIGH_RARITY ? " hi" : ""}" title="Rarity ${line.rarity}">R${line.rarity}</span></td>` +
    `<td class="n">${num(line.count)}</td></tr>`;
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const group = (costGroup) => {
    const picture = costGroup.image
        ? `<img src="img/${esc(costGroup.image)}" alt="" width="40" height="40">`
        : `<span class="blank" aria-hidden="true"></span>`;
    const sub = costGroup.image ? `${plural(costGroup.materials.length, "material")}, rarest first` : `${plural(costGroup.materials.length, "material")} from many monsters`;
    return `
      <section class="card mgroup" aria-label="${esc(costGroup.name)}">
        <div class="mgroup-head">${picture}<div><h3>${esc(costGroup.name)}</h3><p>${sub}</p></div></div>
        <table class="mats">
          <thead><tr><th>Material</th><th class="r">Rarity</th><th class="n">Count</th></tr></thead>
          <tbody>${costGroup.materials.map(materialRow).join("")}</tbody>
        </table>
      </section>`;
};
const MAX_LISTED_STEPS = 8;
const stepList = (steps) => {
    if (steps.length === 0)
        return "";
    if (steps.length <= MAX_LISTED_STEPS)
        return `<ul class="steps" aria-label="Upgrade steps">${steps.map((step) => `<li>${esc(step)}</li>`).join("")}</ul>`;
    const [first, ...rest] = steps;
    const span = first === FORGE ? `Forge, then ${rest[0]} to ${rest.at(-1)}` : `${first} to ${rest.at(-1)}`;
    return `<p class="steps-text">${esc(span)}: ${steps.length} steps</p>`;
};
const head = (weapon, from, to, steps) => `
      <article class="card cost-head">
        <img class="mono" src="img/${esc(weapon.image)}" alt="" width="56" height="56">
        <div>
          <h2>${esc(weapon.name)}</h2>
          <p class="range-big">Upgrade range ${rangeText(from, to)}</p>
          ${stepList(steps)}
        </div>
      </article>`;
export const renderCost = (weapon, from, to, result) => {
    if (!result.ok)
        return `${head(weapon, from, to, [])}\n      <p class="card note" role="alert">${esc(result.error)}</p>`;
    const { cost } = result;
    const lines = cost.groups.flatMap((costGroup) => costGroup.materials);
    const total = lines.reduce((sum, line) => sum + line.count, 0);
    const incomplete = cost.missing.length > 0;
    const missing = incomplete
        ? `\n      <p class="card note" role="note"><b>Incomplete.</b> No data for ${esc(cost.missing.join(", "))}. The totals leave these steps out.</p>`
        : "";
    return `${head(weapon, from, to, cost.steps)}${missing}

      <dl class="stats">
        <div class="card stat top"><dt>Zenny${incomplete ? " (incomplete)" : ""}</dt><dd>${num(cost.zenny)}</dd></div>
        <div class="card stat"><dt>Materials</dt><dd>${lines.length}<small>kinds, ${num(total)} in all</small></dd></div>
      </dl>
${cost.groups.map(group).join("")}

      <div class="card zenny"><span>Zenny total</span><span class="num">${num(cost.zenny)}</span></div>`;
};
