import { docs, type IDocsPage } from './tsdocurator/generated/client.js';

const app = document.querySelector<HTMLElement>('#app')!;
const template = document.querySelector<HTMLTemplateElement>('#page')!;

/** Makes the parts of a page from the template in src/layouts/Docs.astro. */
function renderPage(page: IDocsPage): DocumentFragment {
  const parts = document.importNode(template.content, true);
  for (const element of parts.querySelectorAll<HTMLElement>('[data-part]')) {
    const name = element.dataset.part;
    delete element.dataset.part;
    if (name === 'skip') {
      element.textContent = page.skip;
    } else if (name === 'layout') {
      element.className = page.layoutClass;
    } else if (name === 'notice' || name === 'header' || name === 'main') {
      element.innerHTML = page[name];
    } else {
      const region = page[name as 'bar' | 'sidebar' | 'rail' | 'social'];
      if (region === null) {
        element.remove();
      } else {
        element.setAttribute('aria-label', region.label);
        element.innerHTML = region.html;
      }
    }
  }
  return parts;
}

docs.subscribe(() => {
  const page = docs.getPage();
  if (page !== null) {
    app.replaceChildren(renderPage(page));
    // The search, the hover cards and the menus start when the page is in the document.
    docs.mounted();
  }
});
docs.start();
