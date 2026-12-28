# Examples: the programs of the conformance runner

The rules run small programs. The package has them for JavaScript and TypeScript.

## Check a server for another language

<!-- example id="runner-protocol/programs" runtime="none" -->

Write the same six programs in your language, and give them to `runConformance` as `programs`. The type names each program and says what it does.

```ts file=main.ts
import {
  CONFORMANCE_PROGRAMS,
  OUTPUT_TEXT,
  type IConformancePrograms,
} from '@tsdocurator/runner-protocol';

const python: IConformancePrograms = {
  output: `import sys\nprint('problem', file=sys.stderr)\nsys.stdout.write(${JSON.stringify(OUTPUT_TEXT.slice(0, 22))} * 4000)\n`,
  exit: 'import sys\nsys.exit(3)\n',
  echo: 'import sys\nsys.stdout.write(sys.stdin.read())\n',
  loop: "import time\nprint('ready', flush=True)\nwhile True: time.sleep(1)\n",
  flood: "while True: print('flood ' * 1000)\n",
  broken: 'value = ;\n',
};
console.log(Object.keys({ ...CONFORMANCE_PROGRAMS, py: python }));
console.log(Object.keys(python).join(' ') === Object.keys(CONFORMANCE_PROGRAMS['ts']!).join(' '));
```

```text output
[ 'js', 'ts', 'py' ]
true
```
