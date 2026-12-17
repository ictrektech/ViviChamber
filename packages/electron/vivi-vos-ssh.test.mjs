import test from 'node:test';
import assert from 'node:assert/strict';
import {createSshSessions,sshCommand} from './vivi-vos-ssh.mjs';

test('SSH access is optional, per host, confirmed and revocable', async()=>{
  const host={id:'a',origin:'https://lab.test:8443',sshUser:'lab',sshPort:2222};
  const calls=[];
  const ssh=createSshSessions({blocked:()=>false,askpass:async()=>({askpassPath:'test'}),
    run:async(file,args,{env})=>{
      assert.equal(file,'ssh');
      assert.ok(!args.includes('sample-secret'));
      assert.equal(env.OPENCHAMBER_SSH_ASKPASS_VALUE,'sample-secret');
      assert.deepEqual(args.slice(-4,-1),['-p','2222','lab@lab.test']);
      calls.push(args.at(-1));
      return {stdout:'ok'};
    }});
  assert.ok(await ssh.connect(host,{password:'sample-secret'}));
  const cmd=sshCommand('restart-container','demo');
  assert.equal(sshCommand('restart-container','demo;echo bad'),undefined);
  assert.equal((await ssh.request({...host,id:'b'},cmd,()=>true)).status,409);
  assert.equal((await ssh.request(host,cmd,()=>false)).status,403);
  assert.equal((await ssh.request(host,cmd,()=>true)).status,200);
  assert.equal((await ssh.request(host,cmd,()=>{ssh.disconnect('a');return true;})).status,403);
  assert.deepEqual(calls,['true','docker restart demo']);
});
