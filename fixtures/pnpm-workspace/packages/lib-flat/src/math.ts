/** The ratio of a circle's circumference to its diameter, to five decimal places. */
export const PI_5 = 3.14159;

/**
 * Adds numbers.
 * @param values - The numbers to add.
 */
export function sum(...values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/** Directions on a compass. */
export enum Direction {
  /** Up on the map. */
  North = 'N',
  /** Down on the map. */
  South = 'S',
}

/** A namespace with two helpers, merged with the function of the same name. */
export function angle(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export namespace angle {
  /** Turns radians into degrees. */
  export function toDegrees(radians: number): number {
    return (radians * 180) / Math.PI;
  }
}
