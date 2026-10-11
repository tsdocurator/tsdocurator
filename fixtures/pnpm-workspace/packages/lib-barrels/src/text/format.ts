/**
 * Adds a fill character before a text until it has the given length.
 * @param text - The text.
 * @param length - The length of the result.
 * @param fill - The fill character.
 * @defaultValue fill is a space
 */
export function padStart(text: string, length: number, fill = ' '): string {
  return text.padStart(length, fill);
}

/** Splits a text into words at white space. */
export function words(text: string): string[] {
  return text.split(/\s+/).filter((word) => word !== '');
}
