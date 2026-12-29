/**
 * @fileoverview
 * @summary The extractor: reads the symbols of one TypeScript program with its type checker.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type TS from 'typescript';

import { TAG } from '../../doctree/doctree.const.ts';
import type { IDocComment } from '../../doctree/doctree.types.ts';
import { MODIFIER, SYMBOL_KIND } from '../../model/model.const.ts';
import type {
  IExportEntry,
  IModuleExtraction,
  IReexport,
  ITypeData,
  ITypeText,
  TModifier,
  TSymbolId,
  TSymbolKind,
} from '../../model/model.types.ts';
import {
  docOf,
  linksOf,
  namedTagDoc,
  overloadedDocOf,
  overviewOf,
  parameterDocOf,
  parseComment,
} from '../comments/comments.ts';
import type { IContext } from '../extractor.types.ts';
import {
  externalOf,
  idOf,
  inProject,
  isStatic,
  literalMembers,
  locationOf,
  nameOf,
  relative,
  resolveAlias,
  valueOf,
} from '../identity/identity.ts';
import {
  decoratorsOf,
  headerOf,
  heritageOf,
  inferred,
  isSimpleValue,
  modifiersOf,
  signatureOf,
  signaturesOf,
  typeOf,
  typeParametersOf,
  writtenType,
} from '../signatures/signatures.ts';
import type { IExtractOptions, TProgramContents } from './extract.types.ts';

/**
 * @summary The parts of a symbol that the caller of {@linkcode addSymbol} gives.
 */
interface ISymbolParts {
  /** The name. */
  readonly name: string;
  /** The kind. */
  readonly kind: TSymbolKind;
  /** The modifiers. */
  readonly modifiers: readonly TModifier[];
  /** The id of the parent symbol. */
  readonly parent: TSymbolId | undefined;
  /** The declaration whose text, place, doc and decorators the symbol gets. */
  readonly declaration: TS.Node;
  /** The other members of {@linkcode ITypeData}, such as `signatures` or `type`. */
  readonly extra: Partial<ITypeData>;
}

/**
 * @summary Adds a symbol to the extraction state.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} id The id of the symbol.
 * @param {ISymbolParts} parts The parts of the symbol.
 * @returns {TSymbolId} The id.
 */
function addSymbol(context: IContext, id: TSymbolId, parts: ISymbolParts): TSymbolId {
  const doc = parts.extra.doc ?? docOf(context, parts.declaration);
  const symbol: ITypeData = {
    id,
    name: parts.name,
    kind: parts.kind,
    modifiers: parts.modifiers,
    ...(parts.parent === undefined ? {} : { parent: parts.parent }),
    decorators: decoratorsOf(context, parts.declaration),
    text: headerOf(context, parts.declaration),
    source: locationOf(context, parts.declaration),
    ...parts.extra,
    ...(doc === undefined ? {} : { doc }),
    links: linksOf(context, parts.declaration.getSourceFile(), [
      doc,
      ...(parts.extra.signatures ?? []).map((signature) => signature.doc),
    ]),
  };
  context.symbols.set(id, symbol);
  return id;
}

/**
 * @summary Reads the members of a class, an interface or an object type literal.
 * @description
 * Members with the same name and the same `static` flag are one symbol. Examples are the overloads
 * of a method, and the `get` and `set` of an accessor. Parameter properties of the constructor
 * become fields. A field whose type is an object type, such as `commands: { … }`, has the members
 * of that type. The function skips index signatures, static blocks and semicolons.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} parentId The id of the class, the interface or the type alias.
 * @param {readonly TS.Node[]} members The member nodes, in source order.
 * @returns {TSymbolId[]} The ids of the members, in source order.
 */
function readMembers(
  context: IContext,
  parentId: TSymbolId,
  members: readonly TS.Node[],
): TSymbolId[] {
  const { ts, checker } = context;
  const groups = new Map<string, TS.Declaration[]>();
  for (const member of members) {
    if (
      ts.isIndexSignatureDeclaration(member) ||
      ts.isClassStaticBlockDeclaration(member) ||
      ts.isSemicolonClassElement(member) ||
      ts.isCallSignatureDeclaration(member) ||
      ts.isConstructSignatureDeclaration(member)
    ) {
      continue;
    }
    const declaration = member as TS.Declaration;
    const key = `${isStatic(context, declaration) ? '.' : '#'}${nameOf(context, declaration)}`;
    groups.set(key, [...(groups.get(key) ?? []), declaration]);
    if (ts.isConstructorDeclaration(member)) {
      for (const parameter of member.parameters) {
        if (
          (ts.getCombinedModifierFlags(parameter) & ts.ModifierFlags.ParameterPropertyModifier) !==
          0
        ) {
          groups.set(`#${parameter.name.getText()}`, [parameter]);
        }
      }
    }
  }
  const ids: TSymbolId[] = [];
  for (const declarations of groups.values()) {
    const first = declarations[0] as TS.Declaration;
    const id = idOf(context, first);
    const name = nameOf(context, first);
    if (ts.isConstructorDeclaration(first)) {
      const doc = overloadedDocOf(context, declarations);
      ids.push(
        addSymbol(context, id, {
          name,
          kind: SYMBOL_KIND.CONSTRUCTOR,
          modifiers: modifiersOf(context, first, false),
          parent: parentId,
          declaration: first,
          extra: {
            signatures: signaturesOf(context, declarations as TS.ConstructorDeclaration[]),
            ...(doc === undefined ? {} : { doc }),
          },
        }),
      );
    } else if (ts.isMethodDeclaration(first) || ts.isMethodSignature(first)) {
      const generator = ts.isMethodDeclaration(first) && first.asteriskToken !== undefined;
      const doc = overloadedDocOf(context, declarations);
      ids.push(
        addSymbol(context, id, {
          name,
          kind: generator ? SYMBOL_KIND.GENERATOR : SYMBOL_KIND.METHOD,
          modifiers: modifiersOf(context, first, false),
          parent: parentId,
          declaration: first,
          extra: {
            signatures: signaturesOf(context, declarations as TS.SignatureDeclaration[]),
            ...(doc === undefined ? {} : { doc }),
          },
        }),
      );
    } else if (ts.isGetAccessorDeclaration(first) || ts.isSetAccessorDeclaration(first)) {
      const getter = declarations.find((declaration) =>
        ts.isGetAccessorDeclaration(declaration),
      ) as TS.GetAccessorDeclaration | undefined;
      const setter = declarations.find((declaration) =>
        ts.isSetAccessorDeclaration(declaration),
      ) as TS.SetAccessorDeclaration | undefined;
      const type =
        getter !== undefined
          ? (signatureOf(context, getter, false).returnType ??
            inferred(context, context.checker.getTypeAtLocation(getter)))
          : typeOf(context, setter as TS.SetAccessorDeclaration, setter?.parameters[0]?.type);
      ids.push(
        addSymbol(context, id, {
          name,
          kind: SYMBOL_KIND.ACCESSOR,
          modifiers: modifiersOf(
            context,
            first,
            false,
            setter === undefined ? [MODIFIER.READONLY] : [],
          ),
          parent: parentId,
          declaration: getter ?? first,
          extra: { type },
        }),
      );
    } else {
      // Fields: property declarations, property signatures, parameter properties and object keys.
      const node = first as TS.PropertyDeclaration | TS.PropertySignature | TS.ParameterDeclaration;
      const initializer = 'initializer' in node ? node.initializer : undefined;
      const value =
        initializer !== undefined && isSimpleValue(context, initializer)
          ? initializer.getText()
          : undefined;
      const inner = ts.isPropertyAssignment(first)
        ? documentedKeys(context, first.initializer)
        : literalMembers(context, node.type);
      const paramDoc =
        ts.isParameter(node) && docOf(context, node) === undefined
          ? parameterDocOf(context, node)
          : undefined;
      ids.push(
        addSymbol(context, id, {
          name,
          kind: SYMBOL_KIND.FIELD,
          modifiers: modifiersOf(context, first, false),
          parent: parentId,
          declaration: first,
          extra: {
            // For a key such as `jobs: 10`, the type `10` says nothing more than the value.
            type:
              ts.isPropertyAssignment(first) && value !== undefined
                ? inferred(
                    context,
                    checker.getBaseTypeOfLiteralType(checker.getTypeAtLocation(first)),
                  )
                : typeOf(context, node, node.type),
            ...(value === undefined ? {} : { value }),
            ...(paramDoc === undefined ? {} : { doc: paramDoc }),
            ...(inner.length === 0 ? {} : { members: readMembers(context, id, inner) }),
          },
        }),
      );
    }
  }
  return ids;
}

/**
 * @summary Reads one symbol and its members, once.
 * @description
 * The symbol can have several declarations: the overloads of a function, or merged
 * declarations such as a function and a namespace of the same name. The kind comes from
 * the strongest declaration (class, enum, interface, function, namespace, then variable).
 * @param {IContext} context The extraction state.
 * @param {TS.Symbol} symbol The symbol, with aliases already resolved.
 * @param {boolean} exported `true` when the module or the namespace exports the symbol.
 * @param {TSymbolId} [parent] The id of the namespace that holds the symbol.
 * @returns {TSymbolId | undefined} The id, or `undefined` for a symbol with no declaration in the project.
 */
function readSymbol(
  context: IContext,
  symbol: TS.Symbol,
  exported: boolean,
  parent?: TSymbolId,
): TSymbolId | undefined {
  const { ts, checker } = context;
  const declarations = (symbol.declarations ?? []).filter((declaration) =>
    inProject(context, declaration.getSourceFile()),
  );
  const first = declarations[0];
  if (first === undefined || ts.isSourceFile(first)) {
    return undefined;
  }
  const id = idOf(context, first);
  if (context.started.has(id)) {
    return id;
  }
  context.started.add(id);
  const name = ts.isExportAssignment(first) ? 'default' : nameOf(context, first);
  const find = <T extends TS.Node>(test: (node: TS.Node) => node is T): T | undefined =>
    declarations.find(test) as T | undefined;
  const base = (
    declaration: TS.Declaration,
    kind: TSymbolKind,
    extra: Partial<ITypeData>,
  ): TSymbolId =>
    addSymbol(context, id, {
      name,
      kind,
      modifiers: modifiersOf(context, declaration, exported),
      parent,
      declaration,
      extra,
    });

  // Namespace members, also for a function or class merged with a namespace.
  const namespaceMembers = (): TSymbolId[] => {
    const namespaces = declarations.filter((declaration) => ts.isModuleDeclaration(declaration));
    if (namespaces.length === 0) {
      return [];
    }
    return checker
      .getExportsOfModule(symbol)
      .map((member) => readSymbol(context, resolveAlias(context, member), true, id))
      .filter((memberId): memberId is TSymbolId => memberId !== undefined);
  };

  const classNode = find(ts.isClassLike);
  if (classNode !== undefined) {
    const members = readMembers(context, id, classNode.members);
    return base(classNode, SYMBOL_KIND.CLASS, {
      typeParameters: typeParametersOf(context, classNode),
      ...heritageOf(context, classNode),
      members: [...members, ...namespaceMembers()],
    });
  }
  const enumNode = find(ts.isEnumDeclaration);
  if (enumNode !== undefined) {
    const members = enumNode.members.map((member) => {
      const memberId = idOf(context, member);
      const constant = checker.getConstantValue(member);
      const value =
        member.initializer?.getText() ??
        (constant === undefined ? undefined : JSON.stringify(constant));
      return addSymbol(context, memberId, {
        name: nameOf(context, member),
        kind: SYMBOL_KIND.ENUM_MEMBER,
        modifiers: [],
        parent: id,
        declaration: member,
        extra: value === undefined ? {} : { value },
      });
    });
    return base(enumNode, SYMBOL_KIND.ENUM, { members });
  }
  const interfaceNode = find(ts.isInterfaceDeclaration);
  if (interfaceNode !== undefined) {
    const allMembers = declarations
      .filter(ts.isInterfaceDeclaration)
      .flatMap((node) => [...node.members]);
    const callSignatures = allMembers.filter(
      (member): member is TS.CallSignatureDeclaration | TS.ConstructSignatureDeclaration =>
        ts.isCallSignatureDeclaration(member) || ts.isConstructSignatureDeclaration(member),
    );
    return base(interfaceNode, SYMBOL_KIND.INTERFACE, {
      typeParameters: typeParametersOf(context, interfaceNode),
      ...heritageOf(context, interfaceNode),
      members: readMembers(context, id, allMembers),
      ...(callSignatures.length === 0
        ? {}
        : { signatures: callSignatures.map((signature) => signatureOf(context, signature, true)) }),
    });
  }
  const aliasNode = find(ts.isTypeAliasDeclaration);
  if (aliasNode !== undefined) {
    let typeNode = aliasNode.type;
    while (ts.isParenthesizedTypeNode(typeNode)) {
      typeNode = typeNode.type;
    }
    const kind: TSymbolKind = ts.isUnionTypeNode(typeNode)
      ? SYMBOL_KIND.UNION
      : ts.isTypeLiteralNode(typeNode) || ts.isMappedTypeNode(typeNode)
        ? SYMBOL_KIND.OBJECT
        : SYMBOL_KIND.TYPE_ALIAS;
    return base(aliasNode, kind, {
      typeParameters: typeParametersOf(context, aliasNode),
      type: writtenType(context, aliasNode.type),
      ...(ts.isTypeLiteralNode(typeNode)
        ? { members: readMembers(context, id, typeNode.members) }
        : {}),
    });
  }
  const functions = declarations.filter((declaration): declaration is TS.FunctionDeclaration =>
    ts.isFunctionDeclaration(declaration),
  );
  const functionNode = functions[0];
  if (functionNode !== undefined) {
    const doc = overloadedDocOf(context, functions);
    const decorator = doc?.blocks.some((block) => block.canonicalName === TAG.DECORATOR) === true;
    const kind: TSymbolKind =
      functionNode.asteriskToken !== undefined
        ? SYMBOL_KIND.GENERATOR
        : decorator
          ? SYMBOL_KIND.DECORATOR
          : SYMBOL_KIND.FUNCTION;
    const members = namespaceMembers();
    return base(functionNode, kind, {
      signatures: signaturesOf(context, functions),
      ...(doc === undefined ? {} : { doc }),
      ...(members.length === 0 ? {} : { members }),
    });
  }
  const namespaceNode = find(ts.isModuleDeclaration);
  if (namespaceNode !== undefined) {
    return base(namespaceNode, SYMBOL_KIND.NAMESPACE, { members: namespaceMembers() });
  }
  const variableNode = find(ts.isVariableDeclaration);
  if (variableNode !== undefined) {
    return readVariable(context, id, variableNode, base);
  }
  const typedef = find(
    (node): node is TS.JSDocTypedefTag | TS.JSDocCallbackTag =>
      ts.isJSDocTypedefTag(node) || ts.isJSDocCallbackTag(node),
  );
  if (typedef !== undefined) {
    return readTypedef(context, id, name, typedef, exported, parent);
  }
  const assignment = find(ts.isExportAssignment);
  if (assignment !== undefined) {
    const value = valueOf(context, assignment.expression);
    const kind: TSymbolKind = ts.isObjectLiteralExpression(value)
      ? SYMBOL_KIND.OBJECT
      : ts.isArrayLiteralExpression(value)
        ? SYMBOL_KIND.ARRAY
        : SYMBOL_KIND.VARIABLE;
    const keys = documentedKeys(context, value);
    return base(assignment, kind, {
      type: inferred(context, checker.getTypeAtLocation(assignment.expression)),
      ...(keys.length === 0 ? {} : { members: readMembers(context, id, keys) }),
    });
  }
  return undefined;
}

/**
 * @summary Reads a JSDoc `@typedef` or `@callback` of a JavaScript file.
 * @description
 * A `@typedef` with `@property` tags is an `object` whose properties are fields. Other
 * typedefs and callbacks are type aliases. The doc comment of the symbol is the comment
 * that holds the tag.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} id The id of the symbol.
 * @param {string} name The name of the symbol.
 * @param {TS.JSDocTypedefTag | TS.JSDocCallbackTag} tag The tag.
 * @param {boolean} exported `true` when the module exports the type.
 * @param {TSymbolId | undefined} parent The id of the namespace that holds the symbol.
 * @returns {TSymbolId} The id.
 */
function readTypedef(
  context: IContext,
  id: TSymbolId,
  name: string,
  tag: TS.JSDocTypedefTag | TS.JSDocCallbackTag,
  exported: boolean,
  parent: TSymbolId | undefined,
): TSymbolId {
  const { ts, checker } = context;
  const expression = tag.typeExpression;
  const properties =
    expression !== undefined && ts.isJSDocTypeLiteral(expression)
      ? (expression.jsDocPropertyTags ?? [])
      : [];
  const comment = tag.parent;
  const doc = ts.isJSDoc(comment)
    ? parseComment(context, tag.getSourceFile(), comment.pos, comment.end, comment)
    : undefined;
  const members = readProperties(context, id, properties, doc);
  const type: ITypeText =
    expression !== undefined &&
    !ts.isJSDocTypeLiteral(expression) &&
    ts.isJSDocTypeExpression(expression)
      ? writtenType(context, expression.type)
      : inferred(context, checker.getTypeAtLocation(tag), tag);
  return addSymbol(context, id, {
    name,
    kind: properties.length > 0 ? SYMBOL_KIND.OBJECT : SYMBOL_KIND.TYPE_ALIAS,
    modifiers: exported ? [MODIFIER.EXPORTED] : [],
    parent,
    declaration: tag,
    extra: {
      type,
      ...(members.length === 0 ? {} : { members }),
      ...(doc === undefined ? {} : { doc }),
    },
  });
}

/**
 * @summary Reads the `@property` tags of a `@typedef` as fields.
 * @description
 * A tag such as `@property {string} place.city` describes a field of the field `place`.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} parentId The id of the typedef, or of the field that has these fields.
 * @param {readonly TS.JSDocPropertyLikeTag[]} tags The tags.
 * @param {IDocComment | undefined} doc The comment with the tags.
 * @returns {TSymbolId[]} The ids of the fields.
 */
function readProperties(
  context: IContext,
  parentId: TSymbolId,
  tags: readonly TS.JSDocPropertyLikeTag[],
  doc: IDocComment | undefined,
): TSymbolId[] {
  const { ts, checker } = context;
  return tags.map((property) => {
    const path = property.name.getText();
    const name = path.slice(path.lastIndexOf('.') + 1);
    const id = `${parentId}#${name}`;
    const type = property.typeExpression?.type;
    const inner =
      type !== undefined && ts.isJSDocTypeLiteral(type) ? (type.jsDocPropertyTags ?? []) : [];
    const own = namedTagDoc(doc, TAG.PROPERTY, path);
    return addSymbol(context, id, {
      name,
      kind: SYMBOL_KIND.FIELD,
      modifiers: [],
      parent: parentId,
      declaration: property,
      extra: {
        type:
          type === undefined || inner.length > 0
            ? inferred(context, checker.getTypeAtLocation(type ?? property))
            : writtenType(context, type),
        ...(own === undefined ? {} : { doc: own }),
        ...(inner.length === 0 ? {} : { members: readProperties(context, id, inner, doc) }),
      },
    });
  });
}

/**
 * @summary Returns the keys of a constant object, when at least one of them has a comment.
 * @description
 * An object such as `{ /** The most jobs. *\/ jobs: 10 }` is an API of its own, and its page lists the
 * keys. For an object with no such comment, the page shows the type, and that is enough.
 * @param {IContext} context The extraction state.
 * @param {TS.Expression | undefined} value The value of the constant.
 * @returns {readonly TS.ObjectLiteralElementLike[]} All the keys with a name, or an empty list.
 */
function documentedKeys(
  context: IContext,
  value: TS.Expression | undefined,
): readonly TS.ObjectLiteralElementLike[] {
  const { ts } = context;
  const object = value === undefined ? undefined : valueOf(context, value);
  if (object === undefined || !ts.isObjectLiteralExpression(object)) {
    return [];
  }
  const keys = object.properties.filter((key) => !ts.isSpreadAssignment(key));
  return keys.some(
    (key) =>
      docOf(context, key) !== undefined ||
      (ts.isPropertyAssignment(key) && documentedKeys(context, key.initializer).length > 0),
  )
    ? keys
    : [];
}

/**
 * @summary Reads a variable: a function when its value is a function, else a variable, an array or an object.
 * @param {IContext} context The extraction state.
 * @param {TSymbolId} id The id of the variable.
 * @param {TS.VariableDeclaration} node The declaration.
 * @param {Function} base Adds the symbol with its kind and extra members.
 * @returns {TSymbolId} The id.
 */
function readVariable(
  context: IContext,
  id: TSymbolId,
  node: TS.VariableDeclaration,
  base: (declaration: TS.Declaration, kind: TSymbolKind, extra: Partial<ITypeData>) => TSymbolId,
): TSymbolId {
  const { ts, checker } = context;
  const initializer =
    node.initializer === undefined ? undefined : valueOf(context, node.initializer);
  if (
    initializer !== undefined &&
    (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))
  ) {
    const generator =
      ts.isFunctionExpression(initializer) && initializer.asteriskToken !== undefined;
    return base(node, generator ? SYMBOL_KIND.GENERATOR : SYMBOL_KIND.FUNCTION, {
      signatures: [signatureOf(context, initializer, false)],
    });
  }
  const type = typeOf(context, node, node.type);
  const checkerType = checker.getTypeAtLocation(node);
  const typeNode = node.type;
  const kind: TSymbolKind =
    (initializer !== undefined && ts.isArrayLiteralExpression(initializer)) ||
    (typeNode !== undefined && (ts.isArrayTypeNode(typeNode) || ts.isTupleTypeNode(typeNode))) ||
    checker.isArrayType(checkerType) ||
    checker.isTupleType(checkerType)
      ? SYMBOL_KIND.ARRAY
      : (initializer !== undefined && ts.isObjectLiteralExpression(initializer)) ||
          (typeNode !== undefined && ts.isTypeLiteralNode(typeNode))
        ? SYMBOL_KIND.OBJECT
        : SYMBOL_KIND.VARIABLE;
  const constant = (ts.getCombinedNodeFlags(node) & ts.NodeFlags.Const) !== 0;
  const value =
    constant && initializer !== undefined && isSimpleValue(context, initializer)
      ? initializer.getText()
      : undefined;
  const keys = constant ? documentedKeys(context, initializer) : [];
  return base(node, kind, {
    type,
    ...(value === undefined ? {} : { value }),
    ...(keys.length === 0 ? {} : { members: readMembers(context, id, keys) }),
  });
}

/**
 * @summary Reads one source file: its overview, exports and re-export statements.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The source file.
 * @param {boolean} includeNonExported Also read top-level declarations that the module does not export.
 * @returns {IModuleExtraction} The module.
 */
function readModule(
  context: IContext,
  file: TS.SourceFile,
  includeNonExported: boolean,
): IModuleExtraction {
  const { ts, checker } = context;
  const exports: IExportEntry[] = [];
  const moduleSymbol = checker.getSymbolAtLocation(file);
  const exportedSymbols = new Set<TS.Symbol>();
  for (const exportSymbol of moduleSymbol === undefined
    ? []
    : checker.getExportsOfModule(moduleSymbol)) {
    const resolved = resolveAlias(context, exportSymbol);
    exportedSymbols.add(resolved);
    const declaration = resolved.declarations?.[0];
    if (declaration !== undefined && ts.isSourceFile(declaration)) {
      // `export * as name from` exports a whole module, not a symbol.
      exports.push({
        name: exportSymbol.name,
        ...(inProject(context, declaration)
          ? { module: relative(context, declaration.fileName) }
          : { external: externalOf(context, declaration) }),
        local: false,
      });
      continue;
    }
    const local =
      (exportSymbol.flags & ts.SymbolFlags.Alias) === 0 && declaration?.getSourceFile() === file;
    const target = readSymbol(context, resolved, true);
    exports.push({
      name: exportSymbol.name,
      ...(target === undefined ? { external: externalOf(context, declaration) } : { target }),
      local,
    });
  }
  if (includeNonExported) {
    for (const statement of file.statements) {
      const declarations = ts.isVariableStatement(statement)
        ? [...statement.declarationList.declarations]
        : [statement];
      for (const declaration of declarations) {
        const name = ts.getNameOfDeclaration(declaration as TS.Declaration);
        const symbol = name === undefined ? undefined : checker.getSymbolAtLocation(name);
        if (symbol !== undefined && !exportedSymbols.has(symbol)) {
          readSymbol(context, symbol, false);
        }
      }
    }
  }
  const overview = overviewOf(context, file);
  return {
    file: relative(context, file.fileName),
    kind: /\.[cm]?jsx?$/.test(file.fileName) ? 'module-js' : 'module-ts',
    ...overview,
    exports,
    reexports: reexportsOf(context, file),
    links: linksOf(context, file, [overview.doc]),
  };
}

/**
 * @summary Reads the re-export statements of a file, such as `export * from './a.ts'`.
 * @param {IContext} context The extraction state.
 * @param {TS.SourceFile} file The source file.
 * @returns {IReexport[]} The statements, in source order.
 */
function reexportsOf(context: IContext, file: TS.SourceFile): IReexport[] {
  const { ts, checker } = context;
  const result: IReexport[] = [];
  for (const statement of file.statements) {
    if (!ts.isExportDeclaration(statement) || statement.moduleSpecifier === undefined) {
      continue;
    }
    const specifier = (statement.moduleSpecifier as TS.StringLiteral).text;
    const target = checker.getSymbolAtLocation(statement.moduleSpecifier)?.valueDeclaration;
    const targetFile =
      target !== undefined && ts.isSourceFile(target) && inProject(context, target)
        ? relative(context, target.fileName)
        : undefined;
    const clause = statement.exportClause;
    result.push({
      specifier,
      ...(targetFile === undefined ? {} : { file: targetFile }),
      names:
        clause !== undefined && ts.isNamedExports(clause)
          ? clause.elements.map((element) => ({
              exported: element.name.text,
              original: (element.propertyName ?? element.name).getText(),
            }))
          : [],
      ...(clause !== undefined && ts.isNamespaceExport(clause)
        ? { namespace: clause.name.getText() }
        : {}),
      typeOnly: statement.isTypeOnly,
    });
  }
  return result;
}

/**
 * @summary Reads the modules and symbols of a program with its type checker.
 *
 * @description
 * The function reads each source file of the program that is in `options.projectDir` and
 * is not a declaration file or a file in `node_modules`. For each file it reads the file
 * overview, the exports and the re-export statements. For each exported symbol that the
 * project declares, it reads the symbol and its members once. With
 * `options.includeNonExported`, it also reads the top-level declarations that no module
 * exports, which an application needs.
 *
 * Call it only for a program with no compile errors. The program package does the type
 * check first (step 3 of the pipeline).
 *
 * @example
 * Example 1: A library
 * ```ts
 * const contents = extractProgram(ts, program, { projectDir });
 * contents.modules.find((module) => module.file === 'src/index.ts')?.exports;
 * ```
 *
 * @example
 * Example 2: An application, with the tags of the project
 * ```ts
 * extractProgram(ts, program, { projectDir, includeNonExported: true, registry });
 * ```
 *
 * @param {typeof TS} ts The TypeScript module of the project.
 * @param {TS.Program} program A program with no compile errors.
 * @param {IExtractOptions} options The project folder and the options.
 * @returns {TProgramContents} The modules, the symbols and the doc comment problems.
 *
 * @public
 */
export function extractProgram(
  ts: typeof TS,
  program: TS.Program,
  options: IExtractOptions,
): TProgramContents {
  const root = `${options.projectDir.replace(/\\/g, '/').replace(/\/$/, '')}/`;
  const context: IContext = {
    ts,
    checker: program.getTypeChecker(),
    program,
    root,
    registry: options.registry,
    symbols: new Map(),
    started: new Set(),
    docProblems: [],
    checkerLinks: new Map(),
    comments: new Map(),
    overviews: new Map(),
  };
  const modules = program
    .getSourceFiles()
    .filter((file) => inProject(context, file))
    .map((file) => readModule(context, file, options.includeNonExported === true));
  return {
    modules,
    symbols: Object.fromEntries(context.symbols),
    docProblems: context.docProblems,
  };
}
