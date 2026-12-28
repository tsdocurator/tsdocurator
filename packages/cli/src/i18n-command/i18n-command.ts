/**
 * @fileoverview
 * @summary The command `i18n extract`.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

import type { IDocModel } from '@tsdocurator/core/model';
import { documentHash } from '@tsdocurator/resources';
import { contentSources, extractCatalog, visibleModel } from '@tsdocurator/site';

import { readCatalog, writeCatalog } from '../catalogs/index.ts';
import type { IOutput } from '../cli.types.ts';
import type { ICommand } from '../command/command.types.ts';
import { createModel } from '../model/index.ts';
import { WHOLE_FILE } from './i18n-command.const.ts';

/**
 * @summary Says for each whole-file translation of a locale if it is up to date.
 * @param {IDocModel} model The model.
 * @param {string} locale The locale.
 * @param {IOutput} output The streams.
 */
function showWholeFiles(model: IDocModel, locale: string, output: IOutput): void {
  for (const resource of model.resources ?? []) {
    const file = resource.translations[locale];
    if (file !== undefined) {
      const hash = documentHash(resource.title, resource.body);
      output.stdout.write(`  whole file: ${file.path}${WHOLE_FILE[file.state](hash)}\n`);
    }
  }
}

/**
 * @summary Writes the translation catalog of each target locale, and says what changed.
 * @param {ICommand} command The command.
 * @returns {Promise<number>} The exit code: 2 for a wrong command or config, else 0.
 */
export async function i18nCommand(command: ICommand): Promise<number> {
  const { root, positionals, loaded, values, output } = command;
  const { config } = loaded;
  if (positionals[1] !== 'extract') {
    output.stderr.write(
      `Unknown i18n command "${positionals[1] ?? ''}". Use "tsdocurator i18n extract".\n`,
    );
    return 2;
  }
  const targets = config.locales?.targets ?? [];
  const locales = values.locale === undefined ? targets : [values.locale];
  if (locales.length === 0) {
    output.stderr.write(
      'The config has no target locales. Set "locales.targets", or give --locale.\n',
    );
    return 2;
  }
  const model = visibleModel(await createModel(root, command.model), config.visibility ?? 'all');
  for (const locale of locales) {
    const sources = contentSources(model, locale);
    let before;
    try {
      before = readCatalog(loaded, locale);
    } catch (error) {
      output.stderr.write(`${(error as Error).message}\n`);
      return 2;
    }
    const report = extractCatalog(before, locale, sources);
    const file = writeCatalog(loaded, report.catalog);
    output.stdout.write(
      `${locale}: ${report.translated} of ${sources.length} parts translated, ${report.added.length} new, ${report.stale.length} stale, ${report.obsolete.length} obsolete. Wrote ${file}.\n`,
    );
    for (const key of report.obsolete) {
      output.stdout.write(`  obsolete: ${key} (the site no longer has it; the entry stays)\n`);
    }
    showWholeFiles(model, locale, output);
  }
  return 0;
}
