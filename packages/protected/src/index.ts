/**
 * @fileoverview
 * @summary The content server of the protected pages: a middleware for Node.js, and a check of the rules for every other server.
 * @description
 * A build with `signIn` writes the protected pages to a folder of their own. That folder must
 * never be on a public web server. A content server gives its files to a reader with a valid
 * token (section 9.4 of `docs/ARCHITECTURE.md`). The rules are in `openapi.json` of this package.
 *
 * ```text
 *   middleware.ts    protectedContent: the rules, for Node.js, Express and Connect
 *   conformance.ts   checkContentServer: asks any server, and tells which rules it keeps
 * ```
 *
 * @example
 * A content server for a docs site
 * ```ts
 * import { createServer } from 'node:http';
 * import { protectedContent } from '@tsdocurator/protected';
 *
 * createServer(
 *   protectedContent({
 *     folder: 'docs-out-protected',
 *     origins: ['https://docs.example.com'],
 *     verify: (token) => readers.get(token) ?? null,
 *   }),
 * ).listen(4290);
 * ```
 * @author MathAid
 */

export {
  checkContentServer,
  type IContentCheck,
  type IContentCheckOptions,
} from './conformance/index.ts';
export {
  protectedContent,
  type IProtectedContentOptions,
  type TProtectedContentHandler,
} from './middleware/index.ts';
