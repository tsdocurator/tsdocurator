/**
 * @fileoverview
 * @summary The constants of the build of a past release.
 * @description
 * The overview of the module is in `index.ts`.
 * @author MathAid
 */

/**
 * @summary The time that the install and the build of a release have, each one, in milliseconds.
 * @type {number}
 */
export const TIMEOUT = 15 * 60_000;

/**
 * @summary The environment variables that a program needs to start, find its cache and show text. No other one passes.
 * @type {RegExp}
 */
export const PLAIN_VARIABLES =
  /^(?:PATH|PATHEXT|SYSTEMROOT|SYSTEMDRIVE|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|HOME|HOMEDRIVE|HOMEPATH|USERPROFILE|USER|USERNAME|LOGNAME|SHELL|APPDATA|LOCALAPPDATA|PROGRAMDATA|PROGRAMFILES(?:\(X86\))?|PROGRAMW6432|LANG|LC_\w+|TZ|XDG_\w+|PNPM_HOME|COREPACK_HOME|VOLTA_HOME|NVM_\w+|FNM_\w+|CI)$/i;

/**
 * @summary The environment variables of the network, only for the install. The address of a proxy can have a password.
 * @type {RegExp}
 */
export const NETWORK_VARIABLES =
  /^(?:HTTPS?_PROXY|NO_PROXY|ALL_PROXY|NODE_EXTRA_CA_CERTS|SSL_CERT_(?:FILE|DIR))$/i;
