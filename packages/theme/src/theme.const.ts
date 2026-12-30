/**
 * @fileoverview
 * @summary The constants of the theme.
 * @description
 * Two of them name a place in the storage of the browser. The browser scripts of the site use the same names.
 * @author MathAid
 */

/**
 * @summary The Google Fonts style sheet of the three faces of the deck.
 * @description
 * A site serves these faces itself. Give this address as the `fonts` option to load them from Google.
 * Then each page waits for the server of Google.
 * @type {string}
 * @public
 */
export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:ital,wght@0,400;0,500;0,700;1,400&family=Wire+One&display=swap';

/**
 * @summary The storage key of the tsdocurator appearance choices that WebKrnl does not have.
 * @type {string}
 * @public
 */
export const APPEARANCE_STORAGE_KEY = 'tdc:appearance';

/**
 * @summary The storage key that records a closed icon notice.
 * @type {string}
 * @public
 */
export const ICON_NOTICE_STORAGE_KEY = 'tdc:notice:icons';

/**
 * @summary The order of the cascade layers of the site style sheet. The component CSS repeats it.
 * @type {string}
 */
export const LAYER_ORDER =
  '@layer tdc.reset, tdc.tokens, tdc.base, tdc.layout, tdc.components, tdc.responsive;';
