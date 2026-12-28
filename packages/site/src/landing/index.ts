/**
 * @fileoverview
 * @summary Writes the overview page: the landing page of the config, or the README of the root, and the table of the packages.
 * @description
 * The overview is the first page of each version and language, at `<version>/<locale>/index.html`.
 * Its content comes from the first of these that the site has:
 *
 * 1. The landing page of the config (`landing`): a Markdown file, or an HTML file. The HTML goes
 *    into the page as the owner wrote it, with its local addresses changed to the addresses of
 *    the site.
 * 2. The README of the workspace root.
 * 3. The title of the site.
 *
 * ```text
 *   +--------------------------------------------------+
 *   | header, package bar                              |
 *   +---------+--------------------------+-------------+
 *   | sidebar | landing page or README   | On this page|
 *   |         | Packages (table)         | Appearance  |
 *   |         | News                     |             |
 *   +---------+--------------------------+-------------+
 *   With the layout "wide", the page takes the whole width.
 * ```
 *
 * @example
 * Write the overview of a site
 * ```ts
 * files.set(site.plan.overview, overviewPage(site));
 * ```
 * @author MathAid
 */

export { overviewPage } from './landing.ts';
