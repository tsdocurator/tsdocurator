# Examples: the plugins

A plugin is an object with a name, the schema version that it supports, and its hooks.

## Write a plugin with a tag

<!-- example id="core/plugin-define" runtime="any" -->

`definePlugin` checks the plugin at once, so an error shows the plugin and not a later step of the build.

```ts file=main.ts
import { createTagRegistry } from '@tsdocurator/core/doctree';
import { definePlugin } from '@tsdocurator/core/plugin';

const routes = definePlugin({
  name: 'shop-routes',
  schemaVersion: '0.1.0',
  hooks: {
    tag: {
      definitions: [
        { name: 'route', syntax: 'text', placements: ['block'], standards: ['custom'] },
      ],
    },
  },
});
console.log(createTagRegistry({ plugins: [routes] }).get('route')?.syntax);
```

```text output
text
```

## Show why a plugin does not load

<!-- example id="core/plugin-error" runtime="any" -->

A `PluginError` has a code and the name of the plugin. `validatePlugin` gives the problems with no error.

```ts file=main.ts
import { assertPlugin, PluginError, validatePlugin } from '@tsdocurator/core/plugin';

console.log(validatePlugin({ name: 'shop-routes', schemaVersion: '0.1.0', hooks: { tags: {} } }));
try {
  assertPlugin({ name: 'old-plugin', schemaVersion: '9.0.0', hooks: {} });
} catch (error) {
  if (error instanceof PluginError) console.log(error.code, '|', error.plugin, '|', error.message);
}
```

```text output
[
  'The hook kind "tags" is not known. Use one of: workspace, programProvider, surface, tag, resourceFormat, spec, modelFormat, generator, runnerTransport, theme.'
]
incompatible-schema | old-plugin | The plugin "old-plugin" supports the model schema 9.0.0. This release makes the model schema 0.1.0.
```
