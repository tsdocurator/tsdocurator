/**
 * @fileoverview
 * @summary The types of the writers of a page.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary One part of a page: a landmark with its name.
 * @public
 */
export interface IPageRegion {
  /** The name of the landmark, for screen readers. */
  readonly label: string;
  /** The HTML in the landmark. */
  readonly html: string;
}

/**
 * @summary The favicon of a page.
 * @public
 */
export interface IPageIcon {
  /** The output path of the image. */
  readonly path: string;
  /** The hash of the build that wrote the image, for its address. */
  readonly build: string;
  /** The media type, such as `image/svg+xml`. */
  readonly type: string;
  /** The sizes of the image, such as `32x32`, or `any` for an SVG. */
  readonly sizes?: string;
  /** The color scheme of the system that the image is for. Not there for the only favicon of a site. */
  readonly scheme?: 'light' | 'dark';
}

/**
 * @summary Everything that one page shows.
 * @public
 */
export interface IPageParts {
  /** The output path of the page, such as `1.0.0/en/tree.html`. */
  readonly path: string;
  /** The language of the page. */
  readonly lang: string;
  /** The direction of the text. */
  readonly dir: 'ltr' | 'rtl';
  /** The title of the document, as plain text. */
  readonly title: string;
  /** The columns: the sidebar and the rail, one wide column, or one column with no sidebar and no rail. */
  readonly layout: 'page' | 'wide' | 'single';
  /** The data attributes of the root element, for the scripts of the page. */
  readonly attributes: Readonly<Record<string, string>>;
  /** The same page in every language of the site: the output path, by locale. */
  readonly alternates: Readonly<Record<string, string>>;
  /** The favicon, or one for each color scheme with the light one last. */
  readonly icons?: readonly IPageIcon[];
  /** The font style sheet of the theme, when it has one. */
  readonly fonts?: string;
  /** The hash of the build, for the addresses of the styles and the scripts (R-18). */
  readonly build: string;
  /** The output paths of the style sheets. */
  readonly styles: readonly string[];
  /** The output paths of the scripts, in their order. The first ones run before the page shows. */
  readonly scripts: readonly string[];
  /** The text of the link that skips to the content. */
  readonly skip: string;
  /** The HTML of the banners at the start of the page. */
  readonly notice: string;
  /** The HTML in the header. */
  readonly header: string;
  /** The bar of the packages and the modules. A page of the root has none. */
  readonly bar?: IPageRegion;
  /** The sidebar. A page with one column has none. */
  readonly sidebar?: IPageRegion;
  /** The HTML in the main part: the breadcrumbs, the content and the footer. */
  readonly main: string;
  /** The contents of the page and the Appearance panel. A page with one column has none. */
  readonly rail?: IPageRegion;
  /** The floating pill with the social links, when the site has them. */
  readonly social?: IPageRegion;
}

/**
 * @summary A page as a JSON file: the content of `public/tsdocurator-data/<path>.json` in a framework project.
 * @public
 */
export interface IPageRecord extends Omit<IPageParts, 'build' | 'styles' | 'scripts'> {
  /** The version of the format. */
  readonly format: 1;
  /** The style sheets, relative to the folder of the data, with the hash of the build. */
  readonly styles: readonly string[];
  /** The scripts, relative to the folder of the data, with the hash of the build. */
  readonly scripts: readonly string[];
  /** The scripts that only the content server has, by their output path. Only a page of the protected folder has them. */
  readonly lockedScripts?: readonly string[];
}

/**
 * @summary A redirect as a JSON file: an address of `latest/`, a page that moved, or the root of the site.
 * @public
 */
export interface IRedirectRecord {
  /** The version of the format. */
  readonly format: 1;
  /** The output path of the target. */
  readonly redirect: string;
  /** The page that the reader wanted, when the target is another one. The target shows a note. */
  readonly was?: string;
  /** The output path of the target in each language, for the root: the reader gets their own language. */
  readonly locales?: Readonly<Record<string, string>>;
}

/**
 * @summary Writes the pages of a site in one format.
 * @internal
 */
export interface IPageWriter {
  /** Returns the path of the file of a page. */
  readonly file: (path: string) => string;
  /** Writes a page. */
  readonly page: (parts: IPageParts) => string;
  /** Writes a redirect. */
  readonly redirect: (from: string, to: string, was?: string) => string;
  /** Changes a page that is written already: the attributes of its HTML, and the scripts that need the token of the reader (see `lockAddresses`). */
  readonly lock: (page: string, change: IPageLock) => string;
  /** Adds a data attribute with no value to the root element of a page that is written already. */
  readonly mark: (page: string, attribute: string) => string;
  /** Writes the redirect of the root, with the target in each language. Default: the page of `version-pages.ts`. */
  readonly start?: (to: string, locales: Readonly<Record<string, string>>) => string;
  /** `true` when the site needs a page for an address that it does not have. The server of a static site has its own. */
  readonly hasNotFound: boolean;
}

/**
 * @summary What {@linkcode IPageWriter.lock} does with a page.
 * @internal
 */
export interface IPageLock {
  /** Changes a part of the HTML. */
  readonly html: (html: string) => string;
  /** Tells if an output path needs the token of the reader. */
  readonly isLocked: (path: string) => boolean;
}
