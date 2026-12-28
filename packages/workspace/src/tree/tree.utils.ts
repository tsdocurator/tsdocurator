/**
 * @fileoverview
 * @summary The helpers of the module tree.
 * @description
 * They have no state and no I/O.
 * @author MathAid
 */

import {
  SEVERITY,
  type IModuleExtraction,
  type IWorkspaceDiagnostic,
  type TSymbolId,
} from '@tsdocurator/core/model';

import type { IEdge } from './tree.types.ts';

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
 * @summary Returns the file part of a symbol id: the text before the first `:`.
 * @param {TSymbolId} id The symbol id.
 * @returns {string} The file, relative to the folder of the config.
 */
export function fileOfId(id: TSymbolId): string {
  return id.slice(0, id.indexOf(':'));
}

/**
 * @summary Finds names that two `export *` statements of one module both export (R-04).
 * @description
 * TypeScript drops such a name from the module without an error, unless the module
 * exports it itself or names it in an `export { }`.
 * @param {string} project The project name.
 * @param {ReadonlyMap<string, IModuleExtraction>} modules The modules, by file relative to the project.
 * @param {(path: string) => string | undefined} local Turns a config-relative path into a project-relative path.
 * @returns {IWorkspaceDiagnostic[]} One problem for each dropped name.
 */
export function conflictsOf(
  project: string,
  modules: ReadonlyMap<string, IModuleExtraction>,
  local: (path: string) => string | undefined,
): IWorkspaceDiagnostic[] {
  const problems: IWorkspaceDiagnostic[] = [];
  for (const [file, module] of modules) {
    const stars = module.reexports.filter(
      (reexport) => reexport.names.length === 0 && reexport.namespace === undefined,
    );
    if (stars.length < 2) {
      continue;
    }
    const explicit = new Set([
      ...module.exports.filter((entry) => entry.local).map((entry) => entry.name),
      ...module.reexports.flatMap((reexport) => reexport.names.map((name) => name.exported)),
    ]);
    const sources = new Map<string, string[]>();
    for (const star of stars) {
      const target = star.file === undefined ? undefined : local(star.file);
      for (const entry of (target === undefined ? undefined : modules.get(target))?.exports ?? []) {
        if (entry.name !== 'default') {
          sources.set(entry.name, [...(sources.get(entry.name) ?? []), star.specifier]);
        }
      }
    }
    for (const [name, from] of sources) {
      if (from.length > 1 && !explicit.has(name)) {
        problems.push({
          code: 'export-conflict',
          severity: SEVERITY.WARNING,
          message: `"${name}" comes from more than one "export *" (${from.join(', ')}). TypeScript drops it from this module with no error. Export it by name to choose one.`,
          project,
          file,
        });
      }
    }
  }
  return problems;
}

/**
 * @summary Finds cycles of re-exports between the files of a project.
 * @param {string} project The project name.
 * @param {ReadonlyMap<string, readonly IEdge[]>} edges The re-export edges, by file.
 * @returns {IWorkspaceDiagnostic[]} One problem for each cycle.
 */
export function cyclesOf(
  project: string,
  edges: ReadonlyMap<string, readonly IEdge[]>,
): IWorkspaceDiagnostic[] {
  const problems: IWorkspaceDiagnostic[] = [];
  const done = new Set<string>();
  const reported = new Set<string>();
  const visit = (file: string, path: string[]): void => {
    const index = path.indexOf(file);
    if (index >= 0) {
      const cycle = path.slice(index);
      const key = [...cycle].sort().join('|');
      if (!reported.has(key)) {
        reported.add(key);
        problems.push({
          code: 'reexport-cycle',
          severity: SEVERITY.WARNING,
          message: `These files re-export each other in a cycle: ${[...cycle, file].join(' -> ')}.`,
          project,
          file,
        });
      }
      return;
    }
    if (done.has(file)) {
      return;
    }
    for (const edge of edges.get(file) ?? []) {
      visit(edge.to, [...path, file]);
    }
    done.add(file);
  };
  for (const file of edges.keys()) {
    visit(file, []);
  }
  return problems;
}
