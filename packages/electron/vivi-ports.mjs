import {once} from 'node:events';

// On macOS a wildcard listener and a loopback listener can share a port.
// The more specific listener then receives all local UI requests.
export async function listenBridge(server, reserved = []) {
  for (let attempt=0; attempt<16; attempt++) {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    if (!reserved.includes(server.address().port)) {
      server.unref();
      return;
    }
    await new Promise(resolve=>server.close(resolve));
  }
  throw new Error('Could not allocate a separate loopback bridge port');
}
