# @altjsdoc/core

> **Status: milestone M0.** This package holds only the plugin interface. `altjsdoc` is a placeholder name.

This package is the core library of altjsdoc. It will hold the model, the comment tree, the extractor and the plugin interface. It is the `jdk.javadoc` of altjsdoc: other tools can use it without the generated site.

## Entry points

| Import path             | Contents                                       |
| ----------------------- | ---------------------------------------------- |
| `@altjsdoc/core`        | Everything below                               |
| `@altjsdoc/core/plugin` | The plugin shape, hook kinds and plugin checks |

## Define a plugin

```ts
import { definePlugin, MODEL_SCHEMA_VERSION } from '@altjsdoc/core/plugin';

export default definePlugin({
  name: '@altjsdoc/plugin-nx',
  schemaVersion: MODEL_SCHEMA_VERSION,
  hooks: { workspace: {} },
});
```

`definePlugin` checks the plugin when the module loads. It throws a `PluginError` when the shape is wrong or when the schema version does not match this release.

In milestone M0 a hook object has no fixed members. Each milestone that builds an extension point defines the members of its hook.
