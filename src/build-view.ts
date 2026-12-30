import type { Armour, Element, Weapon } from "./data.ts";
import { formatGradeLevel } from "./grade-level.ts";
import { esc, num, signed } from "./html.ts";
import type { BonusLine, Build, BuildInputs, BuildSummary, Placed, RatedSkill, SkillLevel } from "./optimiser.ts";
import { buildLink, costLink } from "./url-state.ts";

const skillText = (skills: ReadonlyArray<SkillLevel>): string => skills.map((skill) => `${skill.name} ${skill.level}`).join(", ");

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const slotIcon = (placed: Placed<Weapon> | Placed<Armour>): { readonly src: string; readonly alt: string } =>
  "slot" in placed.piece ? { src: `img/part/${placed.piece.slot}.png`, alt: placed.piece.slotName } : { src: `img/${placed.piece.image}`, alt: "Weapon" };

const pieces = (build: BuildSummary): ReadonlyArray<Placed<Weapon> | Placed<Armour>> => [...(build.weapon ? [build.weapon] : []), ...build.armour];

const pieceItem = (placed: Placed<Weapon> | Placed<Armour>): string => {
  const icon = slotIcon(placed);
  const skills = placed.skills.length ? `<small>${esc(skillText(placed.skills))}</small>` : "";
  return `<li><img class="slot mono" src="${icon.src}" alt="${esc(icon.alt)}" width="24" height="24"><img class="mon" src="img/monster/${esc(placed.piece.set)}.png" alt="" width="32" height="32"><span class="name"><b>${esc(placed.piece.name)}</b>${skills}</span><span class="grade">${formatGradeLevel(placed.at)}</span></li>`;
};

const pips = (level: number, max: number): string =>
  `<span class="pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => (i < level ? '<i class="on"></i>' : "<i></i>")).join("")}</span>`;

const sumRow = (label: string, middle: string, value: string, note = ""): string =>
  `<li><span>${label}${note ? `<small>${note}</small>` : ""}</span><span>${middle}</span><span class="v">${value}</span></li>`;

const MAX = { attack: 5, advanced: 2, vital: 3 } as const;

const bonusRow = (line: BonusLine, max: number, note: string): string =>
  line.level > 0 ? sumRow(`${esc(line.name)} ${line.level}`, pips(line.level, max), signed(line.bonus), line.bonus === 0 ? note : "") : "";

type BreakdownOptions = { readonly advanced: boolean; readonly others: boolean };

const breakdown = (build: BuildSummary, options: BreakdownOptions): string => {
  const { weapon, attack, advanced, vital } = build.breakdown;
  const advancedNote = options.advanced ? `Needs ${esc(attack.name)} 5` : "Not counted";
  const elementSkills = new Set([attack.name, advanced.name, vital.name]);
  const others = options.others ? build.skills.filter((skill) => !elementSkills.has(skill.name)) : [];
  return `<div class="well">
            <p class="label">Element value</p>
            <ul class="sumrows">
              ${sumRow("Weapon element", "", num(weapon))}
              ${bonusRow(attack, MAX.attack, "")}
              ${bonusRow(advanced, MAX.advanced, advancedNote)}
              ${bonusRow(vital, MAX.vital, "Not counted")}
              <li class="total"><span>Total</span><span></span><span class="v">${num(build.elementValue)}</span></li>
            </ul>
            ${others.length ? `<p class="other-skills">Other skills: ${esc(skillText(others))}</p>` : ""}
          </div>`;
};

const elementChip = (element: Element): string =>
  `<span class="chip el-${element}"><img src="img/eff/${element}.png" alt="" width="18" height="18">${capital(element)}</span>`;

const topBuild = (build: Build, inputs: BuildInputs): string => `
      <article class="card build" aria-labelledby="b1">
        <div class="build-head">
          <div>
            <p class="rank">#1</p>
            <h3 id="b1">${esc(build.weapon.piece.name)}</h3>
            <div class="chips">${elementChip(inputs.element)}<span class="attack">Attack ${num(build.attack)}</span></div>
          </div>
          <div class="score"><b>${num(build.elementValue)}</b><span>Element value</span></div>
        </div>
        <div class="build-body">
          <ul class="pieces" aria-label="Pieces">${pieces(build).map(pieceItem).join("")}</ul>
          ${breakdown(build, { advanced: inputs.advanced, others: true })}
        </div>
        <div class="build-foot">
          <a class="btn btn-primary btn-sm" href="${esc(costLink(build.weapon.piece.id, build.weapon.at))}">Cost upgrades</a>
          <a class="btn btn-secondary btn-sm" href="${esc(buildLink(build, inputs))}">Edit in Build</a>
        </div>
      </article>`;

const gradeItem = (placed: Placed<Weapon> | Placed<Armour>): string => {
  const icon = slotIcon(placed);
  return `<li><img class="mono" src="${icon.src}" alt="${esc(icon.alt)}" width="14" height="14">${formatGradeLevel(placed.at)}</li>`;
};

const rowBuild = (build: Build, rank: number, inputs: BuildInputs): string => `
        <details class="card row-build">
          <summary>
            <span class="rank">#${rank}</span>
            <span class="w">${esc(build.weapon.piece.name)}<small>${formatGradeLevel(build.weapon.at)}</small></span>
            <span class="v">${num(build.elementValue)}<small>Atk ${num(build.attack)}</small></span>
            <ul class="grades" aria-label="Grades, total ${build.totalGrade}">${pieces(build).map(gradeItem).join("")}</ul>
          </summary>
          <div class="more">
            <div class="build-body">
              <ul class="pieces" aria-label="Pieces">${pieces(build).map(pieceItem).join("")}</ul>
              ${breakdown(build, { advanced: inputs.advanced, others: true })}
            </div>
            <div class="build-foot"><span class="other-skills">Total grade ${build.totalGrade}</span><a class="btn btn-secondary btn-sm" href="${esc(costLink(build.weapon.piece.id, build.weapon.at))}">Cost upgrades</a><a class="btn btn-secondary btn-sm" href="${esc(buildLink(build, inputs))}">Edit in Build</a></div>
          </div>
        </details>`;

export const renderBuilds = (builds: ReadonlyArray<Build>, inputs: BuildInputs): string => {
  const [first, ...rest] = builds;
  if (!first) return `<p class="card empty">No builds match. Try a higher max grade.level, event pieces, or fewer locks.</p>`;
  return `${topBuild(first, inputs)}
      <section class="rows" aria-label="Builds 2 to ${builds.length}">${rest.map((build, i) => rowBuild(build, i + 2, inputs)).join("")}
      </section>`;
};

const skillRow = (skill: RatedSkill): string => sumRow(esc(skill.name), pips(skill.level, skill.maxLevel), `Lv ${skill.level}`);

const skillsWell = (skills: ReadonlyArray<RatedSkill>): string => `<div class="well">
            <p class="label">Skills</p>
            ${skills.length ? `<ul class="sumrows">${skills.map(skillRow).join("")}</ul>` : `<p class="other-skills">No skills at these grades.</p>`}
          </div>`;

export type LoadoutView = { readonly element?: Element; readonly advanced: boolean };

// The Build page's card: the picked pieces, every skill, and the element value when the weapon has an element.
export const renderLoadout = (build: BuildSummary, view: LoadoutView): string => {
  const placed = pieces(build);
  if (!placed.length) return `<p class="card empty">Pick a weapon or an armour piece to start the build.</p>`;
  const chips = [view.element ? elementChip(view.element) : "", build.weapon ? `<span class="attack">Attack ${num(build.attack)}</span>` : ""].join("");
  const score = view.element ? `<div class="score"><b>${num(build.elementValue)}</b><span>Element value</span></div>` : "";
  const cost = build.weapon ? `<div class="build-foot"><a class="btn btn-primary btn-sm" href="${esc(costLink(build.weapon.piece.id, build.weapon.at))}">Cost upgrades</a></div>` : "";
  return `
      <article class="card build" aria-labelledby="b1">
        <div class="build-head">
          <div>
            <p class="rank">${placed.length} of 6 pieces</p>
            <h3 id="b1">${build.weapon ? esc(build.weapon.piece.name) : "No weapon"}</h3>
            ${chips ? `<div class="chips">${chips}</div>` : ""}
          </div>
          ${score}
        </div>
        <div class="build-body">
          <ul class="pieces" aria-label="Pieces">${placed.map(pieceItem).join("")}</ul>
          <div class="stack">
            ${view.element ? breakdown(build, { advanced: view.advanced, others: false }) : ""}
            ${skillsWell(build.skills)}
          </div>
        </div>
        ${cost}
      </article>`;
};
