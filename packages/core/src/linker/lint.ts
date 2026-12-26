/**
 * @fileoverview
 * @summary The lint rules of `tsdocurator lint`: the tsdocurator equivalent of the Javadoc `-Xdoclint`.
 * @description
 * {@linkcode lintModel} reads a linked {@linkcode IDocModel} and reports these problems:
 *
 * | Code               | Severity | Problem                                                                 |
 * | ------------------ | -------- | ----------------------------------------------------------------------- |
 * | `missing-doc`      | warning  | A public symbol or a public member has no doc comment and inherits none  |
 * | `unknown-param`    | warning  | A `@param` names no parameter of the signatures                          |
 * | `missing-param`    | warning  | A comment documents some parameters but not all                          |
 * | `reference-syntax` | info     | A reference uses the TSDoc or JSDoc form: the Javadoc form is suggested  |
 *
 * A public symbol is one whose page is an entry point (`entry` or `namespace`). A public
 * member is a member of a public symbol that is not `private` or `protected`.
 *
 * The link problems (`unresolved-link`, `ambiguous-link`) and the comment parser problems
 * come from the linker and the parser, so the CLI shows them with these.
 *
 * @example
 * Lint a model
 * ```ts
 * for (const problem of lintModel(model)) console.log(problem.file, problem.line, problem.message);
 * ```
 * @author MathAid
 */

import { formatReference, parseReference } from '../doctree/reference.ts';
import type { IDocModel, IDocSymbol, IModelDiagnostic } from '../model/linked.ts';

/**
 * @summary Tells if a symbol is public: its page is an entry point.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {boolean} `true` for a symbol on an entry point page.
 */
function isPublic(symbol: IDocSymbol): boolean {
  return symbol.page.reason === 'entry' || symbol.page.reason === 'namespace';
}

/**
 * @summary Makes a lint diagnostic at the place of a symbol.
 * @param {IDocSymbol} symbol The symbol.
 * @param {string} code The code.
 * @param {IModelDiagnostic['severity']} severity The severity.
 * @param {string} message The text for the user.
 * @returns {IModelDiagnostic} The diagnostic.
 */
function at(
  symbol: IDocSymbol,
  code: string,
  severity: IModelDiagnostic['severity'],
  message: string,
): IModelDiagnostic {
  return {
    source: 'lint',
    code,
    severity,
    message,
    project: symbol.project,
    file: symbol.source.file,
    line: symbol.source.line,
    column: symbol.source.column,
  };
}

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
    const hidden = symbol.modifiers.includes('private') || symbol.modifiers.includes('protected');
    const visible = parent === undefined ? isPublic(symbol) : isPublic(parent) && !hidden;
    if (visible && symbol.doc === undefined && symbol.kind !== 'constructor') {
      problems.push(
        at(
          symbol,
          'missing-doc',
          'warning',
          `The public ${symbol.kind} "${symbol.name}" has no doc comment.`,
        ),
      );
    }
    // Each overload is checked with its own comment. One signature uses the symbol comment.
    const signatures = symbol.signatures ?? [];
    for (const signature of signatures) {
      const doc = signature.doc ?? (signatures.length === 1 ? symbol.doc : undefined);
      const params = doc?.blocks.filter((block) => block.canonicalName === 'param') ?? [];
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
              'warning',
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
                'warning',
                `"${symbol.name}" documents some parameters, but not "${name}".`,
              ),
            );
          }
        }
      }
    }
    for (const link of symbol.links) {
      const parsed = parseReference(link.text).reference;
      if (parsed !== undefined && (parsed.syntax === 'tsdoc' || parsed.syntax === 'jsdoc')) {
        problems.push({
          source: 'lint',
          code: 'reference-syntax',
          severity: 'info',
          message: `"${link.text}" uses the ${parsed.syntax === 'tsdoc' ? 'TSDoc' : 'JSDoc'} form. The Javadoc form is "${formatReference(parsed)}".${parsed.overloadIndex === undefined ? '' : ' Name the overload by its parameter types, for example "name(string)".'}`,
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
