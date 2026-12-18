import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createComputerUse,macPermissions,permissionUrl} from './vivi-cua.mjs';

test('permission links do not depend on a workspace or a known macOS status',()=>{
  assert.deepEqual(macPermissions({getMediaAccessStatus:()=> 'unknown'}),{screen:false,accessibility:false});
  assert.match(permissionUrl('accessibility'),/Privacy_Accessibility$/);
  assert.match(permissionUrl('screen'),/Privacy_ScreenCapture$/);
  assert.throws(()=>permissionUrl('file:///'));
});

test('local control requires explicit approval and checks revocation before acting',async()=>{
  const permissions={accessibility:true,screen:false};
  let decision=false;
  const calls=[];
  const cua=createComputerUse({load:async()=>({callTool:async (tool,args)=>{
    calls.push([tool,JSON.parse(args)]);
    return {rawJson:'{"content":[]}'};
  }}),permissions:()=>permissions,approve:async()=>decision});
  const click={tool:'click',pid:process.pid+1,window_id:4,x:12,y:18};
  assert.equal((await cua.request(click)).status,403);
  await cua.enable();
  assert.equal((await cua.request(click)).status,403);
  decision=true;
  assert.equal((await cua.request({...click,tool:'get_window_state',include_screenshot:true})).status,403);
  assert.equal((await cua.request({...click,tool:'shell'})).status,400);
  assert.equal((await cua.request({...click,pid:process.pid})).status,400);
  const pending=cua.request(click);
  cua.disable();
  assert.equal((await pending).status,403);
  await cua.enable();
  assert.equal((await cua.request({...click,extra:true})).status,200);
  assert.deepEqual(calls,[['click',{pid:click.pid,window_id:4,x:12,y:18}]]);
});

test('opening Safari is explicit, consent gated and cannot take arguments or arbitrary paths', async () => {
  let allow = false;
  let launches = 0;
  const cua = createComputerUse({ load: async () => ({}), permissions: () => ({}),
    approve: async () => allow, openSafari: async () => { launches++; } });
  const launch = {tool:'open_safari'};
  assert.equal((await cua.request(launch)).error, 'disabled');
  await cua.enable();
  assert.equal((await cua.request(launch)).error, 'cancelled');
  allow = true;
  assert.equal((await cua.request({...launch, path:'/tmp/other'})).status, 400);
  assert.equal((await cua.request(launch)).status, 200);
  assert.equal(launches, 1);
});

import {EventEmitter} from 'node:events';
import {localChatPolicy} from './vivi-cua-plugin.mjs';

test('accept all follows the current desktop prompt only and revokes between inputs',async()=>{
  const policy=localChatPolicy();
  const owner=new EventEmitter();
  const source={sessionID:'one',messageID:'local',callID:'abc'};
  const set=mode=>policy.update(owner,{action:'policy',sessionID:'one',mode});
  policy.update(owner,{action:'prompt',...source});
  set('auto');
  const events=[];
  let prompts=0;
  const cua=createComputerUse({
    claim:policy.claim,permissions:()=>({accessibility:true,screen:false}),
    approve:async()=>{prompts++;return false;},
    load:async()=>({callTool:async(tool,args)=>{
      events.push(JSON.parse(args).key);
      if(events.length===4) set('ask');
      return {rawJson:'{}'};
    }}),
  });
  const seq={tool:'sequence',pid:process.pid+1,window_id:2,steps:['cmd+l','return','ctrl+t'].map(key=>({tool:'press_key',key}))};
  policy.update(owner,{action:'running',...source,calls:[{callID:'abc',input:seq},{callID:'next',input:seq}]});
  await cua.enable();
  assert.equal((await cua.request(seq,source)).status,200);
  assert.deepEqual(events,['cmd+l','return','ctrl+t']);
  assert.equal(prompts,0);
  for(const other of [undefined,{...source,messageID:'remote'},{...source,sessionID:'two'}])
    assert.equal((await cua.request(seq,other)).status,403);
  assert.equal(prompts,3);
  assert.equal((await cua.request(seq,{...source,callID:'next'})).status,403);
  assert.equal(events.length,4);
  assert.equal((await cua.request(seq,source)).status,403);
  assert.equal(prompts,4);
  set('auto');
  owner.emit('destroyed');
  assert.equal(await policy.claim(source,seq),undefined);
});
