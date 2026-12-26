# @tsdocurator/core

> **Status: milestone M10.2.**

This package is the core library of tsdocurator. It has the model, the comment tree, the extractor, the linker and the plugin interface. It is the `jdk.javadoc` of tsdocurator: other tools can use it without the generated site. It has no dependencies.

To read your first comment with it, see [Get started](getting-started.md).

## Entry points

| Import path                   | Contents                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| `@tsdocurator/core`           | Everything below                                                                    |
| `@tsdocurator/core/doctree`   | The parser and the printer of doc comments, the references and the tags             |
| `@tsdocurator/core/extractor` | `extractProgram`, which reads the symbols of a TypeScript program                   |
| `@tsdocurator/core/linker`    | `linkModel`, `lintModel` and `resolveReference`                                     |
| `@tsdocurator/core/model`     | The types of the documentation model. The JSON Schema is `schema/model.schema.json` |
| `@tsdocurator/core/plugin`    | The plugin shape, the hook kinds and the plugin checks                              |

## Define a plugin

```ts
import { definePlugin, MODEL_SCHEMA_VERSION } from '@tsdocurator/core/plugin';

export default definePlugin({
  name: '@tsdocurator/plugin-route',
  schemaVersion: MODEL_SCHEMA_VERSION,
  hooks: {
    tag: {
      definitions: [
        { name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] },
      ],
    },
  },
});
```

`definePlugin` checks the plugin when the module loads. It throws a `PluginError` when the shape is wrong or when the schema version does not match this release.

Two hooks work now: `tag` adds tags, and `workspace` finds the projects of a tool such as Nx. The other hook kinds have a name and no members yet. The milestone that builds an extension point defines them.
