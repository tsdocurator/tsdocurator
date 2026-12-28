/**
 * @fileoverview
 * @summary Tests of the evaluator: the expressions that have a value with no run of the code.
 * @author MathAid
 */

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { evaluate } from '../src/extractor/index.ts';
import type { TJsonValue } from '../src/model/index.ts';

/**
 * @summary Evaluates the value of the last variable of a source file.
 * @param {string} code The text of the file.
 * @returns {TJsonValue | undefined} The value, or `undefined`.
 */
function valueOf(code: string): TJsonValue | undefined {
  const name = '/shop/index.ts';
  const host = ts.createCompilerHost({});
  host.getSourceFile = (path) =>
    path === name ? ts.createSourceFile(path, code, ts.ScriptTarget.ES2023, true) : undefined;
  const program = ts.createProgram([name], { noLib: true }, host);
  const last = program.getSourceFile(name)?.statements.at(-1);
  if (last === undefined || !ts.isVariableStatement(last)) {
    throw new Error('The last statement is not a variable.');
  }
  const initializer = last.declarationList.declarations[0]?.initializer;
  if (initializer === undefined) {
    throw new Error('The variable has no value.');
  }
  return evaluate(ts, program.getTypeChecker(), initializer);
}

describe('evaluate', () => {
  it('reads literals, arrays, objects and constants', () => {
    expect(
      valueOf(`const DELAYS = [1, -2, null];
export const LIMITS = { jobs: 10, 'a-b': 'x', delays: DELAYS, open: true } as const;`),
    ).toEqual({ jobs: 10, 'a-b': 'x', delays: [1, -2, null], open: true });
  });

  it('gives a key with no value the value of the constant with its name', () => {
    expect(valueOf(`const retry = [1];\nexport const A = { retry };`)).toEqual({ retry: [1] });
    expect(valueOf(`let retry = 1;\nexport const A = { retry };`)).toBeUndefined();
    expect(valueOf(`export const A = { undefined };`)).toBeUndefined();
  });

  it('reads the members of an enum, also of a "const enum" and with a name in brackets', () => {
    const members = `{ Slow, Fast, Name = 'n', Sum = 1 + 2 }`;
    for (const kind of ['enum', 'const enum']) {
      expect(
        valueOf(
          `${kind} Mode ${members}\nexport const A = [Mode.Fast, Mode['Name'], Mode.Sum, Mode.Slow];`,
        ),
        kind,
      ).toEqual([1, 'n', 3, 0]);
    }
  });

  it('gives no value for a member that only a run gives, and for a property of an object', () => {
    expect(valueOf(`enum Mode { Now = Date.now() }\nexport const A = Mode.Now;`)).toBeUndefined();
    expect(valueOf(`const MODE = { fast: 1 };\nexport const A = MODE.fast;`)).toBeUndefined();
    expect(valueOf(`export const A = [1, Date.now()];`)).toBeUndefined();
  });
});
