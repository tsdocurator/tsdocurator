# Get started with @altjsdoc/resources

> `altjsdoc` is a placeholder name. The packages are not published yet, so this guide works in a clone of the repository. To make the clone ready, see [Set up the repository](../../howto.md#set-up-the-repository).

In this guide you render a Markdown document, and change its links.

## Write a script

Save this file as `packages/resources/start.ts`. Git ignores it.

```ts file=start.ts
import { renderMarkdown } from '@altjsdoc/resources';

const page = renderMarkdown('# Queue\n\n## Add a job\n\nSee [the plan](PLAN.md).', {
  dropTitle: true,
  href: (href) => href.replace(/\.md$/, '.html'),
});

console.log(page.title);
console.log(page.headings.map(({ id, text }) => `#${id} ${text}`).join('\n'));
console.log(page.html);
```

## Run it

```bash
cd packages/resources
node start.ts
```

```text output
Queue
#add-a-job Add a job
<h2 id="add-a-job">Add a job</h2>
<p>See <a href="PLAN.html">the plan</a>.</p>
```

## What happened

- `renderMarkdown` returns the HTML, the title and the headings. The ids of the headings are the ids of GitHub, so links to a section work in both places.
- `dropTitle` leaves the first heading out of the HTML, because a page shows it in its header.
- `href` gets every link. Return another address, or `undefined` to keep the link, or `null` to show only its text.

## Next steps

- To find the documents of a workspace, and the images that they use, call `discoverResources`.
- To find the example files of a workspace, call `discoverExamples`.
- For text from outside the repository, set `html: false`. The [README](README.md#render-markdown) says why.
