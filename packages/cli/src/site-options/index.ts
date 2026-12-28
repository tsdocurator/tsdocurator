/**
 * @fileoverview
 * @summary Turns a loaded config into the options of `generateSite`: the theme, the header, the social links and the news.
 * @description
 * The config file uses the names of the user (section 19 of `docs/ARCHITECTURE.md`). The
 * generator and the theme use their own option shapes. This file maps one to the other:
 *
 * | Config                      | Generator option                                       |
 * | --------------------------- | ------------------------------------------------------ |
 * | `theme.fonts.stylesheet`    | `theme.fonts` (URL, or `false` for no link)            |
 * | `theme.fonts.heading` …     | the tokens `font.family.heading`, `.body`, `.code`     |
 * | `theme.tokens`              | `theme.tokens`: the default token set with the values  |
 * | `theme.icons`, `iconOverrides`, `css` | paths from the config folder; `css` is read |
 * | `site.header.links`, `site.social` | `headerLinks`, `social`                         |
 * | `site.news.feed`            | `news`: the entries that `loadNews` reads now          |
 * | `site.logo`, `site.favicon` | `brand`, with the size and the hash of each image       |
 * | `site.source`               | `source`; the build adds the commit                    |
 * | `playground`                | `playground`, with the text of each `package.json`     |
 * | `landing`                   | `landing`: the file itself is in the model             |
 * | `signIn`                    | `signIn`, with the text of the handlers                |
 *
 * @example
 * Make the generator options of a config
 * ```ts
 * const { options, warnings } = await siteOptions(await loadConfig('/repo'));
 * ```
 * @author MathAid
 */

export { factsFolder, isLoopback, landingFile, protectedFolder } from './site-options.utils.ts';
export { hasOtherPages, siteOptions } from './site-options.ts';
export type { ISiteOptions } from './site-options.types.ts';
