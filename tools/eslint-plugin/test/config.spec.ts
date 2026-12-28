/**
 * @fileoverview
 * @summary Tests of the naming convention in the ESLint config of the repository.
 * @description
 * ESLint reads the real `eslint.config.js` and checks one line of code for each row of the table
 * in section 2.1 of `docs/CONVENTIONS.md`. So a change of the config that breaks the convention
 * makes a test fail.
 * @author MathAid
 */

import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/** The id of the rule that has the naming convention. */
const RULE = '@typescript-eslint/naming-convention';

/** ESLint, with the config of the repository. */
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../../', import.meta.url)) });

/**
 * @summary Checks one line of code with the config of the repository.
 * @param {string} code The code.
 * @returns {Promise<string[]>} The messages of the naming rule.
 */
async function namingProblems(code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: 'packages/core/src/probe.ts' });
  return (result?.messages ?? [])
    .filter((message) => message.fatal === true || message.ruleId === RULE)
    .map((message) => message.message);
}

describe('the naming convention', () => {
  it.each([
    'export interface IPlugin { name: string }',
    'export interface IJSDoclet { name: string }',
    'export type TPoint = { x: number };',
    "export type TSymbolKind = 'class' | 'interface';",
    'export type TEmit = (path: string) => void;',
    'export type TSame<T> = T;',
    'export type TPair<TKey, TValue> = [TKey, TValue];',
    "export type TFlags = { [K in 'a' | 'b']: K };",
    'export type TItem<T> = T extends (infer U)[] ? U : never;',
    'export class Registry {}',
  ])('accepts %s', async (code) => {
    expect(await namingProblems(code)).toEqual([]);
  });

  it.each([
    'export interface Plugin { name: string }',
    'export interface Item { name: string }',
    'export interface TPlugin { name: string }',
    'export type Point = { x: number };',
    'export type IPoint = { x: number };',
    'export type Type = string;',
    'export type TSame<K> = K;',
    'export type TSame<Tail> = Tail;',
  ])('reports %s', async (code) => {
    expect(await namingProblems(code)).toHaveLength(1);
  });
});
