/**
 * @fileoverview
 * @summary Moves tsdocurator to the newest canary build of WebKrnl, or checks that the pinned build is the newest.
 * @description
 * tsdocurator always uses the canary build of WebKrnl (A-36). The pin has two parts that must
 * change together. One is the tag in the tarball URLs of the `webkrnl` catalog. The other is the
 * commit for the CI job `webkrnl`. This script reads both from the manifest of the moving release
 * `canary` and writes them.
 *
 * ```text
 *   canary/manifest.json --tag-----> pnpm-workspace.yaml       (catalog webkrnl)
 *                        --commit--> .github/workflows/ci.yml  (job webkrnl)
 * ```
 *
 * WebKrnl keeps only its newest 20 dated canaries. After that, the pinned tarballs are gone
 * and `pnpm install` fails, so run this script often.
 *
 * With `--check`, the script writes nothing. It exits with code 1 when a newer canary is out.
 *
 * @example
 * Take the newest canary
 * ```bash
 * pnpm webkrnl:canary
 * pnpm install
 * ```
 * @example
 * Ask if a newer canary is out
 * ```bash
 * node scripts/webkrnl-canary.ts --check
 * ```
 * @author MathAid
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @summary The root folder of the repository.
 * @type {string}
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @summary The manifest of the newest canary build.
 * @type {string}
 */
const MANIFEST = 'https://github.com/tonyoruovo/WebKrnl/releases/download/canary/manifest.json';

/**
 * @summary The part of the canary manifest that the script reads.
 */
interface ICanaryManifest {
  /** The dated tag, such as `canary-20261225-215828`. */
  readonly tag: string;
  /** The full hash of the commit of WebKrnl. */
  readonly commit: string;
}

/**
 * @summary One place of the pin: a file, a pattern that finds the old value, and the new value.
 */
interface IPin {
  /** The file, relative to the root. */
  readonly file: string;
  /** Finds each old value. */
  readonly pattern: RegExp;
  /** The new value. */
  readonly value: string;
}

/**
 * @summary Reads the manifest of the newest canary and checks its form.
 * @returns {Promise<ICanaryManifest>} The tag and the commit.
 * @throws {Error} When the manifest is not there, or its tag or commit does not have the form that is expected.
 */
async function newestCanary(): Promise<ICanaryManifest> {
  const response = await fetch(MANIFEST);
  if (!response.ok) {
    throw new Error(`The canary manifest is not there: HTTP ${response.status}.`);
  }
  const { tag, commit } = (await response.json()) as ICanaryManifest;
  // The values go into a URL and a shell command of the CI, so only the exact form is allowed.
  if (!/^canary-\d{8}-\d{6}$/.test(tag) || !/^[0-9a-f]{40}$/.test(commit)) {
    throw new Error('The canary manifest has a tag or a commit that is not valid.');
  }
  return { tag, commit };
}

/**
 * @summary The newest canary build.
 * @type {ICanaryManifest}
 */
const canary = await newestCanary();

/**
 * @summary The two places of the pin.
 * @type {readonly IPin[]}
 */
const pins: readonly IPin[] = [
  { file: 'pnpm-workspace.yaml', pattern: /canary-\d{8}-\d{6}/g, value: canary.tag },
  {
    file: '.github/workflows/ci.yml',
    pattern: /(?<=tonyoruovo\/WebKrnl\.git )[0-9a-f]{40}/g,
    value: canary.commit,
  },
];

/**
 * @summary `true` with `--check`: the script writes nothing.
 * @type {boolean}
 */
const check = process.argv.includes('--check');

/**
 * @summary `true` when a file has the pin of an older canary.
 * @type {boolean}
 */
let stale = false;

for (const { file, pattern, value } of pins) {
  const path = join(ROOT, file);
  const old = readFileSync(path, 'utf8');
  if (!pattern.test(old)) {
    throw new Error(`${file} has no pin of a WebKrnl canary.`);
  }
  const next = old.replaceAll(pattern, value);
  if (next !== old) {
    stale = true;
    if (!check) {
      writeFileSync(path, next);
    }
    console.log(`${check ? 'old   ' : 'wrote '} ${file}: ${value}`);
  }
}
if (!stale) {
  console.log(`tsdocurator uses the newest canary: ${canary.tag}.`);
} else if (check) {
  console.log('Run "pnpm webkrnl:canary", then "pnpm install".');
  process.exitCode = 1;
} else {
  console.log('Run "pnpm install", then the WebKrnl tests with WEBKRNL_DIR at this commit.');
}
