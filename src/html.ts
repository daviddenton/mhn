const ENTITIES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);

export const num = (value: number): string => value.toLocaleString("en-US");

export const signed = (value: number): string => `+${num(value)}`;
