/**
 * @fileoverview
 * @summary The lint rules of `tsdocurator lint`: the tsdocurator equivalent of the Javadoc `-Xdoclint`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { REFERENCE_SYNTAX, TAG } from '../../doctree/doctree.const.ts';
import { formatReference, parseReference } from '../../doctree/reference/index.ts';
import { DIAGNOSTIC_SOURCE } from '../../model/linked/linked.const.ts';
import type { IDocModel, IModelDiagnostic } from '../../model/linked/linked.types.ts';
import { MODIFIER, SEVERITY, SYMBOL_KIND } from '../../model/model.const.ts';
import { at, isPublic } from './lint.utils.ts';

/**
 * @summary Runs the lint rules on a linked model.
 *
 * @description
 * The function reads each symbol of the model and returns one diagnostic for each problem
 * in the table of this file, in the order of the symbols. It does not change the model.
 *
 * `tsdocurator lint` prints these diagnostics with the diagnostics of the model, and exits
 * with code 1 when one of them is an error (or a warning, with `--strict`).
 *
 * @example
 * Example 1: Count the missing comments
 * ```ts
 * lintModel(model).filter((problem) => problem.code === 'missing-doc').length;
 * ```
 *
 * @example
 * Example 2: Suggest the Javadoc form of references
 * ```ts
 * lintModel(model).filter((problem) => problem.code === 'reference-syntax').map((problem) => problem.message);
 * ```
 *
 * @param {IDocModel} model The linked model.
 * @returns {IModelDiagnostic[]} The lint problems.
 *
 * @public
 */
export function lintModel(model: IDocModel): IModelDiagnostic[] {
  const problems: IModelDiagnostic[] = [];
  for (const symbol of Object.values(model.symbols)) {
    const parent = symbol.parent === undefined ? undefined : model.symbols[symbol.parent];
    const hidden =
      symbol.modifiers.includes(MODIFIER.PRIVATE) || symbol.modifiers.includes(MODIFIER.PROTECTED);
    const visible = parent === undefined ? isPublic(symbol) : isPublic(parent) && !hidden;
    if (visible && symbol.doc === undefined && symbol.kind !== SYMBOL_KIND.CONSTRUCTOR) {
      problems.push(
        at(
          symbol,
          'missing-doc',
          SEVERITY.WARNING,
          `The public ${symbol.kind} "${symbol.name}" has no doc comment.`,
        ),
      );
    }
    // Each overload is checked with its own comment. One signature uses the symbol comment.
    const signatures = symbol.signatures ?? [];
    for (const signature of signatures) {
      const doc = signature.doc ?? (signatures.length === 1 ? symbol.doc : undefined);
      const params = doc?.blocks.filter((block) => block.canonicalName === TAG.PARAM) ?? [];
      if (params.length === 0) {
        continue;
      }
      const names = new Set(signature.parameters.map((parameter) => parameter.name));
      const patterns = [...names].some((name) => /^[{[]/.test(name));
      const documented = new Set<string>();
      for (const param of params) {
        const name = param.parameter?.name.split('.')[0];
        if (name === undefined) {
          continue;
        }
        documented.add(name);
        if (!names.has(name) && !patterns) {
          problems.push(
            at(
              symbol,
              'unknown-param',
              SEVERITY.WARNING,
              `"${symbol.name}" documents the parameter "${name}", which the signature does not have.`,
            ),
          );
        }
      }
      if (!patterns && symbol.inheritedFrom === undefined) {
        for (const name of names) {
          if (!documented.has(name)) {
            problems.push(
              at(
                symbol,
                'missing-param',
                SEVERITY.WARNING,
                `"${symbol.name}" documents some parameters, but not "${name}".`,
              ),
            );
          }
        }
      }
    }
    for (const link of symbol.links) {
      const parsed = parseReference(link.text).reference;
      if (
        parsed !== undefined &&
        (parsed.syntax === REFERENCE_SYNTAX.TSDOC || parsed.syntax === REFERENCE_SYNTAX.JSDOC)
      ) {
        problems.push({
          source: DIAGNOSTIC_SOURCE.LINT,
          code: 'reference-syntax',
          severity: SEVERITY.INFO,
          message: `"${link.text}" uses the ${parsed.syntax === REFERENCE_SYNTAX.TSDOC ? 'TSDoc' : 'JSDoc'} form. The Javadoc form is "${formatReference(parsed)}".${parsed.overloadIndex === undefined ? '' : ' Name the overload by its parameter types, for example "name(string)".'}`,
          project: symbol.project,
          file: link.file,
          line: link.line,
          column: link.column,
        });
      }
    }
  }
  return problems;
}
