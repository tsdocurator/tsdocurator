/**
 * @fileoverview
 * @summary The Vitest config of the repository.
 * @description
 * Vitest runs the tests named `*.spec.ts` in the `test` folders of the packages, the
 * tools and the scripts. The fixtures are test inputs, not tests.
 * @author MathAid
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Many tests start a compiler, a server or a program. The default of 5 seconds is too short
    // for them on a busy computer or a CI machine.
    testTimeout: 30_000,
    include: [
      'packages/*/test/**/*.spec.ts',
      'tools/*/test/**/*.spec.ts',
      'scripts/test/**/*.spec.ts',
    ],
  },
});
