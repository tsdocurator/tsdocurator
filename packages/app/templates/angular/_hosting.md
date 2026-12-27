The address of a page is `/1.0.0/en/tree.html`, but the server has only one document. So the server must send `index.html` for an address that is not a file:

| Server       | Rule                                                 |
| ------------ | ---------------------------------------------------- |
| nginx        | `try_files $uri /index.html;`                        |
| Netlify      | `/* /index.html 200` in `public/_redirects`          |
| GitHub Pages | No rule. Use `data-routing="query"` in `index.html`. |

For a folder of a domain, such as `https://example.com/docs/`, change two addresses:

1. Set `deployUrl` in `angular.json` to `/docs/`.
2. Set the address of `boot.js` in `index.html` to `/docs/tsdocurator-data/boot.js`.

Do not use `baseHref`. It adds a `base` element, and then the links to a section of a page would leave the page.
