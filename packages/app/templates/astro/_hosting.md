Each page of the docs has its own document in `dist/`, so a server needs no rule for the addresses. The document has the title and the language of the page. The app gets the content, so the docs need JavaScript.

For an address that is not there, the server must send `404.html`. Netlify and GitHub Pages do that. For nginx, use `error_page 404 /404.html;`.

For a folder of a domain, such as `https://example.com/docs/`, set `base` in `astro.config.ts` to `/docs/`.
