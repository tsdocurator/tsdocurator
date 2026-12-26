import { Fragment } from 'react';

import { useDocs } from './use-docs.ts';

/** The HTML of a part, as React needs it. */
const html = (text: string) => ({ dangerouslySetInnerHTML: { __html: text } });

/** Shows a page. Replace a part with your own component to change it. */
export function App() {
  const page = useDocs();
  if (page === null) {
    return null;
  }
  const { bar, sidebar, rail, social } = page;
  // The key gives each page new elements.
  return (
    <Fragment key={page.key}>
      <a className="tdc-skip" href="#main">
        {page.skip}
      </a>
      <div className="tdc-part" {...html(page.notice)} />
      <header className="tdc-header" {...html(page.header)} />
      {bar && <nav className="tdc-bar" aria-label={bar.label} {...html(bar.html)} />}
      <div className={page.layoutClass}>
        {sidebar && (
          <nav
            id="tdc-nav"
            className="tdc-sidebar"
            aria-label={sidebar.label}
            {...html(sidebar.html)}
          />
        )}
        <main id="main" className="tdc-main" tabIndex={-1} {...html(page.main)} />
        {rail && (
          <aside id="tdc-rail" className="tdc-rail" aria-label={rail.label} {...html(rail.html)} />
        )}
      </div>
      {social && <nav className="tdc-social" aria-label={social.label} {...html(social.html)} />}
    </Fragment>
  );
}
