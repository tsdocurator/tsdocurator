/**
 * @fileoverview
 * @summary The Vitest config of the repository.
 * @description
 * Vitest runs the tests named `*.spec.ts` in the `test` folders of the packages and the
 * tools. The fixtures are test inputs, not tests.
 * @author MathAid
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.spec.ts', 'tools/*/test/**/*.spec.ts'],
  },
});
