/**
 * @fileoverview
 * @summary Tests of the scripts of the website and of the release notes.
 * @author MathAid
 */

import { describe, expect, it } from 'vitest';

import { docsAddress } from '../docs-address.ts';
import {
  findLeaks,
  plainText,
  privateTexts,
  workerSecrets,
  wranglerEnvironment,
} from '../docs-site.ts';
import { releaseNotes, type IReleaseFacts } from '../release-notes.ts';

/** A sentence of an internal document. */
const SECRET = 'We sell the "duck" & the pond to nobody else in this year, 5 < 6.';

describe('The check for internal texts', () => {
  const texts = privateTexts('A.md', `# A\n\n1. ${SECRET}\n- short\n`);

  it('takes the long lines of a document, with their number', () => {
    expect(texts).toHaveLength(1);
    expect(texts[0]?.place).toBe('A.md:3');
    expect(SECRET).toContain(texts[0]?.text);
  });

  it.each([
    ['a page', `<p>${SECRET.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</p>`],
    [
      'a page with marks in the text',
      `<p>${SECRET.replace('"duck"', '&quot;<em>duck</em>&quot;')}</p>`,
    ],
    ['the search data', JSON.stringify({ text: SECRET })],
    ['a wrapped text', SECRET.replace(' the pond', '\n   the pond')],
  ])('finds the text in %s', (_, content) => {
    const files = new Map([['x', plainText(content)]]);
    expect(findLeaks(texts, files, '')).toEqual(['A.md:3 is in x']);
  });

  it('accepts a text that everybody can read already, and a file with other text', () => {
    expect(findLeaks(texts, new Map([['x', SECRET]]), SECRET)).toEqual([]);
    expect(findLeaks(texts, new Map([['x', 'Only a part: We sell the duck']]), '')).toEqual([]);
  });
});

describe('The secrets of the Worker', () => {
  const env = {
    TSD_GITHUB_CLIENT_ID: 'id',
    TSD_GITHUB_CLIENT_SECRET: 'client-secret',
    TSD_DOCS_SESSION_KEY: 'k'.repeat(43),
    TSD_DOCS_READERS: '17, 4242\n',
  };

  it('get their names in the Worker', () => {
    expect(workerSecrets(env)).toEqual({
      problems: [],
      secrets: {
        GITHUB_CLIENT_ID: 'id',
        GITHUB_CLIENT_SECRET: 'client-secret',
        SESSION_KEY: 'k'.repeat(43),
        READERS: '17, 4242',
      },
    });
  });

  it('stop the deploy when one is missing or wrong, with no value in the message', () => {
    expect(workerSecrets({}).problems).toHaveLength(4);
    const { problems } = workerSecrets({
      ...env,
      TSD_DOCS_SESSION_KEY: 'weak',
      TSD_DOCS_READERS: 'octocat',
    });
    expect(problems).toHaveLength(2);
    expect(problems.join()).not.toMatch(/weak|octocat/);
  });

  it('do not go to Wrangler, which gets only its own settings', () => {
    const job = {
      ...env,
      PATH: '/bin',
      TSD_CLOUDFLARE_API_TOKEN: 'cf\n',
      CLOUDFLARE_ACCOUNT_ID: '1',
    };
    expect(wranglerEnvironment(job)).toEqual({
      PATH: '/bin',
      CLOUDFLARE_API_TOKEN: 'cf',
      CLOUDFLARE_ACCOUNT_ID: '1',
    });
  });
});

describe('The address of the website', () => {
  it.each(['duck', 'Duck\n', 'duck.workers.dev', 'https://tsdocurator.duck.workers.dev/'])(
    'comes from the subdomain %j',
    (CLOUDFLARE_SUBDOMAIN) => {
      expect(docsAddress({ CLOUDFLARE_SUBDOMAIN })).toBe('https://tsdocurator.duck.workers.dev');
    },
  );

  it('comes from DOCS_URL first, for a site with a domain', () => {
    const env = { DOCS_URL: 'https://docs.test', CLOUDFLARE_SUBDOMAIN: 'duck' };
    expect(docsAddress(env)).toBe('https://docs.test');
  });

  it.each([{}, { CLOUDFLARE_SUBDOMAIN: '' }, { CLOUDFLARE_SUBDOMAIN: 'a.b/c' }, { DOCS_URL: 'x' }])(
    'is missing for %j',
    (env) => {
      expect(docsAddress(env)).toBeUndefined();
    },
  );
});

describe('The release notes', () => {
  const facts: IReleaseFacts = {
    tag: 'v0.2.0',
    message: 'Private code has pages.',
    packages: ['@s/core'],
    registries: ['github'],
    before: 'v0.1.0',
    commits: [{ hash: 'abc1234', title: 'Read `@param <T>` and @throws in <T> (Q-1)' }],
    docs: 'https://docs.test/0.2.0/en/index.html',
  };

  it('have the text of the tag, the docs, the packages and the commits', () => {
    expect(releaseNotes(facts)).toBe(
      [
        'Private code has pages.',
        '',
        '[The docs of 0.2.0](https://docs.test/0.2.0/en/index.html)',
        '',
        '## Packages, 0.2.0',
        '',
        '- `@s/core`: [GitHub Packages](https://github.com/tsdocurator/tsdocurator/pkgs/npm/core)',
        '',
        '## Changes',
        '',
        '- abc1234 Read `@param <T>` and @<!-- -->throws in &lt;T> (Q-1)',
        '',
        '[All changes since v0.1.0](https://github.com/tsdocurator/tsdocurator/compare/v0.1.0...v0.2.0)',
        '',
      ].join('\n'),
    );
  });

  it('link each package to every registry that has it', () => {
    expect(releaseNotes({ ...facts, registries: ['github', 'npm', 'jsr'] })).toContain(
      ', [npm](https://www.npmjs.com/package/@s/core/v/0.2.0), [JSR](https://jsr.io/@s/core@0.2.0)\n',
    );
  });

  it('are short for the first release', () => {
    const { before: _, docs: __, ...first } = facts;
    const text = releaseNotes({ ...first, message: '', commits: [] });
    expect(text.startsWith('## Packages')).toBe(true);
    expect(text).toContain('This is the first release.');
  });
});
