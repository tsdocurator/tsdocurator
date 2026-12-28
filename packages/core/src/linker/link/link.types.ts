/**
 * @fileoverview
 * @summary The types of the linker.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type {
  IDocSymbol,
  ILinkProject,
  IModelDiagnostic,
  IPage,
  TSymbolRef,
} from '../../model/linked/linked.types.ts';
import type { ITypeData } from '../../model/model.types.ts';
import type { IModuleRecord, IWorkspaceDiagnostic } from '../../model/workspace/workspace.types.ts';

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
export interface IOwned {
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
export interface IState {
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
 * @summary A module record and the project that has it.
 */
export interface IModuleMatch {
  /** The project. */
  readonly project: ILinkProject;
  /** The module record. */
  readonly record: IModuleRecord;
}
