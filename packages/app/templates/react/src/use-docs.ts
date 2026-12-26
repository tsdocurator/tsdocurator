import { useLayoutEffect, useSyncExternalStore } from 'react';

import { docs, type IDocsPage } from './tsdocurator/generated/client.js';

/** Returns the page that the reader sees. It is `null` until the first page is there. */
export function useDocs(): IDocsPage | null {
  const page = useSyncExternalStore(docs.subscribe, docs.getPage);
  // The search, the hover cards and the menus start when the page is in the document.
  useLayoutEffect(docs.mounted, [page]);
  return page;
}
