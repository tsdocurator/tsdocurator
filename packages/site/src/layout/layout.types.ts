/**
 * @fileoverview
 * @summary The types of the page layout.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

import type { IProjectModel, TModuleId, TSymbolRef } from '@tsdocurator/core/model';

/**
 * @summary One step of the breadcrumbs.
 * @internal
 */
export interface ICrumb {
  /** The text of the step. */
  readonly label: string;
  /** The output path of the step, when it is a link. */
  readonly path?: string;
}

/**
 * @summary One entry of "On this page".
 * @internal
 */
export interface ITocEntry {
  /** The id of the section. */
  readonly id: string;
  /** The text of the entry. */
  readonly label: string;
  /** The entries under this one, such as the methods under "Methods". They show in code font. */
  readonly children?: readonly ITocEntry[];
  /** Shows the children in the text font, for the headings of a document. */
  readonly plain?: boolean;
  /** The language of the text, when it is not the language of the page. */
  readonly lang?: string;
}

/**
 * @summary The parts of one page that the layout puts together.
 * @internal
 */
export interface IShell {
  /** The output path of the page. */
  readonly path: string;
  /** The title of the page, before the site title. */
  readonly title: string;
  /** The project of the page, for the package bar and the module tree. */
  readonly project?: IProjectModel;
  /** The module of the page, for the module tab and the symbols of the sidebar. */
  readonly module?: TModuleId;
  /** The symbol of the page, to mark it in the sidebar. */
  readonly symbol?: TSymbolRef;
  /** The breadcrumbs, from the overview to the page. */
  readonly crumbs: readonly ICrumb[];
  /** The HTML of the main part. */
  readonly main: string;
  /** The entries of "On this page". */
  readonly toc: readonly ITocEntry[];
  /** `true` to show the news at the end of the page, as on the symbol page of the deck. */
  readonly news?: boolean;
  /** `true` for a resource page or the list of resources, to mark the link in the header. */
  readonly resource?: boolean;
  /** The HTML of the sidebar, in place of the symbols of the module. */
  readonly sidebar?: string;
  /** `true` for a page that takes the whole width: no sidebar, and the rail is under the page. */
  readonly wide?: boolean;
  /** `true` for the public page in place of a protected page: it asks the reader to sign in. */
  readonly isLocked?: boolean;
}
