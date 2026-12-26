/**
 * @fileoverview
 * @summary The types of `client.js`: the pages of the docs, and the way from page to page.
 */

/**
 * @summary One part of a page: a landmark with its name.
 */
export interface IDocsRegion {
  /** The name of the landmark, for `aria-label`. */
  readonly label: string;
  /** The HTML in the landmark. */
  readonly html: string;
}

/**
 * @summary One page of the docs. The addresses in the HTML are addresses of the app.
 */
export interface IDocsPage {
  /** A value that is new for each page that shows. Use it as the key of the page, so the page gets new elements. */
  readonly key: string;
  /** The path of the page, such as `1.0.0/en/tree.html`. */
  readonly path: string;
  /** The language of the page. */
  readonly lang: string;
  /** The direction of the text. */
  readonly dir: 'ltr' | 'rtl';
  /** The title of the document. */
  readonly title: string;
  /** The classes of the element around the sidebar, the main part and the rail. */
  readonly layoutClass: string;
  /** The text of the link that skips to the content. */
  readonly skip: string;
  /** The HTML of the banners at the start of the page. It can be empty. */
  readonly notice: string;
  /** The HTML in the header: the name of the site, the search, the links, and the version. */
  readonly header: string;
  /** The packages and the modules, or `null`. */
  readonly bar: IDocsRegion | null;
  /** The symbols of the page, or `null`. */
  readonly sidebar: IDocsRegion | null;
  /** The HTML in the main part: the breadcrumbs, the content and the footer. */
  readonly main: string;
  /** The contents of the page and the Appearance panel, or `null`. */
  readonly rail: IDocsRegion | null;
  /** The social links, or `null`. */
  readonly social: IDocsRegion | null;
}

/**
 * @summary The docs: a store with the page that the reader sees.
 * @description
 * A framework shows `getPage()` each time that `subscribe` calls back, and calls `mounted` when
 * the page is in the document. The functions need no `this`.
 */
export interface IDocs {
  /** Loads the page of the address, and follows the links. Call it once. */
  readonly start: () => void;
  /** Returns the page, or `null` before the first one is there. */
  readonly getPage: () => IDocsPage | null;
  /** Calls a function for each new page. It returns a function that stops the calls. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Starts the search, the hover cards, the menus and the other parts of the page. Call it after the page is in the document. */
  readonly mounted: () => void;
  /** Goes to an address of the app. `isReplace` replaces the address of the history. */
  readonly navigate: (address: string, isReplace?: boolean) => Promise<void>;
}

/** The docs of this app. */
export declare const docs: IDocs;
