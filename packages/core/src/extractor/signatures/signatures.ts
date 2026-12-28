/**
 * @fileoverview
 * @summary Reads the types, the parameters, the modifiers and the decorators of a declaration.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type TS from 'typescript';

import { MODIFIER } from '../../model/model.const.ts';
import type {
  IDecoratorUsage,
  IHeritage,
  IParameter,
  ISignature,
  ITypeData,
  ITypeParameter,
  ITypeReference,
  ITypeText,
  TModifier,
} from '../../model/model.types.ts';
import { docOf } from '../comments/comments.ts';
import { evaluate } from '../evaluate/index.ts';
import type { IContext } from '../extractor.types.ts';
import { idOf, inProject, locationOf, targetOf } from '../identity/identity.ts';
import { MODIFIER_ORDER } from './signatures.const.ts';
import type { ICleanText } from './signatures.types.ts';

/**
 * @summary Lists the names in a written type node that the checker resolves.
 * @description
 * The names are type references (`Foo<T>`), `extends` and `implements` expressions, and
 * `typeof` queries. The offsets are relative to the start of `root`.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} root The written type node.
 * @returns {ITypeReference[]} The resolved names, in source order.
 */
function referencesOf(context: IContext, root: TS.Node): ITypeReference[] {
  const { ts, checker } = context;
  const file = root.getSourceFile();
  const base = root.getStart(file);
  const found: ITypeReference[] = [];
  const add = (name: TS.Node): void => {
    const target = targetOf(context, checker.getSymbolAtLocation(name));
    if (target !== undefined) {
      found.push({ start: name.getStart(file) - base, end: name.getEnd() - base, ...target });
    }
  };
  const visit = (node: TS.Node): void => {
    if (ts.isTypeReferenceNode(node)) {
      add(node.typeName);
    } else if (ts.isExpressionWithTypeArguments(node)) {
      add(node.expression);
    } else if (ts.isTypeQueryNode(node)) {
      add(node.exprName);
    }
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/**
 * @summary Makes a written type text with its references.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The written type node.
 * @returns {ITypeText} The text, marked as written, with the references when there are any.
 */
export function writtenType(context: IContext, node: TS.Node): ITypeText {
  const { text, placeOf } = withoutComments(context, node);
  const references = referencesOf(context, node).map((reference) => ({
    ...reference,
    start: placeOf(reference.start),
    end: placeOf(reference.end),
  }));
  return {
    text,
    written: true,
    ...(references.length === 0 ? {} : { references }),
  };
}

/**
 * @summary Returns the text of a type without the comments in it.
 * @description
 * The members of an object type have comments. A page shows them with the members, and not in
 * the middle of the type. The comments are between the tokens, so a `//` in a string stays.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The type.
 * @returns {ICleanText} The text, and the function for the places of the references.
 */
function withoutComments(context: IContext, node: TS.Node): ICleanText {
  const file = node.getSourceFile();
  const start = node.getStart(file);
  const text = node.getText(file);
  if (!/\/[/*]/.test(text)) {
    return { text, placeOf: (offset) => offset };
  }
  const gaps: Array<readonly [from: number, to: number, space: string]> = [];
  const visit = (each: TS.Node): void => {
    // A doc comment is a node, and it is also in the gap before the next token.
    if (context.ts.isJSDoc(each)) {
      return;
    }
    const children = each.getChildren(file);
    if (children.length > 0) {
      children.forEach(visit);
      return;
    }
    const from = Math.max(each.getFullStart(), start);
    const to = each.getStart(file);
    const gap = file.text.slice(from, to);
    if (to > from && /\/[/*]/.test(gap)) {
      const line = gap.lastIndexOf('\n');
      gaps.push([
        from - start,
        to - start,
        line < 0 ? ' ' : `\n${/^[ \t]*/.exec(gap.slice(line + 1))?.[0] ?? ''}`,
      ]);
    }
  };
  node.getChildren(file).forEach(visit);
  let clean = '';
  let last = 0;
  for (const [from, to, space] of gaps) {
    clean += text.slice(last, from) + space;
    last = to;
  }
  return {
    text: clean + text.slice(last),
    placeOf: (offset) =>
      gaps.reduce(
        (place, [from, to, space]) => (to <= offset ? place - (to - from) + space.length : place),
        offset,
      ),
  };
}

/**
 * @summary Returns the text of a declaration up to its body, as written.
 * @description
 * The text has the modifiers but not the decorators. For a class, an interface, an enum
 * or a namespace, the text ends before `{`. For a function, it ends before the body. For
 * other declarations, it is the whole declaration with no `;` at the end.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The declaration.
 * @returns {string} The text.
 */
export function headerOf(context: IContext, node: TS.Node): string {
  const { ts } = context;
  const file = node.getSourceFile();
  let start = node.getStart(file);
  const decorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
  const lastDecorator = decorators[decorators.length - 1];
  if (lastDecorator !== undefined) {
    start = lastDecorator.end + (/^\s*/.exec(file.text.slice(lastDecorator.end))?.[0].length ?? 0);
  }
  if (ts.isExportAssignment(node)) {
    return 'default';
  }
  let end = node.end;
  if (ts.isVariableDeclaration(node)) {
    const flags = ts.getCombinedNodeFlags(node);
    const keyword =
      (flags & ts.NodeFlags.Const) !== 0
        ? 'const'
        : (flags & ts.NodeFlags.Let) !== 0
          ? 'let'
          : 'var';
    const typeEnd = node.type?.end ?? node.name.end;
    return `${keyword} ${file.text.slice(node.name.getStart(file), typeEnd)}`;
  }
  if (ts.isPropertyAssignment(node)) {
    end = node.name.end;
  } else if (
    (ts.isPropertyDeclaration(node) || ts.isParameter(node)) &&
    node.initializer !== undefined
  ) {
    end = node.initializer.pos;
  } else if (
    ts.isClassLike(node) ||
    ts.isInterfaceDeclaration(node) ||
    ts.isEnumDeclaration(node)
  ) {
    end = node.members.pos - 1;
  } else if (ts.isModuleDeclaration(node) && node.body !== undefined) {
    end = node.body.getStart(file);
  } else if (ts.isFunctionLike(node) && 'body' in node && node.body !== undefined) {
    end = (node.body as TS.Node).getStart(file);
  }
  return file.text
    .slice(start, end)
    .replace(/[\s;{=]+$/, '')
    .replace(/^export\s+(?:default\s+)?/, '');
}

/**
 * @summary Writes a type with the checker.
 * @param {IContext} context The extraction state.
 * @param {TS.Type} type The type.
 * @param {TS.Node} [enclosing] The node whose scope names the type.
 * @returns {ITypeText} The type, marked as not written.
 */
export function inferred(context: IContext, type: TS.Type, enclosing?: TS.Node): ITypeText {
  const { ts, checker } = context;
  const flags =
    ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;
  return { text: checker.typeToString(type, enclosing, flags), written: false };
}

/**
 * @summary Returns the type of a declaration as written, else as the checker infers it.
 * @description A JSDoc type in a JavaScript file counts as written.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The declaration.
 * @param {TS.TypeNode | undefined} typeNode The type annotation, when there is one.
 * @returns {ITypeText} The type.
 */
export function typeOf(
  context: IContext,
  node: TS.Node,
  typeNode: TS.TypeNode | undefined,
): ITypeText {
  const { ts, checker } = context;
  const javascript = /\.[cm]?jsx?$/.test(node.getSourceFile().fileName);
  const written = typeNode ?? (javascript ? ts.getJSDocType(node) : undefined);
  if (written !== undefined) {
    return writtenType(context, written);
  }
  return inferred(context, checker.getTypeAtLocation(node), node);
}

/**
 * @summary Reads the type parameters of a declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The declaration.
 * @returns {ITypeParameter[]} The type parameters, also from a JSDoc `@template`.
 */
export function typeParametersOf(context: IContext, node: TS.Node): ITypeParameter[] {
  const { ts } = context;
  const parameters = ts.getEffectiveTypeParameterDeclarations(
    node as TS.DeclarationWithTypeParameters,
  );
  return parameters.map((parameter) => ({
    name: parameter.name.text,
    ...(parameter.constraint === undefined ? {} : { constraint: parameter.constraint.getText() }),
    ...(parameter.default === undefined ? {} : { default: parameter.default.getText() }),
  }));
}

/**
 * @summary Reads the decorators of a node.
 * @param {IContext} context The extraction state.
 * @param {TS.Node} node The decorated node.
 * @returns {IDecoratorUsage[]} One entry for each decorator, in source order.
 */
export function decoratorsOf(context: IContext, node: TS.Node): IDecoratorUsage[] {
  const { ts, checker } = context;
  const decorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
  return decorators.map((decorator) => {
    const expression = decorator.expression;
    const callee = ts.isCallExpression(expression) ? expression.expression : expression;
    const args = ts.isCallExpression(expression) ? expression.arguments : [];
    let symbol = checker.getSymbolAtLocation(callee);
    if (symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0) {
      symbol = checker.getAliasedSymbol(symbol);
    }
    const declaration = symbol?.declarations?.[0];
    const target =
      declaration !== undefined && inProject(context, declaration.getSourceFile())
        ? idOf(context, declaration)
        : undefined;
    return {
      name: callee.getText(),
      ...(target === undefined ? {} : { target }),
      arguments: args.map((argument) => {
        const value = evaluate(ts, checker, argument);
        return { text: argument.getText(), ...(value === undefined ? {} : { value }) };
      }),
    };
  });
}

/**
 * @summary Reads the modifiers of a declaration.
 * @param {IContext} context The extraction state.
 * @param {TS.Declaration} declaration The declaration.
 * @param {boolean} exported `true` when the module or the namespace exports the symbol.
 * @param {readonly TModifier[]} [extra=[]] More modifiers, such as `readonly` for a getter with no setter.
 * @returns {TModifier[]} The modifiers, in the order of the {@linkcode TModifier} type.
 */
export function modifiersOf(
  context: IContext,
  declaration: TS.Declaration,
  exported: boolean,
  extra: readonly TModifier[] = [],
): TModifier[] {
  const { ts } = context;
  const flags = ts.getCombinedModifierFlags(declaration);
  const found = new Set<TModifier>(extra);
  const name = ts.getNameOfDeclaration(declaration);
  if (
    (flags & ts.ModifierFlags.Private) !== 0 ||
    (name !== undefined && ts.isPrivateIdentifier(name))
  ) {
    found.add(MODIFIER.PRIVATE);
  }
  if ((flags & ts.ModifierFlags.Protected) !== 0) {
    found.add(MODIFIER.PROTECTED);
  }
  if ((flags & ts.ModifierFlags.Public) !== 0) {
    found.add(MODIFIER.PUBLIC);
  }
  if ((flags & ts.ModifierFlags.Static) !== 0) {
    found.add(MODIFIER.STATIC);
  }
  if ((flags & ts.ModifierFlags.Readonly) !== 0) {
    found.add(MODIFIER.READONLY);
  }
  if ((flags & ts.ModifierFlags.Abstract) !== 0) {
    found.add(MODIFIER.ABSTRACT);
  }
  if ((flags & ts.ModifierFlags.Async) !== 0) {
    found.add(MODIFIER.ASYNC);
  }
  if (exported) {
    found.add(MODIFIER.EXPORTED);
  }
  return MODIFIER_ORDER.filter((modifier) => found.has(modifier));
}

/**
 * @summary Reads one signature of a function, a method, a constructor or a call signature.
 * @param {IContext} context The extraction state.
 * @param {TS.SignatureDeclaration} declaration The declaration.
 * @param {boolean} withDoc Keep the doc comment of this declaration (for overloads).
 * @returns {ISignature} The signature.
 */
export function signatureOf(
  context: IContext,
  declaration: TS.SignatureDeclaration,
  withDoc: boolean,
): ISignature {
  const { ts, checker } = context;
  const parameters: IParameter[] = declaration.parameters.map((parameter) => ({
    name: parameter.name.getText(),
    type: typeOf(context, parameter, parameter.type),
    optional: checker.isOptionalParameter(parameter),
    rest: parameter.dotDotDotToken !== undefined,
    ...(parameter.initializer === undefined
      ? {}
      : { defaultValue: parameter.initializer.getText() }),
    decorators: decoratorsOf(context, parameter),
  }));
  let returnType: ITypeText | undefined;
  if (
    !ts.isConstructorDeclaration(declaration) &&
    !ts.isConstructSignatureDeclaration(declaration)
  ) {
    const javascript = /\.[cm]?jsx?$/.test(declaration.getSourceFile().fileName);
    const written =
      declaration.type ?? (javascript ? ts.getJSDocReturnType(declaration) : undefined);
    if (written !== undefined) {
      returnType = writtenType(context, written);
    } else {
      const signature = checker.getSignatureFromDeclaration(declaration);
      if (signature !== undefined) {
        returnType = inferred(context, checker.getReturnTypeOfSignature(signature), declaration);
      }
    }
  }
  const doc = withDoc ? docOf(context, declaration) : undefined;
  return {
    typeParameters: typeParametersOf(context, declaration),
    parameters,
    ...(returnType === undefined ? {} : { returnType }),
    ...(doc === undefined ? {} : { doc }),
    text: headerOf(context, declaration),
    source: locationOf(context, declaration),
  };
}

/**
 * @summary Reads the signatures of a group of declarations of one function or method.
 * @description
 * With overloads, the declarations with no body are the signatures, and the
 * implementation is not shown. Each overload keeps its own doc comment.
 * @param {IContext} context The extraction state.
 * @param {readonly TS.SignatureDeclaration[]} declarations The declarations.
 * @returns {ISignature[]} The signatures.
 */
export function signaturesOf(
  context: IContext,
  declarations: readonly TS.SignatureDeclaration[],
): ISignature[] {
  const overloads = declarations.filter(
    (declaration) => !('body' in declaration) || declaration.body === undefined,
  );
  const shown = declarations.length > 1 && overloads.length > 0 ? overloads : declarations;
  return shown.map((declaration) => signatureOf(context, declaration, shown.length > 1));
}

/**
 * @summary Tells if an expression is a simple value to show: a literal or a negative number.
 * @param {IContext} context The extraction state.
 * @param {TS.Expression} expression The expression.
 * @returns {boolean} `true` for a string, number, boolean, `null` or plain template literal.
 */
export function isSimpleValue(context: IContext, expression: TS.Expression): boolean {
  const { ts } = context;
  return (
    ts.isStringLiteral(expression) ||
    ts.isNumericLiteral(expression) ||
    ts.isNoSubstitutionTemplateLiteral(expression) ||
    expression.kind === ts.SyntaxKind.TrueKeyword ||
    expression.kind === ts.SyntaxKind.FalseKeyword ||
    expression.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isPrefixUnaryExpression(expression) && ts.isNumericLiteral(expression.operand))
  );
}

/**
 * @summary Reads the `extends` and `implements` clauses of a class or an interface.
 * @param {IContext} context The extraction state.
 * @param {TS.ClassLikeDeclaration | TS.InterfaceDeclaration} node The declaration.
 * @returns {Pick<ITypeData, 'heritage'>} An object with the clauses, or an empty object when there are none.
 */
export function heritageOf(
  context: IContext,
  node: TS.ClassLikeDeclaration | TS.InterfaceDeclaration,
): Pick<ITypeData, 'heritage'> {
  const { ts } = context;
  const clauses = node.heritageClauses ?? [];
  const texts = (token: TS.SyntaxKind): ITypeText[] =>
    clauses
      .filter((clause) => clause.token === token)
      .flatMap((clause) => clause.types.map((type) => writtenType(context, type)));
  const extendsTypes = texts(ts.SyntaxKind.ExtendsKeyword);
  const implementsTypes = texts(ts.SyntaxKind.ImplementsKeyword);
  const heritage: IHeritage = { extends: extendsTypes, implements: implementsTypes };
  return extendsTypes.length === 0 && implementsTypes.length === 0 ? {} : { heritage };
}
