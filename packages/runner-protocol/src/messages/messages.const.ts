/**
 * @fileoverview
 * @summary The constants of the messages.
 * @description
 * Each table is frozen, so a user of the package cannot change it for the others.
 * @author MathAid
 */

/**
 * @summary The version of the protocol. It changes only when an old client or server cannot work any more.
 * @type {number}
 * @public
 */
export const PROTOCOL_VERSION = 1;

/**
 * @summary The error codes: those of JSON-RPC 2.0, those that the Language Server Protocol also uses, and those of this protocol.
 * @type {Readonly<Record<string, number>>}
 * @public
 */
export const ERROR_CODE = Object.freeze({
  /** The message is not JSON. */
  PARSE_ERROR: -32700,
  /** The message is JSON, but not a JSON-RPC 2.0 message. */
  INVALID_REQUEST: -32600,
  /** The server has no such method. */
  METHOD_NOT_FOUND: -32601,
  /** The parameters do not match the schema, a file name leaves its folder, or a hash is wrong. */
  INVALID_PARAMS: -32602,
  /** The server failed. */
  INTERNAL_ERROR: -32603,
  /** The token is missing or wrong. */
  UNAUTHORIZED: -32001,
  /** A request came before `initialize`. */
  NOT_INITIALIZED: -32002,
  /** The server does not speak this version. `data.supported` lists its versions. */
  UNSUPPORTED_VERSION: -32003,
  /** Too many runs or requests. `data.retryAfterMs` says when to try again, when the server knows. */
  RATE_LIMITED: -32004,
  /** The server does not have this runtime. */
  UNKNOWN_RUNTIME: -32005,
  /** The environment is not prepared, or the server does not accept it. */
  UNKNOWN_ENVIRONMENT: -32006,
  /** The environment could not be installed. */
  ENVIRONMENT_FAILED: -32007,
  /** The source does not compile. `data.diagnostics` has the problems. */
  COMPILE_FAILED: -32008,
  /** The source is larger than `limits.sourceBytes`. */
  TOO_LARGE: -32009,
  /** The client canceled the request with `$/cancelRequest`. */
  CANCELLED: -32800,
} as const);
