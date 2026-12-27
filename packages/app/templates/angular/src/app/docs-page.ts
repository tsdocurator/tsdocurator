import { afterRenderEffect, DestroyRef, inject, signal, type Signal } from '@angular/core';

import { docs, type IDocsPage } from '../tsdocurator/generated/client.js';

/** Returns the page that the reader sees. It is `null` until the first page is there. */
export function injectDocsPage(): Signal<IDocsPage | null> {
  const page = signal(docs.getPage());
  inject(DestroyRef).onDestroy(docs.subscribe(() => page.set(docs.getPage())));
  // The search, the hover cards and the menus start when the page is in the document.
  afterRenderEffect(() => {
    if (page() !== null) {
      docs.mounted();
    }
  });
  return page.asReadonly();
}
