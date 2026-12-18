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
