import './style.css';
import { renderPage } from './page.ts';
import { docs } from './tsdocurator/generated/client.js';

const app = document.querySelector<HTMLElement>('#app')!;

docs.subscribe(() => {
  const page = docs.getPage();
  if (page !== null) {
    app.replaceChildren(...renderPage(page));
    // The search, the hover cards and the menus start when the page is in the document.
    docs.mounted();
  }
});
docs.start();
