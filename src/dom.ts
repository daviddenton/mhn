// Typed lookups for the page scripts: each one checks the element's kind instead of casting.

export const byId = <T extends HTMLElement>(id: string, kind: { new (): T; prototype: T }): T => {
  const element = document.getElementById(id);
  if (!(element instanceof kind)) throw new Error(`#${id} is missing or is not a ${kind.name}`);
  return element;
};

export const radio = (name: string, value: string): HTMLInputElement | undefined => {
  const element = document.querySelector(`input[name="${CSS.escape(name)}"][value="${CSS.escape(value)}"]`);
  return element instanceof HTMLInputElement ? element : undefined;
};

export const fillSelect = (select: HTMLSelectElement, options: ReadonlyArray<{ readonly value: string; readonly label: string }>, selected: string): void => {
  select.replaceChildren(...options.map(({ value, label }) => new Option(label, value, false, value === selected)));
};

// On a phone the input panel starts folded into its summary bar, so the results show first.
export const foldPanelOnPhones = (): void => {
  const panel = document.querySelector("details.panel");
  if (panel instanceof HTMLDetailsElement && !matchMedia("(min-width: 56rem)").matches) panel.open = false;
};

export const query = (): URLSearchParams => new URLSearchParams(location.search);
