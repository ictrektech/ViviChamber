import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {EventEmitter} from 'node:events';
import {listenBridge} from './vivi-ports.mjs';

test('reject default and saved chat ports before accepting bridge traffic',async()=>{
  const ports=[57123,61400,61401];
  const server=Object.assign(new EventEmitter(),{
    listen(port,host){ assert.equal(host,'127.0.0.1'); queueMicrotask(()=>this.emit('listening')); },
    address(){return {port:ports[0]};},close(done){ports.shift();done();},unref(){},
  });
  await listenBridge(server,[57123,61400]);
  assert.equal(server.address().port,61401);
});
