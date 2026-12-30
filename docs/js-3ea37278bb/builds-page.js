import { ARMOUR_SLOTS } from "./data.js";
import { byId, fillSelect, foldPanelOnPhones, query, radio } from "./dom.js";
import { formatGradeLevel } from "./grade-level.js";
import { esc, num } from "./html.js";
import { loadJson } from "./load.js";
import { renderBuilds } from "./build-view.js";
import { readBuildQuery } from "./url-state.js";
const SLOT_LABELS = { weapon: "Weapon", helm: "Helm", mail: "Mail", gloves: "Gloves", belt: "Belt", greaves: "Greaves" };
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const typeName = (type) => {
    const option = [...byId("type", HTMLSelectElement).options].find((o) => o.value === type);
    return option?.text ?? type;
};
const showInputs = (inputs) => {
    const element = radio("el", inputs.element);
    if (element)
        element.checked = true;
    byId("type", HTMLSelectElement).value = inputs.weaponType;
    byId("adv", HTMLInputElement).checked = inputs.advanced;
    byId("vital", HTMLInputElement).checked = inputs.vital;
    byId("hp", HTMLInputElement).value = String(inputs.health);
    byId("cap", HTMLSelectElement).value = formatGradeLevel(inputs.cap);
    byId("event", HTMLInputElement).checked = inputs.eventPieces;
    byId("elder", HTMLInputElement).checked = inputs.elderPieces;
    byId("style", HTMLInputElement).checked = inputs.styleSkills;
};
const showSummary = (inputs) => {
    const locks = Object.keys(inputs.locks).length;
    const lockText = locks === 0 ? "No locks" : locks === 1 ? "1 lock" : `${locks} locks`;
    const what = `${capital(inputs.element)} ${esc(typeName(inputs.weaponType))}`;
    const cap = formatGradeLevel(inputs.cap);
    byId("summary", HTMLElement).innerHTML =
        `<img src="img/eff/${inputs.element}.png" alt="" width="18" height="18"><b>${what}</b><span class="num">up to ${cap}</span>` +
            `<span>Health <span class="num">${num(inputs.health)}</span></span><span>${lockText}</span>`;
    byId("results-for", HTMLElement).innerHTML =
        `${what}, gear up to <span class="num">${cap}</span>, health <span class="num">${num(inputs.health)}</span>. Ties go to the lower total grade.`;
    byId("lock-count", HTMLElement).textContent = locks === 0 ? "None" : `${locks} set`;
    if (locks > 0)
        byId("locks", HTMLDetailsElement).open = true;
};
const byName = (a, b) => a.name.localeCompare(b.name);
const chosenElement = () => document.querySelector('input[name="el"]:checked')?.value ?? "fire";
const fillLocks = (weapons, armour, locks) => {
    const any = (slot) => ({ value: "", label: `${SLOT_LABELS[slot]}: any` });
    const fillWeapons = () => {
        const select = byId("lock-weapon", HTMLSelectElement);
        const type = byId("type", HTMLSelectElement).value;
        const matching = weapons.filter((w) => w.type === type && w.element === chosenElement()).toSorted(byName);
        fillSelect(select, [any("weapon"), ...matching.map((w) => ({ value: w.id, label: w.name }))], select.value || (locks.weapon ?? ""));
    };
    ARMOUR_SLOTS.forEach((slot) => {
        const pieces = armour.filter((piece) => piece.slot === slot).toSorted(byName);
        fillSelect(byId(`lock-${slot}`, HTMLSelectElement), [any(slot), ...pieces.map((p) => ({ value: p.id, label: p.name }))], locks[slot] ?? "");
    });
    fillWeapons();
    byId("inputs", HTMLFormElement).addEventListener("change", (event) => {
        if (event.target instanceof HTMLInputElement && event.target.name === "el")
            fillWeapons();
        if (event.target instanceof HTMLSelectElement && event.target.id === "type")
            fillWeapons();
    });
};
const findBuilds = (inputs) => new Promise((resolve) => {
    const worker = new Worker(new URL("worker.js", import.meta.url), { type: "module" });
    worker.addEventListener("message", (event) => {
        resolve(event.data);
        worker.terminate();
    });
    worker.addEventListener("error", (event) => resolve({ ok: false, error: event.message }));
    worker.postMessage(inputs);
});
const start = async () => {
    const inputs = readBuildQuery(query());
    showInputs(inputs);
    showSummary(inputs);
    foldPanelOnPhones();
    const results = byId("results", HTMLElement);
    const [answer, weapons, armour] = await Promise.all([
        findBuilds(inputs),
        loadJson("data/weapons.json"),
        loadJson("data/armour.json"),
    ]);
    fillLocks(weapons, armour, inputs.locks);
    results.innerHTML = answer.ok ? renderBuilds(answer.builds, inputs) : `<p class="card note" role="alert">${esc(answer.error)}</p>`;
};
void start();
