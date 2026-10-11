/**
 * @fileoverview
 * @summary Tests of the `i-prefix` lint rule.
 * @description
 * Each case is one row of the table in section 2.1 of `docs/CONVENTIONS.md`. The valid
 * cases are names that follow the convention. The invalid cases are names that break it,
 * with the message that the rule must report.
 * @author MathAid
 */

import { fileURLToPath } from 'node:url';

import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';

import { iPrefix } from '../src/rules/i-prefix.ts';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

/**
 * @summary The rule tester, with type information from the project in `test/fixture`.
 * @type {RuleTester}
 */
const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: true,
      tsconfigRootDir: fileURLToPath(new URL('./fixture', import.meta.url)),
    },
  },
});

ruleTester.run('i-prefix', iPrefix, {
  valid: [
    // Object shapes with the prefix.
    'interface IPlugin { name: string }',
    'type IPoint = { x: number; y: number };',
    'type ISymbolTable = Record<string, number>;',
    'type IEmpty = {};',
    'type IMaybe = { a: number } | undefined;',
    'type INode = { kind: "a"; a: number } | { kind: "b"; b: string };',
    'interface ITagRenderer { (input: string): string; name: string }',
    'type IBox<T> = { value: T };',
    // Other types without the prefix.
    'type Emit = (path: string) => void;',
    'interface Factory { new (): object }',
    'type Diagnostics = readonly string[];',
    'type Pair = [string, number];',
    "type SymbolKind = 'class' | 'interface';",
    "type SymbolId = string & { readonly __brand: 'SymbolId' };",
    'type Count = number;',
    'type Same<T> = T;',
    // A name such as "Item" starts with I but has no prefix.
    'type Item = string;',
  ],
  invalid: [
    {
      code: 'interface Plugin { name: string }',
      errors: [{ messageId: 'missingPrefix' }],
    },
    {
      code: 'type Point = { x: number };',
      errors: [{ messageId: 'missingPrefix' }],
    },
    {
      code: 'type Node = { a: number } | { b: string };',
      errors: [{ messageId: 'missingPrefix' }],
    },
    {
      code: 'type IEmit = () => void;',
      errors: [{ messageId: 'unexpectedPrefix' }],
    },
    {
      code: 'type IList = number[];',
      errors: [{ messageId: 'unexpectedPrefix' }],
    },
    {
      code: "type IKind = 'a' | 'b';",
      errors: [{ messageId: 'unexpectedPrefix' }],
    },
    {
      code: "type IId = string & { readonly __brand: 'Id' };",
      errors: [{ messageId: 'unexpectedPrefix' }],
    },
  ],
});
