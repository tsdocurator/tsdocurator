import { greet } from '@fx-yarn4/a';

/**
 * Returns a greeting for each name.
 * @param names - The names to greet. See {@link greet}.
 */
export function greetAll(names: readonly string[]): string[] {
  return names.map((name) => greet(name));
}
