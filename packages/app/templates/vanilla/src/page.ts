import type { IDocsPage, IDocsRegion } from './tsdocurator/generated/client.js';

/** Makes an element with attributes and HTML. */
function element(name: string, attributes: Record<string, string>, html = ''): HTMLElement {
  const made = document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) {
    made.setAttribute(key, value);
  }
  made.innerHTML = html;
  return made;
}

/** Makes the landmark of a part. A page can have no such part. */
function landmark(
  name: string,
  attributes: Record<string, string>,
  region: IDocsRegion | null,
): HTMLElement[] {
  return region === null
    ? []
    : [element(name, { ...attributes, 'aria-label': region.label }, region.html)];
}

/** Makes the parts of a page. Replace a part with your own element to change it. */
export function renderPage(page: IDocsPage): HTMLElement[] {
  const skip = element('a', { class: 'tdc-skip', href: '#main' });
  skip.textContent = page.skip;

  const layout = element('div', { class: page.layoutClass });
  layout.append(
    ...landmark('nav', { class: 'tdc-sidebar', id: 'tdc-nav' }, page.sidebar),
    element('main', { class: 'tdc-main', id: 'main', tabindex: '-1' }, page.main),
    ...landmark('aside', { class: 'tdc-rail', id: 'tdc-rail' }, page.rail),
  );

  return [
    skip,
    element('div', { class: 'tdc-part' }, page.notice),
    element('header', { class: 'tdc-header' }, page.header),
    ...landmark('nav', { class: 'tdc-bar' }, page.bar),
    layout,
    ...landmark('nav', { class: 'tdc-social' }, page.social),
  ];
}
