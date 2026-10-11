# The config file

altjsdoc reads its options from one file at the root of the workspace. The options on the command line win over the file. This page lists the formats, the editor setup and every option that the build uses now.

## Formats

altjsdoc looks for these files in the root, in this order, and reads the first one it finds:

1. `altjsdoc.config.ts`, `altjsdoc.config.mts`, `altjsdoc.config.mjs` or `altjsdoc.config.js`
2. `altjsdoc.config.json`
3. `altjsdoc.config.yaml` or `altjsdoc.config.yml`

To use another file, give its path: `altjsdoc build --config configs/docs.yaml`.

A TypeScript config runs through the type stripping of Node.js. Use only syntax that Node.js can strip: no `enum` and no `namespace`.

Paths in the config are relative to the folder of the config file.

## Completion in VS Code

The JSON Schema of the config is in the CLI package: `@altjsdoc/cli/schema/config.schema.json`. It is made from the TypeScript types of the config, so it always matches the version that you installed.

- **JSON.** Add a `$schema` line. VS Code completes and checks every option with no extension:

  ```json
  {
    "$schema": "./node_modules/@altjsdoc/cli/schema/config.schema.json",
    "title": "Strata"
  }
  ```

- **YAML.** Install the Red Hat YAML extension, and add this comment at the top of the file:

  ```yaml
  # yaml-language-server: $schema=./node_modules/@altjsdoc/cli/schema/config.schema.json
  title: Strata
  ```

- **TypeScript and JavaScript.** Use `defineConfig`. Its types give completion and hover docs:

  ```ts
  import { defineConfig } from '@altjsdoc/cli';

  export default defineConfig({ title: 'Strata' });
  ```

altjsdoc checks every config against the schema. A key with a typo stops the build with its path, for example `/: must NOT have additional properties "titel"`.

## Options

| Option                  | Type                          | Default                                        | Does                                                                     |
| ----------------------- | ----------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------ |
| `title`                 | string                        | the name in the root `package.json`            | The title of the site.                                                   |
| `out`                   | path                          | `docs-out`                                     | The output folder of `altjsdoc build`.                                   |
| `version`               | string                        | the version in the root `package.json`         | The version folder of the site.                                          |
| `locale`                | string                        | `en`                                           | The language of the pages.                                               |
| `footer`                | string                        | `Made with altjsdoc.`                          | The text of the footer.                                                  |
| `typescript`            | package name or path          | the TypeScript of each project                 | The TypeScript that reads the projects.                                  |
| `workers`               | number, 0 or more             | from the number of CPUs                        | The worker threads that read projects. 0 reads them in one thread.       |
| `workspace.roles`       | glob → role                   | none                                           | The role of the matching project folders: `library`, `application`, `tool` or `ignored`. |
| `workspace.configs`     | folder → path                 | none                                           | The tsconfig or jsconfig of a project whose config is not found.         |
| `theme.fonts`           | object, or `false`            | Google Fonts                                   | `stylesheet` (a URL, or `false`), and the `heading`, `body` and `code` font families. `false` removes the font link. |
| `theme.tokens`          | `base`, `dark`, `contrast`, `darkContrast` | none                              | Token values over the default theme, for example `{ "base": { "color.primary": "#7a3db8" } }`. |
| `theme.accents`         | name → `{ label, light, dark }` | six accents                                  | The accents that a reader can pick. Check their contrast (4.5:1 on the panels). |
| `theme.icons`           | folder                        | `@jetbrains/icons`                             | A folder with one `<name>.svg` for every icon name. Replaces all icons.  |
| `theme.iconOverrides`   | icon name → SVG file          | none                                           | Replaces single icons.                                                   |
| `theme.css`             | CSS file                      | none                                           | CSS after the theme. Its rules win over the theme.                       |
| `site.header.links`     | list of `{ label, href, description?, icon? }` | none                          | The links of the header, such as a store or a blog.                      |
| `site.social`           | `{ repository?, chat?, video?, feed? }` | none                                 | The floating pill of social links.                                       |
| `site.news`             | `{ feed, count? }`            | none                                           | The news feed: a web address or a file in JSON, Markdown with front matter, or an HTML fragment. A web address is read again in the browser. |

## Example

```yaml
# yaml-language-server: $schema=./node_modules/@altjsdoc/cli/schema/config.schema.json
title: Strata
footer: © 2026 Strata · MIT licence
workspace:
  roles:
    'examples/*': ignored
theme:
  tokens:
    base:
      color.primary: '#7a3db8'
site:
  header:
    links:
      - label: Store
        href: https://example.com/store
        description: Licenses and support plans
  social:
    repository: https://github.com/example/strata
  news:
    feed: https://example.com/news.json
    count: 3
```

The options of later milestones (search, locales, versions, resources, examples, the playground and sign-in) come with those milestones, with their schema.
