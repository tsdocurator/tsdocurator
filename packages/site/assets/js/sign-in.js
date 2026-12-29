/**
 * @fileoverview
 * @summary The sign-in of a site with protected pages: it gets a session from `@webkrnl/security`, and shows the complete pages of the content server.
 * @description
 * The enhanced layer loads this module only when the site has a sign-in (section 9.4 of
 * `docs/ARCHITECTURE.md`). The tokens stay in the memory of this module, and never go to
 * storage (R-35). `localStorage` has only a mark that says that the reader has a session.
 *
 * ```text
 *   page of the web server
 *     data-locked      it only asks the reader to sign in
 *     data-has-more    the complete page has more, such as a protected package in its lists
 *          |
 *          |  restore() or login()   the handlers of the owner --> the identity server
 *          v
 *   GET <content>/<path of the page>   Authorization: Bearer ...
 *          |
 *          v
 *   the complete page takes the place of the document, and its scripts start again
 * ```
 *
 * The complete page comes from the build of the owner, as the public page does, so it has the
 * same trust. `document.write` runs its scripts in order, as a normal load does. This module
 * stays loaded, so the token stays too.
 *
 * A framework project (section 18) shows all its pages in one document, so nothing takes the place
 * of the document there. This module gives its client {@linkcode complete}, which makes the
 * complete record from the public one:
 *
 * ```text
 *   client.js --> the public record --> complete() --> the content server --> the framework
 *      ^                                                                          |
 *      |  app.refresh()   after a sign-in                                         v
 *      +------------------------------------- showSession()   the account, the images
 * ```
 * @author MathAid
 */

import { Kernel, defineGroup } from '@webkrnl/core';
import { createAuth } from '@webkrnl/security/auth';
import * as owner from './sign-in-handlers.js';

/** The storage key of the mark: `pending` while a sign-in is not complete, `yes` after it. */
const MARK = 'tdc:signed-in';

/** The attributes that need a token, by the attribute that the generator writes. */
const LOCKED = { 'data-tdc-src': 'src', 'data-tdc-poster': 'poster' };

/** The shared data of the base layer. */
const shared = (window.__TDC__ = window.__TDC__ || {});

/** The control of the auth unit, from the first use. */
let started;

/** Stops the kernel of the auth unit. */
let stopAuth = () => {};

/** The work to get a new token, while it runs. Many files can need it at the same time. */
let renewing = null;

/** The addresses of the files that need a token, by path: each file loads once. */
const files = new Map();

/** The parts of `boot.js` and of the client, in a framework project. */
const { app } = shared;

/** The control of the auth unit while the reader of an app has a session. */
let reader = null;

/** `true` while the app waits for the answer of the identity server. */
let isAsking = false;

/** `true` after a page that needs a session asked for one with no mark. Each other page would get the same answer. */
let hasAsked = false;

/** The key of the message for each page of an app that the content server did not give, by path. */
const problems = new Map();

/** Starts the search again with the complete index. The enhanced layer gives it. */
let restartSearch = () => {};

/** `true` when the reader signed in on this page, so the focus goes to its content. */
let isFresh = false;

/**
 * @summary The content server refused a file.
 */
class ContentError extends Error {
  /**
   * @param {number} status The HTTP status.
   */
  constructor(status) {
    super(`The content server answered ${status}.`);
    this.name = 'ContentError';
    this.status = status;
  }
}

/**
 * @summary Reads the mark of the session.
 * @returns {string | null} The mark, or `null` when there is none or storage is blocked.
 */
function readMark() {
  try {
    return localStorage.getItem(MARK);
  } catch {
    return null;
  }
}

/**
 * @summary Writes or removes the mark of the session. It is not a secret.
 * @param {string | null} value The mark, or `null` to remove it.
 * @returns {void}
 */
function writeMark(value) {
  try {
    if (value === null) {
      localStorage.removeItem(MARK);
    } else {
      localStorage.setItem(MARK, value);
    }
  } catch {
    // Storage is blocked. A protected page asks the handlers for the session at each load.
  }
}

/**
 * @summary Starts the auth unit of WebKrnl with the handlers of the owner, one time.
 * @returns {Promise<object>} The control of the unit.
 */
function authControl() {
  started ??= (async () => {
    const kernel = new Kernel([
      defineGroup({
        id: 'security',
        members: [
          createAuth({
            handlers: owner.handlers ?? owner.default,
            persist: false,
            restoreOnStart: false,
          }),
        ],
      }),
    ]);
    stopAuth = () => void kernel.stop();
    await kernel.start();
    const { control } = kernel.unit('security/auth');
    if (!control) {
      throw new Error('The auth unit did not start.');
    }
    return control;
  })();
  return started;
}

/**
 * @summary Gets a new token for the reader.
 * @description
 * A session with a refresh token gets it from `handlers.refresh`. A session that is only in a
 * cookie has no such token, and a unit with a session does not call `handlers.restore`. So a new
 * unit takes the place of the old one, and asks for the session as the first page did. A document
 * of an app can stay open for hours, so this is not rare.
 * @returns {Promise<boolean>} `true` when there is a new token.
 */
function renew() {
  renewing ??= (async () => {
    try {
      if (await (await authControl()).commands.refresh()) {
        return true;
      }
      stopAuth();
      started = undefined;
      const control = await authControl();
      const isBack = await control.commands.restore();
      reader = isBack && reader !== null ? control : reader;
      return isBack;
    } catch {
      return false;
    } finally {
      renewing = null;
    }
  })();
  return renewing;
}

/**
 * @summary Returns the address of the output folder, for the paths of the site. In an app, it is the folder of the data.
 * @returns {string} The address, with a `/` at its end.
 */
function siteAddress() {
  const root = document.documentElement;
  const folder = root.getAttribute('data-files') || root.getAttribute('data-root') || './';
  return new URL(folder, location.href).href;
}

/**
 * @summary Returns the address of the site for the readers. The address of the content server can be relative to it.
 * @returns {string} The address, with a `/` at its end.
 */
function pagesAddress() {
  return app?.base ?? siteAddress();
}

/**
 * @summary Gets a file of the content server, with the token of the reader.
 * @param {string} path The output path of the file.
 * @returns {Promise<Response>} The response, with a status of success.
 * @throws {ContentError} When the server refuses the file.
 */
async function load(path) {
  const token = async () => (await authControl()).commands.accessToken();
  const { content } = shared.signIn;
  const folder = new URL(content.endsWith('/') ? content : `${content}/`, pagesAddress());
  const address = new URL(path.split('/').map(encodeURIComponent).join('/'), folder);
  const send = async () =>
    fetch(address, {
      headers: { authorization: `Bearer ${await token()}` },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  if ((await token()) === null) {
    await renew();
  }
  let response = await send();
  if (response.status === 401 && (await renew())) {
    response = await send();
  }
  if (!response.ok) {
    throw new ContentError(response.status);
  }
  return response;
}

/**
 * @summary Gets a file of the content server as a `blob:` address, for an element that sends no token.
 * @param {string} path The output path of the file.
 * @returns {Promise<string>} The address.
 */
function blobAddress(path) {
  if (!files.has(path)) {
    const address = load(path)
      .then((response) => response.blob())
      .then((blob) => URL.createObjectURL(blob));
    address.catch(() => files.delete(path));
    files.set(path, address);
  }
  return files.get(path);
}

/**
 * @summary Returns the address of a data file for a signed-in reader: the one of the content server, else the public one.
 * @description The base layer calls it as `window.__TDC__.source` for the search index, the hover cards and the lists of the pages.
 * @param {string} url The public address of the file.
 * @returns {Promise<string>} The address to load.
 */
async function source(url) {
  const { href } = new URL(url, location.href);
  const site = siteAddress();
  if (!href.startsWith(site)) {
    return url;
  }
  try {
    return await blobAddress(decodeURIComponent(href.slice(site.length).split(/[?#]/)[0]));
  } catch {
    return url;
  }
}

/**
 * @summary Loads the files of a complete page that need the token, such as its images.
 * @param {Document} page The document with the page.
 * @returns {Promise<void>} Resolves when every file is there, or has a problem.
 */
async function fillFiles(page) {
  // A link must have an address, or the keyboard cannot reach it. A click loads the file.
  for (const link of page.querySelectorAll('[data-tdc-href]')) {
    link.setAttribute('href', siteAddress() + encodeURI(link.getAttribute('data-tdc-href')));
  }
  await Promise.all(
    Object.entries(LOCKED).flatMap(([locked, name]) =>
      [...page.querySelectorAll(`[${locked}]`)].map(async (element) => {
        try {
          element.setAttribute(name, await blobAddress(element.getAttribute(locked)));
        } catch {
          // The page shows without the file, as with a missing image.
        }
      }),
    ),
  );
}

/**
 * @summary Puts a complete page in the place of the document. Its scripts start again.
 * @param {string} html The page.
 * @returns {Promise<void>}
 */
async function replacePage(html) {
  const page = new DOMParser().parseFromString(html, 'text/html');
  page.documentElement.setAttribute('data-complete', '');
  await fillFiles(page);
  // The public data goes away: the page loads the complete data.
  for (const name of ['nav', 'cards', 'search', 'pages']) {
    delete shared[name];
  }
  document.open();
  document.write(`<!doctype html>${page.documentElement.outerHTML}`);
  document.close();
}

/**
 * @summary Returns the output path of the page.
 * @returns {string} The path.
 */
function pagePath() {
  const root = document.documentElement;
  return `${root.getAttribute('data-prefix')}/${root.getAttribute('data-page')}`;
}

/**
 * @summary Shows the page for a signed-in reader.
 * @returns {Promise<boolean>} `true` when another document takes the place of this one.
 */
async function showPage() {
  const root = document.documentElement;
  if (root.hasAttribute('data-locked') || root.hasAttribute('data-has-more')) {
    await replacePage(await (await load(pagePath())).text());
    return true;
  }
  if (isFresh && !root.hasAttribute('data-complete')) {
    // The page is the same, but its search and its cards have more now.
    await replacePage(await (await fetch(location.href)).text());
    return true;
  }
  return false;
}

/**
 * @summary Shows a message under the button of a locked page, for screen readers too.
 * @param {string} key The key of the message, or `''` for none.
 * @returns {void}
 */
function showStatus(key) {
  const status = document.querySelector('.tdc-sign-in-status');
  if (status) {
    status.textContent = key === '' ? '' : shared.message(key);
  }
}

/**
 * @summary Returns the key of the message for an error of the content server.
 * @param {unknown} error The error.
 * @returns {string} The key.
 */
function keyOf(error) {
  const status = error instanceof ContentError ? error.status : 0;
  return status === 403
    ? 'signIn.denied'
    : status === 404
      ? 'signIn.notFound'
      : 'signIn.unavailable';
}

/**
 * @summary Ends the session on this page and in the other tabs.
 * @returns {void}
 */
function forget() {
  writeMark(null);
  location.reload();
}

/**
 * @summary Shows the picture of the reader in place of the icon of the account.
 * @description
 * The icon stays when the session has no picture, and when the picture does not load. The picture can
 * be on another server, so the request does not have the address of the page.
 * @param {HTMLElement} account The account in the header.
 * @param {unknown} picture The address, as the handlers of the owner gave it.
 * @returns {Promise<void>}
 */
async function showPicture(account, picture) {
  const icon = account.querySelector('summary > .tdc-icon');
  if (!icon || typeof picture !== 'string') {
    return;
  }
  try {
    const { href, origin, protocol } = new URL(picture, location.href);
    if (protocol !== 'https:' && origin !== location.origin) {
      return;
    }
    // The name is beside the picture, so the picture needs no text. "src" is the last attribute,
    // because the request starts there.
    const image = make('img', {
      class: 'tdc-account-picture',
      alt: '',
      referrerpolicy: 'no-referrer',
      src: href,
    });
    await image.decode();
    icon.replaceWith(image);
  } catch {
    // The address is wrong, or the picture did not load. The icon stays.
  }
}

/**
 * @summary Shows the name of the reader and the button to log out, in place of the sign-in button.
 * @param {object} control The control of the auth unit.
 * @returns {void}
 */
function showAccount(control) {
  const { user } = control.views.state.getSnapshot();
  const name = user?.name || user?.id || '';
  document.querySelectorAll('.tdc-sign-in, .tdc-sign-in-open').forEach((button) => {
    button.hidden = true;
  });
  const account = document.querySelector('.tdc-account');
  if (!account) {
    return;
  }
  account.querySelector('.tdc-account-name').textContent = name;
  account.querySelector('.tdc-account-label').textContent = shared.message('signIn.account', {
    name,
  });
  account.querySelector('.tdc-log-out').addEventListener('click', async () => {
    try {
      // The session can have another unit since the page is there.
      await (await authControl()).commands.logout();
    } finally {
      forget();
    }
  });
  account.hidden = false;
  void showPicture(account, user?.picture);
}

/**
 * @summary Signs the reader in, and shows the page.
 * @param {unknown} credentials The name and the password, or nothing when the handlers use another page.
 * @returns {Promise<void>}
 */
async function signIn(credentials) {
  const control = await authControl();
  // The handlers can leave the page. When the reader comes back, the mark says to try again.
  writeMark('pending');
  try {
    await control.commands.login(credentials);
  } catch (error) {
    writeMark(null);
    throw error;
  }
  writeMark('yes');
  isFresh = true;
  if (app) {
    // The page behind the dialog changes, and it cannot get the focus before the dialog closes.
    document.getElementById('tdc-sign-in-dialog')?.close();
    await enterApp(control);
  } else {
    await enter(control);
  }
}

/**
 * @summary Makes an element with a class, attributes and children.
 * @param {string} name The name of the element.
 * @param {Record<string, string>} attributes The attributes.
 * @param {...(Node | string)} children The children.
 * @returns {HTMLElement} The element.
 */
function make(name, attributes, ...children) {
  const element = document.createElement(name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  element.append(...children);
  return element;
}

/**
 * @summary Shows the dialog for the name and the password.
 * @returns {void}
 */
function showDialog() {
  const open = document.getElementById('tdc-sign-in-dialog');
  if (open) {
    open.showModal();
    return;
  }
  const text = (key) => shared.message(`signIn.${key}`);
  const name = make('input', {
    id: 'tdc-username',
    name: 'username',
    type: 'text',
    autocomplete: 'username',
    autocapitalize: 'none',
    autocorrect: 'off',
    spellcheck: 'false',
    enterkeyhint: 'next',
    required: '',
  });
  const password = make('input', {
    id: 'tdc-password',
    name: 'password',
    type: 'password',
    autocomplete: 'current-password',
    enterkeyhint: 'done',
    required: '',
  });
  const reveal = make(
    'button',
    { type: 'button', class: 'tdc-reveal', 'aria-pressed': 'false', 'aria-controls': password.id },
    text('showPassword'),
  );
  const problem = make('p', { class: 'tdc-dialog-problem', role: 'alert' });
  const cancel = make('button', { type: 'button', class: 'tdc-button' }, text('cancel'));
  const submit = make(
    'button',
    { type: 'submit', class: 'tdc-button tdc-button-main' },
    text('open'),
  );
  const form = make(
    'form',
    {},
    make('h2', { id: 'tdc-sign-in-title' }, text('open')),
    make('label', { for: name.id }, text('name')),
    name,
    make('label', { for: password.id }, text('password')),
    password,
    reveal,
    problem,
    make('div', { class: 'tdc-dialog-actions' }, cancel, submit),
  );
  const dialog = make(
    'dialog',
    { id: 'tdc-sign-in-dialog', class: 'tdc-dialog', 'aria-labelledby': 'tdc-sign-in-title' },
    form,
  );
  reveal.addEventListener('click', () => {
    const isShown = password.type === 'text';
    password.type = isShown ? 'password' : 'text';
    reveal.setAttribute('aria-pressed', String(!isShown));
  });
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    password.value = '';
    problem.textContent = '';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submit.disabled = true;
    problem.textContent = '';
    try {
      await signIn({ username: name.value, password: password.value });
      dialog.close();
    } catch (error) {
      problem.textContent = text(error?.name === 'AuthLockedError' ? 'lockedOut' : 'failed');
      password.select();
    } finally {
      submit.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

/**
 * @summary Shows the buttons that start a sign-in.
 * @returns {void}
 */
function showButtons() {
  document.querySelectorAll('.tdc-sign-in, .tdc-sign-in-open').forEach((button) => {
    button.hidden = false;
    button.addEventListener('click', async () => {
      if (shared.signIn.form === 'password') {
        showDialog();
        return;
      }
      button.disabled = true;
      try {
        await signIn();
      } catch (error) {
        console.warn('tsdocurator: the sign-in failed.', error);
        showStatus('signIn.failed');
      } finally {
        button.disabled = false;
      }
    });
  });
}

/**
 * @summary Shows the page and the account of a signed-in reader.
 * @param {object} control The control of the auth unit.
 * @returns {Promise<boolean>} `true` when another document takes the place of this one.
 */
async function enter(control) {
  shared.source = source;
  showStatus('signIn.wait');
  try {
    if (await showPage()) {
      return true;
    }
    showStatus('');
  } catch (error) {
    document.documentElement.removeAttribute('data-signed-in');
    showStatus(keyOf(error));
  }
  showAccount(control);
  return false;
}

/**
 * @summary Ends the session of an app that the servers do not accept any more. The next page shows the sign-in buttons.
 * @returns {void}
 */
function endSession() {
  reader = null;
  hasAsked = true;
  delete shared.source;
  delete shared.complete;
  writeMark(null);
}

/**
 * @summary Returns the complete record of a page of an app. The client calls it as `window.__TDC__.complete`.
 * @param {object | null} record The public record, or `null` when the site does not have the page.
 * @returns {Promise<object | null>} The complete record. The public one when it has everything, or when the content server refuses the page.
 */
async function complete(record) {
  const attributes = record?.attributes ?? {};
  if (!('data-locked' in attributes || 'data-has-more' in attributes)) {
    return record;
  }
  try {
    const own = await (await load(`${record.path}.json`)).json();
    problems.delete(record.path);
    return { ...own, attributes: { ...own.attributes, 'data-complete': '' } };
  } catch (error) {
    if (error instanceof ContentError && error.status === 401) {
      endSession();
    }
    problems.set(record.path, keyOf(error));
    return record;
  }
}

/**
 * @summary Starts the session of a reader in an app, and shows the page again when it has more for them.
 * @param {object} control The control of the auth unit.
 * @returns {Promise<void>}
 */
async function enterApp(control) {
  reader = control;
  Object.assign(shared, { source, complete, file: blobAddress });
  showStatus('signIn.wait');
  // A public file that still loads must not take the place of a complete one.
  await Promise.allSettled(shared.loads);
  shared.forgetData();
  if (!(await app.refresh(isFresh))) {
    await showSession();
  }
  restartSearch();
}

/**
 * @summary Asks the handlers of the owner for the session that the reader has already.
 * @returns {Promise<object | null>} The control of the auth unit, or `null` when there is no session.
 */
async function restoreSession() {
  const control = await authControl();
  try {
    if (await control.commands.restore()) {
      writeMark('yes');
      return control;
    }
  } catch (error) {
    console.warn('tsdocurator: the session could not be restored.', error);
  }
  writeMark(null);
  return null;
}

/**
 * @summary Shows the account or the sign-in buttons on a page of an app, and loads the files that need the token.
 * @description The enhanced layer calls it for each page. A static site loads this module again for each page, and calls only {@linkcode startSignIn}.
 * @returns {Promise<void>}
 */
export async function showSession() {
  const root = document.documentElement;
  if (reader !== null) {
    showAccount(reader);
    void fillFiles(document);
    if (root.hasAttribute('data-locked')) {
      root.removeAttribute('data-signed-in');
      showStatus(problems.get(pagePath()) ?? 'signIn.unavailable');
    }
    if (isFresh && !location.hash) {
      document.getElementById('main')?.focus({ preventScroll: true });
    }
    isFresh = false;
    return;
  }
  if (isAsking) {
    // The answer shows this page again, or its buttons.
    return;
  }
  const isLocked = root.hasAttribute('data-locked');
  if (readMark() !== null || (isLocked && !hasAsked)) {
    hasAsked = true;
    isAsking = true;
    const control = await restoreSession();
    isAsking = false;
    if (control !== null) {
      await enterApp(control);
      return;
    }
  }
  root.removeAttribute('data-signed-in');
  showButtons();
}

/**
 * @summary Downloads a file that needs a token, when the reader opens a link to it.
 * @param {MouseEvent} event The click.
 * @returns {Promise<void>}
 */
async function download(event) {
  const link = event.target instanceof Element && event.target.closest('a[data-tdc-href]');
  if (!link) {
    return;
  }
  event.preventDefault();
  const path = link.getAttribute('data-tdc-href');
  try {
    const name = path.slice(path.lastIndexOf('/') + 1);
    make('a', { href: await blobAddress(path), download: name }).click();
  } catch (error) {
    console.warn('tsdocurator: the file could not be loaded.', error);
  }
}

/**
 * @summary Starts the sign-in on a page: it brings a session back, and shows the complete page or the sign-in buttons.
 *
 * @description
 * A public page with no mark of a session loads nothing from the identity server. The base
 * layer calls the function again for a complete page, because the listeners of the document
 * before it are gone.
 *
 * In an app, the function runs once, and {@linkcode showSession} does the rest for each page.
 *
 * @param {() => void} restart Starts the search again after a sign-in in an app.
 * @returns {Promise<boolean>} `true` when another document takes the place of this one, so the rest of the enhanced layer must not start.
 */
export async function startSignIn(restart) {
  const root = document.documentElement;
  restartSearch = restart;
  window.addEventListener('storage', (event) => {
    // Another tab logged out.
    if (event.key === MARK && event.newValue === null && shared.source) {
      location.reload();
    }
  });
  window.addEventListener('pageshow', (event) => {
    // The Back button shows a page from memory, also after a log-out.
    if (event.persisted && shared.source && readMark() === null) {
      location.reload();
    }
  });
  document.addEventListener('click', (event) => void download(event));

  if (app) {
    await showSession();
    return false;
  }
  if (root.hasAttribute('data-complete')) {
    showAccount(await authControl());
    if (location.hash) {
      // The new document did not go to the section of the address.
      location.replace(location.href);
    } else if (isFresh) {
      document.getElementById('main')?.focus();
    }
    isFresh = false;
    return false;
  }
  if (readMark() !== null || root.hasAttribute('data-locked')) {
    const control = await restoreSession();
    if (control !== null) {
      return enter(control);
    }
  }
  root.removeAttribute('data-signed-in');
  showButtons();
  return false;
}
