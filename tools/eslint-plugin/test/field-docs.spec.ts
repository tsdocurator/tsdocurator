/**
 * @fileoverview
 * @summary Tests of the `field-docs` lint rule.
 * @description
 * The valid cases have a doc comment before each field. The invalid cases have no comment,
 * a line comment, a plain block comment, or only a doc comment on the parent type.
 * @author MathAid
 */

import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, it } from 'vitest';

import { fieldDocs } from '../src/rules/field-docs.ts';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

/**
 * @summary The rule tester. The rule needs no type information.
 * @type {RuleTester}
 */
const ruleTester = new RuleTester();

ruleTester.run('field-docs', fieldDocs, {
  valid: [
    'interface IPoint {\n  /** The x. */\n  readonly x: number;\n}',
    'type IPoint = {\n  /** The x. */\n  x: number;\n};',
    'interface IBag {\n  /** A member. */\n  [key: string]: unknown;\n}',
    'class A {\n  /** The map. */\n  readonly #map = new Map();\n  /** The name. */\n  private readonly name = "a";\n}',
    'enum Direction {\n  /** Up. */\n  North = "N",\n}',
    '/** The limit. */\nconst LIMIT = 10;',
    '/** The limit. */\nexport const LIMIT = 10;',
    // A variable inside a function is not a field.
    'function f() {\n  const local = 1;\n  return local;\n}',
  ],
  invalid: [
    {
      code: 'interface IPoint {\n  readonly x: number;\n}',
      errors: [{ messageId: 'missingDoc', data: { name: 'x' } }],
    },
    {
      code: '/** A point. */\ntype IPoint = { x: number };',
      errors: [{ messageId: 'missingDoc' }],
    },
    {
      code: 'class A {\n  // The map.\n  readonly #map = new Map();\n}',
      errors: [{ messageId: 'missingDoc', data: { name: '#map' } }],
    },
    {
      code: 'enum Direction {\n  /* Up. */\n  North = "N",\n}',
      errors: [{ messageId: 'missingDoc', data: { name: 'North' } }],
    },
    {
      code: 'export const LIMIT = 10;',
      errors: [{ messageId: 'missingDoc', data: { name: 'LIMIT' } }],
    },
    {
      code: 'function f(): { a: number } {\n  return { a: 1 };\n}',
      errors: [{ messageId: 'missingDoc', data: { name: 'a' } }],
    },
  ],
});
