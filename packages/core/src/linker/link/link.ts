/**
 * @fileoverview
 * @summary The linker: turns the extractions and module trees of a workspace into one linked {@linkcode IDocModel}.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { NODE_KIND, TAG } from '../../doctree/doctree.const.ts';
import type { IReference } from '../../doctree/doctree.types.ts';
import { parseReference } from '../../doctree/reference/index.ts';
import { DIAGNOSTIC_SOURCE, PROJECT_STATUS } from '../../model/linked/linked.const.ts';
import type {
  IDocModel,
  IDocSymbol,
  ILinkedReference,
  ILinkProject,
  ILinkTarget,
  IModelDiagnostic,
  IPage,
  IProjectModel,
  TSymbolRef,
} from '../../model/linked/linked.types.ts';
import { MODIFIER, SEVERITY, SYMBOL_KIND } from '../../model/model.const.ts';
import type {
  IDecoratorUsage,
  IHeritage,
  ILinkResolution,
  ISignature,
  ITypeText,
  TSymbolId,
} from '../../model/model.types.ts';
import { MODULE_KIND } from '../../model/workspace/workspace.const.ts';
import type { IModuleTree, TModuleId } from '../../model/workspace/workspace.types.ts';
import { MODEL_SCHEMA_VERSION } from '../../plugin/index.ts';
import { DOT_PARENTS, HOLDERS, MEMBER_KINDS } from './link.const.ts';
import type { ILinkInput, IOwned, IState } from './link.types.ts';
import {
  convertTree,
  convertType,
  descend,
  folderOf,
  formatName,
  join,
  joinUp,
  keyOf,
  mapTarget,
  memberOf,
  mergeDoc,
  moduleOf,
  overridden,
  signatureOf,
  textOfBlock,
} from './link.utils.ts';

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
      source: DIAGNOSTIC_SOURCE.LINK,
      code: 'duplicate-ref',
      severity: SEVERITY.WARNING,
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
    // The id of a key of a constant object has a dot also, as in the code: LIMITS.jobs.
    const dot =
      memberId.startsWith(`${id}.`) ||
      member.modifiers.includes(MODIFIER.STATIC) ||
      member.kind === SYMBOL_KIND.ENUM_MEMBER ||
      DOT_PARENTS.includes(symbol.kind);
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
  const since = symbol.doc === undefined ? undefined : textOfBlock(symbol.doc, TAG.SINCE);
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
 * With an import path, the linker finds the module in the module trees and the name in its exports.
 * With no import path, it tries a member of the current class, and then the exports of the current
 * file. Then it looks for a top-level name that only one symbol has, in the project and in the
 * workspace.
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
      symbol === undefined ? undefined : HOLDERS.includes(symbol.kind) ? symbol.id : symbol.parent;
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
          source: DIAGNOSTIC_SOURCE.LINK,
          code: 'ambiguous-link',
          severity: SEVERITY.WARNING,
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
        source: DIAGNOSTIC_SOURCE.LINK,
        code: 'unresolved-link',
        severity: SEVERITY.WARNING,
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
 * @summary Applies `{@inheritDoc}` and the Javadoc inheritance of a comment to every symbol.
 * @description
 * A symbol inherits when its comment has an `{@inheritDoc}` tag (block or inline). A member with no
 * comment also inherits when it overrides or implements a documented member. The source is the
 * reference of the tag when it has one, else the overridden member.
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
      doc?.blocks.find((block) => block.canonicalName === TAG.INHERIT_DOC) ??
      doc?.body.find(
        (node) => node.kind === NODE_KIND.INLINE_TAG && node.canonicalName === TAG.INHERIT_DOC,
      );
    const member = symbol.parent !== undefined && MEMBER_KINDS.includes(symbol.kind);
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
          source: DIAGNOSTIC_SOURCE.LINK,
          code: 'no-inherit-source',
          severity: SEVERITY.WARNING,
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
 * @summary Links the extractions and module trees of a workspace into one documentation model.
 *
 * @description
 * The function gives each documented symbol a reference at its page (the module and the name of its
 * module tree). It converts the provisional ids and paths of the extractions, and the module trees.
 * It resolves every reference of a doc comment, with the result of the checker or by name. It also
 * picks overloads, and applies `{@inheritDoc}` and `@since`. It collects every problem of the build
 * in one list: compile errors, comment problems, workspace problems and link problems.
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
    (project) =>
      project.extraction?.status === PROJECT_STATUS.DOCUMENTED && project.tree !== undefined,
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
    source: DIAGNOSTIC_SOURCE.WORKSPACE,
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
      return { info: project.info, status: PROJECT_STATUS.SKIPPED };
    }
    if (!seenConfigs.has(configDir)) {
      seenConfigs.add(configDir);
      for (const problem of extraction.diagnostics) {
        diagnostics.push({
          source: DIAGNOSTIC_SOURCE.PROGRAM,
          code: problem.code === 0 ? 'typescript' : `TS${problem.code}`,
          severity: SEVERITY.ERROR,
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
            source: DIAGNOSTIC_SOURCE.DOC,
            code: 'tsdoc-config',
            severity: SEVERITY.WARNING,
            message: problem.message,
            file,
          });
        }
      }
      for (const problem of extraction.docProblems) {
        diagnostics.push({
          source: DIAGNOSTIC_SOURCE.DOC,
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
    if (extraction.status !== PROJECT_STATUS.DOCUMENTED || project.tree === undefined) {
      return {
        info: project.info,
        status: PROJECT_STATUS.FAILED,
        typescriptVersion: extraction.typescriptVersion,
      };
    }
    const tree = convertTree(state, project.tree, configDir);
    const projectDir = project.info.dir;
    for (const entry of project.tree.diagnostics) {
      diagnostics.push({
        source: DIAGNOSTIC_SOURCE.WORKSPACE,
        code: entry.code,
        severity: entry.severity,
        message: entry.message,
        project: project.info.name,
        ...(entry.file === undefined ? {} : { file: join(projectDir, entry.file) }),
      });
    }
    const moduleLinks: Record<TModuleId, ILinkedReference[]> = {};
    for (const record of Object.values(tree.modules)) {
      if (record.kind === MODULE_KIND.ENTRY || record.file === undefined) {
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
      status: PROJECT_STATUS.DOCUMENTED,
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
