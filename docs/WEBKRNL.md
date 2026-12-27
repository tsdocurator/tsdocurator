# The docs of WebKrnl

tsdocurator is the official documentation tool of WebKrnl (A-41). This page says what WebKrnl changes to use it, and what the comparison with its three old tools found.

`pnpm check:webkrnl-docs --workspace <WebKrnl>` does these steps in a copy of WebKrnl, with this config, in each CI run. Nothing changes in the repository of WebKrnl until its owner does the steps.

## Before you start

The packages of tsdocurator are not published yet. Do these steps after the first publish ([`RELEASING.md`](RELEASING.md)).

## Use it for WebKrnl

1. Install tsdocurator, and remove the old tools:

   ```bash
   pnpm add -Dw @tsdocurator/cli
   pnpm remove -w typedoc jsdoc @microsoft/api-extractor @microsoft/api-documenter @microsoft/tsdoc-config
   ```

2. Write the config in the root:

   ```yaml
   # tsdocurator.config.yaml
   title: WebKrnl
   out: docs-site
   visibility: public
   resources:
     exclude:
       - 'old-docs/**'
       - '.claude/**'
   site:
     source: https://github.com/tonyoruovo/WebKrnl/blob/{commit}/{file}#L{line}
     social:
       repository: https://github.com/tonyoruovo/WebKrnl
   ```

3. In `package.json`, change the script, and remove `docs:typedoc`, `docs:jsdoc` and `docs:tsdoc`:

   ```json
   "docs:site": "tsdocurator build"
   ```

4. Delete the folder `docs-site`. tsdocurator does not write into a folder with files of another tool.
5. Delete `typedoc.json`, `jsdoc.conf.json` and `scripts/api-docs.ts`. Keep `tsdoc.json`: tsdocurator reads it.
6. Run `pnpm docs:site`. It does not need `pnpm build` first, because it reads the source.

Add `site.logo` and `site.favicon` when WebKrnl has a logo ([options](CONFIG.md#options)).

## The comparison (2026-12-27)

A clean copy of WebKrnl at `15ac386`, with its own versions of the tools:

| Tool | Result | Time |
| ---- | ------ | ---- |
| TypeDoc | Works, with 87 warnings | 381 s |
| JSDoc | Ends with an error: 174 type expressions that it cannot read. It finds 4 of the 20 folders in its config, because the packages have new names. | 15 s |
| API Extractor and API Documenter | API Extractor stops with an internal error at `Navigation` in `@webkrnl/core`, so there are no pages | 41 s |
| tsdocurator | Works, with no error | 63 s |

So `pnpm docs:site` of WebKrnl stops at its second step now. The times are from one laptop on battery power, so only their proportion counts.

The JSON of TypeDoc has 1,199 symbols, 1,824 members and 21,928 lines of comments. Every symbol and every member has a place on the pages of tsdocurator. The first comparison did not find 510 of the lines, and the reasons were bugs B-005 to B-011. These lines are still different, on purpose:

- **Comments on the implementation of an overloaded function.** Callers and editors see only the overloads. `tsdocurator lint` reports each one (`hidden-comment`).
- **The comment of a file on its first function.** TypeDoc gives it to the function when the function has no other comment. tsdocurator does not.
- **Texts of other projects,** such as "MDN Reference" from the types of the browser, and the members of `Error`.

## What the lint finds in WebKrnl

`tsdocurator lint` gives warnings that the owner of WebKrnl can correct:

- 7 comments are on the implementation of an overloaded function: `Kernel.unit`, `assertControlInterface`, and `rollback` of the five transactions.
- The comment of the class `OPFSBackend` starts with `@fileoverview`, which is a tag for a file. The docs show the text now, and the tag is not correct.
- 4 comments have text after `@internal`, and that tag takes no text.
- 17 public symbols or members have no comment.
