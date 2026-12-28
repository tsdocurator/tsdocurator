/**
 * @fileoverview
 * @summary Gives each declaration its id, its name and its place.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type TS from 'typescript';

import type { ISourceLocation, TSymbolId } from '../../model/model.types.ts';
import type { ICheckerTarget, IContext } from '../extractor.types.ts';

/**
 * @summary Turns a file name into a path relative to the project, with `/` separators.
 * @param {IContext} context The extraction state.
 * @param {string} fileName The file name from the program.
 * @returns {string} The relative path.
 */
export function relative(context: IContext, fileName: string): string {
  const normal = fileName.replace(/\\/g, '/');
  return normal.startsWith(context.root) ? normal.slice(context.root.length) : normal;
}

/**
 * @summary Tells if a source file belongs to the project and is not a declaration file.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The file.
 * @returns {boolean} `true` for a source file in the folder of the project.
 */
export function inProject(context: IContext, file: TS.SourceFile): boolean {
  const name = file.fileName.replace(/\\/g, '/');
  return (
    !file.isDeclarationFile &&
    name.startsWith(context.root) &&
    !name.slice(context.root.length).split('/').includes('node_modules')
  );
}

/**
 * @summary Returns the place of a node in its file.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The node.
 * @returns {ISourceLocation} The file, line and column.
 */
export function locationOf(context: IContext, node: TS.Node): ISourceLocation {
  const file = node.getSourceFile();
  const { line, character } = file.getLineAndCharacterOfPosition(node.getStart(file));
  return { file: relative(context, file.fileName), line: line + 1, column: character + 1 };
}

/**
 * @summary Returns the name of a declaration as the model writes it.
 * @description
 * An identifier or a `#private` name is kept as written. A string name that is not an
 * identifier is quoted. A computed name keeps its brackets. A declaration with no name,
 * such as `export default function () {}`, is `default`.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The declaration.
 * @returns {string} The name.
 */
export function nameOf(context: IContext, declaration: TS.Declaration): string {
  const { ts } = context;
  if (ts.isConstructorDeclaration(declaration)) {
    return 'constructor';
  }
  const name = ts.getNameOfDeclaration(declaration);
  if (name === undefined) {
    return 'default';
  }
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) {
    return name.text;
  }
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name.text)
      ? name.text
      : JSON.stringify(name.text);
  }
  return name.getText();
}

/**
 * @summary Tells if a class member is static.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The member.
 * @returns {boolean} `true` for a static member.
 */
export function isStatic(context: IContext, declaration: TS.Declaration): boolean {
  return (context.ts.getCombinedModifierFlags(declaration) & context.ts.ModifierFlags.Static) !== 0;
}

/**
 * @summary Returns the id of a declaration: its file, the names of its parents and its name.
 * @description
 * Instance members follow `#`. Static members, namespace members, enum members and the keys of a
 * constant object follow `.`. A parameter property belongs to its class.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The declaration.
 * @returns {TSymbolId} The id.
 */
export function idOf(context: IContext, declaration: TS.Declaration): TSymbolId {
  const { ts } = context;
  const name = nameOf(context, declaration);
  const parent = declaration.parent;
  // A variable sits in a declaration list, in a statement, in the block of its namespace.
  const container = ts.isVariableDeclaration(declaration) ? parent.parent.parent : parent;
  if (ts.isParameter(declaration) && ts.isConstructorDeclaration(parent)) {
    return `${idOf(context, parent.parent)}#${name}`;
  }
  if (ts.isEnumMember(declaration) && ts.isEnumDeclaration(parent)) {
    return `${idOf(context, parent)}.${name}`;
  }
  if (ts.isClassLike(parent) || ts.isInterfaceDeclaration(parent)) {
    return `${idOf(context, parent)}${isStatic(context, declaration) ? '.' : '#'}${name}`;
  }
  const owner = ts.isTypeLiteralNode(parent) ? literalOwner(context, parent) : undefined;
  if (owner !== undefined) {
    return `${idOf(context, owner)}#${name}`;
  }
  const holder = ts.isObjectLiteralExpression(parent) ? objectOwner(context, parent) : undefined;
  if (holder !== undefined) {
    return `${idOf(context, holder)}.${name}`;
  }
  if (ts.isModuleBlock(container)) {
    return `${idOf(context, container.parent)}.${name}`;
  }
  return `${relative(context, declaration.getSourceFile().fileName)}:${name}`;
}

/**
 * @summary Finds the declaration whose type is an object type: `commands: { … }` or `type Options = { … }`.
 * @description
 * Parentheses and `Readonly<…>` do not change the members, so the function looks through them.
 * The object type of a parameter, or one in a union or an array, has no such declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.TypeLiteralNode} literal The object type.
 * @returns {TS.Declaration | undefined} A property, a parameter property or a type alias, or `undefined`.
 */
function literalOwner(context: IContext, literal: TS.TypeLiteralNode): TS.Declaration | undefined {
  const { ts } = context;
  let node: TS.Node = literal.parent;
  while (ts.isParenthesizedTypeNode(node) || isReadonlyType(context, node)) {
    node = node.parent;
  }
  return ts.isTypeAliasDeclaration(node) ||
    ts.isPropertySignature(node) ||
    ts.isPropertyDeclaration(node) ||
    (ts.isParameter(node) && ts.isConstructorDeclaration(node.parent))
    ? node
    : undefined;
}

/**
 * @summary Finds the declaration whose value is an object: `const LIMITS = { … }`, a key of such an object, or `export default { … }`.
 * @param {IContext} context The extraction state.
 * @param {TS.ObjectLiteralExpression} literal The object.
 * @returns {TS.Declaration | undefined} The declaration, or `undefined` for an object in another place, such as an argument.
 */
function objectOwner(
  context: IContext,
  literal: TS.ObjectLiteralExpression,
): TS.Declaration | undefined {
  const { ts } = context;
  let node: TS.Node = literal.parent;
  while (ts.isExpression(node) && valueOf(context, node) === literal) {
    node = node.parent;
  }
  return ts.isVariableDeclaration(node) ||
    ts.isPropertyAssignment(node) ||
    ts.isExportAssignment(node)
    ? node
    : undefined;
}

/**
 * @summary Returns the expression that gives a value, without the parts around it that do not change its keys.
 * @description
 * These parts are parentheses, `as`, `satisfies` and `Object.freeze(…)`.
 * @param {IContext} context The extraction state.
 * @param {TS.Expression} expression The expression.
 * @returns {TS.Expression} The inner expression.
 */
export function valueOf(context: IContext, expression: TS.Expression): TS.Expression {
  const { ts } = context;
  let value = expression;
  while (true) {
    if (
      ts.isParenthesizedExpression(value) ||
      ts.isAsExpression(value) ||
      ts.isSatisfiesExpression(value)
    ) {
      value = value.expression;
      continue;
    }
    const [only] = ts.isCallExpression(value) ? value.arguments : [];
    if (
      only === undefined ||
      !ts.isCallExpression(value) ||
      value.expression.getText() !== 'Object.freeze'
    ) {
      return value;
    }
    value = only;
  }
}

/**
 * @summary Tells if a type is `Readonly<…>`.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The type.
 * @returns {boolean} `true` for `Readonly` with one type argument.
 */
function isReadonlyType(context: IContext, node: TS.Node): node is TS.TypeReferenceNode {
  return (
    context.ts.isTypeReferenceNode(node) &&
    node.typeName.getText() === 'Readonly' &&
    node.typeArguments?.length === 1
  );
}

/**
 * @summary Returns the members of an object type that is the type of a declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.TypeNode | undefined} type The written type of the declaration.
 * @returns {readonly TS.TypeElement[]} The members, or an empty list for another type.
 */
export function literalMembers(
  context: IContext,
  type: TS.TypeNode | undefined,
): readonly TS.TypeElement[] {
  const { ts } = context;
  let node = type;
  while (node !== undefined) {
    if (ts.isTypeLiteralNode(node)) {
      return node.members;
    }
    node = ts.isParenthesizedTypeNode(node)
      ? node.type
      : isReadonlyType(context, node)
        ? node.typeArguments?.[0]
        : undefined;
  }
  return [];
}

/**
 * @summary Resolves a declaration to a project symbol id or an outside package path.
 * @description Parameters and type parameters are not symbols of the model, so they give nothing.
 * @param {IContext} context The extraction state.
 * @param {TS.Symbol | undefined} symbol The symbol that the checker found.
 * @returns {ICheckerTarget | undefined} The target, or `undefined`.
 */
export function targetOf(
  context: IContext,
  symbol: TS.Symbol | undefined,
): ICheckerTarget | undefined {
  const { ts } = context;
  if (symbol === undefined) {
    return undefined;
  }
  const declaration = resolveAlias(context, symbol).declarations?.[0];
  if (
    declaration === undefined ||
    ts.isSourceFile(declaration) ||
    ts.isTypeParameterDeclaration(declaration) ||
    (ts.isParameter(declaration) && !ts.isConstructorDeclaration(declaration.parent))
  ) {
    return undefined;
  }
  if (inProject(context, declaration.getSourceFile())) {
    return { target: idOf(context, declaration) };
  }
  const external = externalOf(context, declaration);
  // A declaration outside node_modules is in another project of the workspace, such as a
  // package that a development condition resolves to its source.
  return declaration.getSourceFile().fileName.includes('/node_modules/')
    ? { external }
    : { external, foreign: idOf(context, declaration) };
}

/**
 * @summary Follows an import or export alias to the symbol it names.
 * @param {IContext} context The extraction state.
 * @param {TS.Symbol} symbol The symbol.
 * @returns {TS.Symbol} The aliased symbol, or `symbol` when it is not an alias.
 */
export function resolveAlias(context: IContext, symbol: TS.Symbol): TS.Symbol {
  return (symbol.flags & context.ts.SymbolFlags.Alias) !== 0
    ? context.checker.getAliasedSymbol(symbol)
    : symbol;
}

/**
 * @summary Describes where a declaration outside the project comes from.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration | undefined} declaration The declaration.
 * @returns {string} The package path after `node_modules/`, or the path relative to the project.
 */
export function externalOf(context: IContext, declaration: TS.Declaration | undefined): string {
  if (declaration === undefined) {
    return 'unknown';
  }
  const name = declaration.getSourceFile().fileName.replace(/\\/g, '/');
  const index = name.lastIndexOf('/node_modules/');
  if (index >= 0) {
    return name.slice(index + '/node_modules/'.length);
  }
  const from = context.root.split('/').filter(Boolean);
  const to = name.split('/').filter(Boolean);
  let shared = 0;
  while (shared < from.length && shared < to.length && from[shared] === to[shared]) {
    shared += 1;
  }
  return [...from.slice(shared).map(() => '..'), ...to.slice(shared)].join('/');
}
