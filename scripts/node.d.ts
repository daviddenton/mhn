// The few Node APIs the build script uses. typescript is the only dev dependency, so @types/node is not installed.
declare module "node:fs" {
  export function cpSync(from: URL, to: URL, options: { recursive: true }): void;
  export function mkdirSync(path: URL, options: { recursive: true }): void;
  export function rmSync(path: URL, options: { recursive: true; force: true }): void;
  export function writeFileSync(path: URL, data: string): void;
  export function readFileSync(path: URL): Uint8Array;
  export function readFileSync(path: URL, encoding: "utf8"): string;
  export function readdirSync(path: URL, options?: { recursive: true }): ReadonlyArray<string>;
  export function renameSync(from: URL, to: URL): void;
  export function statSync(path: URL): { isFile(): boolean };
}

declare module "node:crypto" {
  type Hash = { update(data: Uint8Array | string): Hash; digest(encoding: "hex"): string };
  export function createHash(algorithm: string): Hash;
}
