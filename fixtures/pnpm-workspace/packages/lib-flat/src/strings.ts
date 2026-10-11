/**
 * Changes the first letter to upper case.
 * @param text - The text.
 */
export function capitalize(text: string): string;
/**
 * Changes the first letter of each text to upper case.
 * @param texts - The texts.
 */
export function capitalize(texts: readonly string[]): string[];
export function capitalize(input: string | readonly string[]): string | string[] {
  if (typeof input === 'string') {
    return input.charAt(0).toUpperCase() + input.slice(1);
  }
  return input.map((text) => capitalize(text));
}

/** The default export: an object with the helpers of this file. */
export default { capitalize };
