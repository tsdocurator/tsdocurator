import { globSync, readFileSync } from 'node:fs';

/** What the document of a page needs before the app starts. */
export interface IDocument {
  title?: string;
  lang?: string;
  dir?: 'ltr' | 'rtl';
}

/** The folder of the generated pages. */
const DATA = 'public/tsdocurator-data/';

/** Lists the pages of the docs. The path of "1.0.0/en/tree.html" is "1.0.0/en/tree". */
export function docsPages(): { path: string; props: IDocument }[] {
  return globSync(`${DATA}**/*.html.json`).map((file) => {
    const { title, lang, dir } = JSON.parse(readFileSync(file, 'utf8')) as IDocument;
    return {
      path: file.replaceAll('\\', '/').slice(DATA.length, -'.html.json'.length),
      props: { title, lang, dir },
    };
  });
}
