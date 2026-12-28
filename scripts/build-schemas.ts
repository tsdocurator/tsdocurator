/**
 * @fileoverview
 * @summary Makes the JSON Schemas of the documentation model, the config file and the runner protocol from their TypeScript types, or checks that they are up to date.
 * @description
 * Each schema is made from a TypeScript type, so the schema and the types cannot drift
 * apart (P-001, P-018):
 *
 * | Type              | Source                                     | Schema                                               |
 * | ----------------- | ------------------------------------------ | ---------------------------------------------------- |
 * | `IDocModel`       | `packages/core/src/model/index.ts`         | `packages/core/schema/model.schema.json`             |
 * | `ITsdocuratorConfig` | `packages/cli/src/config/config.types.ts` | `packages/cli/schema/config.schema.json`             |
 * | every type        | `packages/runner-protocol/src/messages/messages.types.ts` | `packages/runner-protocol/schema/messages.schema.json` |
 *
 * With `--check`, the script writes nothing and exits with code 1 when a file is not what
 * the types give. `pnpm check` runs the check.
 *
 * ```text
 *   types --ts-json-schema-generator--> schema --compare--> *.schema.json
 * ```
 *
 * @example
 * Update the schemas after a change to the types
 * ```bash
 * node scripts/build-schemas.ts
 * ```
 * @example
 * Check that the schemas are up to date
 * ```bash
 * node scripts/build-schemas.ts --check
 * ```
 * @author MathAid
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createFormatter,
  createParser,
  createProgram,
  DEFAULT_CONFIG,
  LiteralType,
  SchemaGenerator,
  UnionType,
  type BaseType,
  type CompletedConfig,
  type SubNodeParser,
} from 'ts-json-schema-generator';

/**
 * @summary The root folder of the repository.
 * @type {string}
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @summary One schema to make: the type (`*` for every type of the file), its file, the output file and the header of the schema.
 */
interface ISchemaTarget {
  /** The name of the type. */
  readonly type: string;
  /** The file that exports the type. */
  readonly source: string;
  /** The schema file. */
  readonly output: string;
  /** The `$id` of the schema. */
  readonly id: string;
  /** The `title` of the schema. */
  readonly title: string;
  /** `extended` reads `@minimum` and other annotations of the doc comments. */
  readonly jsDoc: 'basic' | 'extended';
  /** Accepts fields that the types do not have. A protocol does, so that a later version can add fields. */
  readonly open?: boolean;
}

/**
 * @summary The schemas that the script makes.
 * @type {readonly ISchemaTarget[]}
 */
const TARGETS: readonly ISchemaTarget[] = [
  {
    type: 'IDocModel',
    source: join(ROOT, 'packages', 'core', 'src', 'model', 'index.ts'),
    output: join(ROOT, 'packages', 'core', 'schema', 'model.schema.json'),
    id: 'https://tsdocurator.invalid/schema/model.schema.json',
    title: 'tsdocurator documentation model',
    jsDoc: 'basic',
  },
  {
    type: 'ITsdocuratorConfig',
    source: join(ROOT, 'packages', 'cli', 'src', 'config', 'config.types.ts'),
    output: join(ROOT, 'packages', 'cli', 'schema', 'config.schema.json'),
    id: 'https://tsdocurator.invalid/schema/config.schema.json',
    title: 'tsdocurator config',
    jsDoc: 'extended',
  },
  {
    // Every type is a definition: a response does not say which result it has.
    type: '*',
    source: join(ROOT, 'packages', 'runner-protocol', 'src', 'messages', 'messages.types.ts'),
    output: join(ROOT, 'packages', 'runner-protocol', 'schema', 'messages.schema.json'),
    id: 'https://tsdocurator.invalid/schema/runner-messages.schema.json',
    title: 'tsdocurator Runner Protocol, version 1',
    jsDoc: 'extended',
    open: true,
  },
];

/**
 * @summary The type checker of the generator.
 */
type TChecker = ReturnType<ReturnType<typeof createProgram>['getTypeChecker']>;

/**
 * @summary Makes a parser for a type that comes from a frozen list, `(typeof LIST)[keyof typeof LIST]`.
 * @description
 * The generator itself asks TypeScript for the text of the list, and TypeScript shortens a
 * long text. This parser asks for the values of the keys, so the length does not matter.
 * @param {TChecker} checker The type checker.
 * @returns {SubNodeParser} The parser.
 */
function valueListParser(checker: TChecker): SubNodeParser {
  type TNode = Parameters<SubNodeParser['supportsNode']>[0];
  const valuesOf = (node: TNode): string[] | undefined => {
    if (!('objectType' in node && 'indexType' in node)) {
      return undefined;
    }
    // The union has an order of its own, so the values come from the list.
    const keys = checker.getTypeAtLocation(node.objectType as TNode).getProperties();
    const values = keys.flatMap((key) => {
      const type = checker.getTypeOfSymbol(key);
      return type.isStringLiteral() ? [type.value] : [];
    });
    const type = checker.getTypeAtLocation(node);
    return type.isUnion() && type.types.length === values.length ? values : undefined;
  };
  return {
    supportsNode: (node) => valuesOf(node) !== undefined,
    createType: (node): BaseType =>
      new UnionType((valuesOf(node) ?? []).map((value) => new LiteralType(value))),
  };
}

for (const target of TARGETS) {
  const config: CompletedConfig = {
    ...DEFAULT_CONFIG,
    path: target.source,
    tsconfig: join(ROOT, 'tsconfig.json'),
    type: target.type,
    expose: 'export',
    topRef: true,
    jsDoc: target.jsDoc,
    additionalProperties: target.open ?? false,
    skipTypeCheck: true,
  };
  const program = createProgram(config);
  const parser = createParser(program, config, (chain) => {
    chain.addNodeParser(valueListParser(program.getTypeChecker()));
  });
  const schema = new SchemaGenerator(program, parser, createFormatter(config), config).createSchema(
    target.type,
  );
  const text = `${JSON.stringify({ $id: target.id, title: target.title, ...schema }, null, 2)}\n`;
  const name = relative(ROOT, target.output).split('\\').join('/');
  if (process.argv.includes('--check')) {
    const current = existsSync(target.output)
      ? readFileSync(target.output, 'utf8').replace(/\r\n/g, '\n')
      : '';
    if (current !== text) {
      console.error(`${name} is not up to date. Run: node scripts/build-schemas.ts`);
      process.exitCode = 1;
    } else {
      console.log(`${name} is up to date.`);
    }
  } else {
    mkdirSync(dirname(target.output), { recursive: true });
    writeFileSync(target.output, text);
    console.log(`Wrote ${name}.`);
  }
}
