/**
 * @fileoverview
 * @summary The types of the example files.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IExample, IExampleFile, IModelDiagnostic } from '@tsdocurator/core/model';
import type Token from 'markdown-it/lib/token.mjs';

import type { IResourceProject } from '../discover/discover.types.ts';

/**
 * @summary The options of {@linkcode discoverExamples}.
 * @public
 */
export interface IDiscoverExamplesOptions {
  /** The projects whose folders are read. */
  readonly projects: readonly IResourceProject[];
  /** Globs of files to leave out, relative to the workspace root. */
  readonly exclude?: readonly string[];
  /** Folders to leave out, relative to the workspace root: the resource folders, whose files are pages. */
  readonly skip?: readonly string[];
}

/**
 * @summary What {@linkcode discoverExamples} found.
 * @public
 */
export interface IExampleDiscovery {
  /** The example files, in path order. */
  readonly files: readonly IExampleFile[];
  /** The problems of the format. */
  readonly diagnostics: readonly IModelDiagnostic[];
}

/**
 * @summary A problem of an example file: the code, the text and the line.
 * @public
 */
export interface IExampleProblem {
  /** The code of the problem, such as `example-marker`. */
  readonly code: string;
  /** The text for the user. */
  readonly message: string;
  /** The line of the text, from 1. */
  readonly line: number;
}

/**
 * @summary The result of {@linkcode parseExamples}.
 * @public
 */
export interface IParsedExamples {
  /** The first `#` heading, in Markdown, when there is one. */
  readonly title?: string;
  /** The Markdown between the title and the first example. */
  readonly intro: string;
  /** The examples, in order. An example with no marker has the slug of its title as id. */
  readonly examples: readonly IExample[];
  /** The problems of the format. */
  readonly problems: readonly IExampleProblem[];
}

/**
 * @summary The attributes of an example marker.
 */
export interface IMarker {
  /** The attributes, by name. */
  readonly attributes: Readonly<Record<string, string>>;
  /** The first line after the marker, from 0. */
  readonly end: number;
}

/**
 * @summary A `##` section of an example file, as lines and tokens.
 */
export interface ISection {
  /** The title, in Markdown. */
  readonly title: string;
  /** The line of the heading, from 0. */
  readonly line: number;
  /** The first line of the content, from 0. */
  readonly start: number;
  /** The line after the content, from 0. */
  readonly end: number;
  /** The blocks of the content at the top level. */
  readonly blocks: readonly Token[];
}
