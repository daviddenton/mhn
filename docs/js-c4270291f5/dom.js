// Typed lookups for the page scripts: each one checks the element's kind instead of casting.
export const byId = (id, kind) => {
    const element = document.getElementById(id);
    if (!(element instanceof kind))
        throw new Error(`#${id} is missing or is not a ${kind.name}`);
    return element;
};
export const radio = (name, value) => {
    const element = document.querySelector(`input[name="${CSS.escape(name)}"][value="${CSS.escape(value)}"]`);
    return element instanceof HTMLInputElement ? element : undefined;
};
export const fillSelect = (select, options, selected) => {
    select.replaceChildren(...options.map(({ value, label }) => new Option(label, value, false, value === selected)));
};
// On a phone the input panel starts folded into its summary bar, so the results show first.
export const foldPanelOnPhones = () => {
    const panel = document.querySelector("details.panel");
    if (panel instanceof HTMLDetailsElement && !matchMedia("(min-width: 56rem)").matches)
        panel.open = false;
};
export const query = () => new URLSearchParams(location.search);
