/**
 * @fileoverview
 * @summary Checks the files of each `packages/<name>/src` folder: what a file has, where it stands and what it imports.
 * @description
 * The rules are in the project skill `tsdocurator-conventions`. Two groups of rules exist:
 *
 * ```text
 *   common rules   one file at a time   a @fileoverview, code in each file, ".ts" in a relative import,
 *                                       no default export, no "export let", "export *" only near the root,
 *                                       a @throws tag for each function that throws a new error
 *   layout rules   the whole package    role names, types in *.types.ts, barrels with no code, the direction
 *                                       of the imports, no cycle, I/O in *.io.ts, frozen exports, lazy
 *                                       tables, an EXAMPLES.md for each public module
 * ```
 *
 * The check reads only the syntax. ESLint finds an effect of a global, such as `fetch` or a timer.
 * No check sees that an object in a frozen array is not frozen.
 *
 * @example
 * Check the repository, or only one package
 * ```bash
 * pnpm check:structure
 * pnpm check:structure --package theme
 * ```
 * @author MathAid
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import ts from 'typescript';

import { ROOT } from './workspace-packages.ts';

/** The role names of a module file: `<module>.<role>.ts`. */
const ROLES = Object.freeze([
  'types',
  'const',
  'utils',
  'schema',
  'error',
  'io',
  'worker',
] as const);

/** The built-in modules of Node.js that have no effect, so each file can import them. */
const FREE_BUILTINS: readonly string[] = Object.freeze(['path', 'url', 'util', 'crypto']);

/** What a file is in its module: a role, the main file, the barrel, or a name with no role. */
export type TFileRole = (typeof ROLES)[number] | 'index' | 'main' | 'unknown';

/** The roles that a role file cannot import from its own module. No role file imports the main file. */
const FORBIDDEN_IMPORTS: Readonly<Partial<Record<TFileRole, readonly TFileRole[]>>> = Object.freeze(
  {
    types: ['index', 'main'],
    const: ['index', 'main', 'utils'],
    utils: ['index', 'main'],
    schema: ['index', 'main'],
    error: ['index', 'main', 'utils', 'schema'],
    io: ['index', 'main'],
  },
);

/**
 * @summary A source file of a package.
 */
export interface ISourceText {
  /** The path in the `src` folder, with `/`. */
  readonly path: string;
  /** The code. */
  readonly text: string;
}

/**
 * @summary The files of a package that the check reads.
 */
export interface IPackageSources {
  /** The name of the folder in `packages/`. It is the name of the module of the files in `src`. */
  readonly folder: string;
  /** The TypeScript files. */
  readonly files: readonly ISourceText[];
  /** The files that the `exports` map names, as paths in `src`. */
  readonly entries: readonly string[];
  /** The folders with an `EXAMPLES.md`, as paths in `src`. The `src` folder is `.`. */
  readonly examples: readonly string[];
}

/**
 * @summary One place that breaks a rule.
 */
export interface IStructureProblem {
  /** The path of the file or of the folder, in `src`. */
  readonly path: string;
  /** What is wrong, and what to do. */
  readonly message: string;
}

/**
 * @summary A relative import or re-export of a file.
 */
interface IRelativeImport {
  /** The path of the other file, in `src`. */
  readonly target: string;
  /** `true` for an `export ... from`. */
  readonly isExport: boolean;
}

/**
 * @summary Tells what a file is in its module.
 * @param {string} path The path in `src`.
 * @param {string} packageFolder The folder of the package.
 * @returns {TFileRole} The role.
 */
function roleOf(path: string, packageFolder: string): TFileRole {
  const folder = posix.dirname(path);
  const module = folder === '.' ? packageFolder : posix.basename(folder);
  const name = posix.basename(path);
  if (name === 'index.ts') return 'index';
  if (name === `${module}.ts`) return 'main';
  return ROLES.find((role) => name === `${module}.${role}.ts`) ?? 'unknown';
}

/**
 * @summary Parses a file.
 * @param {ISourceText} file The file.
 * @returns {ts.SourceFile} The tree.
 */
function parse(file: ISourceText): ts.SourceFile {
  return ts.createSourceFile(file.path, file.text, ts.ScriptTarget.ES2023, true);
}

/**
 * @summary Tells if a statement has a modifier.
 * @param {ts.Statement} statement The statement.
 * @param {ts.SyntaxKind} kind The modifier.
 * @returns {boolean} `true` when it has the modifier.
 */
function hasModifier(statement: ts.Statement, kind: ts.SyntaxKind): boolean {
  return (
    ts.canHaveModifiers(statement) &&
    (ts.getModifiers(statement)?.some((modifier) => modifier.kind === kind) ?? false)
  );
}

/**
 * @summary Tells if TypeScript removes a statement from the output.
 * @description
 * With `verbatimModuleSyntax`, only `import type` and `export type` go away. An import where each
 * name has an inline `type` stays as `import {} from ...`, and it loads the file.
 * @param {ts.Statement} statement The statement.
 * @returns {boolean} `true` when nothing of it runs.
 */
function isErased(statement: ts.Statement): boolean {
  if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) return true;
  if (ts.isImportDeclaration(statement)) return statement.importClause?.isTypeOnly === true;
  if (ts.isExportDeclaration(statement)) return statement.isTypeOnly;
  return hasModifier(statement, ts.SyntaxKind.DeclareKeyword);
}

/**
 * @summary Returns the module that an import or a re-export names.
 * @param {ts.Statement} statement The statement.
 * @returns {string | undefined} The specifier, or `undefined` for another statement.
 */
function specifierOf(statement: ts.Statement): string | undefined {
  if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) return undefined;
  const specifier = statement.moduleSpecifier;
  return specifier !== undefined && ts.isStringLiteral(specifier) ? specifier.text : undefined;
}

/**
 * @summary Returns the relative imports of a file.
 * @param {string} path The path of the file, in `src`.
 * @param {ts.SourceFile} tree The tree.
 * @returns {IRelativeImport[]} The imports, type-only ones too.
 */
function relativeImports(path: string, tree: ts.SourceFile): IRelativeImport[] {
  return tree.statements.flatMap((statement) => {
    const specifier = specifierOf(statement);
    if (specifier === undefined || !specifier.startsWith('.')) return [];
    const target = posix.join(posix.dirname(path), specifier);
    return [{ target, isExport: ts.isExportDeclaration(statement) }];
  });
}

/**
 * @summary Tells if code throws a new error to its caller.
 * @param {ts.Node} node The code. The code of a function inside it does not count.
 * @returns {boolean} `true` for a `throw new` that no `catch` of the same code gets.
 */
function throwsNew(node: ts.Node): boolean {
  if (ts.isThrowStatement(node)) return ts.isNewExpression(node.expression);
  if (ts.isFunctionLike(node)) return false;
  if (ts.isTryStatement(node) && node.catchClause !== undefined) {
    return (
      throwsNew(node.catchClause.block) ||
      (node.finallyBlock !== undefined && throwsNew(node.finallyBlock))
    );
  }
  return ts.forEachChild(node, (child) => throwsNew(child) || undefined) === true;
}

/**
 * @summary Lists the functions and the members of classes that throw a new error, with no `@throws` in the comment.
 * @param {ts.Node} node The code.
 * @returns {string[]} The names.
 */
function silentThrows(node: ts.Node): string[] {
  const inside = node.getChildren().flatMap((child) => silentThrows(child));
  const isCallable =
    ts.isFunctionDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    (ts.isMethodDeclaration(node) && ts.isClassLike(node.parent));
  if (!isCallable || node.body === undefined || !throwsNew(node.body)) return inside;
  const comment = node.getFullText().slice(0, node.getStart() - node.getFullStart());
  return comment.includes('@throws')
    ? inside
    : [node.name?.getText() ?? 'the constructor', ...inside];
}

/**
 * @summary Finds the places that break a common rule.
 *
 * @example
 * Example 1: A default export
 * ```ts
 * const files = [{ path: 'a.ts', text: '/** @fileoverview A. *\/\nexport default 1;' }];
 * commonProblems({ folder: 'demo', files, entries: [], examples: [] }).length; // 1
 * ```
 *
 * @example
 * Example 2: A file that obeys
 * ```ts
 * const files = [{ path: 'a.ts', text: '/** @fileoverview A. *\/\nexport const one = 1;' }];
 * commonProblems({ folder: 'demo', files, entries: [], examples: [] }); // []
 * ```
 *
 * @param {IPackageSources} sources The files of the package.
 * @returns {IStructureProblem[]} The problems, by file.
 */
export function commonProblems(sources: IPackageSources): IStructureProblem[] {
  const problems: IStructureProblem[] = [];
  for (const file of sources.files) {
    const report = (message: string): void => void problems.push({ path: file.path, message });
    const code = file.text.replace(/^#!.*/, '').trimStart();
    const overview = /^\/\*\*[\s\S]*?\*\//.exec(code)?.[0] ?? '';
    if (!overview.includes('@fileoverview')) report('does not start with a @fileoverview block');
    const tree = parse(file);
    if (tree.statements.length === 0) report('has no code. Remove the file');
    for (const { target } of relativeImports(file.path, tree)) {
      // A browser script in `assets/` is JavaScript, with its types in a `.d.ts` file beside it.
      const isScript = target.startsWith('../assets/') && target.endsWith('.js');
      if (!target.endsWith('.ts') && !isScript) {
        report(`imports ${target}. A relative import ends in ".ts" (TC-02)`);
      }
    }
    for (const statement of tree.statements) {
      if (
        ts.isExportAssignment(statement) ||
        hasModifier(statement, ts.SyntaxKind.DefaultKeyword)
      ) {
        report('has a default export. Use a named export (TC-12)');
      }
      if (
        ts.isVariableStatement(statement) &&
        hasModifier(statement, ts.SyntaxKind.ExportKeyword) &&
        (statement.declarationList.flags & ts.NodeFlags.Const) === 0
      ) {
        report('exports a variable that can change. Export a constant or a function');
      }
      if (
        ts.isExportDeclaration(statement) &&
        statement.exportClause === undefined &&
        !/^(?:[^/]+\/)?index\.ts$/.test(file.path)
      ) {
        report('has "export *". Only src/index.ts and a barrel one level below can have it');
      }
    }
    for (const name of silentThrows(tree)) {
      report(`has ${name}, which throws an error with no @throws tag in its comment`);
    }
  }
  return problems;
}

/**
 * @summary Removes `as`, `satisfies` and parentheses around an expression.
 * @param {ts.Expression} expression The expression.
 * @returns {ts.Expression} The value inside.
 */
function unwrap(expression: ts.Expression): ts.Expression {
  let current = expression;
  while (
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isParenthesizedExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * @summary Returns the value that `Object.freeze(value)` or `deepFreeze(value)` freezes.
 * @param {ts.Expression} expression The expression.
 * @returns {ts.Expression | undefined} The value, or `undefined` when nothing freezes it.
 */
function frozenValue(expression: ts.Expression): ts.Expression | undefined {
  const value = unwrap(expression);
  if (!ts.isCallExpression(value)) return undefined;
  const callee = value.expression.getText();
  const argument = value.arguments[0];
  return argument !== undefined && (callee === 'Object.freeze' || callee === 'deepFreeze')
    ? unwrap(argument)
    : undefined;
}

/**
 * @summary Tells if an expression makes a `Set` or a `Map`, also a weak one.
 * @param {ts.Expression} value The expression.
 * @returns {boolean} `true` for a collection.
 */
function isCollection(value: ts.Expression): value is ts.NewExpression {
  return ts.isNewExpression(value) && /^(?:Weak)?(?:Set|Map)$/.test(value.expression.getText());
}

/**
 * @summary Tells if an expression makes an array, an object or a collection that is not empty.
 * @description
 * An empty one is a cache or a registry. It holds state, and it costs nothing at load time.
 * @param {ts.Expression} value The expression.
 * @returns {boolean} `true` for a value with content.
 */
function isTable(value: ts.Expression): boolean {
  if (ts.isArrayLiteralExpression(value)) return value.elements.length > 0;
  if (ts.isObjectLiteralExpression(value)) return value.properties.length > 0;
  return isCollection(value) && (value.arguments?.length ?? 0) > 0;
}

/**
 * @summary Checks the values that a file makes when it loads.
 * @param {ts.SourceFile} tree The tree of the file.
 * @returns {string[]} The messages.
 */
function valueProblems(tree: ts.SourceFile): string[] {
  const exported = new Set(
    tree.statements.flatMap((statement) =>
      ts.isExportDeclaration(statement) &&
      statement.moduleSpecifier === undefined &&
      statement.exportClause !== undefined &&
      ts.isNamedExports(statement.exportClause)
        ? statement.exportClause.elements.map((name) => (name.propertyName ?? name.name).text)
        : [],
    ),
  );
  return tree.statements.filter(ts.isVariableStatement).flatMap((statement) =>
    statement.declarationList.declarations.flatMap((declaration) => {
      if (declaration.initializer === undefined) return [];
      const name = declaration.name.getText();
      const frozen = frozenValue(declaration.initializer);
      const value = frozen ?? unwrap(declaration.initializer);
      if (!hasModifier(statement, ts.SyntaxKind.ExportKeyword) && !exported.has(name)) {
        return isTable(value)
          ? [`makes ${name} when the file loads. Make it on first use, in a function`]
          : [];
      }
      if (isCollection(value)) {
        return [`exports ${name}, a Set or a Map. Export a frozen array and a function`];
      }
      const isLiteral = ts.isArrayLiteralExpression(value) || ts.isObjectLiteralExpression(value);
      return isLiteral && frozen === undefined
        ? [`exports ${name}, which is not frozen. Use Object.freeze`]
        : [];
    }),
  );
}

/**
 * @summary Finds the groups of files that import each other in a circle.
 * @param {ReadonlyMap<string, readonly string[]>} graph The imports of each file.
 * @returns {string[][]} The groups, with the paths in the order of the alphabet.
 */
function findCycles(graph: ReadonlyMap<string, readonly string[]>): string[][] {
  const reachable = new Map<string, Set<string>>();
  for (const start of graph.keys()) {
    const seen = new Set<string>();
    const queue = [...(graph.get(start) ?? [])];
    for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
      if (seen.has(file)) continue;
      seen.add(file);
      queue.push(...(graph.get(file) ?? []));
    }
    reachable.set(start, seen);
  }
  const groups = new Map<string, string[]>();
  for (const [file, seen] of reachable) {
    if (!seen.has(file)) continue;
    const group = [...seen].filter((other) => reachable.get(other)?.has(file) === true).sort();
    groups.set(group.join(' '), group);
  }
  return [...groups.values()];
}

/**
 * @summary Finds the folders whose files a user can import.
 * @param {IPackageSources} sources The files of the package.
 * @param {ReadonlyMap<string, readonly IRelativeImport[]>} imports The relative imports of each file.
 * @returns {string[]} The folders, in the order of the alphabet.
 */
function publicFolders(
  sources: IPackageSources,
  imports: ReadonlyMap<string, readonly IRelativeImport[]>,
): string[] {
  const seen = new Set<string>();
  const queue = [...sources.entries];
  for (let file = queue.pop(); file !== undefined; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const other of imports.get(file) ?? []) if (other.isExport) queue.push(other.target);
  }
  const files = [...seen].filter((file) => posix.basename(file) !== 'index.ts');
  return [...new Set(files.map((file) => posix.dirname(file)))].sort();
}

/**
 * @summary Finds the places that break a layout rule.
 *
 * @example
 * Example 1: A type in a file with code
 * ```ts
 * const files = [{ path: 'demo.ts', text: 'export type TSize = 1;\nexport const one = 1;' }];
 * layoutProblems({ folder: 'demo', files, entries: [], examples: [] })[0]?.message;
 * // 'exports the type TSize. Put it in a *.types.ts file'
 * ```
 *
 * @example
 * Example 2: A file with a name that has no role
 * ```ts
 * const files = [{ path: 'urls.ts', text: 'export const one = 1;' }];
 * layoutProblems({ folder: 'demo', files, entries: [], examples: [] }).length; // 1
 * ```
 *
 * @param {IPackageSources} sources The files of the package.
 * @returns {IStructureProblem[]} The problems.
 */
export function layoutProblems(sources: IPackageSources): IStructureProblem[] {
  const problems: IStructureProblem[] = [];
  const trees = new Map(sources.files.map((file) => [file.path, parse(file)]));
  const imports = new Map([...trees].map(([path, tree]) => [path, relativeImports(path, tree)]));
  const running = [...trees.keys()].filter(
    (path) => trees.get(path)?.statements.every(isErased) !== true,
  );

  for (const [path, tree] of trees) {
    const report = (message: string): void => void problems.push({ path, message });
    const role = roleOf(path, sources.folder);
    const folder = posix.dirname(path);
    // `bin/bin.ts` is an entry: it exports nothing, and it can use each built-in.
    const isEntry = folder === 'bin';
    if (role === 'unknown') {
      const name = posix.basename(path, '.ts');
      report(`has no role name. Use a role name, or make the module folder ${name}/`);
    }
    if (role === 'types' && running.includes(path)) report('is a types file with run-time code');
    if (role === 'index' && !tree.statements.every((it) => ts.isExportDeclaration(it))) {
      report('is a barrel with code. A barrel has only "export ... from"');
    }
    if (role !== 'index' && !isEntry && !trees.has(posix.join(folder, 'index.ts'))) {
      report('is in a folder with no index.ts');
    }

    for (const statement of tree.statements) {
      if (
        role !== 'types' &&
        (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) &&
        hasModifier(statement, ts.SyntaxKind.ExportKeyword)
      ) {
        report(`exports the type ${statement.name.text}. Put it in a *.types.ts file`);
      }
      const builtin = specifierOf(statement)?.replace(/^node:/, '');
      if (
        builtin !== undefined &&
        builtinModules.includes(builtin) &&
        !FREE_BUILTINS.includes(builtin) &&
        !isErased(statement) &&
        !isEntry &&
        role !== 'io' &&
        role !== 'worker'
      ) {
        report(`imports node:${builtin}. Only a *.io.ts file has I/O`);
      }
    }

    for (const { target } of imports.get(path) ?? []) {
      const other = roleOf(target, sources.folder);
      const isSameModule = posix.dirname(target) === folder;
      const isBelow =
        target.startsWith(folder === '.' ? '' : `${folder}/`) && !target.startsWith('..');
      if (role === 'index' && !isSameModule && !(isBelow && other === 'index')) {
        report(
          `exports from ${target}. Export only from this folder and from an index.ts below it`,
        );
      }
      if (isSameModule && FORBIDDEN_IMPORTS[role]?.includes(other) === true) {
        report(`imports ${posix.basename(target)}. A ${role} file cannot import that file`);
      }
      if (other === 'io' && (role === 'const' || role === 'utils' || role === 'schema')) {
        report(`imports ${target}. A ${role} file has no I/O`);
      }
    }
    for (const message of valueProblems(tree)) report(message);
  }

  const graph = new Map(
    running.map((path) => [
      path,
      (imports.get(path) ?? []).map((it) => it.target).filter((it) => running.includes(it)),
    ]),
  );
  for (const group of findCycles(graph)) {
    const path = group[0] ?? '.';
    problems.push({ path, message: `is in an import cycle: ${group.join(', ')}` });
  }
  for (const folder of publicFolders(sources, imports)) {
    if (!sources.examples.includes(folder)) {
      problems.push({ path: folder, message: 'is a public module with no EXAMPLES.md (TC-07)' });
    }
  }
  return problems;
}

/**
 * @summary Reads the source files of a package.
 * @param {string} folder The name of the folder in `packages/`.
 * @returns {IPackageSources} The files.
 */
function readPackage(folder: string): IPackageSources {
  const dir = join(ROOT, 'packages', folder);
  const names = readdirSync(join(dir, 'src'), { recursive: true, encoding: 'utf8' })
    .map((name) => name.replaceAll('\\', '/'))
    .sort();
  const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
    /** The entry points, by subpath. */
    readonly exports?: Readonly<Record<string, string>>;
  };
  return {
    folder,
    files: names
      .filter((name) => name.endsWith('.ts') && !name.endsWith('.d.ts'))
      .map((path) => ({ path, text: readFileSync(join(dir, 'src', path), 'utf8') })),
    entries: Object.values(manifest.exports ?? {})
      .filter((file) => file.startsWith('./src/'))
      .map((file) => file.slice('./src/'.length)),
    examples: names
      .filter((name) => posix.basename(name) === 'EXAMPLES.md')
      .map((name) => posix.dirname(name)),
  };
}

/**
 * @summary Runs the check and writes the problems.
 * @param {string[]} args The arguments of the command line.
 * @returns {number} The exit code: `1` when a rule is broken.
 */
function main(args: string[]): number {
  const { values } = parseArgs({ args, options: { package: { type: 'string' } } });
  const folders = readdirSync(join(ROOT, 'packages')).filter((folder) =>
    existsSync(join(ROOT, 'packages', folder, 'src')),
  );
  if (values.package !== undefined && !folders.includes(values.package)) {
    console.error(`No package "${values.package}". Use one of: ${folders.join(', ')}.`);
    return 1;
  }
  let count = 0;
  const show = (folder: string, problems: readonly IStructureProblem[]): void => {
    count += problems.length;
    for (const { path, message } of problems) {
      console.log(`${posix.join('packages', folder, 'src', path)}: ${message}.`);
    }
  };
  for (const folder of folders) {
    if (values.package !== undefined && values.package !== folder) continue;
    const sources = readPackage(folder);
    show(folder, [...commonProblems(sources), ...layoutProblems(sources)]);
  }
  console.log(`${count} structure problems.`);
  return count > 0 ? 1 : 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
