/**
 * @fileoverview
 * @summary Finds the example files of the projects and reads the examples in them.
 * @description
 * There are two kinds of example files (P-010):
 *
 * | File                | Holds                                         | Belongs to                      |
 * | ------------------- | --------------------------------------------- | ------------------------------- |
 * | `EXAMPLES.md`       | one example for each `##` heading             | the module of its folder        |
 * | `NAME.example.md`   | one example, or one for each marked `##` heading | the module `NAME` beside it  |
 *
 * The format is the format of WebKrnl. A marker after the heading gives the id and the
 * runtime, a code block with `file=` is a source file, and a `text output` block is what the
 * example prints:
 *
 * ````text
 *   # Examples: the queue                               title of the file
 *   One paragraph.                                      intro
 *   ## Take the largest value                           title of the example
 *   <!-- example id="queue/largest" runtime="any" -->   marker
 *   What the example shows.                             description
 *   ```ts file=main.ts                                  source file
 *   ```text output                                      output
 * ````
 *
 * tsdocurator does not check that the code works (A-33). It reports only what makes an example
 * hard to show or to run later: no marker, an unknown runtime, an id that two examples have,
 * and no code.
 *
 * @example
 * The examples of a workspace
 * ```ts
 * const { files } = discoverExamples('/repo', { projects: [{ name: '@fx/lib', dir: 'packages/lib' }] });
 * files.flatMap((file) => file.examples).length;
 * ```
 * @author MathAid
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import type {
  ExampleRuntime,
  IExample,
  IExampleFile,
  IExampleSource,
  IModelDiagnostic,
} from '@tsdocurator/core/model';
import { globToRegExp } from '@tsdocurator/workspace';
import type Token from 'markdown-it/lib/token.mjs';

import type { IResourceProject } from './discover.ts';
import { splitFrontMatter } from './front-matter.ts';
import { createMarkdownIt, slugify } from './markdown.ts';

/**
 * @summary The options of {@linkcode discoverExamples}.
 * @public
 */
export interface IDiscoverExamplesOptions {
  /** The projects whose folders are read. */
  readonly projects: readonly IResourceProject[];
  /** Globs of files to leave out, relative to the workspace root. */
  readonly exclude?: readonly string[];
  /** Folders to leave out, relative to the workspace root: the resource folders, whose files are pages. */
  readonly skip?: readonly string[];
}

/**
 * @summary What {@linkcode discoverExamples} found.
 * @public
 */
export interface IExampleDiscovery {
  /** The example files, in path order. */
  readonly files: readonly IExampleFile[];
  /** The problems of the format. */
  readonly diagnostics: readonly IModelDiagnostic[];
}

/**
 * @summary A problem of an example file: the code, the text and the line.
 * @public
 */
export interface IExampleProblem {
  /** The code of the problem, such as `example-marker`. */
  readonly code: string;
  /** The text for the user. */
  readonly message: string;
  /** The line of the text, from 1. */
  readonly line: number;
}

/**
 * @summary The result of {@linkcode parseExamples}.
 * @public
 */
export interface IParsedExamples {
  /** The first `#` heading, in Markdown, when there is one. */
  readonly title?: string;
  /** The Markdown between the title and the first example. */
  readonly intro: string;
  /** The examples, in order. An example with no marker has the slug of its title as id. */
  readonly examples: readonly IExample[];
  /** The problems of the format. */
  readonly problems: readonly IExampleProblem[];
}

/**
 * @summary The attributes of an example marker.
 */
interface IMarker {
  /** The attributes, by name. */
  readonly attributes: Readonly<Record<string, string>>;
  /** The first line after the marker, from 0. */
  readonly end: number;
}

/**
 * @summary A `##` section of an example file, as lines and tokens.
 */
interface ISection {
  /** The title, in Markdown. */
  readonly title: string;
  /** The line of the heading, from 0. */
  readonly line: number;
  /** The first line of the content, from 0. */
  readonly start: number;
  /** The line after the content, from 0. */
  readonly end: number;
  /** The blocks of the content at the top level. */
  readonly blocks: readonly Token[];
}

/**
 * @summary The runtimes that a marker can name.
 * @type {ReadonlySet<string>}
 */
const RUNTIMES: ReadonlySet<string> = new Set<ExampleRuntime>(['any', 'browser', 'none']);

/**
 * @summary The languages of code that can be the only source file of an example with no `file=`.
 * @type {RegExp}
 */
const CODE_LANGUAGE = /^(?:[cm]?[jt]sx?|typescript|javascript|vue|svelte|astro|html)$/i;

/**
 * @summary Folders that hold no source: discovery does not walk them.
 * @type {RegExp}
 */
const SKIPPED = /^(?:node_modules|dist|coverage|\..*)$/;

/**
 * @summary The name of an example file.
 * @type {RegExp}
 */
const EXAMPLE_FILE = /^(?:EXAMPLES|.+\.example)\.(?:md|markdown)$/i;

/**
 * @summary The Markdown reader of example files.
 * @type {ReturnType<typeof createMarkdownIt>}
 */
const markdown = createMarkdownIt(true);

/**
 * @summary Finds the marker of an example: the first block, when it is a comment that starts with `example`.
 * @param {ISection} section The section.
 * @returns {IMarker | undefined} The marker.
 */
function markerOf(section: ISection): IMarker | undefined {
  const block = section.blocks[0];
  const match =
    block?.type === 'html_block' ? /^\s*<!--\s*example\b([\s\S]*?)-->/.exec(block.content) : null;
  if (match === null || block?.map === null || block?.map === undefined) {
    return undefined;
  }
  return {
    attributes: Object.fromEntries(
      [...(match[1] as string).matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map((each) => [
        each[1] as string,
        each[2] as string,
      ]),
    ),
    end: block.map[0] + match[0].split('\n').length,
  };
}

/**
 * @summary Reads one example from its section.
 * @param {ISection} section The section.
 * @param {readonly string[]} lines The lines of the file.
 * @param {(code: string, message: string) => void} report Adds a problem.
 * @returns {IExample} The example.
 */
function readExample(
  section: ISection,
  lines: readonly string[],
  report: (code: string, message: string) => void,
): IExample {
  const marker = markerOf(section);
  const id = marker?.attributes['id'] ?? '';
  const runtime = marker?.attributes['runtime'] ?? 'any';
  if (marker === undefined) {
    report(
      'example-marker',
      `The example "${section.title}" has no marker. Add <!-- example id="..." runtime="any" --> after its heading.`,
    );
  } else {
    if (id === '') {
      report('example-id', `The marker of the example "${section.title}" has no id.`);
    }
    if (!RUNTIMES.has(runtime)) {
      report(
        'example-runtime',
        `The runtime "${runtime}" of the example "${section.title}" is not known. Use any, browser or none.`,
      );
    }
  }
  const fences = section.blocks.filter((block) => block.type === 'fence');
  const info = (block: Token): string => block.info.trim();
  const isOutput = (block: Token): boolean => /^\S+\s+output$/.test(info(block));
  let sources = fences.filter((block) => /(?:^|\s)file=\S/.test(info(block)));
  if (sources.length === 0) {
    // With no `file=`, one block of code is the entry point. More than one is prose with code.
    const code = fences.filter((block) => CODE_LANGUAGE.test(info(block).split(/\s+/)[0] ?? ''));
    sources = code.length === 1 ? code : [];
  }
  const files: IExampleSource[] = sources.map((block) => {
    const language = info(block).split(/\s+/)[0] ?? '';
    return {
      name: /(?:^|\s)file=(\S+)/.exec(info(block))?.[1] ?? `main.${language}`,
      language: language.startsWith('file=') ? '' : language,
      code: block.content.replace(/\n$/, ''),
    };
  });
  const output = fences.find(isOutput);
  if (files.length === 0) {
    report('example-code', `The example "${section.title}" has no code block with file=main.ts.`);
  }
  // The text of the example is every line that is not in one of the blocks above.
  const taken = [...sources, ...(output === undefined ? [] : [output])]
    .map((block) => block.map as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const text = (from: number, to: number): string => lines.slice(from, to).join('\n').trim();
  let position = marker?.end ?? section.start;
  const parts: string[] = [];
  for (const [from, to] of taken) {
    parts.push(text(position, from));
    position = to;
  }
  parts.push(text(position, section.end));
  const notes = parts
    .slice(1)
    .filter((part) => part !== '')
    .join('\n\n');
  return {
    id: id === '' ? slugify(section.title) : id,
    title: section.title,
    runtime: RUNTIMES.has(runtime) ? (runtime as ExampleRuntime) : 'any',
    description: parts[0] ?? '',
    files,
    ...(output === undefined ? {} : { output: output.content.replace(/\n$/, '') }),
    ...(notes === '' ? {} : { notes }),
    line: section.line + 1,
  };
}

/**
 * @summary Reads the examples of an example file.
 *
 * @description
 * Each `##` section is one example. With `single`, a text with no marker on a `##` section is
 * one example as a whole: its title is the `#` heading, and its `##` sections are part of its
 * text. Use `single` for a `*.example.md` file.
 *
 * An example with no `file=` on its code blocks and only one block of code uses that block as
 * its entry point, `main.<language>`.
 *
 * @example
 * Example 1: An `EXAMPLES.md`
 * ```ts
 * const { examples } = parseExamples(readFileSync('src/EXAMPLES.md', 'utf8'));
 * examples[0]?.files[0]?.name; // 'main.ts'
 * ```
 *
 * @example
 * Example 2: A `queue.example.md` with one example
 * ```ts
 * parseExamples('# Take the largest value\n\n```ts\nqueue.dequeue();\n```\n', true).examples.length; // 1
 * ```
 *
 * @param {string} source The Markdown, without front matter.
 * @param {boolean} [single] Reads a text with no marked section as one example. Default: `false`.
 * @returns {IParsedExamples} The title, the intro, the examples and the problems.
 *
 * @public
 */
export function parseExamples(source: string, single = false): IParsedExamples {
  const text = source.replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const tokens = markdown.parse(text, {});
  const top = tokens.filter((token) => token.level === 0 && token.nesting >= 0);
  const titleOf = (heading: Token): string => tokens[tokens.indexOf(heading) + 1]?.content ?? '';
  const first = top.find((token) => token.type === 'heading_open' && token.tag === 'h1');
  const title = first === undefined ? undefined : titleOf(first);
  const bodyStart = first?.map?.[1] ?? 0;
  const headings = top.filter((token) => token.type === 'heading_open' && token.tag === 'h2');
  const sections: ISection[] = headings.map((heading, index) => {
    const [line, start] = heading.map as [number, number];
    const end = headings[index + 1]?.map?.[0] ?? lines.length;
    return {
      title: titleOf(heading),
      line,
      start,
      end,
      blocks: top.filter(
        (token) => token.map !== null && token.map[0] >= start && token.map[0] < end,
      ),
    };
  });
  const problems: IExampleProblem[] = [];
  const read = (section: ISection): IExample =>
    readExample(section, lines, (code, message) => {
      problems.push({ code, message, line: section.line + 1 });
    });
  if (single && !sections.some((section) => markerOf(section) !== undefined)) {
    const whole = read({
      title: title ?? '',
      line: first?.map?.[0] ?? 0,
      start: bodyStart,
      end: lines.length,
      blocks: top.filter((token) => token.map !== null && token.map[0] >= bodyStart),
    });
    return { ...(title === undefined ? {} : { title }), intro: '', examples: [whole], problems };
  }
  const intro = lines
    .slice(bodyStart, sections[0]?.line ?? lines.length)
    .join('\n')
    .trim();
  return {
    ...(title === undefined ? {} : { title }),
    intro,
    examples: sections.map(read),
    problems,
  };
}

/**
 * @summary Finds the example files of the projects and reads them.
 *
 * @description
 * The function walks the folder of each project, but not the folder of another project in it,
 * `node_modules`, `dist`, `coverage`, folders that start with a dot, and the `skip` folders.
 * An `EXAMPLES.md` in a resource folder such as `docs/` is a document, so it has a page of its
 * own and is not here.
 *
 * An example with no id in its marker gets one from its file and its title. The ids of the
 * result are unique: a second example with the same id gets a number, and a diagnostic.
 *
 * @example
 * Example 1: Every project of a model
 * ```ts
 * discoverExamples(root, { projects: model.projects.map((project) => project.info) });
 * ```
 *
 * @example
 * Example 2: Leave out drafts
 * ```ts
 * discoverExamples(root, { projects, exclude: ['packages/lab/**'], skip: ['docs'] });
 * ```
 *
 * @param {string} root The absolute path of the workspace root.
 * @param {IDiscoverExamplesOptions} options The projects and the files to leave out.
 * @returns {IExampleDiscovery} The files with their examples, and the problems.
 *
 * @public
 */
export function discoverExamples(
  root: string,
  options: IDiscoverExamplesOptions,
): IExampleDiscovery {
  const excluded = (options.exclude ?? []).map(globToRegExp);
  const skip = new Set((options.skip ?? []).map((folder) => folder.replace(/^\.\/|\/+$/g, '')));
  const projectDirs = new Set(options.projects.map((project) => project.dir));
  const diagnostics: IModelDiagnostic[] = [];
  const files: IExampleFile[] = [];
  const ids = new Set<string>();

  const read = (path: string, project: string): void => {
    const front = splitFrontMatter(readFileSync(join(root, path), 'utf8'));
    const single = !/^EXAMPLES\./i.test(posix.basename(path));
    const parsed = parseExamples(front.body, single);
    const warn = (code: string, message: string, line: number): void => {
      diagnostics.push({
        source: 'example',
        code,
        severity: 'warning',
        message,
        project,
        file: path,
        line: front.bodyLine + line - 1,
      });
    };
    for (const problem of parsed.problems) {
      // A file that is one example needs no marker: its name gives the id.
      if (!(single && problem.code === 'example-marker')) {
        warn(problem.code, problem.message, problem.line);
      }
    }
    const folder = posix.basename(posix.dirname(path));
    const base = posix.basename(path).replace(/\.example\.\w+$/i, '');
    const examples = parsed.examples.map((example) => {
      const named = example.id.includes('/') ? example.id : `${path}/${example.id || base}`;
      let id = named;
      for (let count = 2; ids.has(id); count += 1) {
        id = `${named}-${count}`;
      }
      if (id !== named) {
        warn('example-id', `Another example has the id "${named}".`, example.line);
      }
      ids.add(id);
      return {
        ...example,
        id,
        title: example.title === '' ? base : example.title,
        line: front.bodyLine + example.line - 1,
      };
    });
    files.push({
      path,
      project,
      title: parsed.title ?? (single ? base : folder),
      intro: parsed.intro,
      examples,
    });
  };

  const walk = (folder: string, project: string): void => {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      const path = folder === '' ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!SKIPPED.test(entry.name) && !projectDirs.has(path) && !skip.has(path)) {
          walk(path, project);
        }
      } else if (
        entry.isFile() &&
        EXAMPLE_FILE.test(entry.name) &&
        !excluded.some((pattern) => pattern.test(path))
      ) {
        read(path, project);
      }
    }
  };
  for (const project of [...options.projects].sort((a, b) => (a.dir < b.dir ? -1 : 1))) {
    walk(project.dir, project.name);
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { files, diagnostics };
}
