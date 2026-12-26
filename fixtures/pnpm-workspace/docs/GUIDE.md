---
title: Getting started
type: tutorial
---

# Getting started

## Install

Add the packages to a project:

```bash
pnpm add @fx/lib-barrels
```

## Use a queue

Make a {@link @fx/lib-barrels!PriorityQueue} and add items:

```ts
import { PriorityQueue } from '@fx/lib-barrels';

const queue = new PriorityQueue<number>((a, b) => a - b);
```

## Next steps

Read the [notes](notes/LINKS.md) and the [changelog](CHANGELOG.md#100). Go back to the [README](../README.md).
