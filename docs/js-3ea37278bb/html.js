const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (text) => text.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);
export const num = (value) => value.toLocaleString("en-US");
export const signed = (value) => `+${num(value)}`;
