/**
 * @fileoverview
 * @summary The page templates: the shared layout, and the overview, module, symbol and guide pages.
 * @description
 * Each template returns one complete HTML document. The documents are readable with no
 * JavaScript (section 9.2 of `docs/ARCHITECTURE.md`): the sidebar lists the projects and
 * the entry points of the current project as plain links, and the base script adds the
 * full module tree. Every text from the model is escaped.
 *
 * ```text
 *   <header>  site title, breadcrumbs
 *   <nav>     projects, entry points, module tree (base script)
 *   <main>    the page
 *   <aside>   "On this page"
 *   <footer>
 * ```
 *
 * The class names start with `ajd-`, so a theme can style them without clashes.
 *
 * @example
 * Write the page of a symbol
 * ```ts
 * const html = symbolPage(site, page);
 * ```
 * @author MathAid
 */

import type { IBlockTagNode, IDocComment } from '@altjsdoc/core/doctree';
import type {
  IDocModel,
  IDocSymbol,
  ILinkTarget,
  IProjectModel,
  IViewNode,
} from '@altjsdoc/core/model';

import { escapeHtml, escapeUrl } from './html.ts';
import { isPrivate, type IModulePage, type ISitePlan, type ISymbolPage } from './plan.ts';
import {
  blocksOf,
  descriptionHtml,
  inlineHtml,
  shortSummaryHtml,
  summaryHtml,
  type IRenderContext,
} from './render-doc.ts';
import { signaturesHtml } from './signature.ts';
import { anchorFor, relativeUrl } from './urls.ts';

/**
 * @summary Everything that the templates share: the model, the plan and the site options.
 * @public
 */
export interface ISiteContext {
  /** The linked model. */
  readonly model: IDocModel;
  /** The plan of the pages. */
  readonly plan: ISitePlan;
  /** The title of the site. */
  readonly title: string;
  /** The language of the pages, for the `lang` attribute. */
  readonly locale: string;
  /** Returns the target of the reference whose tag starts at a source offset of a file. */
  readonly linkAt: (file: string, at: number) => ILinkTarget | undefined;
}

/**
 * @summary One step of the breadcrumbs.
 */
interface ICrumb {
  /** The text of the step. */
  readonly label: string;
  /** The output path of the step, when it is a link. */
  readonly path?: string;
}

/**
 * @summary One entry of "On this page".
 */
interface ITocEntry {
  /** The id of the section. */
  readonly id: string;
  /** The text of the entry. */
  readonly label: string;
}

/**
 * @summary The parts of one page that the layout puts together.
 */
interface IShell {
  /** The output path of the page. */
  readonly path: string;
  /** The title of the page, before the site title. */
  readonly title: string;
  /** The project of the page, for the sidebar. */
  readonly project?: IProjectModel;
  /** The breadcrumbs, from the overview to the page. */
  readonly crumbs: readonly ICrumb[];
  /** The HTML of the main part. */
  readonly main: string;
  /** The entries of "On this page". */
  readonly toc: readonly ITocEntry[];
}

/**
 * @summary The labels of the member groups of a symbol page, in order.
 * @type {ReadonlyArray<[string, string, readonly string[]]>}
 */
const MEMBER_GROUPS: ReadonlyArray<readonly [id: string, label: string, kinds: readonly string[]]> =
  [
    ['constructors', 'Constructors', ['constructor']],
    ['properties', 'Properties', ['field']],
    ['accessors', 'Accessors', ['accessor']],
    ['methods', 'Methods', ['method', 'generator']],
    ['enum-members', 'Members', ['enum-member']],
    [
      'namespace-members',
      'Members',
      [
        'function',
        'class',
        'interface',
        'type-alias',
        'union',
        'object',
        'enum',
        'variable',
        'array',
        'namespace',
        'decorator',
      ],
    ],
  ];

/**
 * @summary The labels of the export groups of a module page, in order.
 * @type {ReadonlyArray<[string, readonly string[]]>}
 */
const EXPORT_GROUPS: ReadonlyArray<readonly [label: string, kinds: readonly string[]]> = [
  ['Classes', ['class']],
  ['Interfaces', ['interface']],
  ['Functions', ['function', 'generator', 'decorator']],
  ['Type aliases', ['type-alias', 'union', 'object']],
  ['Enums', ['enum']],
  ['Namespaces', ['namespace']],
  ['Variables', ['variable', 'array']],
];

/**
 * @summary Makes the link context of a page, for a comment of a file.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {string} file The file of the comment, relative to the workspace root.
 * @returns {IRenderContext} The context.
 */
function renderContext(site: ISiteContext, path: string, file: string): IRenderContext {
  return {
    file,
    linkAt: site.linkAt,
    href: (target) => hrefOf(site, path, target),
  };
}

/**
 * @summary Returns the relative URL of a target from a page.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {ILinkTarget} target The target.
 * @returns {string | undefined} The URL, or `undefined` when the target has no page.
 */
function hrefOf(site: ISiteContext, path: string, target: ILinkTarget): string | undefined {
  if (target.url !== undefined) {
    return target.url;
  }
  const to = site.plan.pathOf(target);
  return to === undefined ? undefined : relativeUrl(path, to);
}

/**
 * @summary Returns the file that the doc comment of a symbol comes from: the file of the source of an inherited comment.
 * @param {ISiteContext} site The site.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The file, relative to the workspace root.
 */
function docFileOf(site: ISiteContext, symbol: IDocSymbol): string {
  const source =
    symbol.inheritedFrom === undefined ? undefined : site.model.symbols[symbol.inheritedFrom];
  return (source ?? symbol).source.file;
}

/**
 * @summary Writes the shared layout of every page.
 * @param {ISiteContext} site The site.
 * @param {IShell} shell The parts of the page.
 * @returns {string} The HTML document.
 */
function layout(site: ISiteContext, shell: IShell): string {
  const url = (to: string): string => escapeUrl(relativeUrl(shell.path, to));
  const root = relativeUrl(shell.path, 'index.html').replace(/index\.html$/, '') || './';
  const crumbs = shell.crumbs
    .map((crumb, index) =>
      crumb.path === undefined || index === shell.crumbs.length - 1
        ? `<li aria-current="${index === shell.crumbs.length - 1 ? 'page' : 'false'}">${escapeHtml(crumb.label)}</li>`
        : `<li><a href="${url(crumb.path)}">${escapeHtml(crumb.label)}</a></li>`,
    )
    .join('');
  const projects = site.model.projects
    .filter((project) => project.status === 'documented')
    .map((project) => {
      const current = project.info.name === shell.project?.info.name;
      return `<li><a href="${url(site.plan.projectPath(project))}"${current ? ' aria-current="true"' : ''}>${escapeHtml(project.info.name)}</a></li>`;
    })
    .join('');
  const entries =
    shell.project?.tree?.imports
      .map((node) => {
        const page = site.plan.modules.get(node.module);
        return page === undefined
          ? ''
          : `<li><a href="${url(page.path)}">${escapeHtml(node.module)}</a></li>`;
      })
      .join('') ?? '';
  const navData =
    shell.project === undefined
      ? ''
      : `<script src="${url(`${site.plan.version}/data/nav/${navFileOf(shell.project)}`)}" defer></script>`;
  const toc = shell.toc
    .map((entry) => `<li><a href="#${escapeUrl(entry.id)}">${escapeHtml(entry.label)}</a></li>`)
    .join('');
  return `<!doctype html>
<html lang="${escapeHtml(site.locale)}" data-root="${escapeHtml(root)}" data-guide="${url(site.plan.guide)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(shell.title)} · ${escapeHtml(site.title)}</title>
<link rel="stylesheet" href="${url('assets/css/site.css')}">
<script src="${url('assets/js/base.js')}"></script>
${navData}
</head>
<body>
<a class="ajd-skip" href="#main">Skip to the content</a>
<header class="ajd-header">
<a class="ajd-site-title" href="${url(site.plan.overview)}">${escapeHtml(site.title)}</a>
<nav class="ajd-breadcrumbs" aria-label="Breadcrumbs"><ol>${crumbs}</ol></nav>
</header>
<div class="ajd-layout">
<nav class="ajd-sidebar" aria-label="Packages and modules">
<h2 class="ajd-sidebar-title">Packages</h2>
<ul class="ajd-projects">${projects}</ul>
${entries === '' ? '' : `<h2 class="ajd-sidebar-title">Modules</h2>\n<ul class="ajd-entries">${entries}</ul>`}
${shell.project === undefined ? '' : `<div id="ajd-tree" data-project="${escapeHtml(shell.project.info.name)}" hidden></div>`}
</nav>
<main id="main" class="ajd-main">
${shell.main}
</main>
<aside class="ajd-rail" aria-label="On this page">
${toc === '' ? '' : `<h2 class="ajd-rail-title">On this page</h2>\n<ul class="ajd-toc">${toc}</ul>`}
</aside>
</div>
<footer class="ajd-footer"><p>Made with altjsdoc.</p></footer>
</body>
</html>
`;
}

/**
 * @summary Returns the file name of the sidebar data of a project.
 * @param {IProjectModel} project The project.
 * @returns {string} The file name, for example `~40fx~2flib.js`.
 * @public
 */
export function navFileOf(project: IProjectModel): string {
  return `${[...project.info.name].map((char) => (/[A-Za-z0-9._-]/.test(char) ? char : `~${char.codePointAt(0)?.toString(16)}`)).join('')}.js`;
}

/**
 * @summary Writes the badges of a symbol: modifiers, release tags, deprecation and version.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The HTML of the badge list, or `''`.
 */
function badgesHtml(symbol: IDocSymbol): string {
  // Every symbol with a page is exported, so that badge tells the reader nothing.
  const badges: string[] = symbol.modifiers.filter(
    (modifier) => modifier !== 'exported' && modifier !== 'public',
  );
  for (const tag of ['deprecated', 'beta', 'alpha', 'experimental', 'internal']) {
    if (blocksOf(symbol.doc, tag).length > 0) {
      badges.push(tag);
    }
  }
  if (symbol.since !== undefined) {
    badges.push(`since ${symbol.since}`);
  }
  return badges.length === 0
    ? ''
    : `<ul class="ajd-badges">${badges.map((badge) => `<li class="ajd-badge" data-badge="${escapeHtml(badge.split(' ')[0] as string)}">${escapeHtml(badge)}</li>`).join('')}</ul>`;
}

/**
 * @summary Writes a list of block tags with a title, such as the `@throws` or `@see` of a symbol.
 * @param {string} title The title of the list.
 * @param {readonly IBlockTagNode[]} blocks The blocks.
 * @param {IRenderContext} context The link context.
 * @param {(block: IBlockTagNode) => string} [prefix] Writes the part before the content of a block.
 * @returns {string} The HTML, or `''` when there are no blocks.
 */
function blockList(
  title: string,
  blocks: readonly IBlockTagNode[],
  context: IRenderContext,
  prefix: (block: IBlockTagNode) => string = () => '',
): string {
  if (blocks.length === 0) {
    return '';
  }
  const items = blocks
    .map((block) => `<li>${prefix(block)}${inlineHtml(block.content, context)}</li>`)
    .join('');
  return `<h4 class="ajd-block-title">${escapeHtml(title)}</h4><ul class="ajd-block-list">${items}</ul>`;
}

/**
 * @summary Writes the details of a symbol: deprecation, summary, description, signatures, parameters, returns, throws, examples and see-also.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} symbol The symbol.
 * @returns {string} The HTML.
 */
function detailsHtml(site: ISiteContext, path: string, symbol: IDocSymbol): string {
  const context = renderContext(site, path, docFileOf(site, symbol));
  const doc = symbol.doc;
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const parts: string[] = [];
  for (const block of blocksOf(doc, 'deprecated')) {
    parts.push(
      `<div class="ajd-callout" data-callout="deprecated"><p><strong>Deprecated.</strong></p>${inlineHtml(block.content, context)}</div>`,
    );
  }
  const signatures = signaturesHtml(symbol, href);
  symbol.signatures?.forEach((signature, index) => {
    const own = signature.doc;
    if (signatures.length > 1 && own !== undefined) {
      parts.push(`<pre class="ajd-signature"><code>${signatures[index] ?? ''}</code></pre>`);
      parts.push(summaryHtml(own, renderContext(site, path, signature.source.file)));
      parts.push(
        parametersHtml(
          own,
          signature.parameters.map((parameter) => parameter.name),
          renderContext(site, path, signature.source.file),
        ),
      );
    }
  });
  if (!(
    signatures.length > 1 && symbol.signatures?.some((signature) => signature.doc !== undefined)
  )) {
    parts.push(
      signatures
        .map((signature) => `<pre class="ajd-signature"><code>${signature}</code></pre>`)
        .join(''),
    );
    parts.push(summaryHtml(doc, context));
    parts.push(descriptionHtml(doc, context));
    parts.push(
      parametersHtml(
        doc,
        symbol.signatures?.[0]?.parameters.map((parameter) => parameter.name) ?? [],
        context,
      ),
    );
  } else {
    parts.push(descriptionHtml(doc, context));
  }
  parts.push(
    blockList(
      'Type parameters',
      blocksOf(doc, 'template'),
      context,
      (block) => `<code>${escapeHtml(block.parameter?.name ?? '')}</code> `,
    ),
  );
  parts.push(blockList('Returns', blocksOf(doc, 'returns'), context));
  parts.push(
    blockList('Throws', blocksOf(doc, 'throws'), context, (block) =>
      block.type === undefined ? '' : `<code>${escapeHtml(block.type.text)}</code> `,
    ),
  );
  for (const example of blocksOf(doc, 'example')) {
    parts.push(
      `<div class="ajd-example">${example.title === undefined ? '' : `<p class="ajd-example-title">${escapeHtml(example.title)}</p>`}${inlineHtml(example.content, context)}</div>`,
    );
  }
  parts.push(blockList('Notes', blocksOf(doc, 'note'), context));
  parts.push(
    blockList('See also', blocksOf(doc, 'see'), context, (block) => {
      if (block.reference === undefined) {
        return '';
      }
      const target = site.linkAt(context.file, block.range.start);
      const url = target === undefined ? undefined : href(target);
      const label = `<code>${escapeHtml(block.reference.text)}</code>`;
      return url === undefined ? `${label} ` : `<a href="${escapeUrl(url)}">${label}</a> `;
    }),
  );
  if (symbol.decorators.length > 0) {
    const items = symbol.decorators.map((decorator) => {
      const url = decorator.target === undefined ? undefined : href({ ref: decorator.target });
      const name = `@${escapeHtml(decorator.name)}`;
      const args =
        decorator.arguments.length === 0
          ? ''
          : `(${decorator.arguments.map((argument) => escapeHtml(argument.text)).join(', ')})`;
      return `<li><code>${url === undefined ? name : `<a href="${escapeUrl(url)}">${name}</a>`}${args}</code></li>`;
    });
    parts.push(
      `<h4 class="ajd-block-title">Decorators</h4><ul class="ajd-block-list">${items.join('')}</ul>`,
    );
  }
  if (symbol.inheritedFrom !== undefined) {
    const url = href({ ref: symbol.inheritedFrom });
    const label = `<code>${escapeHtml(symbol.inheritedFrom)}</code>`;
    parts.push(
      `<p class="ajd-inherited">The description comes from ${url === undefined ? label : `<a href="${escapeUrl(url)}">${label}</a>`}.</p>`,
    );
  }
  return parts.join('');
}

/**
 * @summary Writes the parameter table of a comment, in the order of the parameters.
 * @param {IDocComment | undefined} doc The comment with the `@param` blocks.
 * @param {readonly string[]} names The parameter names of the signature.
 * @param {IRenderContext} context The link context.
 * @returns {string} The HTML table, or `''` when no parameter is documented.
 */
function parametersHtml(
  doc: IDocComment | undefined,
  names: readonly string[],
  context: IRenderContext,
): string {
  const params = blocksOf(doc, 'param');
  if (params.length === 0) {
    return '';
  }
  const ordered = [...params].sort((a, b) => {
    const index = (block: IBlockTagNode): number => {
      const position = names.indexOf(block.parameter?.name.split('.')[0] ?? '');
      return position < 0 ? names.length : position;
    };
    return index(a) - index(b);
  });
  const rows = ordered
    .map(
      (block) =>
        `<tr><th scope="row"><code>${escapeHtml(block.parameter?.name ?? '')}</code></th><td>${inlineHtml(block.content, context)}</td></tr>`,
    )
    .join('');
  return `<h4 class="ajd-block-title">Parameters</h4><table class="ajd-params"><thead><tr><th scope="col">Name</th><th scope="col">Description</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/**
 * @summary Writes the members of a symbol, in groups, each with an anchor.
 * @param {ISiteContext} site The site.
 * @param {string} path The output path of the page.
 * @param {IDocSymbol} top The top-level symbol of the page.
 * @param {IDocSymbol} owner The symbol whose members to write.
 * @param {number} level The heading level of the group titles.
 * @param {ITocEntry[]} toc The entries of "On this page", to add to.
 * @returns {string} The HTML.
 */
function membersHtml(
  site: ISiteContext,
  path: string,
  top: IDocSymbol,
  owner: IDocSymbol,
  level: number,
  toc: ITocEntry[],
): string {
  const members = (owner.members ?? [])
    .map((ref) => site.model.symbols[ref])
    // As in Javadoc, private members are not part of the API, so the page does not show them.
    .filter((member): member is IDocSymbol => member !== undefined && !isPrivate(member));
  let html = '';
  for (const [id, label, kinds] of MEMBER_GROUPS) {
    const group = members.filter((member) => kinds.includes(member.kind));
    if (group.length === 0) {
      continue;
    }
    const groupId = owner === top ? id : `${anchorFor(owner.id.slice(top.id.length))}-${id}`;
    if (owner === top) {
      toc.push({ id: groupId, label });
    }
    html += `<section class="ajd-members" id="${escapeHtml(groupId)}"><h${level}>${escapeHtml(label)}</h${level}>`;
    for (const member of group) {
      const anchor = anchorFor(member.id.slice(top.id.length));
      html += `<section class="ajd-member" id="${escapeHtml(anchor)}" data-kind="${escapeHtml(member.kind)}">`;
      html += `<h${level + 1} class="ajd-member-name"><code>${escapeHtml(member.name)}</code></h${level + 1}>${badgesHtml(member)}`;
      html += detailsHtml(site, path, member);
      html += membersHtml(site, path, top, member, Math.min(level + 2, 6), toc);
      html += '</section>';
    }
    html += '</section>';
  }
  return html;
}

/**
 * @summary Writes the page of a top-level symbol and its members.
 *
 * @description
 * The page has the kind, the name and the badges, then the details of the symbol, the
 * other places that export it, its source place, and its members in groups (constructors,
 * properties, accessors, methods, and the members of an enum or a namespace).
 *
 * @example
 * Example 1: Write a class page
 * ```ts
 * files.set(page.path, symbolPage(site, page));
 * ```
 *
 * @example
 * Example 2: The anchor of a member on the page
 * ```ts
 * // ...PriorityQueue.html#peek
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {ISymbolPage} page The page.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function symbolPage(site: ISiteContext, page: ISymbolPage): string {
  const { symbol, path } = page;
  const modulePage = site.plan.modules.get(page.module);
  const project = modulePage?.project;
  const toc: ITocEntry[] = [{ id: 'overview', label: 'Overview' }];
  const href = (target: ILinkTarget): string | undefined => hrefOf(site, path, target);
  const also = (project?.tree?.canonical[symbol.id]?.alsoExportedFrom ?? []).map((place) => {
    const url = href({ module: place.module });
    const label = `<code>${escapeHtml(place.module)}</code> as <code>${escapeHtml(place.name)}</code>`;
    return `<li>${url === undefined ? label : `<a href="${escapeUrl(url)}">${label}</a>`}</li>`;
  });
  const main = `<article class="ajd-symbol" data-kind="${escapeHtml(symbol.kind)}">
<header class="ajd-symbol-header" id="overview">
<p class="ajd-kind">${escapeHtml(symbol.kind)}</p>
<h1 class="ajd-symbol-name"><code>${escapeHtml(symbol.page.name)}</code></h1>
${badgesHtml(symbol)}
</header>
${detailsHtml(site, path, symbol)}
${also.length === 0 ? '' : `<h4 class="ajd-block-title">Also exported from</h4><ul class="ajd-block-list">${also.join('')}</ul>`}
<p class="ajd-source">Source: <code>${escapeHtml(symbol.source.file)}:${symbol.source.line}</code></p>
${membersHtml(site, path, symbol, symbol, 2, toc)}
</article>`;
  return layout(site, {
    path,
    title: symbol.page.name,
    ...(project === undefined ? {} : { project }),
    crumbs: [
      { label: 'Overview', path: site.plan.overview },
      ...(project === undefined
        ? []
        : [{ label: project.info.name, path: site.plan.projectPath(project) }]),
      ...(modulePage === undefined || page.module === project?.info.name
        ? []
        : [{ label: page.module, path: modulePage.path }]),
      { label: symbol.page.name },
    ],
    main,
    toc,
  });
}

/**
 * @summary Writes the page of a module: its overview, the barrels it reaches, and its symbols by kind.
 *
 * @description
 * The page of the root entry point of a project is also the project page, so it lists the
 * other entry points of the project too. A project with no root entry point gets a page
 * with only that list.
 *
 * @example
 * Example 1: Write a module page
 * ```ts
 * files.set(page.path, modulePage(site, '@fx/lib/collections', page));
 * ```
 *
 * @example
 * Example 2: The page of a project with no root entry point
 * ```ts
 * modulePage(site, '@fx/lib-flat', { path, project, symbols: [] });
 * ```
 *
 * @param {ISiteContext} site The site.
 * @param {string} id The module id.
 * @param {IModulePage} page The page.
 * @returns {string} The HTML document.
 *
 * @public
 */
export function modulePage(site: ISiteContext, id: string, page: IModulePage): string {
  const { project, record, path } = page;
  const toc: ITocEntry[] = [];
  const url = (to: string): string => escapeUrl(relativeUrl(path, to));
  const parts: string[] = [];
  const isProjectPage = id === project.info.name;
  if (record?.doc !== undefined) {
    const file =
      record.file === undefined
        ? ''
        : project.info.dir === ''
          ? record.file
          : `${project.info.dir}/${record.file}`;
    const context = renderContext(site, path, file);
    parts.push(
      `<section id="overview">${summaryHtml(record.doc, context)}${descriptionHtml(record.doc, context)}</section>`,
    );
    toc.push({ id: 'overview', label: 'Overview' });
  } else if (isProjectPage && project.info.manifest.description !== undefined) {
    parts.push(
      `<section id="overview"><p>${escapeHtml(project.info.manifest.description)}</p></section>`,
    );
    toc.push({ id: 'overview', label: 'Overview' });
  }
  if (isProjectPage) {
    const entries = (project.tree?.imports ?? [])
      .filter((node) => node.module !== id)
      .map((node) => {
        const target = site.plan.modules.get(node.module);
        return target === undefined
          ? ''
          : `<li><a href="${url(target.path)}"><code>${escapeHtml(node.module)}</code></a></li>`;
      })
      .filter((item) => item !== '');
    if (entries.length > 0) {
      parts.push(
        `<section id="entry-points"><h2>Entry points</h2><ul class="ajd-list">${entries.join('')}</ul></section>`,
      );
      toc.push({ id: 'entry-points', label: 'Entry points' });
    }
  }
  const node = findViewNode(project.tree?.imports ?? [], id);
  const barrels = (node?.children ?? []).map((child) => {
    const target = site.plan.modules.get(child.module);
    const label = `<code>${escapeHtml(child.namespace ?? project.tree?.modules[child.module]?.file ?? child.module)}</code>`;
    return target === undefined
      ? `<li>${label}</li>`
      : `<li><a href="${url(target.path)}">${label}</a></li>`;
  });
  if (barrels.length > 0) {
    parts.push(
      `<section id="modules"><h2>Modules</h2><ul class="ajd-list">${barrels.join('')}</ul></section>`,
    );
    toc.push({ id: 'modules', label: 'Modules' });
  }
  for (const [label, kinds] of EXPORT_GROUPS) {
    const group = page.symbols.filter((symbol) => kinds.includes(symbol.kind));
    if (group.length === 0) {
      continue;
    }
    const groupId = label.toLowerCase().replace(/\s+/g, '-');
    toc.push({ id: groupId, label });
    const rows = group.map((symbol) => {
      const target = site.plan.symbols.get(symbol.id);
      const name = `<code>${escapeHtml(symbol.page.name)}</code>`;
      const summary = shortSummaryHtml(symbol.doc, renderContext(site, path, symbol.source.file));
      return `<li>${target === undefined ? name : `<a href="${url(target.path)}">${name}</a>`}${summary}</li>`;
    });
    parts.push(
      `<section id="${groupId}"><h2>${escapeHtml(label)}</h2><ul class="ajd-exports">${rows.join('')}</ul></section>`,
    );
  }
  const title = record?.importPath ?? record?.file ?? project.info.name;
  return layout(site, {
    path,
    title,
    project,
    crumbs: [
      { label: 'Overview', path: site.plan.overview },
      ...(isProjectPage
        ? [{ label: project.info.name }]
        : [{ label: project.info.name, path: site.plan.projectPath(project) }, { label: title }]),
    ],
    main: `<article class="ajd-module" data-kind="${escapeHtml(record?.kind ?? 'project')}">
<header class="ajd-module-header"><p class="ajd-kind">${escapeHtml(isProjectPage ? `${project.info.role} package` : (record?.kind ?? 'module'))}</p><h1><code>${escapeHtml(title)}</code></h1></header>
${parts.join('\n')}
</article>`,
    toc,
  });
}

/**
 * @summary Finds the node of a module in a view.
 * @param {readonly IViewNode[]} nodes The nodes of the view.
 * @param {string} id The module id.
 * @returns {IViewNode | undefined} The node, or `undefined`.
 */
function findViewNode(nodes: readonly IViewNode[], id: string): IViewNode | undefined {
  for (const node of nodes) {
    if (node.module === id) {
      return node;
    }
    const found = findViewNode(node.children, id);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

/**
 * @summary Writes the overview page: the projects of the workspace with their roles and status.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 * @public
 */
export function overviewPage(site: ISiteContext): string {
  const path = site.plan.overview;
  const rows = site.model.projects
    .map((project) => {
      const name = `<code>${escapeHtml(project.info.name)}</code>`;
      const link =
        project.status === 'documented'
          ? `<a href="${escapeUrl(relativeUrl(path, site.plan.projectPath(project)))}">${name}</a>`
          : name;
      const description =
        project.info.manifest.description === undefined
          ? ''
          : escapeHtml(project.info.manifest.description);
      return `<tr><th scope="row">${link}</th><td>${escapeHtml(project.info.role)}</td><td>${escapeHtml(project.status)}</td><td>${description}</td></tr>`;
    })
    .join('');
  return layout(site, {
    path,
    title: 'Overview',
    crumbs: [{ label: 'Overview' }],
    main: `<article class="ajd-overview"><h1>${escapeHtml(site.title)}</h1>
<section id="packages"><h2>Packages</h2>
<table class="ajd-projects-table"><thead><tr><th scope="col">Package</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Description</th></tr></thead><tbody>${rows}</tbody></table>
</section></article>`,
    toc: [{ id: 'packages', label: 'Packages' }],
  });
}

/**
 * @summary Writes the guide page: how to start a local server, for all features (section 9.5).
 * @description The page works from disk too, because the limited-mode banner links to it.
 * @param {ISiteContext} site The site.
 * @returns {string} The HTML document.
 * @public
 */
export function guidePage(site: ISiteContext): string {
  return layout(site, {
    path: site.plan.guide,
    title: 'Open the docs with a local server',
    crumbs: [{ label: 'Overview', path: site.plan.overview }, { label: 'Local server' }],
    main: `<article class="ajd-guide" id="guide">
<h1>Open the docs with a local server</h1>
<p>You opened these pages from a folder on your computer. Browsers block some features of pages that come from a folder, so these features are not available: search in the background, saved settings, the playground and sign-in.</p>
<p>To get all features, serve the folder over HTTP. Do one of these steps in the folder of the docs:</p>
<ol>
<li>Run <code>npx altjsdoc serve .</code></li>
<li>Run <code>npx vite .</code> (Vite's dev server; you do not need a Vite project).</li>
<li>Run <code>npx http-server .</code></li>
<li>Run <code>python -m http.server</code></li>
<li>In VS Code, open the folder and start the Live Server extension.</li>
</ol>
<p>Then open the address that the server shows, for example <code>http://localhost:4173</code>.</p>
</article>`,
    toc: [],
  });
}
