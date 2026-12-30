// The few Node APIs the build script uses. typescript is the only dev dependency, so @types/node is not installed.
declare module "node:fs" {
  export function cpSync(from: URL, to: URL, options: { recursive: true }): void;
  export function mkdirSync(path: URL, options: { recursive: true }): void;
  export function rmSync(path: URL, options: { recursive: true; force: true }): void;
  export function writeFileSync(path: URL, data: string): void;
}
