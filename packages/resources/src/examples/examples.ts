/**
 * @fileoverview
 * @summary Finds the example files of the projects and reads the examples in them.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { join, posix } from 'node:path';
import {
  DIAGNOSTIC_SOURCE,
  SEVERITY,
  type IExample,
  type IExampleFile,
  type IExampleSource,
  type IModelDiagnostic,
} from '@tsdocurator/core/model';
import { folderEntries, globToRegExp } from '@tsdocurator/workspace';
import type Token from 'markdown-it/lib/token.mjs';
import { splitFrontMatter } from '../front-matter/index.ts';
import { markdownIt } from '../markdown-parser/index.ts';
import { TOKEN_TYPE } from '../markdown-parser/markdown-parser.const.ts';
import { readText } from '../resources.io.ts';
import { slugify } from '../resources.utils.ts';
import { CODE_LANGUAGE, EXAMPLE_FILE, RUNTIMES, SKIPPED } from './examples.const.ts';
import type {
  IDiscoverExamplesOptions,
  IExampleDiscovery,
  IExampleProblem,
  IParsedExamples,
  ISection,
} from './examples.types.ts';
import { markerOf } from './examples.utils.ts';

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
  const named = marker?.attributes['runtime'] ?? 'any';
  const runtime = RUNTIMES.find((each) => each === named);
  if (marker === undefined) {
    report(
      'example-marker',
      `The example "${section.title}" has no marker. Add <!-- example id="..." runtime="any" --> after its heading.`,
    );
  } else {
    if (id === '') {
      report('example-id', `The marker of the example "${section.title}" has no id.`);
    }
    if (runtime === undefined) {
      report(
        'example-runtime',
        `The runtime "${named}" of the example "${section.title}" is not known. Use any, browser or none.`,
      );
    }
  }
  const fences = section.blocks.filter((block) => block.type === TOKEN_TYPE.FENCE);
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
    runtime: runtime ?? 'any',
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
  const tokens = markdownIt(true).parse(text, {});
  const top = tokens.filter((token) => token.level === 0 && token.nesting >= 0);
  const titleOf = (heading: Token): string => tokens[tokens.indexOf(heading) + 1]?.content ?? '';
  const first = top.find((token) => token.type === TOKEN_TYPE.HEADING_OPEN && token.tag === 'h1');
  const title = first === undefined ? undefined : titleOf(first);
  const bodyStart = first?.map?.[1] ?? 0;
  const headings = top.filter(
    (token) => token.type === TOKEN_TYPE.HEADING_OPEN && token.tag === 'h2',
  );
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
    const front = splitFrontMatter(readText(join(root, path)));
    const single = !/^EXAMPLES\./i.test(posix.basename(path));
    const parsed = parseExamples(front.body, single);
    const warn = (code: string, message: string, line: number): void => {
      diagnostics.push({
        source: DIAGNOSTIC_SOURCE.EXAMPLE,
        code,
        severity: SEVERITY.WARNING,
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
    for (const entry of folderEntries(join(root, folder))) {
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
