import {join} from "node:path";
import {tmpdir} from "node:os";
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

test('selected private key is passed as a single identity and passphrase stays out of argv',async()=>{
  const key = join(tmpdir(),'key with spaces');
  const host = {id:'b',origin:'https://example.test',sshUser:'test',sshPort:2222};
  let invoked = false;
  const ssh = createSshSessions({blocked:()=>false,askpass:async()=>({askpassPath:'askpass'}),
    run:async(_,args,{env})=>{
      invoked=true;
      assert.equal(args[args.indexOf('-i')+1],key);
      assert.ok(args.includes('IdentitiesOnly=yes'));
      assert.ok(args.includes('PreferredAuthentications=publickey'));
      assert.ok(!args.includes('test-passphrase'));
      assert.equal(env.OPENCHAMBER_SSH_ASKPASS_VALUE,'test-passphrase');
      return {stdout:''};
    }});
  assert.equal(await ssh.connect(host,{key:'relative'}),false);
  assert.equal(invoked,false);
  assert.equal(await ssh.connect(host,{key,password:'test-passphrase'}),true);
  ssh.disconnect(host.id);
});
