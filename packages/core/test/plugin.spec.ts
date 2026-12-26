/**
 * @fileoverview
 * @summary Tests of the plugin interface in `@tsdocurator/core/plugin`.
 * @description
 * The tests cover the shape checks of `validatePlugin`, the version rules of
 * `isSchemaCompatible`, and the errors of `assertPlugin` and `definePlugin`.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import {
  MODEL_SCHEMA_VERSION,
  PLUGIN_HOOK_KINDS,
  PluginError,
  assertPlugin,
  definePlugin,
  isSchemaCompatible,
  validatePlugin,
} from '../src/plugin/index.ts';

/**
 * @summary A valid plugin with one hook, for the tests to change.
 * @type {IPlugin}
 */
const valid = { name: '@tsdocurator/plugin-theme', schemaVersion: '0.1.0', hooks: { theme: {} } };

describe('validatePlugin', () => {
  it('accepts a valid plugin', () => {
    expect(validatePlugin(valid)).toEqual([]);
  });

  it('accepts a plugin with every hook kind', () => {
    const hooks = Object.fromEntries(
      PLUGIN_HOOK_KINDS.map((kind) => [
        kind,
        kind === 'tag'
          ? { definitions: [] }
          : kind === 'workspace'
            ? { detect: () => undefined }
            : {},
      ]),
    );
    expect(validatePlugin({ ...valid, hooks })).toEqual([]);
  });

  it('refuses a value that is not an object', () => {
    expect(validatePlugin(null)).toEqual(['The plugin is not an object.']);
    expect(validatePlugin([])).toEqual(['The plugin is not an object.']);
    expect(validatePlugin('plugin')).toEqual(['The plugin is not an object.']);
  });

  it('lists every problem at once', () => {
    const problems = validatePlugin({ name: ' ', schemaVersion: 'one', hooks: { color: {} } });
    expect(problems).toHaveLength(3);
    expect(problems[0]).toBe('The plugin has no name.');
    expect(problems[1]).toContain('"one"');
    expect(problems[2]).toContain('"color"');
  });

  it('refuses a missing hooks object and a hook that is not an object', () => {
    expect(validatePlugin({ ...valid, hooks: undefined })).toEqual([
      'The plugin has no hooks object.',
    ]);
    expect(validatePlugin({ ...valid, hooks: { theme: 1 } })).toEqual([
      'The "theme" hook is not an object.',
    ]);
  });
});

describe('isSchemaCompatible', () => {
  it('needs the same major and minor numbers before 1.0.0', () => {
    expect(isSchemaCompatible('0.1.4', '0.1.0')).toBe(true);
    expect(isSchemaCompatible('0.1.0-rc.1', '0.1.0')).toBe(true);
    expect(isSchemaCompatible('0.2.0', '0.1.0')).toBe(false);
  });

  it('needs only the same major number from 1.0.0', () => {
    expect(isSchemaCompatible('1.4.0', '1.0.2')).toBe(true);
    expect(isSchemaCompatible('2.0.0', '1.9.9')).toBe(false);
  });

  it('refuses text that is not a version', () => {
    expect(isSchemaCompatible('latest', '0.1.0')).toBe(false);
    expect(isSchemaCompatible('0.1', '0.1.0')).toBe(false);
  });

  it('compares with this release by default', () => {
    expect(isSchemaCompatible(MODEL_SCHEMA_VERSION)).toBe(true);
  });
});

describe('assertPlugin and definePlugin', () => {
  it('returns the same object for a valid plugin', () => {
    expect(definePlugin(valid)).toBe(valid);
  });

  it('throws invalid-plugin with the plugin name', () => {
    const attempt = () => assertPlugin({ name: 'bad', schemaVersion: '0.1.0', hooks: [] });
    expect(attempt).toThrow(PluginError);
    try {
      attempt();
    } catch (error) {
      expect(error).toMatchObject({ code: 'invalid-plugin', plugin: 'bad' });
      expect((error as Error).message).toContain('The plugin "bad" is not valid.');
    }
  });

  it('throws incompatible-schema for another schema version', () => {
    try {
      assertPlugin({ name: 'old', schemaVersion: '9.0.0', hooks: {} });
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({ code: 'incompatible-schema', plugin: 'old' });
    }
  });

  it('uses a general label when the plugin has no name', () => {
    expect(() => assertPlugin({})).toThrow(/^A plugin is not valid\./);
  });
});
