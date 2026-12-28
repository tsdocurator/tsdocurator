/**
 * @fileoverview
 * @summary The server side of the runner protocol for one client.
 * @description
 * A session reads the text of messages and sends the text of messages. It does not know the
 * transport, so WebSocket and HTTP have the same rules.
 *
 * ```text
 *   text --> JSON? --> JSON-RPC? --> initialized? --> method? --> parameters? --> the method
 *            -32700    -32600        -32002           -32601      -32602
 * ```
 *
 * The runs belong to the session: another client cannot see, stop or feed them. When the
 * session closes, its runs end.
 * @author MathAid
 */

export { createSession } from './session.ts';
export type { IRunnerServices, ISession } from './session.types.ts';
