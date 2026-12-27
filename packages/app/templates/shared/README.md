# {{title}}

This project shows the docs in a single-page app. `tsdocurator create-app` made it. The project is yours: change every file that you want, except the generated zone.

## Commands

| Command           | Does                                                 |
| ----------------- | ---------------------------------------------------- |
| `npm run docs`    | Reads the code again, and writes the generated zone. |
| `npm run dev`     | Starts the app on your computer.                     |
| `npm run build`   | Checks the types, and writes the app to `dist/`.     |
| `npm run preview` | Serves `dist/`.                                      |

`npm run docs` needs the `tsdocurator` command, which the root of your workspace has.

## Files

| Path                         | Owner       | Has                                                                       |
| ---------------------------- | ----------- | ------------------------------------------------------------------------- |
| `{{shell}}`                  | you         | The parts of a page: the header, the sidebar, the main part and the rail. |
| `src/style.css`              | you         | Your styles.                                                              |
| `{{document}}`               | you         | The document, and the routing.                                            |
| `src/tsdocurator/generated/` | tsdocurator | The client of the docs, the routes and the types.                         |
| `public/tsdocurator-data/`   | tsdocurator | The pages, the search index, the styles and the scripts.                  |
| `.tsdocurator/`              | tsdocurator | The first copy of the template, for updates. Commit it.                   |

A build writes only the files of tsdocurator. When you change a file in `src/tsdocurator/generated/`, the next build stops and names the file. `--force` replaces it.

## Get a newer template

`npx tsdocurator upgrade-app --app .` brings the changes of a newer template, and keeps yours. Commit the project first. A `conflict` in the list needs a decision of yours.

## Change a part

Each part of a page is a string of HTML, such as `page.header`. To replace a part, put your own component in its place. The search, the menus and the other scripts look for the elements that they need, and do nothing when an element is not there.

## Put it on a server

{{hosting}}
