/**
 * @fileoverview
 * @summary Colors code with Shiki when the docs are built: each part of the code gets the class of its role.
 * @description
 * Shiki reads code with the grammars of VS Code. It runs in the build, so the browser gets only
 * HTML: no highlighter to load, and the colors also show on a page from disk.
 *
 * ```text
 *   const q = 1; --> Shiki, with a theme of roles --> <span class="tdc-keyword">const</span> q = <span class="tdc-number">1</span>;
 *                                                        |
 *                       theme.css, .tdc-keyword --> --ds-code-keyword --> the color of the reader's theme
 * ```
 *
 * A theme of Shiki has colors, but the site has four themes, and a project can change each one. So
 * the theme of this file has a role in place of each color, and the CSS gives the color.
 *
 * | Role      | Class         | Such as                                 |
 * | --------- | ------------- | --------------------------------------- |
 * | `keyword` | `tdc-keyword` | `const`, `true`, a tag of HTML          |
 * | `control` | `tdc-control` | `import`, `return`, `if`                |
 * | `type`    | `tdc-type`    | `Promise`, `number`                     |
 * | `name`    | `tdc-name`    | a function, a command of a shell        |
 * | `param`   | `tdc-param`   | a variable, a key of JSON, an attribute |
 * | `string`  | `tdc-string`  | a string, a removed line of a diff      |
 * | `number`  | `tdc-number`  | a number, an added line of a diff       |
 * | `comment` | `tdc-comment` | a comment                               |
 *
 * The signatures of the symbols use the same classes. tsdocurator never compiles or runs the code.
 *
 * @example
 * Write a code block
 * ```ts
 * const html = `<pre><code>${highlightCode('const size = 2;', 'ts')}</code></pre>`;
 * ```
 *
 * @see {@link https://shiki.style Shiki}
 * @author MathAid
 */

export { highlightCode } from './highlight.ts';
