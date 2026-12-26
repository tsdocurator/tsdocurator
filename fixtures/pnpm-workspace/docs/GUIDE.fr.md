---
title: Bien démarrer
type: tutorial
---

# Bien démarrer

[English version](GUIDE.md)

## Installer

Ajoutez les paquets à un projet :

```bash
pnpm add @fx/lib-barrels
```

## Utiliser une file

Créez une {@link @fx/lib-barrels!PriorityQueue | file de priorité} et ajoutez des éléments :

```ts
import { PriorityQueue } from '@fx/lib-barrels';

const queue = new PriorityQueue<number>((a, b) => a - b);
```

## Étapes suivantes

Lisez les [notes](notes/LINKS.md) et le [journal](CHANGELOG.md#100). Revenez à [l’installation](#installer) ou au [README](../README.md).
