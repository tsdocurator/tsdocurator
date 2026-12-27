import { Component, computed } from '@angular/core';

import { injectDocsPage } from './docs-page';
import { Trusted } from './trusted';

@Component({
  selector: 'app-root',
  imports: [Trusted],
  templateUrl: './app.html',
})
export class App {
  private readonly page = injectDocsPage();

  /** The page, in a list: the key of a loop gives each page new elements. */
  protected readonly pages = computed(() => {
    const page = this.page();
    return page === null ? [] : [page];
  });
}
