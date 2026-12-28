/**
 * @fileoverview
 * @summary Writes the signatures of a symbol as HTML, with links on the type names.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  SYMBOL_KIND,
  type IDocSymbol,
  type ILinkTarget,
  type ISignature,
  type ITypeParameter,
} from '@tsdocurator/core/model';

import { escapeHtml } from '../html/index.ts';
import { typeHtml } from '../render-doc/index.ts';
import { SHOWN_MODIFIERS } from './signature.const.ts';

/**
 * @summary Writes a list of type parameters, such as `<T extends object = {}>`.
 * @param {readonly ITypeParameter[] | undefined} parameters The type parameters.
 * @returns {string} The HTML, or `''` when there are none.
 */
function typeParametersHtml(parameters: readonly ITypeParameter[] | undefined): string {
  if (parameters === undefined || parameters.length === 0) {
    return '';
  }
  const items = parameters.map(
    (parameter) =>
      `${escapeHtml(parameter.name)}${parameter.constraint === undefined ? '' : ` extends ${escapeHtml(parameter.constraint)}`}${parameter.default === undefined ? '' : ` = ${escapeHtml(parameter.default)}`}`,
  );
  return `&lt;${items.join(', ')}&gt;`;
}

/**
 * @summary Writes the modifier keywords of a symbol, with a space after them.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The HTML, or `''`.
 */
function modifiersHtml(symbol: IDocSymbol): string {
  const shown = SHOWN_MODIFIERS.filter((modifier) => symbol.modifiers.includes(modifier as never));
  return shown.map((modifier) => `<span class="tdc-keyword">${modifier}</span> `).join('');
}

/**
 * @summary Writes one call signature.
 * @param {IDocSymbol} symbol The symbol of the signature.
 * @param {ISignature} signature The signature.
 * @param {(target: ILinkTarget) => string | undefined} href Returns the URL of a target.
 * @returns {string} The HTML.
 */
function callHtml(
  symbol: IDocSymbol,
  signature: ISignature,
  href: (target: ILinkTarget) => string | undefined,
): string {
  const parameters = signature.parameters
    .map(
      (parameter) =>
        `${parameter.rest ? '...' : ''}<span class="tdc-param">${escapeHtml(parameter.name)}</span>${parameter.optional && parameter.defaultValue === undefined ? '?' : ''}: ${typeHtml(parameter.type, href)}${parameter.defaultValue === undefined ? '' : ` = ${escapeHtml(parameter.defaultValue)}`}`,
    )
    .join(', ');
  const returns =
    signature.returnType === undefined ? '' : `: ${typeHtml(signature.returnType, href)}`;
  const keyword =
    symbol.parent === undefined && symbol.kind !== SYMBOL_KIND.CONSTRUCTOR
      ? `<span class="tdc-keyword">function${symbol.kind === SYMBOL_KIND.GENERATOR ? '*' : ''}</span> `
      : symbol.kind === SYMBOL_KIND.GENERATOR
        ? '*'
        : '';
  const name = symbol.kind === SYMBOL_KIND.CONSTRUCTOR ? 'constructor' : symbol.name;
  return `${modifiersHtml(symbol)}${keyword}<span class="tdc-name">${escapeHtml(name)}</span>${typeParametersHtml(signature.typeParameters)}(${parameters})${returns}`;
}

/**
 * @summary Writes the signatures of a symbol, one HTML string for each.
 *
 * @description
 * The function picks the form of the table in `index.ts` by the kind of the symbol. A
 * function with overloads gives one string for each overload. The strings have no element
 * around them, so the caller puts each one in a `<pre><code>` block.
 *
 * @example
 * Example 1: A class
 * ```ts
 * signaturesHtml(queue, href); // ['class PriorityQueue&lt;T&gt; implements <a ...>ICollection</a>&lt;T&gt;']
 * ```
 *
 * @example
 * Example 2: A function with two overloads
 * ```ts
 * signaturesHtml(capitalize, href).length; // 2
 * ```
 *
 * @param {IDocSymbol} symbol The symbol.
 * @param {(target: ILinkTarget) => string | undefined} href Returns the URL of a target.
 * @returns {string[]} The signatures.
 *
 * @public
 */
export function signaturesHtml(
  symbol: IDocSymbol,
  href: (target: ILinkTarget) => string | undefined,
): string[] {
  const name = `<span class="tdc-name">${escapeHtml(symbol.name)}</span>`;
  switch (symbol.kind) {
    case SYMBOL_KIND.FUNCTION:
    case SYMBOL_KIND.METHOD:
    case SYMBOL_KIND.GENERATOR:
    case SYMBOL_KIND.DECORATOR:
    case SYMBOL_KIND.CONSTRUCTOR:
      return (symbol.signatures ?? []).map((signature) => callHtml(symbol, signature, href));
    case SYMBOL_KIND.CLASS:
    case SYMBOL_KIND.INTERFACE: {
      const keyword = symbol.kind === SYMBOL_KIND.CLASS ? 'class' : 'interface';
      const extendsHtml = (symbol.heritage?.extends ?? [])
        .map((type) => typeHtml(type, href))
        .join(', ');
      const implementsHtml = (symbol.heritage?.implements ?? [])
        .map((type) => typeHtml(type, href))
        .join(', ');
      return [
        `${modifiersHtml(symbol)}<span class="tdc-keyword">${keyword}</span> ${name}${typeParametersHtml(symbol.typeParameters)}${extendsHtml === '' ? '' : ` <span class="tdc-keyword">extends</span> ${extendsHtml}`}${implementsHtml === '' ? '' : ` <span class="tdc-keyword">implements</span> ${implementsHtml}`}`,
      ];
    }
    case SYMBOL_KIND.ENUM:
    case SYMBOL_KIND.NAMESPACE:
      return [`<span class="tdc-keyword">${symbol.kind}</span> ${name}`];
    case SYMBOL_KIND.ENUM_MEMBER:
      return [`${name}${symbol.value === undefined ? '' : ` = ${escapeHtml(symbol.value)}`}`];
    default: {
      if (symbol.type === undefined) {
        return [name];
      }
      const alias =
        symbol.kind === SYMBOL_KIND.TYPE_ALIAS ||
        symbol.kind === SYMBOL_KIND.UNION ||
        symbol.text.startsWith('type ');
      if (alias) {
        return [
          `<span class="tdc-keyword">type</span> ${name}${typeParametersHtml(symbol.typeParameters)} = ${typeHtml(symbol.type, href)}`,
        ];
      }
      const keyword = /^(const|let|var)\b/.exec(symbol.text)?.[1];
      const value = symbol.value === undefined ? '' : ` = ${escapeHtml(symbol.value)}`;
      return [
        `${keyword === undefined ? modifiersHtml(symbol) : `<span class="tdc-keyword">${keyword}</span> `}${name}: ${typeHtml(symbol.type, href)}${value}`,
      ];
    }
  }
}
