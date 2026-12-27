The address of a page is `/1.0.0/en/tree.html`, but the server has only one document. So the server must send `index.html` for an address that is not a file:

| Server       | Rule                                                 |
| ------------ | ---------------------------------------------------- |
| nginx        | `try_files $uri /index.html;`                        |
| Netlify      | `/* /index.html 200` in `public/_redirects`          |
| GitHub Pages | No rule. Use `data-routing="query"` in `index.html`. |

For a folder of a domain, such as `https://example.com/docs/`, set `base` in `vite.config.ts` to `/docs/`.
