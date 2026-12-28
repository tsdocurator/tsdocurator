/**
 * @fileoverview
 * @summary The errors of the config.
 * @description
 * Each error has a `name`, so a caller can find out what went wrong with no look at the message.
 * @author MathAid
 */

/**
 * @summary An error in a config file: it cannot be read, or it breaks the schema.
 * @public
 */
export class ConfigError extends Error {
  /** The name of the class: `ConfigError`. */
  override readonly name = 'ConfigError';

  /** The path of the config file. */
  readonly file: string;

  /** The problems, one line each, such as `/theme/fonts: must be object`. */
  readonly problems: readonly string[];

  /**
   * @summary Makes the error.
   * @param {string} file The path of the config file.
   * @param {readonly string[]} problems The problems.
   */
  constructor(file: string, problems: readonly string[]) {
    super(
      `The config ${file} has problems:\n${problems.map((problem) => `  ${problem}`).join('\n')}`,
    );
    this.file = file;
    this.problems = problems;
  }
}
