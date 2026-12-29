/**
 * @fileoverview
 * @summary Colors code with Shiki when the docs are built: each part of the code gets the class of its role.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import {
  createHighlighterCoreSync,
  type HighlighterCore,
  type ThemeRegistration,
} from '@shikijs/core';
import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript';
import { escape } from '../resources.utils.ts';
import { MAX_KEPT, MAX_LINE, NAMES, ROLES } from './highlight.const.ts';
import { readGrammar } from './highlight.io.ts';
import { colorOf } from './highlight.utils.ts';

/**
 * @summary The theme that gives a role in place of a color.
 * @returns {ThemeRegistration} The theme.
 */
function roleTheme(): ThemeRegistration {
  return {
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
}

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
    core.loadLanguageSync(readGrammar(language));
    return true;
  } catch {
    return false;
  }
}

/**
 * @summary Writes code as HTML, with a class for the role of each part.
 *
 * @description
 * The text of the HTML is always the text of the code, so a copy of a block gives the code. Code in
 * a language with no grammar gives escaped text with no classes. Code with no language does the
 * same, because it is often a diagram or the output of a program. The same code always gives the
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
      themes: [roleTheme()],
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
    // A limit of time gives another result on a slow computer.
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
