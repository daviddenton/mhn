import { loadJson } from "./load.js";
import { findBuilds } from "./optimiser.js";
// Runs the optimiser off the main thread. It loads the gear once, then answers each set of inputs with its builds.
const dataUrl = (name) => new URL(`../data/${name}`, import.meta.url);
const gear = Promise.all([
    loadJson(dataUrl("weapons.json")),
    loadJson(dataUrl("armour.json")),
    loadJson(dataUrl("skills.json")),
]).then(([weapons, armour, skills]) => ({ weapons, armour, skills }));
self.addEventListener("message", async (event) => {
    try {
        self.postMessage({ ok: true, builds: findBuilds(await gear, event.data) });
    }
    catch (error) {
        self.postMessage({ ok: false, error: String(error) });
    }
});
