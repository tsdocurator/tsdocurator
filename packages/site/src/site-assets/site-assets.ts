/**
 * @fileoverview
 * @summary Makes the asset files of one version.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import { sandboxScripts } from '@tsdocurator/runner-protocol';

import { dataScript } from '../data-scripts/index.ts';
import type { IVersionBase } from '../generate/generate.types.ts';
import { PLAYGROUND_SCRIPTS } from '../playground/index.ts';
import { HANDLERS_FILE } from '../sign-in/index.ts';
import { vendorFiles } from '../vendor/index.ts';
import { ASSETS, readTree } from './site-assets.io.ts';

/**
 * @summary Makes the scripts, the styles and the icons that every page of a version loads. They are always public.
 * @param {IVersionBase} base The version.
 * @returns {Map<string, string>} The files.
 */
export function assetFiles({
  options,
  folder,
  theme,
  playground,
}: IVersionBase): Map<string, string> {
  const files = new Map<string, string>();
  for (const [path, content] of theme.files) {
    files.set(`${folder}/${path}`, content);
  }
  if (playground !== undefined) {
    for (const [name, content] of sandboxScripts()) {
      files.set(`${folder}/assets/js/${name}`, content);
    }
  }
  const { signIn } = options;
  for (const [path, content] of vendorFiles({
    playground: playground !== undefined,
    signIn: signIn !== undefined,
  })) {
    files.set(`${folder}/${path}`, content);
  }
  // The type declarations of the shared scripts are for the build, not for the site.
  for (const [path, content] of readTree(ASSETS, ASSETS).filter(
    ([each]) =>
      !each.endsWith('.d.ts') &&
      (playground !== undefined || !PLAYGROUND_SCRIPTS.includes(each)) &&
      (signIn !== undefined || each !== 'js/sign-in.js'),
  )) {
    files.set(`${folder}/assets/${path}`, content);
  }
  if (signIn !== undefined) {
    files.set(`${folder}/${HANDLERS_FILE}`, signIn.handlers);
    files.set(
      `${folder}/data/sign-in.js`,
      dataScript('signIn', { content: signIn.content, form: signIn.form ?? 'none' }),
    );
  }
  return files;
}
