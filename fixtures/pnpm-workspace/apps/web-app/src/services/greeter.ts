/**
 * A method decorator that writes each call to the console.
 * @param label - The text before each log line.
 */
export function logged(label: string) {
  return function <This, Args extends unknown[], Result>(
    method: (this: This, ...args: Args) => Result,
    context: ClassMethodDecoratorContext<This, (this: This, ...args: Args) => Result>,
  ) {
    return function (this: This, ...args: Args): Result {
      console.log(`${label}: ${String(context.name)}`);
      return method.call(this, ...args);
    };
  };
}

/** Makes greetings. The class uses a TC39 decorator with an argument. */
export class Greeter {
  /** @param name - The name to greet. */
  constructor(private readonly name: string) {}

  /** Returns a greeting. */
  @logged('greeter')
  greet(): string {
    return `Hello, ${this.name}.`;
  }

  /** Counts the greetings. */
  static count = 0;
}
