/**
 * Formats a number.
 * @param value - The number.
 */
export function format(value: number): string;
/**
 * Formats a text.
 * @param value - The text.
 */
export function format(value: string): string;
export function format(value: number | string): string {
  return String(value);
}

/**
 * Describes a value. The links below use every form:
 * {@link format(string)} picks an overload by its parameters,
 * {@link @fx/lib-links!format:2} is a TSDoc reference with an overload number,
 * {@link module:@fx/lib-links~Square} is a JSDoc namepath,
 * {@link Direction} is in another project and is not imported,
 * {@link https://example.com/docs | the docs} is a web address,
 * and {@link NoSuchThing} is broken on purpose.
 * @param value - The value.
 * @param extra - Not a parameter of this function.
 */
export function describe(value: number, unit: string): string {
  return `${format(value)} ${unit}`;
}

export function undocumented(): void {}
