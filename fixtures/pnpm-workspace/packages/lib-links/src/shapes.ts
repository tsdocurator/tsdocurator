import { PriorityQueue } from '@fx/lib-barrels';

/** A shape with an area. */
export interface IShape {
  /**
   * Returns the area.
   * @param scale - The factor to apply.
   * @returns The area.
   */
  area(scale: number): number;
}

/**
 * A square. It implements {@link IShape}. Its queue is a {@link @fx/lib-barrels:PriorityQueue#peek}-style queue.
 * @since 2.1.0
 */
export class Square implements IShape {
  /** @param side - The length of a side. */
  constructor(readonly side: number) {}

  // No doc comment: the doc of IShape#area is inherited, as in Javadoc.
  area(scale: number): number {
    return this.side ** 2 * scale;
  }

  /**
   * Makes a queue of squares, ordered by {@link #area}.
   */
  static queue(): PriorityQueue<Square> {
    return new PriorityQueue<Square>((a, b) => a.area(1) - b.area(1));
  }
}

/** A circle. */
export class Circle implements IShape {
  /** @param radius - The radius. */
  constructor(readonly radius: number) {}

  /**
   * {@inheritDoc IShape#area}
   * @remarks Uses pi to five places.
   */
  area(scale: number): number {
    return 3.14159 * this.radius ** 2 * scale;
  }
}
