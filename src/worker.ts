import type { Armour, Skill, Weapon } from "./data.ts";
import { loadJson } from "./load.ts";
import { findBuilds, type BuildInputs, type GearData } from "./optimiser.ts";

// Runs the optimiser off the main thread. It loads the gear once, then answers each set of inputs with its builds.

const dataUrl = (name: string) => new URL(`../data/${name}`, import.meta.url);

const gear: Promise<GearData> = Promise.all([
  loadJson<ReadonlyArray<Weapon>>(dataUrl("weapons.json")),
  loadJson<ReadonlyArray<Armour>>(dataUrl("armour.json")),
  loadJson<ReadonlyArray<Skill>>(dataUrl("skills.json")),
]).then(([weapons, armour, skills]) => ({ weapons, armour, skills }));

self.addEventListener("message", async (event: MessageEvent<BuildInputs>) => {
  try {
    self.postMessage({ ok: true, builds: findBuilds(await gear, event.data) });
  } catch (error) {
    self.postMessage({ ok: false, error: String(error) });
  }
});
