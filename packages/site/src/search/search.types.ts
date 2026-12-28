/**
 * @fileoverview
 * @summary The types of the search index.
 * @description
 * The file has no run-time code, so an import of it closes no cycle.
 * @author MathAid
 */

/**
 * @summary One row of the search index: name, owner, kind, page, anchor and place.
 * @public
 */
export type TSearchEntry = readonly [
  name: string,
  owner: string,
  kind: number,
  page: number,
  anchor: string,
  place: number,
];

/**
 * @summary The search index of a site, as the search core reads it.
 * @public
 */
export interface ISearchIndex {
  /** The version and locale folder of the pages, for example `1.0.0/en`. Page paths are relative to it. */
  readonly prefix: string;
  /** The kinds of the entries: icon names such as `class` or `page`. */
  readonly kinds: readonly string[];
  /** The paths of the pages, relative to `prefix`. */
  readonly pages: readonly string[];
  /** The module ids and package names that the entries belong to. */
  readonly places: readonly string[];
  /** The entries. */
  readonly entries: readonly TSearchEntry[];
}

/**
 * @summary One row of a packed search index: `[name, kind]`, then what differs from the row before it.
 * @description
 * | Row                                      | Means                                             |
 * | ---------------------------------------- | ------------------------------------------------- |
 * | `[name, kind]`                           | the owner, the page and the place of the last row |
 * | `[name, kind, anchor]`                   | the same, with an anchor that is not the usual one |
 * | `[name, kind, owner, page, place]`       | all three are new                                 |
 * | `[name, kind, owner, page, place, anchor]` | all three, and the anchor                       |
 *
 * The usual anchor of a row with an owner is its name, and a row with no owner has none. The
 * anchor `1` means the slug of the name, for the headings of documents.
 * @public
 */
export type TPackedEntry = ReadonlyArray<string | number>;

/**
 * @summary One page of a packed search index: its folder, and its file name when no other part of the index has it.
 * @description
 * | Form             | The file                                                       |
 * | ---------------- | -------------------------------------------------------------- |
 * | `folder`         | has the name of the first entry of the page, as a symbol page has |
 * | `[folder]`       | `index.html`                                                   |
 * | `[folder, name]` | has another name, for example of a document                    |
 * @public
 */
export type TPackedPage = number | readonly [folder: number, name?: string];

/**
 * @summary The search index as the script has it, with no text twice.
 * @public
 */
export interface IPackedSearchIndex {
  /** The version and locale folder of the pages. */
  readonly prefix: string;
  /** The kinds of the entries. */
  readonly kinds: readonly string[];
  /** The folders of the pages, relative to `prefix`, each with a `/` at its end. */
  readonly folders: readonly string[];
  /** The pages, with no `.html`. */
  readonly pages: readonly TPackedPage[];
  /** The module ids and package names. */
  readonly places: readonly string[];
  /** The owners of members and headings. The first is the empty owner. */
  readonly owners: readonly string[];
  /** The rows. */
  readonly entries: readonly TPackedEntry[];
}
