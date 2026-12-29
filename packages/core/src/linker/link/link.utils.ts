/**
 * @fileoverview
 * @summary The helpers of the linker.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import { NODE_KIND, TAG } from '../../doctree/doctree.const.ts';
import type {
  IBlockTagNode,
  IDocComment,
  IReference,
  TInlineNode,
} from '../../doctree/doctree.types.ts';
import type { IDocSymbol, TSymbolRef } from '../../model/linked/linked.types.ts';
import { MODIFIER } from '../../model/model.const.ts';
import type { ITypeText, TSymbolId } from '../../model/model.types.ts';
import type { ICanonicalPlace, IModuleTree } from '../../model/workspace/workspace.types.ts';
import { ID_PARTS, IDENTIFIER } from './link.const.ts';
import type { IModuleMatch, IState } from './link.types.ts';

/**
 * @summary Returns the folder part of a path.
 * @param {string} path The path, with `/` separators.
 * @returns {string} The folder, or `''`.
 */
export function folderOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

/**
 * @summary Joins a config folder and a path relative to it.
 * @param {string} folder The folder, relative to the workspace root.
 * @param {string} path The path, relative to the folder.
 * @returns {string} The path relative to the workspace root.
 */
export function join(folder: string, path: string): string {
  return folder === '' ? path : `${folder}/${path}`;
}

/**
 * @summary Joins a config folder and a path that can go up, for example `../../tsdoc.json`.
 * @param {string} folder The folder, relative to the workspace root.
 * @param {string} path The path, relative to the folder.
 * @returns {string} The path relative to the workspace root, without `..` where that is possible.
 */
export function joinUp(folder: string, path: string): string {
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
export function formatName(name: string): string {
  return IDENTIFIER.test(name) || /^\[.+\]$/.test(name) ? name : JSON.stringify(name);
}

/**
 * @summary Makes the key of a provisional id.
 * @param {string} configDir The config folder.
 * @param {TSymbolId} id The provisional id.
 * @returns {string} The key.
 */
export function keyOf(configDir: string, id: TSymbolId): string {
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
export function mapTarget(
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
export function convertType(state: IState, configDir: string, type: ITypeText): ITypeText {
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
        // A foreign reference that does not map is a workspace file. The function does not keep its
        // relative path, so no path outside the workspace can be in the model (R-06).
        ...(ref === undefined && reference.external !== undefined && reference.foreign === undefined
          ? { external: reference.external }
          : {}),
      };
    }),
  };
}

/**
 * @summary Returns the text of the first block tag with a name, such as the version of `@since`.
 * @param {IDocComment} doc The comment.
 * @param {string} name The main name of the tag.
 * @returns {string | undefined} The text, or `undefined` when there is no such tag.
 */
export function textOfBlock(doc: IDocComment, name: string): string | undefined {
  const block = doc.blocks.find((tag) => tag.canonicalName === name);
  if (block === undefined) {
    return undefined;
  }
  const text = block.content
    .map((node) =>
      node.kind === NODE_KIND.TEXT ? node.text : node.kind === NODE_KIND.CODE_SPAN ? node.code : '',
    )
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
export function memberOf(state: IState, ref: TSymbolRef, name: string): TSymbolRef | undefined {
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
export function descend(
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
 * @summary Finds the module record of an import path or a module id in all projects.
 * @param {IState} state The link state.
 * @param {string} importPath The import path or module id.
 * @returns {IModuleMatch | undefined} The project and the record.
 */
export function moduleOf(state: IState, importPath: string): IModuleMatch | undefined {
  for (const project of state.input.projects) {
    const record = project.tree?.modules[importPath];
    if (record !== undefined) {
      return { project, record };
    }
  }
  return undefined;
}

/**
 * @summary Picks the overload that a parameter list or an overload number names.
 * @param {IState} state The link state.
 * @param {TSymbolRef} ref The target symbol.
 * @param {IReference | undefined} reference The parsed reference.
 * @returns {number | undefined} The position of the signature, or `undefined` when the reference names none or none matches.
 */
export function signatureOf(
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
 * @summary Finds the member that a member overrides or implements, in the `extends` and `implements` types of its parent.
 * @param {IState} state The link state.
 * @param {IDocSymbol} symbol The member.
 * @returns {TSymbolRef | undefined} The member of a base type with the same name, or `undefined`.
 */
export function overridden(state: IState, symbol: IDocSymbol): TSymbolRef | undefined {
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
      state.symbols.get(match)?.modifiers.includes(MODIFIER.STATIC) ===
        symbol.modifiers.includes(MODIFIER.STATIC)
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
export function mergeDoc(own: IDocComment | undefined, source: IDocComment): IDocComment {
  if (own === undefined) {
    return source;
  }
  const isInherit = (node: TInlineNode): boolean =>
    node.kind === NODE_KIND.INLINE_TAG && node.canonicalName === TAG.INHERIT_DOC;
  const meaningful = own.body.some(
    (node) => !(node.kind === NODE_KIND.TEXT && node.text.trim() === '') && !isInherit(node),
  );
  const body = own.body.some(isInherit)
    ? own.body.flatMap((node) => (isInherit(node) ? [...source.body] : [node]))
    : meaningful
      ? own.body
      : source.body;
  const blocks = own.blocks.filter((block) => block.canonicalName !== TAG.INHERIT_DOC);
  const has = (block: IBlockTagNode): boolean =>
    blocks.some(
      (mine) =>
        mine.canonicalName === block.canonicalName &&
        (block.parameter === undefined || mine.parameter?.name === block.parameter.name),
    );
  return { ...own, body, blocks: [...blocks, ...source.blocks.filter((block) => !has(block))] };
}

/**
 * @summary Converts a module tree: canonical keys and export targets become symbol references.
 * @param {IState} state The link state.
 * @param {IModuleTree} tree The tree.
 * @param {string} configDir The config folder of its project.
 * @returns {IModuleTree} The converted tree.
 */
export function convertTree(state: IState, tree: IModuleTree, configDir: string): IModuleTree {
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
