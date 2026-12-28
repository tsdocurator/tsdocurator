/**
 * @fileoverview
 * @summary The linker: turns the extractions and module trees of a workspace into one linked {@linkcode IDocModel}.
 * @description
 * {@linkcode linkModel} is step 6 of the pipeline (section 5 of `docs/ARCHITECTURE.md`).
 * It needs no compiler: the checker already resolved what it could during extraction.
 *
 * ```text
 *   1. references   page of each top-level symbol --> "@fx/lib:PriorityQueue"
 *                   members --> "@fx/lib:PriorityQueue#peek", static members --> "...Foo.create"
 *   2. symbols      provisional ids --> references, config paths --> workspace paths
 *   3. links        checker target? --> reference
 *                   else parse the text --> web address | import path | scope of the symbol
 *                   parameter list or overload number --> signature
 *   4. inheritDoc   {@inheritDoc}, or an override with no doc (the Javadoc rule)
 *   5. trees and diagnostics
 * ```
 *
 * A reference that nothing resolves is an `unresolved-link` diagnostic. The model keeps
 * the reference with no target.
 *
 * @example
 * Link a workspace
 * ```ts
 * const model = linkModel({ root, manager: workspace.manager, projects, diagnostics: workspace.diagnostics });
 * model.symbols['@fx/lib:PriorityQueue']?.page; // { module: '@fx/lib', name: 'PriorityQueue', reason: 'entry' }
 * ```
 * @author MathAid
 */

import { parseReference } from '../doctree/reference.ts';
import type { IBlockTagNode, IDocComment, TInlineNode, IReference } from '../doctree/types.ts';
import type {
  IDocModel,
  IDocSymbol,
  ILinkProject,
  ILinkTarget,
  ILinkedReference,
  IModelDiagnostic,
  IPage,
  IProjectModel,
  TSymbolRef,
} from '../model/linked.ts';
import type {
  IDecoratorUsage,
  IHeritage,
  ILinkResolution,
  ISignature,
  ITypeData,
  ITypeText,
  TSymbolId,
} from '../model/types.ts';
import type {
  ICanonicalPlace,
  IModuleRecord,
  IModuleTree,
  IWorkspaceDiagnostic,
  TModuleId,
} from '../model/workspace.ts';
import { MODEL_SCHEMA_VERSION } from '../plugin/plugin.ts';

/**
 * @summary The input of {@linkcode linkModel}.
 * @public
 */
export interface ILinkInput {
  /** The workspace root, as an absolute path with `/` separators. It maps links into other projects. */
  readonly root: string;
  /** The package manager or tool that found the projects. */
  readonly manager: string;
  /** The projects, in the order of discovery, with their extractions and trees. */
  readonly projects: readonly ILinkProject[];
  /** The problems of the workspace discovery. */
  readonly diagnostics?: readonly IWorkspaceDiagnostic[];
}

/**
 * @summary A symbol of an extraction, with the project and the config folder it belongs to.
 */
interface IOwned {
  /** The project that documents the symbol. */
  readonly project: ILinkProject;
  /** The folder of the config, relative to the workspace root. */
  readonly configDir: string;
  /** The symbol as the extraction wrote it. */
  readonly symbol: ITypeData;
  /** The page of the symbol. */
  readonly page: IPage;
}

/**
 * @summary The state of one link run.
 */
interface IState {
  /** The input. */
  readonly input: ILinkInput;
  /** The workspace root in lower case, for comparisons of absolute paths. */
  readonly rootKey: string;
  /** The reference of each provisional symbol, by `configDir|id`. */
  readonly refs: Map<string, TSymbolRef>;
  /** The provisional symbols, by reference. */
  readonly owned: Map<TSymbolRef, IOwned>;
  /** The linked symbols, by reference. */
  readonly symbols: Map<TSymbolRef, IDocSymbol>;
  /** The config folders of the projects, longest first, to map absolute paths. */
  readonly configDirs: readonly string[];
  /** The problems found so far. */
  readonly diagnostics: IModelDiagnostic[];
}

/**
 * @summary The pattern of a JavaScript identifier.
 * @type {RegExp}
 */
const IDENTIFIER = /^[\p{ID_Start}$_][\p{ID_Continue}$‌‍]*$/u;

/**
 * @summary The pattern that splits a symbol id into its file and its name path.
 * @description The file ends with a source extension, so a Windows drive letter such as `C:` does not split it.
 * @type {RegExp}
 */
const ID_PARTS = /^(.*?\.(?:d\.)?[cm]?[jt]sx?):(.*)$/;

/**
 * @summary The kinds whose members follow `.` in a reference, as static members do.
 * @type {ReadonlySet<string>}
 */
const DOT_PARENTS: ReadonlySet<string> = new Set([
  'namespace',
  'enum',
  'function',
  'decorator',
  'generator',
  'variable',
]);

/**
 * @summary Returns the folder part of a path.
 * @param {string} path The path, with `/` separators.
 * @returns {string} The folder, or `''`.
 */
function folderOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

/**
 * @summary Joins a config folder and a path relative to it.
 * @param {string} folder The folder, relative to the workspace root.
 * @param {string} path The path, relative to the folder.
 * @returns {string} The path relative to the workspace root.
 */
function join(folder: string, path: string): string {
  return folder === '' ? path : `${folder}/${path}`;
}

/**
 * @summary Joins a config folder and a path that can go up, for example `../../tsdoc.json`.
 * @param {string} folder The folder, relative to the workspace root.
 * @param {string} path The path, relative to the folder.
 * @returns {string} The path relative to the workspace root, without `..` where that is possible.
 */
function joinUp(folder: string, path: string): string {
  const parts: string[] = [];
  for (const part of join(folder, path).split('/')) {
    if (part === '..' && parts.length > 0 && parts.at(-1) !== '..') {
      parts.pop();
    } else if (part !== '.') {
      parts.push(part);
    }
  }
  return parts.join('/');
}

/**
 * @summary Writes one name of a reference: as it is when it is an identifier or a computed key, else quoted.
 * @param {string} name The name.
 * @returns {string} The name in the Javadoc form.
 */
function formatName(name: string): string {
  return IDENTIFIER.test(name) || /^\[.+\]$/.test(name) ? name : JSON.stringify(name);
}

/**
 * @summary Makes the key of a provisional id.
 * @param {string} configDir The config folder.
 * @param {TSymbolId} id The provisional id.
 * @returns {string} The key.
 */
function keyOf(configDir: string, id: TSymbolId): string {
  return `${configDir}|${id}`;
}

/**
 * @summary Turns a provisional id of another project, with an absolute path, into a reference.
 * @param {IState} state The link state.
 * @param {string} foreign The id with an absolute file path.
 * @returns {TSymbolRef | undefined} The reference, or `undefined`.
 */
function mapForeign(state: IState, foreign: string): TSymbolRef | undefined {
  const parts = ID_PARTS.exec(foreign);
  if (parts === null) {
    return undefined;
  }
  const file = (parts[1] as string).replace(/\\/g, '/');
  if (!file.toLowerCase().startsWith(state.rootKey)) {
    return undefined;
  }
  const local = file.slice(state.rootKey.length).replace(/^\//, '');
  for (const configDir of state.configDirs) {
    if (configDir === '' || local.startsWith(`${configDir}/`)) {
      const inside = configDir === '' ? local : local.slice(configDir.length + 1);
      const ref = state.refs.get(keyOf(configDir, `${inside}:${parts[2] as string}`));
      if (ref !== undefined) {
        return ref;
      }
    }
  }
  return undefined;
}

/**
 * @summary Turns a provisional target and a foreign id into a reference.
 * @param {IState} state The link state.
 * @param {string} configDir The config folder of the provisional id.
 * @param {TSymbolId | undefined} target The provisional id.
 * @param {string | undefined} foreign The foreign id.
 * @returns {TSymbolRef | undefined} The reference, or `undefined`.
 */
function mapTarget(
  state: IState,
  configDir: string,
  target: TSymbolId | undefined,
  foreign: string | undefined,
): TSymbolRef | undefined {
  return (
    (target === undefined ? undefined : state.refs.get(keyOf(configDir, target))) ??
    (foreign === undefined ? undefined : mapForeign(state, foreign))
  );
}

/**
 * @summary Converts a type text: reference targets become symbol references, foreign ids go away.
 * @param {IState} state The link state.
 * @param {string} configDir The config folder.
 * @param {ITypeText} type The type text.
 * @returns {ITypeText} The converted type text.
 */
function convertType(state: IState, configDir: string, type: ITypeText): ITypeText {
  if (type.references === undefined) {
    return type;
  }
  return {
    ...type,
    references: type.references.map((reference) => {
      const ref = mapTarget(state, configDir, reference.target, reference.foreign);
      return {
        start: reference.start,
        end: reference.end,
        ...(ref === undefined ? {} : { target: ref }),
        // A foreign reference that does not map is a workspace file: its relative path is
        // not kept, so no path outside the workspace can reach the model (R-06).
        ...(ref === undefined && reference.external !== undefined && reference.foreign === undefined
          ? { external: reference.external }
          : {}),
      };
    }),
  };
}

/**
 * @summary Gives a reference to a symbol and to its members, and keeps the symbol for conversion.
 * @param {IState} state The link state.
 * @param {ILinkProject} project The project.
 * @param {string} configDir The config folder.
 * @param {TSymbolId} id The provisional id.
 * @param {TSymbolRef} ref The reference to give.
 * @param {IPage} page The page.
 */
function assign(
  state: IState,
  project: ILinkProject,
  configDir: string,
  id: TSymbolId,
  ref: TSymbolRef,
  page: IPage,
): void {
  const symbol = project.extraction?.symbols[id];
  const key = keyOf(configDir, id);
  if (symbol === undefined || state.refs.has(key)) {
    return;
  }
  let unique = ref;
  for (let count = 2; state.owned.has(unique); count += 1) {
    unique = `${ref}~${count}`;
  }
  if (unique !== ref) {
    state.diagnostics.push({
      source: 'link',
      code: 'duplicate-ref',
      severity: 'warning',
      message: `Two symbols have the reference "${ref}". The second one is "${unique}".`,
      project: project.info.name,
      file: join(configDir, symbol.source.file),
      line: symbol.source.line,
      column: symbol.source.column,
    });
  }
  state.refs.set(key, unique);
  state.owned.set(unique, { project, configDir, symbol, page });
  for (const memberId of symbol.members ?? []) {
    const member = project.extraction?.symbols[memberId];
    if (member === undefined) {
      continue;
    }
    const dot =
      member.modifiers.includes('static') ||
      member.kind === 'enum-member' ||
      DOT_PARENTS.has(symbol.kind);
    assign(
      state,
      project,
      configDir,
      memberId,
      `${unique}${dot ? '.' : '#'}${formatName(member.name)}`,
      page,
    );
  }
}

/**
 * @summary Converts a provisional symbol into a linked symbol with no links yet.
 * @param {IState} state The link state.
 * @param {TSymbolRef} ref The reference of the symbol.
 * @param {IOwned} owned The provisional symbol and its project.
 * @returns {IDocSymbol} The linked symbol.
 */
function convertSymbol(state: IState, ref: TSymbolRef, owned: IOwned): IDocSymbol {
  const { configDir, symbol } = owned;
  const map = (id: TSymbolId | undefined): TSymbolRef | undefined =>
    id === undefined ? undefined : state.refs.get(keyOf(configDir, id));
  const type = (text: ITypeText): ITypeText => convertType(state, configDir, text);
  const decorators: IDecoratorUsage[] = symbol.decorators.map((decorator) => {
    const target = map(decorator.target);
    const { target: _old, ...rest } = decorator;
    return target === undefined ? rest : { ...rest, target };
  });
  const signatures = symbol.signatures?.map((signature): ISignature => ({
    ...signature,
    parameters: signature.parameters.map((parameter) => ({
      ...parameter,
      type: type(parameter.type),
    })),
    ...(signature.returnType === undefined ? {} : { returnType: type(signature.returnType) }),
    source: { ...signature.source, file: join(configDir, signature.source.file) },
  }));
  const heritage: IHeritage | undefined =
    symbol.heritage === undefined
      ? undefined
      : {
          extends: symbol.heritage.extends.map(type),
          implements: symbol.heritage.implements.map(type),
        };
  const parent = map(symbol.parent);
  const members = symbol.members
    ?.map(map)
    .filter((member): member is TSymbolRef => member !== undefined);
  const since = symbol.doc === undefined ? undefined : textOfBlock(symbol.doc, 'since');
  const { links: _links, ...rest } = symbol;
  return {
    ...rest,
    id: ref,
    project: owned.project.info.name,
    page: owned.page,
    ...(parent === undefined ? {} : { parent }),
    ...(members === undefined ? {} : { members }),
    decorators,
    ...(signatures === undefined ? {} : { signatures }),
    ...(symbol.type === undefined ? {} : { type: type(symbol.type) }),
    ...(heritage === undefined ? {} : { heritage }),
    source: { ...symbol.source, file: join(configDir, symbol.source.file) },
    ...(since === undefined ? {} : { since }),
    links: [],
  };
}

/**
 * @summary Returns the text of the first block tag with a name, such as the version of `@since`.
 * @param {IDocComment} doc The comment.
 * @param {string} name The main name of the tag.
 * @returns {string | undefined} The text, or `undefined` when there is no such tag.
 */
function textOfBlock(doc: IDocComment, name: string): string | undefined {
  const block = doc.blocks.find((tag) => tag.canonicalName === name);
  if (block === undefined) {
    return undefined;
  }
  const text = block.content
    .map((node) => (node.kind === 'text' ? node.text : node.kind === 'codeSpan' ? node.code : ''))
    .join('')
    .trim();
  return text === '' ? undefined : text;
}

/**
 * @summary Finds a member of a symbol by name.
 * @param {IState} state The link state.
 * @param {TSymbolRef} ref The symbol.
 * @param {string} name The name of the member.
 * @returns {TSymbolRef | undefined} The member, or `undefined`.
 */
function memberOf(state: IState, ref: TSymbolRef, name: string): TSymbolRef | undefined {
  return state.symbols
    .get(ref)
    ?.members?.find((member) => state.symbols.get(member)?.name === name);
}

/**
 * @summary Follows the rest of a reference from a symbol: nested names, then a member.
 * @param {IState} state The link state.
 * @param {TSymbolRef} start The first symbol.
 * @param {readonly string[]} path The other names, after the first one.
 * @param {string | undefined} member The member name.
 * @returns {TSymbolRef | undefined} The symbol, or `undefined`.
 */
function descend(
  state: IState,
  start: TSymbolRef,
  path: readonly string[],
  member: string | undefined,
): TSymbolRef | undefined {
  let current: TSymbolRef | undefined = start;
  for (const name of path) {
    current = current === undefined ? undefined : memberOf(state, current, name);
  }
  return current === undefined || member === undefined ? current : memberOf(state, current, member);
}

/**
 * @summary A module record and the project that has it.
 */
interface IModuleMatch {
  /** The project. */
  readonly project: ILinkProject;
  /** The module record. */
  readonly record: IModuleRecord;
}

/**
 * @summary Finds the module record of an import path or a module id in all projects.
 * @param {IState} state The link state.
 * @param {string} importPath The import path or module id.
 * @returns {IModuleMatch | undefined} The project and the record.
 */
function moduleOf(state: IState, importPath: string): IModuleMatch | undefined {
  for (const project of state.input.projects) {
    const record = project.tree?.modules[importPath];
    if (record !== undefined) {
      return { project, record };
    }
  }
  return undefined;
}

/**
 * @summary The scope of a reference that the linker resolves.
 */
interface IScope {
  /** The project of the comment. */
  readonly project: ILinkProject;
  /** The config folder of the project. */
  readonly configDir: string;
  /** The symbol whose comment has the reference, when it is a symbol comment. */
  readonly symbol?: IDocSymbol;
  /** The file of the comment, relative to the config folder. */
  readonly file: string;
}

/**
 * @summary The result of a resolution by the linker.
 */
interface IFound {
  /** The target, when exactly one was found. */
  readonly target?: ILinkTarget;
  /** The candidates, when more than one was found. */
  readonly ambiguous?: readonly TSymbolRef[];
}

/**
 * @summary Resolves a parsed reference with no help from the checker.
 * @description
 * With an import path, the linker finds the module in the module trees and the name in
 * its exports. With no import path, it tries, in order: a member of the current class,
 * the exports of the current file, a unique top-level name in the project, and a unique
 * top-level name in the workspace.
 * @param {IState} state The link state.
 * @param {IReference} reference The parsed reference.
 * @param {IScope} scope Where the reference is.
 * @returns {IFound} The target, the candidates, or nothing.
 */
function resolveByName(state: IState, reference: IReference, scope: IScope): IFound {
  const [first, ...rest] = reference.path;
  if (reference.importPath !== undefined) {
    const found = moduleOf(state, reference.importPath);
    if (found === undefined) {
      return {};
    }
    if (first === undefined) {
      return reference.member === undefined ? { target: { module: found.record.id } } : {};
    }
    const exported = found.record.exports.find((entry) => entry.name === first);
    const configDir = folderOf(found.project.info.config ?? '');
    const start =
      exported?.target === undefined
        ? undefined
        : state.refs.get(keyOf(configDir, exported.target));
    const ref = start === undefined ? undefined : descend(state, start, rest, reference.member);
    return ref === undefined ? {} : { target: { ref } };
  }
  if (first === undefined) {
    const symbol = scope.symbol;
    const holder =
      symbol === undefined
        ? undefined
        : ['class', 'interface', 'object', 'enum'].includes(symbol.kind)
          ? symbol.id
          : symbol.parent;
    const ref =
      holder === undefined || reference.member === undefined
        ? undefined
        : memberOf(state, holder, reference.member);
    return ref === undefined ? {} : { target: { ref } };
  }
  const module = scope.project.extraction?.modules.find((entry) => entry.file === scope.file);
  const local = module?.exports.find((entry) => entry.name === first)?.target;
  const fromFile = local === undefined ? undefined : state.refs.get(keyOf(scope.configDir, local));
  if (fromFile !== undefined) {
    const ref = descend(state, fromFile, rest, reference.member);
    return ref === undefined ? {} : { target: { ref } };
  }
  const topLevel = [...state.symbols.values()].filter(
    (symbol) => symbol.parent === undefined && symbol.name === first,
  );
  for (const candidates of [
    topLevel.filter((symbol) => symbol.project === scope.project.info.name),
    topLevel,
  ]) {
    const refs = [
      ...new Set(candidates.map((symbol) => descend(state, symbol.id, rest, reference.member))),
    ].filter((ref): ref is TSymbolRef => ref !== undefined);
    if (refs.length === 1) {
      return { target: { ref: refs[0] as TSymbolRef } };
    }
    if (refs.length > 1) {
      return { ambiguous: refs };
    }
  }
  return {};
}

/**
 * @summary Picks the overload that a parameter list or an overload number names.
 * @param {IState} state The link state.
 * @param {TSymbolRef} ref The target symbol.
 * @param {IReference | undefined} reference The parsed reference.
 * @returns {number | undefined} The position of the signature, or `undefined` when the reference names none or none matches.
 */
function signatureOf(
  state: IState,
  ref: TSymbolRef,
  reference: IReference | undefined,
): number | undefined {
  const signatures = state.symbols.get(ref)?.signatures ?? [];
  if (reference?.overloadIndex !== undefined) {
    const index = reference.overloadIndex - 1;
    return index >= 0 && index < signatures.length ? index : undefined;
  }
  if (reference?.parameters === undefined) {
    return undefined;
  }
  const normal = (text: string): string => text.replace(/\s+/g, '');
  const wanted = reference.parameters.map(normal);
  const index = signatures.findIndex(
    (signature) =>
      signature.parameters.length === wanted.length &&
      signature.parameters.every(
        (parameter, position) => normal(parameter.type.text) === wanted[position],
      ),
  );
  return index < 0 ? undefined : index;
}

/**
 * @summary Resolves the references of one comment owner: what the checker found, else the linker.
 * @param {IState} state The link state.
 * @param {readonly ILinkResolution[]} links The references as the extraction listed them.
 * @param {IScope} scope Where the references are.
 * @returns {ILinkedReference[]} The linked references.
 */
function resolveLinks(
  state: IState,
  links: readonly ILinkResolution[],
  scope: IScope,
): ILinkedReference[] {
  return links.map((link) => {
    const parsed = parseReference(link.text).reference;
    const base = {
      at: link.at,
      file: join(scope.configDir, link.file),
      line: link.line,
      column: link.column,
      text: link.text,
    };
    const checked = mapTarget(state, scope.configDir, link.target, link.foreign);
    let target: ILinkTarget | undefined;
    let resolvedBy: 'checker' | 'linker' | undefined;
    let ambiguous = false;
    if (checked !== undefined) {
      target = { ref: checked };
      resolvedBy = 'checker';
    } else if (parsed?.url !== undefined) {
      target = { url: parsed.url };
      resolvedBy = 'linker';
    } else if (parsed !== undefined) {
      const found = resolveByName(state, parsed, scope);
      if (found.target !== undefined) {
        target = found.target;
        resolvedBy = 'linker';
      } else if (found.ambiguous !== undefined) {
        ambiguous = true;
        state.diagnostics.push({
          source: 'link',
          code: 'ambiguous-link',
          severity: 'warning',
          message: `The reference "${link.text}" matches more than one symbol: ${found.ambiguous.join(', ')}. Add the import path, for example "${found.ambiguous[0]}".`,
          project: scope.project.info.name,
          file: base.file,
          line: link.line,
          column: link.column,
        });
      }
    }
    if (target === undefined && link.external !== undefined && link.foreign === undefined) {
      target = { external: link.external };
      resolvedBy = 'checker';
    }
    if (target?.ref !== undefined) {
      const signature = signatureOf(state, target.ref, parsed);
      if (signature !== undefined) {
        target = { ...target, signature };
      }
    }
    if (target === undefined && !ambiguous) {
      state.diagnostics.push({
        source: 'link',
        code: 'unresolved-link',
        severity: 'warning',
        message: `The reference "${link.text}" does not resolve to a symbol, a module or a web address.`,
        project: scope.project.info.name,
        file: base.file,
        line: link.line,
        column: link.column,
      });
    }
    return {
      ...base,
      ...(target === undefined ? {} : { target }),
      ...(resolvedBy === undefined || target === undefined ? {} : { resolvedBy }),
    };
  });
}

/**
 * @summary Finds the member that a member overrides or implements, in the `extends` and `implements` types of its parent.
 * @param {IState} state The link state.
 * @param {IDocSymbol} symbol The member.
 * @returns {TSymbolRef | undefined} The member of a base type with the same name, or `undefined`.
 */
function overridden(state: IState, symbol: IDocSymbol): TSymbolRef | undefined {
  const parent = symbol.parent === undefined ? undefined : state.symbols.get(symbol.parent);
  const queue: TSymbolRef[] = [];
  const bases = (owner: IDocSymbol | undefined): void => {
    for (const type of [
      ...(owner?.heritage?.extends ?? []),
      ...(owner?.heritage?.implements ?? []),
    ]) {
      const target = type.references?.[0]?.target;
      if (target !== undefined) {
        queue.push(target);
      }
    }
  };
  bases(parent);
  const seen = new Set<TSymbolRef>();
  while (queue.length > 0) {
    const base = queue.shift() as TSymbolRef;
    if (seen.has(base)) {
      continue;
    }
    seen.add(base);
    const match = memberOf(state, base, symbol.name);
    if (
      match !== undefined &&
      state.symbols.get(match)?.modifiers.includes('static') === symbol.modifiers.includes('static')
    ) {
      return match;
    }
    bases(state.symbols.get(base));
  }
  return undefined;
}

/**
 * @summary Merges an inherited comment into a comment, by the Javadoc rules.
 * @description
 * An inline `{@inheritDoc}` in the body becomes the body of the source. An empty body
 * becomes the body of the source. Block tags that the comment does not have (a `@param`
 * of a missing name, `@returns`, `@throws` and others) come from the source.
 * @param {IDocComment | undefined} own The comment of the symbol.
 * @param {IDocComment} source The comment to inherit.
 * @returns {IDocComment} The merged comment.
 */
function mergeDoc(own: IDocComment | undefined, source: IDocComment): IDocComment {
  if (own === undefined) {
    return source;
  }
  const isInherit = (node: TInlineNode): boolean =>
    node.kind === 'inlineTag' && node.canonicalName === 'inheritDoc';
  const meaningful = own.body.some(
    (node) => !(node.kind === 'text' && node.text.trim() === '') && !isInherit(node),
  );
  const body = own.body.some(isInherit)
    ? own.body.flatMap((node) => (isInherit(node) ? [...source.body] : [node]))
    : meaningful
      ? own.body
      : source.body;
  const blocks = own.blocks.filter((block) => block.canonicalName !== 'inheritDoc');
  const has = (block: IBlockTagNode): boolean =>
    blocks.some(
      (mine) =>
        mine.canonicalName === block.canonicalName &&
        (block.parameter === undefined || mine.parameter?.name === block.parameter.name),
    );
  return { ...own, body, blocks: [...blocks, ...source.blocks.filter((block) => !has(block))] };
}

/**
 * @summary Applies `{@inheritDoc}` and the Javadoc inheritance of a comment to every symbol.
 * @description
 * A symbol inherits when its comment has an `{@inheritDoc}` tag (block or inline), or
 * when it is a member with no comment that overrides or implements a documented member.
 * The source is the reference of the tag when it has one, else the overridden member.
 * @param {IState} state The link state.
 */
function inheritDocs(state: IState): void {
  const done = new Set<TSymbolRef>();
  const visit = (ref: TSymbolRef, stack: Set<TSymbolRef>): void => {
    if (done.has(ref) || stack.has(ref)) {
      return;
    }
    stack.add(ref);
    const symbol = state.symbols.get(ref) as IDocSymbol;
    const doc = symbol.doc;
    const tag =
      doc?.blocks.find((block) => block.canonicalName === 'inheritDoc') ??
      doc?.body.find((node) => node.kind === 'inlineTag' && node.canonicalName === 'inheritDoc');
    const member =
      symbol.parent !== undefined &&
      ['method', 'generator', 'accessor', 'field'].includes(symbol.kind);
    if (tag !== undefined || (doc === undefined && member)) {
      const named =
        tag === undefined
          ? undefined
          : symbol.links.find((link) => link.at === tag.range.start)?.target?.ref;
      const source = named ?? (member ? overridden(state, symbol) : undefined);
      if (source !== undefined && source !== ref) {
        visit(source, stack);
        const sourceDoc = state.symbols.get(source)?.doc;
        if (sourceDoc !== undefined) {
          state.symbols.set(ref, {
            ...symbol,
            doc: mergeDoc(doc, sourceDoc),
            inheritedFrom: source,
          });
        }
      } else if (tag !== undefined) {
        state.diagnostics.push({
          source: 'link',
          code: 'no-inherit-source',
          severity: 'warning',
          message: `"${symbol.name}" has {@inheritDoc}, but it overrides no documented member. Name the source, for example {@inheritDoc Base#${symbol.name}}.`,
          project: symbol.project,
          file: symbol.source.file,
          line: symbol.source.line,
          column: symbol.source.column,
        });
      }
    }
    stack.delete(ref);
    done.add(ref);
  };
  for (const ref of state.symbols.keys()) {
    visit(ref, new Set());
  }
}

/**
 * @summary Converts a module tree: canonical keys and export targets become symbol references.
 * @param {IState} state The link state.
 * @param {IModuleTree} tree The tree.
 * @param {string} configDir The config folder of its project.
 * @returns {IModuleTree} The converted tree.
 */
function convertTree(state: IState, tree: IModuleTree, configDir: string): IModuleTree {
  const map = (id: TSymbolId | undefined): TSymbolRef | undefined =>
    id === undefined ? undefined : state.refs.get(keyOf(configDir, id));
  const modules = Object.fromEntries(
    Object.entries(tree.modules).map(([id, record]) => [
      id,
      {
        ...record,
        exports: record.exports.map((entry) => {
          const target = map(entry.target);
          const { target: _old, ...rest } = entry;
          return target === undefined ? rest : { ...rest, target };
        }),
      },
    ]),
  );
  const canonical: Record<TSymbolRef, ICanonicalPlace> = {};
  for (const [id, place] of Object.entries(tree.canonical)) {
    const ref = map(id);
    if (ref !== undefined) {
      canonical[ref] = place;
    }
  }
  return { ...tree, modules, canonical };
}

/**
 * @summary Links the extractions and module trees of a workspace into one documentation model.
 *
 * @description
 * The function gives each documented symbol a reference at its page (the module and name
 * of its module tree), converts the provisional ids and paths of the extractions, resolves
 * every doc comment reference (with the result of the checker when there is one, else by
 * name), picks overloads, applies `{@inheritDoc}` and `@since`, and converts the module
 * trees. It collects every problem of the build in one list: compile errors, comment
 * problems, workspace problems and link problems.
 *
 * Projects that share a config share one extraction. Each one links only the symbols of
 * its own module tree.
 *
 * @example
 * Example 1: Link and write the model
 * ```ts
 * writeFileSync('docs.json', JSON.stringify(linkModel(input), null, 2));
 * ```
 *
 * @example
 * Example 2: List the unresolved links
 * ```ts
 * linkModel(input).diagnostics.filter((entry) => entry.code === 'unresolved-link');
 * ```
 *
 * @param {ILinkInput} input The root, the manager, the projects and the discovery problems.
 * @returns {IDocModel} The linked model.
 *
 * @public
 */
export function linkModel(input: ILinkInput): IDocModel {
  const configDirs = [
    ...new Set(
      input.projects.flatMap((project) =>
        project.info.config === undefined ? [] : [folderOf(project.info.config)],
      ),
    ),
  ].sort((a, b) => b.length - a.length);
  const state: IState = {
    input,
    rootKey: `${input.root.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase()}/`,
    refs: new Map(),
    owned: new Map(),
    symbols: new Map(),
    configDirs,
    diagnostics: [],
  };
  const documented = input.projects.filter(
    (project) => project.extraction?.status === 'documented' && project.tree !== undefined,
  );

  // 1. References at pages.
  for (const project of documented) {
    const configDir = folderOf(project.info.config ?? '');
    for (const [id, place] of Object.entries((project.tree as IModuleTree).canonical)) {
      const page: IPage = { module: place.module, name: place.name, reason: place.reason };
      assign(
        state,
        project,
        configDir,
        id,
        `${place.module}:${place.name.split('.').map(formatName).join('.')}`,
        page,
      );
    }
  }

  // 2. Symbols.
  for (const [ref, owned] of state.owned) {
    state.symbols.set(ref, convertSymbol(state, ref, owned));
  }

  // 3. Links.
  for (const [ref, owned] of state.owned) {
    const symbol = state.symbols.get(ref) as IDocSymbol;
    const links = resolveLinks(state, owned.symbol.links, {
      project: owned.project,
      configDir: owned.configDir,
      symbol,
      file: owned.symbol.source.file,
    });
    state.symbols.set(ref, { ...symbol, links });
  }

  // 4. Inherited comments.
  inheritDocs(state);

  // 5. Projects, trees and diagnostics.
  const diagnostics: IModelDiagnostic[] = (input.diagnostics ?? []).map((entry) => ({
    source: 'workspace',
    code: entry.code,
    severity: entry.severity,
    message: entry.message,
    ...(entry.project === undefined ? {} : { project: entry.project }),
    ...(entry.file === undefined ? {} : { file: entry.file }),
  }));
  const seenConfigs = new Set<string>();
  // Many projects share one tsdoc.json. Its problems are reported one time.
  const seenTagProblems = new Set<string>();
  const projects: IProjectModel[] = input.projects.map((project) => {
    const configDir = folderOf(project.info.config ?? '');
    const extraction = project.extraction;
    if (extraction === undefined) {
      return { info: project.info, status: 'skipped' };
    }
    if (!seenConfigs.has(configDir)) {
      seenConfigs.add(configDir);
      for (const problem of extraction.diagnostics) {
        diagnostics.push({
          source: 'program',
          code: problem.code === 0 ? 'typescript' : `TS${problem.code}`,
          severity: 'error',
          message: problem.message,
          project: project.info.name,
          ...(problem.source === undefined
            ? {}
            : {
                file: join(configDir, problem.source.file),
                line: problem.source.line,
                column: problem.source.column,
              }),
        });
      }
      for (const problem of extraction.tagProblems ?? []) {
        const file = joinUp(configDir, problem.file);
        const key = `${file}\n${problem.message}`;
        if (!seenTagProblems.has(key)) {
          seenTagProblems.add(key);
          diagnostics.push({
            source: 'doc',
            code: 'tsdoc-config',
            severity: 'warning',
            message: problem.message,
            file,
          });
        }
      }
      for (const problem of extraction.docProblems) {
        diagnostics.push({
          source: 'doc',
          code: problem.diagnostic.code,
          severity: problem.diagnostic.severity,
          message: problem.diagnostic.message,
          project: project.info.name,
          file: join(configDir, problem.file),
          line: problem.line,
          column: problem.column,
        });
      }
    }
    if (extraction.status !== 'documented' || project.tree === undefined) {
      return {
        info: project.info,
        status: 'failed',
        typescriptVersion: extraction.typescriptVersion,
      };
    }
    const tree = convertTree(state, project.tree, configDir);
    const projectDir = project.info.dir;
    for (const entry of project.tree.diagnostics) {
      diagnostics.push({
        source: 'workspace',
        code: entry.code,
        severity: entry.severity,
        message: entry.message,
        project: project.info.name,
        ...(entry.file === undefined ? {} : { file: join(projectDir, entry.file) }),
      });
    }
    const moduleLinks: Record<TModuleId, ILinkedReference[]> = {};
    for (const record of Object.values(tree.modules)) {
      if (record.kind === 'entry' || record.file === undefined) {
        continue;
      }
      const configFile = join(
        projectDir === configDir
          ? ''
          : projectDir.slice(configDir === '' ? 0 : configDir.length + 1),
        record.file,
      );
      const module = extraction.modules.find((entry) => entry.file === configFile);
      if (module !== undefined && module.links.length > 0) {
        moduleLinks[record.id] = resolveLinks(state, module.links, {
          project,
          configDir,
          file: configFile,
        });
      }
    }
    return {
      info: project.info,
      status: 'documented',
      typescriptVersion: extraction.typescriptVersion,
      tree,
      moduleLinks,
    };
  });
  diagnostics.push(...state.diagnostics);
  return {
    schemaVersion: MODEL_SCHEMA_VERSION,
    manager: input.manager,
    projects,
    symbols: Object.fromEntries(state.symbols),
    diagnostics,
  };
}
