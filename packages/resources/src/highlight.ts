/**
 * @fileoverview
 * @summary Colors code with Shiki when the docs are built: each part of the code gets the class of its role.
 * @description
 * Shiki reads code with the grammars of VS Code. It runs in the build, so the browser gets only
 * HTML: no highlighter to load, and the colors also show on a page from disk.
 *
 * ```text
 *   const q = 1; --> Shiki, with THEME --> <span class="tdc-keyword">const</span> q = <span class="tdc-number">1</span>;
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
 * The signatures of the symbols use the same classes. The code is never compiled and never run.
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

import { createRequire } from 'node:module';

import {
  createHighlighterCoreSync,
  type HighlighterCore,
  type LanguageRegistration,
  type ThemeRegistration,
} from '@shikijs/core';
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript';

import { escape } from './escape.ts';

/**
 * @summary The scopes of the grammars for each role. A scope that is more exact wins, as in VS Code.
 * @description The groups follow the themes Light+ and Dark+ of VS Code. The key is also the class, after `tdc-`.
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const ROLES: Readonly<Record<string, readonly string[]>> = {
  keyword: [
    'keyword',
    'storage',
    'constant.language',
    'variable.language',
    'entity.name.tag',
    'punctuation.definition.tag',
    'markup.heading',
    'keyword.operator.new',
    'keyword.operator.expression',
    'keyword.operator.logical.python',
  ],
  control: ['keyword.control', 'keyword.other.using', 'keyword.operator.delete'],
  type: [
    'entity.name.type',
    'entity.name.class',
    'entity.name.namespace',
    'entity.other.inherited-class',
    'support.type',
    'support.class',
    'storage.type.annotation',
  ],
  name: ['entity.name.function', 'support.function', 'entity.name.command'],
  param: [
    'variable',
    'support.variable',
    'support.type.property-name',
    'entity.other.attribute-name',
    'entity.name.tag.yaml',
    'meta.object-literal.key',
  ],
  string: ['string', 'markup.deleted', 'markup.inline.raw'],
  number: ['constant.numeric', 'keyword.other.unit', 'markup.inserted'],
  comment: ['comment', 'punctuation.definition.comment'],
  // These scopes are a part of a scope above, and have the color of plain text.
  '': [
    'keyword.operator',
    'punctuation.definition.variable',
    'punctuation.separator.key-value',
    'meta.template.expression',
    'string.unquoted.plain.out.yaml',
  ],
};

/**
 * @summary The names of the roles. The place of a role is its color in {@linkcode THEME}.
 * @type {readonly string[]}
 */
const NAMES: readonly string[] = ['', ...Object.keys(ROLES).filter((name) => name !== '')];

/**
 * @summary Returns the color that stands for a role in {@linkcode THEME}.
 * @param {string} role The role.
 * @returns {string} A color, such as `#000003` for the role at place 3.
 */
function colorOf(role: string): string {
  return `#${NAMES.indexOf(role).toString(16).padStart(6, '0')}`;
}

/**
 * @summary The theme that gives a role in place of a color.
 * @type {ThemeRegistration}
 */
const THEME: ThemeRegistration = {
  name: 'tsdocurator',
  type: 'light',
  fg: colorOf(''),
  bg: '#ffffff',
  settings: [
    { settings: { foreground: colorOf(''), background: '#ffffff' } },
    ...Object.entries(ROLES).map(([role, scope]) => ({
      scope: [...scope],
      settings: { foreground: colorOf(role) },
    })),
  ],
};

/**
 * @summary A line with more characters than this stays plain. It is data, such as a minified file.
 * @type {number}
 */
const MAX_LINE = 2000;

/**
 * @summary The most results that stay in the memory. A site writes the same code for each language, and for the search.
 * @type {number}
 */
const MAX_KEPT = 5000;

/**
 * @summary Loads a grammar at its first use. A site needs only a few of the grammars, and each one takes time.
 * @type {NodeJS.Require}
 */
const require = createRequire(import.meta.url);

/**
 * @summary The highlighter, from the first code block.
 */
let highlighter: HighlighterCore | undefined;

/**
 * @summary The languages of the code blocks, with `true` for each one that has a grammar.
 * @type {Map<string, boolean>}
 */
const languages = new Map<string, boolean>();

/**
 * @summary The HTML of each code block, by language and code.
 * @type {Map<string, string>}
 */
const results = new Map<string, string>();

/**
 * @summary Loads the grammar of a language.
 * @param {HighlighterCore} core The highlighter.
 * @param {string} language The language, in lower case.
 * @returns {boolean} `false` when there is no grammar for it.
 */
function loadLanguage(core: HighlighterCore, language: string): boolean {
  // The name comes from a document of the user. It must be the name of one module, not a path.
  if (!/^[a-z][a-z0-9+#-]*$/.test(language) || language === 'index') {
    return false;
  }
  try {
    const { default: grammar } = require(`@shikijs/langs/${language}`) as {
      /** The grammar, after the grammars that it uses. */
      readonly default: LanguageRegistration[];
    };
    core.loadLanguageSync(grammar);
    return true;
  } catch {
    return false;
  }
}

/**
 * @summary Writes code as HTML, with a class for the role of each part.
 *
 * @description
 * The text of the HTML is always the text of the code, so a copy of a block gives the code. Code
 * in a language with no grammar gives escaped text with no classes, and so does code with no
 * language: it is often a diagram or the output of a program. The same code always gives the
 * same HTML. The caller puts it in a `<pre><code>` block.
 *
 * @example
 * Example 1: TypeScript
 * ```ts
 * highlightCode('return 1;', 'ts');
 * // '<span class="tdc-control">return</span> <span class="tdc-number">1</span>;'
 * ```
 *
 * @example
 * Example 2: A language with no grammar
 * ```ts
 * highlightCode('a < b', 'my-language'); // 'a &lt; b'
 * ```
 *
 * @param {string} code The code.
 * @param {string} language The language of the code fence, such as `ts`, `bash` or `json`. Can be empty.
 * @returns {string} The HTML.
 * @public
 */
export function highlightCode(code: string, language: string): string {
  const name = language.toLowerCase();
  const key = `${name}\n${code}`;
  const known = results.get(key);
  if (known !== undefined) {
    return known;
  }
  const plain = escape(code);
  let html = plain;
  if (name !== '' && languages.get(name) !== false) {
    highlighter ??= createHighlighterCoreSync({
      themes: [THEME],
      langs: [],
      // A grammar with an expression that JavaScript cannot have loses only that rule.
      engine: createJavaScriptRegexEngine({ forgiving: true }),
    });
    if (!languages.has(name)) {
      languages.set(name, loadLanguage(highlighter, name));
    }
    if (languages.get(name) === true) {
      html = colored(highlighter, code, name) ?? plain;
    }
  }
  if (results.size >= MAX_KEPT) {
    results.clear();
  }
  results.set(key, html);
  return html;
}

/**
 * @summary Asks Shiki for the parts of the code, and writes them.
 * @param {HighlighterCore} core The highlighter.
 * @param {string} code The code.
 * @param {string} language A language that has its grammar.
 * @returns {string | undefined} The HTML, or `undefined` when the parts do not give the code again.
 */
function colored(core: HighlighterCore, code: string, language: string): string | undefined {
  const lines = core.codeToTokensBase(code, {
    lang: language,
    theme: 'tsdocurator',
    tokenizeMaxLineLength: MAX_LINE,
    // A limit of time would give another result on a slow computer.
    tokenizeTimeLimit: 0,
  });
  const parts: Array<[role: string, text: string]> = [];
  const add = (role: string, text: string): void => {
    const last = parts.at(-1);
    // A space has no color, so it does not end a part. This keeps the HTML small.
    if (last !== undefined && (last[0] === role || text.trim() === '')) {
      last[1] += text;
    } else {
      parts.push([text.trim() === '' ? '' : role, text]);
    }
  };
  lines.forEach((line, index) => {
    if (index > 0) {
      add('', '\n');
    }
    for (const { content, color } of line) {
      add(NAMES[Number.parseInt((color ?? '').slice(1), 16)] ?? '', content);
    }
  });
  if (parts.map(([, text]) => text).join('') !== code.replace(/\r\n?/g, '\n')) {
    return undefined;
  }
  return parts
    .map(([role, text]) => {
      if (role === '') {
        return escape(text);
      }
      const end = text.trimEnd();
      return `<span class="tdc-${role}">${escape(end)}</span>${text.slice(end.length)}`;
    })
    .join('');
}
