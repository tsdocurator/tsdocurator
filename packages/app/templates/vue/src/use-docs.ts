import { onScopeDispose, shallowRef, watch, type ShallowRef } from 'vue';

import { docs, type IDocsPage } from './tsdocurator/generated/client.js';

/** Returns the page that the reader sees. It is `null` until the first page is there. */
export function useDocs(): Readonly<ShallowRef<IDocsPage | null>> {
  const page = shallowRef(docs.getPage());
  onScopeDispose(
    docs.subscribe(() => {
      page.value = docs.getPage();
    }),
  );
  // The search, the hover cards and the menus start when the page is in the document.
  watch(page, docs.mounted, { flush: 'post' });
  return page;
}
