# Examples: the messages

The types, the version and the error codes of the runner protocol. The messages are JSON-RPC 2.0.

## Answer a client that speaks another version

<!-- example id="runner-protocol/messages" runtime="none" -->

The types find a wrong field when you write a server or a client. `ERROR_CODE` gives each number a name.

```ts file=main.ts
import {
  ERROR_CODE,
  PROTOCOL_VERSION,
  type IErrorResponse,
  type IInitializeRequest,
} from '@tsdocurator/runner-protocol';

function refuse(request: IInitializeRequest): IErrorResponse | undefined {
  return request.params.protocolVersion === PROTOCOL_VERSION
    ? undefined
    : {
        jsonrpc: '2.0',
        id: request.id,
        error: {
          code: ERROR_CODE.UNSUPPORTED_VERSION,
          message: `The server speaks version ${PROTOCOL_VERSION} of the protocol.`,
          data: { supported: [PROTOCOL_VERSION] },
        },
      };
}

const params = { protocolVersion: 99, client: { name: 'my-client', version: '1.0.0' } };
console.log(refuse({ jsonrpc: '2.0', id: 1, method: 'initialize', params })?.error);
```

```text output
{
  code: -32003,
  message: 'The server speaks version 1 of the protocol.',
  data: { supported: [ 1 ] }
}
```
