# Get started with @tsdocurator/cli

> This guide works in a clone of the repository. To make the clone ready, see [Prepare the repository](../../howto.md#prepare-the-repository). For your own project, install `@tsdocurator/cli`.

In this guide you make a small library, check it, build its docs and read them in a browser. You need no config file.

## Make a library

Make a folder `my-lib` beside the clone, with three files.

`my-lib/package.json`:

```json file=package.json
{
  "name": "my-lib",
  "version": "1.0.0",
  "type": "module",
  "exports": "./src/index.ts"
}
```

`my-lib/tsconfig.json`:

```json file=tsconfig.json
{
  "compilerOptions": { "strict": true, "noEmit": true, "module": "nodenext", "types": [] },
  "include": ["src"]
}
```

`my-lib/src/index.ts`:

````ts file=src/index.ts
/**
 * Adds two numbers.
 *
 * @param a - The first number.
 * @param b - The second number.
 * @returns The sum.
 *
 * @example
 * Add the prices of two items
 * ```ts
 * add(2, 3); // 5
 * ```
 */
export function add(a: number, b: number): number {
  return a + b;
}

export function half(value: number): number {
  return value / 2;
}
````

## Check it

Run the commands in the root of the clone. `doctor` checks that tsdocurator can read the project:

```bash
pnpm tsdocurator doctor ../my-lib --typescript typescript
```

```text output
Workspace: none, 1 projects.
ok tsconfig.json: Ready: TypeScript 6.0.3, 1 source files.
```

The library has no TypeScript of its own. So `--typescript` names one, and tsdocurator finds it from the current folder. A project that has TypeScript installed does not need this option.

`lint` finds the problems of the comments:

```bash
pnpm tsdocurator lint ../my-lib --typescript typescript
```

```text output
src/index.ts:18:1 warning missing-doc The public function "half" has no doc comment.
0 errors, 1 warnings, 0 suggestions.
```

## Build the docs

```bash
pnpm tsdocurator build ../my-lib --typescript typescript --out ../my-lib/docs-out
```

The folder `my-lib/docs-out/1.0.0/` has the docs of version 1.0.0. The version comes from `package.json`.

## Read them

```bash
pnpm tsdocurator serve ../my-lib/docs-out
```

Open the address that the command shows. You can also open `my-lib/docs-out/index.html` from the disk, with no server.

## Next steps

- Write a comment for `half`, and run `lint` and `build` again.
- Change the `version` in `package.json` to `1.1.0`, and build again. The header now has a picker with two versions.
- Put a file `tsdocurator.config.yaml` beside `package.json`, with the line `title: My library`. [The config file](../../docs/CONFIG.md) has every option.
- [How to](../../howto.md) has a short answer for each task.
